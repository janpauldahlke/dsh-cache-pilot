import type { Context, LlmModelDescriptor, LlmService, WebServerService } from '@deepseek-ai/cordis'
import {
  PLUGIN_NAME,
  PLUGIN_VERSION,
  RunawayGuardError,
  applyGuardOverride,
  calculateUsageCost,
  computeOptimum,
  computeWarmthSnapshot,
  createCompactionRouterHandler,
  createInitialGuardState,
  decideCompactionRoute,
  detectPricingTier,
  findMissingRecommendations,
  isLocalProvider,
  onGuardImageOffload,
  onGuardToolCall,
  onGuardUsageStep,
  onGuardUserMessage,
  resolveModelPricing,
  toGuardSnapshot,
  updateCompactionOutputEma,
  updateEmaStats,
  type GenerateOptionsLike,
  type SessionGuardState,
} from '../core/index.ts'
import type {
  CachePilotStateDto,
  CallableModel,
  NextCompactionOverride,
  SessionTelemetry,
} from '../shared/types.ts'
import {
  createObserverErrorTracker,
  safeGet,
  withOptionalService,
} from './host-kit.ts'
import { registerCachePilotRoutes } from './routes.ts'
import { CachePilotStore } from './store.ts'
import { syncOpenRouterPricing } from './sync.ts'

export const name = PLUGIN_NAME
export const inject: string[] = []

interface CachedModelCapabilities {
  readonly contextWindow?: number
  readonly reasoningEfforts: readonly string[]
}

function extractContextWindow(item: LlmModelDescriptor): number | undefined {
  const nested = item.context?.contextWindow
  if (typeof nested === 'number' && Number.isFinite(nested) && nested > 0) {
    return Math.round(nested)
  }
  const flat = item.contextWindow
  if (typeof flat === 'number' && Number.isFinite(flat) && flat > 0) {
    return Math.round(flat)
  }
  return undefined
}

function extractReasoningEfforts(
  item: LlmModelDescriptor,
  treatAbsentAsNonReasoning: boolean,
): readonly string[] | undefined {
  if (item.reasoning && typeof item.reasoning === 'object' && Array.isArray(item.reasoning.efforts)) {
    const out: string[] = []
    for (const entry of item.reasoning.efforts) {
      if (entry && typeof entry === 'object' && typeof entry.id === 'string' && entry.id.trim()) {
        out.push(entry.id.trim())
      }
    }
    return out
  }
  return treatAbsentAsNonReasoning ? [] : undefined
}

function normalizeCallableModels(
  raw: readonly LlmModelDescriptor[] | undefined | null,
  fallbackProvider?: string,
  fallbackBaseUrl?: string | null,
  capabilitiesCache?: ReadonlyMap<string, CachedModelCapabilities>,
): CallableModel[] {
  if (!Array.isArray(raw)) return []
  const out: CallableModel[] = []
  const seen = new Set<string>()
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue
    const provider =
      (typeof item.provider === 'string' && item.provider.trim()) ||
      (typeof fallbackProvider === 'string' ? fallbackProvider.trim() : '')
    const model =
      (typeof item.model === 'string' && item.model.trim()) ||
      (typeof item.id === 'string' && item.id.trim()) ||
      ''
    if (!provider || !model) continue
    const id = `${provider}:${model}`
    if (seen.has(id)) continue
    seen.add(id)
    const baseUrl =
      (typeof item.baseUrl === 'string' ? item.baseUrl : null) ?? fallbackBaseUrl ?? null
    const local = isLocalProvider(provider, baseUrl)
    const display =
      (typeof item.label === 'string' && item.label.trim()) ||
      (typeof item.name === 'string' && item.name.trim()) ||
      `${model} (${provider})`
    const cached = capabilitiesCache?.get(id)
    const contextWindow = cached?.contextWindow ?? extractContextWindow(item) ?? 200_000
    const reasoningEfforts = cached?.reasoningEfforts ?? extractReasoningEfforts(item, false)
    out.push({
      id,
      provider,
      model,
      label: display,
      contextWindow,
      isLocal: local,
      tier: detectPricingTier(provider, model, baseUrl),
      ...(reasoningEfforts !== undefined ? { reasoningEfforts } : {}),
    })
  }
  return out
}

function readNum(obj: Record<string, unknown>, ...keys: string[]): number {
  for (const k of keys) {
    const v = obj[k]
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) return v
  }
  return 0
}

function extractStreamUsage(stream: unknown): Record<string, unknown> | null {
  if (!Array.isArray(stream)) return null
  for (let i = stream.length - 1; i >= 0; i -= 1) {
    const chunk = stream[i]
    if (
      chunk &&
      typeof chunk === 'object' &&
      (chunk as Record<string, unknown>).type === 'usage' &&
      (chunk as Record<string, unknown>).usage &&
      typeof (chunk as Record<string, unknown>).usage === 'object'
    ) {
      return (chunk as Record<string, unknown>).usage as Record<string, unknown>
    }
  }
  return null
}

function extractSessionMeta(session: unknown): {
  sessionId: string | null
  cwd: string | null
  provider: string | null
  model: string | null
} {
  if (!session || typeof session !== 'object') {
    return { sessionId: null, cwd: null, provider: null, model: null }
  }
  const s = session as Record<string, unknown>
  const header = (s.header && typeof s.header === 'object' ? s.header : null) as Record<string, unknown> | null
  const sessionId =
    (typeof s.id === 'string' && s.id) ||
    (typeof s.sessionId === 'string' && s.sessionId) ||
    (typeof header?.id === 'string' && header.id) ||
    null
  const rawCwd =
    (typeof header?.cwd === 'string' && header.cwd) ||
    (typeof s.cwd === 'string' && s.cwd) ||
    null
  const cwd = rawCwd && rawCwd !== '/' ? rawCwd : null
  const provider =
    (typeof header?.provider === 'string' && header.provider) ||
    (typeof s.provider === 'string' && s.provider) ||
    null
  const model =
    (typeof header?.model === 'string' && header.model) ||
    (typeof s.model === 'string' && s.model) ||
    null
  return { sessionId, cwd, provider, model }
}

function extractUsageFromEvent(
  arg1: unknown,
  arg2: unknown,
  lastKnownRoutes: Map<string, { provider: string; model: string }>,
): {
  sessionId: string
  cwd: string | null
  provider: string
  model: string
  uncachedInputTokens: number
  cachedInputTokens: number
  outputTokens: number
  isCompaction: boolean
} | null {
  // Real DSH Cordis signature: `ctx.on('session/event', (session, event) => ...)`
  // Also supports legacy single-arg test events `(event) => ...`.
  const hasTwoArgs = arg2 !== undefined && arg2 !== null && typeof arg2 === 'object'
  const sessionMeta = hasTwoArgs ? extractSessionMeta(arg1) : { sessionId: null, cwd: null, provider: null, model: null }
  const rawEv = (hasTwoArgs ? arg2 : arg1) as Record<string, unknown> | null
  if (!rawEv || typeof rawEv !== 'object') return null

  const evType = typeof rawEv.type === 'string' ? rawEv.type : ''
  const data = (rawEv.data && typeof rawEv.data === 'object' ? rawEv.data : null) as Record<string, unknown> | null
  const msg = (
    data ??
    (rawEv.message && typeof rawEv.message === 'object' ? (rawEv.message as Record<string, unknown>) : rawEv)
  ) as Record<string, unknown>

  const sessionId =
    sessionMeta.sessionId ||
    (typeof rawEv.sessionId === 'string' && rawEv.sessionId) ||
    (typeof msg.sessionId === 'string' && msg.sessionId) ||
    'default'

  // Track route metadata from `step/start`, `turn/start`, or `request/header` events
  const routeObj = (msg.route && typeof msg.route === 'object' ? msg.route : null) as Record<string, unknown> | null
  const evProvider =
    (typeof routeObj?.provider === 'string' && routeObj.provider) ||
    (typeof msg.provider === 'string' && msg.provider) ||
    (typeof rawEv.provider === 'string' && rawEv.provider) ||
    sessionMeta.provider
  const evModel =
    (typeof routeObj?.model === 'string' && routeObj.model) ||
    (typeof msg.model === 'string' && msg.model) ||
    (typeof rawEv.model === 'string' && rawEv.model) ||
    sessionMeta.model

  if (evProvider && evModel) {
    lastKnownRoutes.set(sessionId, { provider: evProvider, model: evModel })
  }

  // Only meter assistant settlement events (or synthetic flat usage events without a non-assistant type)
  if (
    evType &&
    evType !== 'assistant/message' &&
    evType !== 'assistant/attempt' &&
    evType !== 'compaction' &&
    evType !== 'compaction/end'
  ) {
    return null
  }

  const usage = (
    (msg.usage && typeof msg.usage === 'object' ? (msg.usage as Record<string, unknown>) : null) ??
    (rawEv.usage && typeof rawEv.usage === 'object' ? (rawEv.usage as Record<string, unknown>) : null) ??
    extractStreamUsage(msg.stream)
  ) as Record<string, unknown> | null

  if (!usage) return null

  const cwd =
    sessionMeta.cwd ??
    (typeof rawEv.cwd === 'string' && rawEv.cwd && rawEv.cwd !== '/' ? rawEv.cwd : null) ??
    (typeof msg.cwd === 'string' && msg.cwd && msg.cwd !== '/' ? msg.cwd : null)

  const cachedRoute = lastKnownRoutes.get(sessionId)
  const provider = evProvider || cachedRoute?.provider || 'openrouter'
  const model = evModel || cachedRoute?.model || 'google/gemini-4-neon:floor'

  const cachedInputTokens = readNum(
    usage,
    'cacheReadTokens',
    'cacheRead',
    'cache_read_input_tokens',
    'cached_tokens',
    'cachedInputTokens',
    'cacheReadInputTokens',
  )
  const rawInput = readNum(usage, 'inputTokens', 'input', 'input_tokens', 'prompt_tokens')
  const explicitUncached = readNum(usage, 'uncachedInputTokens', 'uncached_input_tokens')
  const uncachedInputTokens =
    explicitUncached > 0
      ? explicitUncached
      : rawInput >= cachedInputTokens && cachedInputTokens > 0 && usage.prompt_tokens !== undefined
        ? rawInput - cachedInputTokens
        : rawInput

  const outputTokens = readNum(usage, 'outputTokens', 'output', 'output_tokens', 'completion_tokens')
  if (uncachedInputTokens === 0 && cachedInputTokens === 0 && outputTokens === 0) return null

  const isCompaction =
    rawEv.purpose === 'compaction' ||
    msg.purpose === 'compaction' ||
    evType === 'compaction' ||
    evType === 'compaction/end'

  return {
    sessionId,
    cwd,
    provider,
    model,
    uncachedInputTokens,
    cachedInputTokens,
    outputTokens,
    isCompaction,
  }
}

export function apply(ctx: Context, rawConfig?: Record<string, unknown>): void {
  const tracker = createObserverErrorTracker(ctx, PLUGIN_NAME)
  const store = new CachePilotStore({
    initialConfig: rawConfig ?? safeGet<Record<string, unknown>>(ctx, 'config') ?? null,
    tracker,
  })

  let llmSvc: LlmService | undefined = safeGet<LlmService>(ctx, 'llm')
  const modelInfoCache = new Map<string, CachedModelCapabilities>()
  const modelInfoInflight = new Map<string, Promise<CachedModelCapabilities | undefined>>()

  const resolveModelCapabilities = async (
    provider: string,
    model: string,
  ): Promise<CachedModelCapabilities | undefined> => {
    if (!provider || !model) return undefined
    const key = `${provider}:${model}`
    const cached = modelInfoCache.get(key)
    if (cached) return cached
    if (!llmSvc || typeof llmSvc.resolveModelInfo !== 'function') return undefined
    const existing = modelInfoInflight.get(key)
    if (existing) return existing
    const pending = (async (): Promise<CachedModelCapabilities | undefined> => {
      try {
        const resolved = await llmSvc!.resolveModelInfo!(provider, model)
        if (!resolved || typeof resolved !== 'object') return undefined
        const entry: CachedModelCapabilities = {
          contextWindow: extractContextWindow(resolved),
          reasoningEfforts: extractReasoningEfforts(resolved, true) ?? [],
        }
        modelInfoCache.set(key, entry)
        return entry
      } catch {
        // Fail-open: transient resolveModelInfo errors leave capabilities unknown rather than
        // falsely classifying the model as non-reasoning.
        return undefined
      } finally {
        modelInfoInflight.delete(key)
      }
    })()
    modelInfoInflight.set(key, pending)
    return pending
  }

  const collectPriorityModelKeys = (): Set<string> => {
    const keys = new Set<string>()
    const settings = store.getSettings()
    for (const id of [settings.normalModelId, settings.compactionModelId, settings.localModelId]) {
      if (id && id.trim()) keys.add(id.trim().toLowerCase())
    }
    const active = store.getActiveSession()
    if (active?.provider && active?.model) {
      keys.add(`${active.provider}:${active.model}`.toLowerCase())
    }
    return keys
  }

  const enrichCallableModels = async (models: CallableModel[]): Promise<CallableModel[]> => {
    if (!llmSvc || typeof llmSvc.resolveModelInfo !== 'function' || models.length === 0) {
      return models
    }
    const priorityKeys = collectPriorityModelKeys()
    const eager = models.length <= 30
    const toResolve = models.filter((m) => {
      if (modelInfoCache.has(m.id)) return false
      if (eager) return true
      return priorityKeys.has(m.id.toLowerCase()) || priorityKeys.has(m.model.toLowerCase())
    })
    if (toResolve.length > 0) {
      await Promise.allSettled(toResolve.map((m) => resolveModelCapabilities(m.provider, m.model)))
    }
    return models.map((m) => {
      const cap = modelInfoCache.get(m.id)
      if (!cap) return m
      return {
        ...m,
        contextWindow: cap.contextWindow ?? m.contextWindow,
        reasoningEfforts: cap.reasoningEfforts,
      }
    })
  }

  const getCallableModels = async (): Promise<CallableModel[]> => {
    if (!llmSvc || typeof llmSvc.listModels !== 'function') return []
    try {
      if (typeof llmSvc.listProviders === 'function') {
        const providers = await llmSvc.listProviders()
        const all: CallableModel[] = []
        const seen = new Set<string>()
        for (const p of providers ?? []) {
          if (!p || typeof p.id !== 'string' || !p.id.trim()) continue
          try {
            const models = await llmSvc.listModels(p.id)
            const normalized = normalizeCallableModels(models, p.id, p.baseUrl ?? null, modelInfoCache)
            const enriched = await enrichCallableModels(normalized)
            for (const m of enriched) {
              if (!seen.has(m.id)) {
                seen.add(m.id)
                all.push(m)
              }
            }
          } catch (err) {
            tracker.record(`llm.listModels(${p.id})`, err)
          }
        }
        return all
      }
      const raw = await llmSvc.listModels()
      return enrichCallableModels(normalizeCallableModels(raw, undefined, undefined, modelInfoCache))
    } catch (err) {
      tracker.record('llm.listModels', err)
      return []
    }
  }

  let cachedCallableModels: CallableModel[] = []
  const refreshCallableModels = async (): Promise<CallableModel[]> => {
    cachedCallableModels = await getCallableModels()
    return cachedCallableModels
  }

  const buildState = async (preferredSessionId?: string | null): Promise<CachePilotStateDto> => {
    const nowMs = Date.now()
    const settings = store.getSettings()
    const callableModels = await refreshCallableModels()
    const pricingCache = store.getPricingCache()
    const hasLive = Object.keys(pricingCache.models).length > 0
    const activeSession = store.getActiveSession(preferredSessionId)

    // Pick reference normal model: active session -> settings.normalModelId -> first callable -> neon:floor
    let normalProvider = activeSession?.provider ?? 'openrouter'
    let normalModel = activeSession?.model ?? 'google/gemini-4-neon:floor'
    if (!activeSession && settings.normalModelId) {
      const idx = settings.normalModelId.indexOf(':')
      if (idx > 0) {
        normalProvider = settings.normalModelId.slice(0, idx)
        normalModel = settings.normalModelId.slice(idx + 1)
      } else {
        normalModel = settings.normalModelId
      }
    } else if (!activeSession && callableModels.length > 0) {
      // Prefer a cloud/OpenRouter model over a local GGUF as Day-0 reference until a live turn arrives
      const preferred =
        callableModels.find((m) => !m.isLocal && m.provider === 'openrouter') ??
        callableModels.find((m) => !m.isLocal) ??
        callableModels[0]
      normalProvider = preferred.provider
      normalModel = preferred.model
    }

    const normalPricing = resolveModelPricing(normalProvider, normalModel, pricingCache.models)

    let compactionPricing = null
    if (settings.compactionModelId) {
      const idx = settings.compactionModelId.indexOf(':')
      const cp = idx > 0 ? settings.compactionModelId.slice(0, idx) : 'openrouter'
      const cm = idx > 0 ? settings.compactionModelId.slice(idx + 1) : settings.compactionModelId
      compactionPricing = resolveModelPricing(cp, cm, pricingCache.models)
    }

    const warmth = computeWarmthSnapshot({
      nowMs,
      lastRequestAt: activeSession?.lastRequestAt ?? null,
      lastContextTokens: activeSession?.lastContextTokens ?? 0,
      modelSwitched: activeSession?.modelSwitched ?? false,
      pricing: normalPricing,
      settings,
    })

    const ema = store.getEma()
    const optimum = computeOptimum({
      normalPricing,
      compactionPricing,
      ema,
      settings,
    })

    const guardSid = activeSession?.sessionId ?? (preferredSessionId?.trim() || 'default')
    const guard = toGuardSnapshot(getGuardState(guardSid), settings)

    return {
      plugin: PLUGIN_NAME,
      version: PLUGIN_VERSION,
      nowMs,
      settings,
      pricingSource: normalPricing.tier === 'local' ? 'local' : hasLive ? 'live' : 'fallback',
      pricingUpdatedAt: pricingCache.updatedAt,
      callableModels,
      missingRecommendations: findMissingRecommendations(callableModels),
      activeSession,
      warmth,
      rollingWeekendUsd: store.getRollingWeekendUsd(nowMs),
      ema,
      optimum,
      guard,
      nextCompactionOverride,
      observerErrors: tracker.snapshot().observerErrors,
    }
  }

  const guardStates = new Map<string, SessionGuardState>()
  const getGuardState = (sid: string): SessionGuardState => {
    let s = guardStates.get(sid)
    if (!s) {
      s = createInitialGuardState()
      guardStates.set(sid, s)
    }
    return s
  }

  let nextCompactionOverride: NextCompactionOverride = 'auto'
  const lastAutoCompactAt = new Map<string, number>()

  // 1. Optional `llm` service + global `llm/stream` Smart Compaction Router & Runaway Guard
  const compactionStartedAt = new Map<string, number>()

  withOptionalService<LlmService>(ctx, 'llm', (innerCtx, svc) => {
    llmSvc = svc
    void refreshCallableModels()

    const streamHandler = createCompactionRouterHandler({
      resolveRoute: (options: GenerateOptionsLike) => {
        if (options.purpose === 'compaction') {
          const sid = typeof options.sessionId === 'string' && options.sessionId ? options.sessionId : '__latest__'
          compactionStartedAt.set(sid, Date.now())
        }
        const settings = store.getSettings()
        const session = store.getActiveSession(
          typeof options.sessionId === 'string' ? options.sessionId : null,
        )
        const pricing = resolveModelPricing(
          typeof options.provider === 'string' ? options.provider : session?.provider ?? 'openrouter',
          typeof options.model === 'string' ? options.model : session?.model ?? 'google/gemini-4-neon:floor',
          store.getPricingCache().models,
        )
        const warmth = computeWarmthSnapshot({
          nowMs: Date.now(),
          lastRequestAt: session?.lastRequestAt ?? null,
          lastContextTokens: session?.lastContextTokens ?? 0,
          modelSwitched: session?.modelSwitched ?? false,
          pricing,
          settings,
        })
        const optProvider = typeof options.provider === 'string' ? options.provider : ''
        const optModel = typeof options.model === 'string' ? options.model : ''
        if (optProvider && optModel && !modelInfoCache.has(`${optProvider}:${optModel}`)) {
          void resolveModelCapabilities(optProvider, optModel)
        }
        const routeModels = cachedCallableModels.map((m) => {
          const cap = modelInfoCache.get(m.id)
          if (!cap) return m
          return {
            ...m,
            contextWindow: cap.contextWindow ?? m.contextWindow,
            reasoningEfforts: cap.reasoningEfforts,
          }
        })
        return decideCompactionRoute({
          options,
          warmthState: warmth.state,
          estimatedContextTokens: session?.lastContextTokens ?? 0,
          settings,
          callableModels: routeModels,
          nextCompactionOverride,
        })
      },
      onDecision: (decision) => {
        if (
          nextCompactionOverride !== 'auto' &&
          (decision.reason === 'override-local' ||
            decision.reason === 'override-cheap' ||
            decision.reason === 'override-self')
        ) {
          nextCompactionOverride = 'auto'
        }
      },
      getRuntime: () => llmSvc,
      onWarn: (msg) => tracker.record('llm/stream', msg),
    })

    const disposeStream = innerCtx.on(
      'llm/stream',
      function handleCachePilotStream(
        this: LlmService | undefined,
        options: GenerateOptionsLike,
        next: () => AsyncIterable<unknown>,
      ) {
        const settings = store.getSettings()
        if (settings.uiMode === 'off') {
          return next()
        }
        // Runaway circuit breaker: never block compaction (so /compact stays available as recovery)
        if (settings.guardEnabled && options && options.purpose !== 'compaction') {
          const sid =
            (typeof options.sessionId === 'string' && options.sessionId.trim()) ||
            store.getActiveSession(null)?.sessionId ||
            'default'
          const tripped = guardStates.get(sid)?.tripped ?? null
          if (tripped) {
            throw new RunawayGuardError(tripped)
          }
        }
        return streamHandler.call(this, options, next)
      },
      { global: true },
    )
    innerCtx.effect(() => disposeStream, `${PLUGIN_NAME}: llm/stream`)
  })

  // 1b. Autopilot (`controlMode === 'auto'`) — trigger compaction at EOQ activeThresholdTokens on `agent/pre-step`
  const disposePreStep = ctx.on(
    'agent/pre-step',
    async (payload: unknown, next: () => unknown) => {
      try {
        const settings = store.getSettings()
        if (settings.uiMode !== 'off' && settings.controlMode === 'auto') {
          const p = (payload && typeof payload === 'object' ? payload : null) as {
            agent?: { session?: unknown }
            signal?: AbortSignal
          } | null
          const agent = p?.agent
          const signal = p?.signal
          if (agent && !signal?.aborted) {
            const meta = extractSessionMeta(agent.session)
            const sid = meta.sessionId
            const session = sid ? store.getSession(sid) : null
            if (sid && session && session.lastContextTokens > 0) {
              const nowMs = Date.now()
              const lastAuto = lastAutoCompactAt.get(sid) ?? 0
              if (nowMs - lastAuto >= 30_000) {
                const pricingCache = store.getPricingCache()
                const normalPricing = resolveModelPricing(session.provider, session.model, pricingCache.models)
                let compactionPricing = null
                if (settings.compactionModelId) {
                  const idx = settings.compactionModelId.indexOf(':')
                  const cp = idx > 0 ? settings.compactionModelId.slice(0, idx) : 'openrouter'
                  const cm = idx > 0 ? settings.compactionModelId.slice(idx + 1) : settings.compactionModelId
                  compactionPricing = resolveModelPricing(cp, cm, pricingCache.models)
                }
                const optimum = computeOptimum({
                  normalPricing,
                  compactionPricing,
                  ema: store.getEma(),
                  settings,
                })
                if (session.lastContextTokens >= optimum.activeThresholdTokens) {
                  const compactionSvc = safeGet<{
                    compactIfNeeded?: (
                      a: unknown,
                      trigger: 'pressure' | 'context-overflow',
                      sig?: AbortSignal,
                    ) => Promise<unknown>
                  }>(ctx, 'compaction')
                  if (compactionSvc && typeof compactionSvc.compactIfNeeded === 'function') {
                    lastAutoCompactAt.set(sid, nowMs)
                    await compactionSvc.compactIfNeeded(agent, 'context-overflow', signal)
                  }
                }
              }
            }
          }
        }
      } catch (err) {
        tracker.record('agent/pre-step', err)
      }
      return next()
    },
    { global: true },
  )
  ctx.effect(() => disposePreStep, `${PLUGIN_NAME}: agent/pre-step`)

  // 2. Global `session/event` passive telemetry, Runaway Guard observation & online EMA calibration
  const lastKnownRoutes = new Map<string, { provider: string; model: string }>()
  const disposeSessionEvent = ctx.on(
    'session/event',
    (arg1: unknown, arg2?: unknown) => {
      try {
        const settings = store.getSettings()
        if (settings.uiMode === 'off') return

        // Observe non-usage lifecycle events for the Runaway Circuit Breaker
        const hasTwoArgs = arg2 !== undefined && arg2 !== null && typeof arg2 === 'object'
        const sessionMeta = hasTwoArgs
          ? extractSessionMeta(arg1)
          : { sessionId: null, cwd: null, provider: null, model: null }
        const rawEv = (hasTwoArgs ? arg2 : arg1) as Record<string, unknown> | null
        if (rawEv && typeof rawEv === 'object') {
          const evType = typeof rawEv.type === 'string' ? rawEv.type : ''
          const data = (rawEv.data && typeof rawEv.data === 'object' ? rawEv.data : null) as Record<
            string,
            unknown
          > | null
          const msg = (data ?? rawEv) as Record<string, unknown>
          const sid =
            sessionMeta.sessionId ||
            (typeof rawEv.sessionId === 'string' && rawEv.sessionId) ||
            (typeof msg.sessionId === 'string' && msg.sessionId) ||
            'default'

          if (evType === 'user/message') {
            guardStates.set(sid, onGuardUserMessage(getGuardState(sid)))
          } else if (evType === 'image/offload') {
            const existing = store.getSession(sid)
            const route = lastKnownRoutes.get(sid)
            const provider = existing?.provider ?? route?.provider ?? 'openrouter'
            guardStates.set(
              sid,
              onGuardImageOffload(getGuardState(sid), {
                contextTokens: existing?.lastContextTokens ?? 0,
                isLocal: isLocalProvider(provider),
                settings,
                nowMs: Date.now(),
              }),
            )
          } else if (evType === 'tool/call') {
            const toolName =
              (typeof msg.name === 'string' && msg.name) ||
              (typeof rawEv.name === 'string' && rawEv.name) ||
              (typeof rawEv.tool === 'string' && rawEv.tool) ||
              ''
            if (toolName === 'read_image') {
              let filePath: string | null = null
              const rawArgs = msg.arguments ?? rawEv.arguments
              if (typeof rawArgs === 'string') {
                try {
                  const parsedArgs = JSON.parse(rawArgs) as Record<string, unknown>
                  if (typeof parsedArgs.file_path === 'string') filePath = parsedArgs.file_path
                } catch {
                  /* ignore malformed partial args */
                }
              } else if (rawArgs && typeof rawArgs === 'object') {
                const fp = (rawArgs as Record<string, unknown>).file_path
                if (typeof fp === 'string') filePath = fp
              }
              const existing = store.getSession(sid)
              const route = lastKnownRoutes.get(sid)
              const provider = existing?.provider ?? route?.provider ?? 'openrouter'
              guardStates.set(
                sid,
                onGuardToolCall(getGuardState(sid), {
                  toolName,
                  filePath,
                  contextTokens: existing?.lastContextTokens ?? 0,
                  isLocal: isLocalProvider(provider),
                  settings,
                  nowMs: Date.now(),
                }),
              )
            }
          }
        }

        const parsed = extractUsageFromEvent(arg1, arg2, lastKnownRoutes)
        if (!parsed) return

        if (parsed.provider && parsed.model && !modelInfoCache.has(`${parsed.provider}:${parsed.model}`)) {
          void resolveModelCapabilities(parsed.provider, parsed.model)
        }

        const nowMs = Date.now()
        const pricing = resolveModelPricing(parsed.provider, parsed.model, store.getPricingCache().models)
        const cost = calculateUsageCost(
          {
            uncachedInputTokens: parsed.uncachedInputTokens,
            cachedInputTokens: parsed.cachedInputTokens,
            outputTokens: parsed.outputTokens,
          },
          pricing,
        )

        const prev = store.getSession(parsed.sessionId)
        const totalCtx = parsed.uncachedInputTokens + parsed.cachedInputTokens
        const prevModelKey = prev ? `${prev.provider}:${prev.model}` : null
        const nextModelKey = `${parsed.provider}:${parsed.model}`
        const modelSwitched = prevModelKey !== null && prevModelKey !== nextModelKey
        const idleSec = prev?.lastRequestAt != null ? Math.max(0, (nowMs - prev.lastRequestAt) / 1000) : 0
        const wasColdPause = prev?.lastRequestAt != null && idleSec >= settings.warmRedSec
        const cacheHitRatio = totalCtx > 0 ? parsed.cachedInputTokens / totalCtx : undefined

        const nextSession: SessionTelemetry = {
          sessionId: parsed.sessionId,
          cwd: parsed.cwd ?? prev?.cwd ?? null,
          provider: parsed.provider,
          model: parsed.model,
          lastRequestAt: nowMs,
          lastContextTokens: totalCtx,
          uncachedInputTokens: (prev?.uncachedInputTokens ?? 0) + parsed.uncachedInputTokens,
          cachedInputTokens: (prev?.cachedInputTokens ?? 0) + parsed.cachedInputTokens,
          outputTokens: (prev?.outputTokens ?? 0) + parsed.outputTokens,
          uncachedCostUsd: round6((prev?.uncachedCostUsd ?? 0) + cost.uncachedCostUsd),
          cachedCostUsd: round6((prev?.cachedCostUsd ?? 0) + cost.cachedCostUsd),
          outputCostUsd: round6((prev?.outputCostUsd ?? 0) + cost.outputCostUsd),
          totalCostUsd: round6((prev?.totalCostUsd ?? 0) + cost.totalCostUsd),
          stepCount: (prev?.stepCount ?? 0) + 1,
          compactionCount: (prev?.compactionCount ?? 0) + (parsed.isCompaction ? 1 : 0),
          modelSwitched,
        }

        store.upsertSession(nextSession)
        store.recordSpend(cost.totalCostUsd, nowMs)

        // Update Runaway Circuit Breaker spend & cache-collapse state
        guardStates.set(
          parsed.sessionId,
          onGuardUsageStep(getGuardState(parsed.sessionId), {
            stepCostUsd: cost.totalCostUsd,
            sessionTotalCostUsd: nextSession.totalCostUsd,
            uncachedInputTokens: parsed.uncachedInputTokens,
            cachedInputTokens: parsed.cachedInputTokens,
            isCompaction: parsed.isCompaction,
            wasColdPause,
            modelSwitched,
            settings,
            nowMs,
          }),
        )

        if (!parsed.isCompaction) {
          const deltaTokens =
            prev && totalCtx > prev.lastContextTokens
              ? totalCtx - prev.lastContextTokens
              : parsed.outputTokens + 2_000
          const nextEma = updateEmaStats(store.getEma(), {
            deltaTokens,
            outputTokens: parsed.outputTokens,
            wasColdPause,
            observedIdleSec: prev?.lastRequestAt != null ? idleSec : undefined,
            cacheHitRatio,
            nowIso: new Date(nowMs).toISOString(),
          })
          store.setEma(nextEma)
        } else if (parsed.outputTokens > 0) {
          const startedAt =
            compactionStartedAt.get(parsed.sessionId) ?? compactionStartedAt.get('__latest__') ?? null
          compactionStartedAt.delete(parsed.sessionId)
          compactionStartedAt.delete('__latest__')
          const durationSec = startedAt != null ? Math.max(0.1, (nowMs - startedAt) / 1000) : null
          const nextEma = updateCompactionOutputEma(
            store.getEma(),
            parsed.outputTokens,
            new Date(nowMs).toISOString(),
            durationSec,
          )
          store.setEma(nextEma)
        }
      } catch (err) {
        tracker.record('session/event', err)
      }
    },
    { global: true },
  )
  ctx.effect(() => disposeSessionEvent, `${PLUGIN_NAME}: session/event`)

  // 3. Optional `webServer` routes
  withOptionalService<WebServerService>(ctx, 'webServer', (innerCtx, webServer) => {
    registerCachePilotRoutes(innerCtx, webServer, {
      store,
      tracker,
      buildState,
      onGuardOverride: (sessionId, extraUsd) => {
        const sid = sessionId?.trim() || store.getActiveSession(null)?.sessionId || 'default'
        guardStates.set(sid, applyGuardOverride(getGuardState(sid), extraUsd))
      },
      onCompactionOverride: (mode) => {
        nextCompactionOverride = mode
      },
    })
  })

  // 4. Passive background OpenRouter /models pricing sync (fail-open, 6h cache)
  if (process.env.DSH_CACHE_PILOT_NO_AUTO_SYNC !== '1') {
    const timer = setTimeout(() => {
      if (store.getSettings().uiMode === 'off') return
      void syncOpenRouterPricing({ store, force: false, tracker })
    }, 150)
    timer.unref?.()
    ctx.effect(() => () => clearTimeout(timer), `${PLUGIN_NAME}: passive pricing sync`)
  }
}

function round6(n: number): number {
  return Math.round(n * 1_000_000) / 1_000_000
}
