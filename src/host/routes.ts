import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Context, WebServerService } from '@deepseek-ai/cordis'
import {
  ConfigValidationError,
  NEXT_COMPACTION_OVERRIDES,
  PLUGIN_NAME,
  PLUGIN_VERSION,
  validateSettingsPatch,
} from '../core/index.ts'
import type {
  CachePilotHealthDto,
  CachePilotStateDto,
  NextCompactionOverride,
} from '../shared/types.ts'
import {
  JsonBodyError,
  type ObserverErrorTracker,
  readJsonBody,
  sendJson,
} from './host-kit.ts'
import type { CachePilotStore } from './store.ts'
import { syncOpenRouterPricing } from './sync.ts'

export interface RoutesDeps {
  readonly store: CachePilotStore
  readonly tracker: ObserverErrorTracker
  readonly buildState: (sessionId?: string | null) => Promise<CachePilotStateDto>
  readonly onSync?: (force: boolean) => Promise<{
    ok: boolean
    refreshed: boolean
    pricingSource: 'live' | 'fallback' | 'local'
    pricingUpdatedAt: string | null
    modelCount: number
  }>
  readonly onGuardOverride?: (sessionId: string | null, extraUsd?: number) => void
  readonly onCompactionOverride?: (mode: NextCompactionOverride) => void
}

function parseQueryParam(req: IncomingMessage, key: string): string | null {
  try {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1')
    const val = url.searchParams.get(key)
    return val && val.trim() ? val.trim() : null
  } catch {
    return null
  }
}

export function registerCachePilotRoutes(
  ctx: Context,
  webServer: WebServerService,
  deps: RoutesDeps,
): void {
  const healthHandler = (_req: IncomingMessage, res: ServerResponse) => {
    const errSnap = deps.tracker.snapshot()
    const cache = deps.store.getPricingCache()
    const hasLive = Object.keys(cache.models).length > 0
    const uiMode = deps.store.getSettings().uiMode
    const dto: CachePilotHealthDto = {
      ok: true,
      plugin: PLUGIN_NAME,
      version: PLUGIN_VERSION,
      uiMode,
      enabled: uiMode !== 'off',
      pricingSource: hasLive ? 'live' : 'fallback',
      pricingUpdatedAt: cache.updatedAt,
      activeSessions: deps.store.getSessionCount(),
      observerErrors: errSnap.observerErrors,
      lastObserverError: errSnap.lastObserverError,
    }
    sendJson(res, 200, dto)
  }

  const stateHandler = async (req: IncomingMessage, res: ServerResponse) => {
    try {
      const sessionId = parseQueryParam(req, 'sessionId')
      const dto = await deps.buildState(sessionId)
      sendJson(res, 200, dto)
    } catch (err) {
      deps.tracker.record('route.GET /state', err)
      sendJson(res, 500, { ok: false, error: 'Failed to build Cache Pilot state' })
    }
  }

  const settingsHandler = async (req: IncomingMessage, res: ServerResponse) => {
    if (req.method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed; use POST' })
      return
    }
    try {
      const body = await readJsonBody(req)
      const next = validateSettingsPatch(deps.store.getSettings(), body)
      deps.store.saveSettings(next)
      const sessionId = parseQueryParam(req, 'sessionId')
      const dto = await deps.buildState(sessionId)
      sendJson(res, 200, dto)
    } catch (err) {
      if (err instanceof JsonBodyError) {
        sendJson(res, err.statusCode, { ok: false, code: err.code, error: err.message })
        return
      }
      if (err instanceof ConfigValidationError) {
        sendJson(res, 400, { ok: false, field: err.field, error: err.message })
        return
      }
      deps.tracker.record('route.POST /settings', err)
      sendJson(res, 500, { ok: false, error: 'Failed to update settings' })
    }
  }

  const syncHandler = async (req: IncomingMessage, res: ServerResponse) => {
    if (req.method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed; use POST' })
      return
    }
    try {
      const body = await readJsonBody(req, { allowEmpty: true })
      const force = body.force !== false
      const result = deps.onSync
        ? await deps.onSync(force)
        : await syncOpenRouterPricing({ store: deps.store, force, tracker: deps.tracker })
      sendJson(res, 200, result)
    } catch (err) {
      if (err instanceof JsonBodyError) {
        sendJson(res, err.statusCode, { ok: false, code: err.code, error: err.message })
        return
      }
      deps.tracker.record('route.POST /sync', err)
      sendJson(res, 500, { ok: false, error: 'Failed to sync pricing' })
    }
  }

  const guardOverrideHandler = async (req: IncomingMessage, res: ServerResponse) => {
    if (req.method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed; use POST' })
      return
    }
    try {
      const body = await readJsonBody(req, { allowEmpty: true })
      const querySessionId = parseQueryParam(req, 'sessionId')
      const bodySessionId =
        typeof body.sessionId === 'string' && body.sessionId.trim() ? body.sessionId.trim() : null
      const sessionId = bodySessionId ?? querySessionId
      const extraUsd =
        typeof body.extraUsd === 'number' && Number.isFinite(body.extraUsd) && body.extraUsd > 0
          ? body.extraUsd
          : undefined
      deps.onGuardOverride?.(sessionId, extraUsd)
      const dto = await deps.buildState(sessionId)
      sendJson(res, 200, dto)
    } catch (err) {
      if (err instanceof JsonBodyError) {
        sendJson(res, err.statusCode, { ok: false, code: err.code, error: err.message })
        return
      }
      deps.tracker.record('route.POST /guard/override', err)
      sendJson(res, 500, { ok: false, error: 'Failed to override runaway guard' })
    }
  }

  const compactionOverrideHandler = async (req: IncomingMessage, res: ServerResponse) => {
    if (req.method !== 'POST') {
      sendJson(res, 405, { ok: false, error: 'Method not allowed; use POST' })
      return
    }
    try {
      const body = await readJsonBody(req)
      const mode = body.mode
      if (typeof mode !== 'string' || !(NEXT_COMPACTION_OVERRIDES as readonly string[]).includes(mode)) {
        sendJson(res, 400, {
          ok: false,
          field: 'mode',
          error: `mode must be one of ${NEXT_COMPACTION_OVERRIDES.join(', ')}`,
        })
        return
      }
      deps.onCompactionOverride?.(mode as NextCompactionOverride)
      const sessionId = parseQueryParam(req, 'sessionId')
      const dto = await deps.buildState(sessionId)
      sendJson(res, 200, dto)
    } catch (err) {
      if (err instanceof JsonBodyError) {
        sendJson(res, err.statusCode, { ok: false, code: err.code, error: err.message })
        return
      }
      deps.tracker.record('route.POST /compaction-override', err)
      sendJson(res, 500, { ok: false, error: 'Failed to set next compaction override' })
    }
  }

  const routes = [
    { path: '/api/cache-pilot/health', handler: healthHandler },
    { path: '/api/cache-pilot/state', handler: stateHandler },
    { path: '/api/cache-pilot/settings', handler: settingsHandler },
    { path: '/api/cache-pilot/sync', handler: syncHandler },
    { path: '/api/cache-pilot/guard/override', handler: guardOverrideHandler },
    { path: '/api/cache-pilot/compaction-override', handler: compactionOverrideHandler },
  ] as const

  for (const r of routes) {
    const unregister = webServer.register({
      kind: 'exact',
      path: r.path,
      handler: r.handler,
    })
    ctx.effect(() => unregister, `${PLUGIN_NAME}: ${r.path}`)
  }
}
