import { parseOpenRouterModelsPayload } from '../core/index.ts'
import type { PricingSource } from '../shared/types.ts'
import type { ObserverErrorTracker } from './host-kit.ts'
import type { CachePilotStore } from './store.ts'

export const OPENROUTER_MODELS_URL = 'https://openrouter.ai/api/v1/models'
export const PRICING_CACHE_TTL_MS = 6 * 3600 * 1000

export interface SyncPricingResult {
  readonly ok: boolean
  readonly refreshed: boolean
  readonly pricingSource: PricingSource
  readonly pricingUpdatedAt: string | null
  readonly modelCount: number
}

export type FetchLike = (
  url: string,
  init?: { headers?: Record<string, string>; signal?: AbortSignal },
) => Promise<{ ok: boolean; status: number; json(): Promise<unknown> }>

export async function syncOpenRouterPricing(opts: {
  store: CachePilotStore
  force?: boolean
  nowMs?: number
  fetchImpl?: FetchLike
  tracker?: ObserverErrorTracker
}): Promise<SyncPricingResult> {
  const nowMs = opts.nowMs ?? Date.now()
  const cache = opts.store.getPricingCache()
  const existingCount = Object.keys(cache.models).length

  if (!opts.force && cache.updatedAt && existingCount > 0) {
    const ageMs = nowMs - Date.parse(cache.updatedAt)
    if (Number.isFinite(ageMs) && ageMs >= 0 && ageMs < PRICING_CACHE_TTL_MS) {
      return {
        ok: true,
        refreshed: false,
        pricingSource: 'live',
        pricingUpdatedAt: cache.updatedAt,
        modelCount: existingCount,
      }
    }
  }

  const fetchFn = opts.fetchImpl ?? (globalThis.fetch as unknown as FetchLike | undefined)
  if (typeof fetchFn !== 'function') {
    return {
      ok: false,
      refreshed: false,
      pricingSource: existingCount > 0 ? 'live' : 'fallback',
      pricingUpdatedAt: cache.updatedAt,
      modelCount: existingCount,
    }
  }

  try {
    const res = await fetchFn(OPENROUTER_MODELS_URL, {
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(5_000),
    })
    if (!res.ok) {
      throw new Error(`OpenRouter /models HTTP ${res.status}`)
    }
    const payload = await res.json()
    const nowIso = new Date(nowMs).toISOString()
    const models = parseOpenRouterModelsPayload(payload, nowIso)
    const count = Object.keys(models).length
    if (count > 0) {
      opts.store.savePricingCache({ updatedAt: nowIso, models })
      return {
        ok: true,
        refreshed: true,
        pricingSource: 'live',
        pricingUpdatedAt: nowIso,
        modelCount: count,
      }
    }
    return {
      ok: false,
      refreshed: false,
      pricingSource: existingCount > 0 ? 'live' : 'fallback',
      pricingUpdatedAt: cache.updatedAt,
      modelCount: existingCount,
    }
  } catch (err) {
    opts.tracker?.record('sync.openrouter_models', err)
    return {
      ok: false,
      refreshed: false,
      pricingSource: existingCount > 0 ? 'live' : 'fallback',
      pricingUpdatedAt: cache.updatedAt,
      modelCount: existingCount,
    }
  }
}
