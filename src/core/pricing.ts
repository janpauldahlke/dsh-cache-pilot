import type {
  ModelPricing,
  PricingTier,
  UsageCostBreakdown,
  UsageTokens,
} from '../shared/types.ts'
import { OFFLINE_FALLBACK_PRICING } from './catalog.ts'

const LOCAL_PROVIDER_RE = /^(llama|local|ollama|lmstudio|vllm|exl3|tabby|strata)/i
const LOCAL_URL_RE = /^https?:\/\/(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(?::\d+)?(?:\/|$)/i

export const CONSERVATIVE_DEFAULT_PRICING: Omit<ModelPricing, 'id' | 'source' | 'updatedAt'> = Object.freeze({
  inputPerM: 3.0,
  outputPerM: 15.0,
  cacheReadPerM: 0.15,
  cacheWritePerM: 3.0,
  contextWindow: 200_000,
  tier: 'standard',
})

export function isLocalProvider(provider: string, baseUrl?: string | null): boolean {
  if (LOCAL_PROVIDER_RE.test(provider.trim())) return true
  if (typeof baseUrl === 'string' && LOCAL_URL_RE.test(baseUrl.trim())) return true
  return false
}

export function detectPricingTier(provider: string, model: string, baseUrl?: string | null): PricingTier {
  if (isLocalProvider(provider, baseUrl)) return 'local'
  if (model.toLowerCase().includes(':floor')) return 'flex'
  return 'standard'
}

function parsePerTokenToPerM(raw: unknown): number | null {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw >= 0) {
    return raw * 1_000_000
  }
  if (typeof raw === 'string' && raw.trim() !== '') {
    const n = Number(raw)
    if (Number.isFinite(n) && n >= 0) return n * 1_000_000
  }
  return null
}

/**
 * Parses OpenRouter `GET /api/v1/models` JSON into a normalized pricing map keyed by model id.
 */
export function parseOpenRouterModelsPayload(
  payload: unknown,
  nowIso: string,
): Record<string, ModelPricing> {
  const out: Record<string, ModelPricing> = {}
  if (!payload || typeof payload !== 'object') return out
  const data = (payload as { data?: unknown }).data
  if (!Array.isArray(data)) return out

  for (const item of data) {
    if (!item || typeof item !== 'object') continue
    const rec = item as Record<string, unknown>
    const id = typeof rec.id === 'string' ? rec.id.trim() : ''
    if (!id) continue
    const pricing = rec.pricing && typeof rec.pricing === 'object' ? (rec.pricing as Record<string, unknown>) : null
    if (!pricing) continue

    const inputPerM = parsePerTokenToPerM(pricing.prompt)
    const outputPerM = parsePerTokenToPerM(pricing.completion)
    if (inputPerM === null || outputPerM === null) continue

    const cacheReadRaw = parsePerTokenToPerM(pricing.input_cache_read)
    const cacheWriteRaw = parsePerTokenToPerM(pricing.input_cache_write)
    const cacheReadPerM = cacheReadRaw !== null ? cacheReadRaw : round6(inputPerM * 0.1)
    const cacheWritePerM = cacheWriteRaw !== null ? cacheWriteRaw : inputPerM

    const ctxRaw = typeof rec.context_length === 'number' && Number.isFinite(rec.context_length) && rec.context_length > 0
      ? Math.round(rec.context_length)
      : 200_000

    out[id] = {
      id,
      inputPerM: round6(inputPerM),
      outputPerM: round6(outputPerM),
      cacheReadPerM: round6(cacheReadPerM),
      cacheWritePerM: round6(cacheWritePerM),
      contextWindow: ctxRaw,
      tier: id.toLowerCase().includes(':floor') ? 'flex' : 'standard',
      source: 'live',
      updatedAt: nowIso,
    }
  }
  return out
}

export function resolveModelPricing(
  provider: string,
  model: string,
  liveMap?: Readonly<Record<string, ModelPricing>> | null,
  baseUrl?: string | null,
): ModelPricing {
  const cleanModel = model.trim()
  if (isLocalProvider(provider, baseUrl)) {
    return {
      id: cleanModel || provider,
      inputPerM: 0,
      outputPerM: 0,
      cacheReadPerM: 0,
      cacheWritePerM: 0,
      contextWindow: 65_536,
      tier: 'local',
      source: 'local',
      updatedAt: null,
    }
  }

  // 1. Exact live match
  if (liveMap && cleanModel in liveMap) {
    return liveMap[cleanModel]
  }

  // 2. Exact bundled offline fallback (preserves tested :floor Flex rates)
  if (cleanModel in OFFLINE_FALLBACK_PRICING) {
    const fb = OFFLINE_FALLBACK_PRICING[cleanModel]
    return { id: cleanModel, ...fb, source: 'fallback', updatedAt: null }
  }

  // 3. `:floor` suffix derivation from live base model (50% Flex discount)
  if (cleanModel.toLowerCase().endsWith(':floor')) {
    const baseId = cleanModel.slice(0, -':floor'.length)
    const baseLive = liveMap?.[baseId]
    if (baseLive) {
      return {
        ...baseLive,
        id: cleanModel,
        inputPerM: round6(baseLive.inputPerM * 0.5),
        outputPerM: round6(baseLive.outputPerM * 0.5),
        cacheReadPerM: round6(baseLive.cacheReadPerM * 0.5),
        cacheWritePerM: round6(baseLive.cacheWritePerM * 0.5),
        tier: 'flex',
      }
    }
    const baseFb = OFFLINE_FALLBACK_PRICING[baseId]
    if (baseFb) {
      return {
        id: cleanModel,
        inputPerM: round6(baseFb.inputPerM * 0.5),
        outputPerM: round6(baseFb.outputPerM * 0.5),
        cacheReadPerM: round6(baseFb.cacheReadPerM * 0.5),
        cacheWritePerM: round6(baseFb.cacheWritePerM * 0.5),
        contextWindow: baseFb.contextWindow,
        tier: 'flex',
        source: 'fallback',
        updatedAt: null,
      }
    }
  }

  // 4. Conservative fallback
  return {
    id: cleanModel || 'unknown',
    ...CONSERVATIVE_DEFAULT_PRICING,
    tier: detectPricingTier(provider, cleanModel, baseUrl),
    source: 'fallback',
    updatedAt: null,
  }
}

export function calculateUsageCost(usage: UsageTokens, pricing: ModelPricing): UsageCostBreakdown {
  const uncached = Math.max(0, usage.uncachedInputTokens)
  const cached = Math.max(0, usage.cachedInputTokens)
  const output = Math.max(0, usage.outputTokens)

  const uncachedCostUsd = round6((uncached / 1_000_000) * pricing.inputPerM)
  const cachedCostUsd = round6((cached / 1_000_000) * pricing.cacheReadPerM)
  const outputCostUsd = round6((output / 1_000_000) * pricing.outputPerM)
  const totalCostUsd = round6(uncachedCostUsd + cachedCostUsd + outputCostUsd)

  return {
    uncachedCostUsd,
    cachedCostUsd,
    outputCostUsd,
    totalCostUsd,
  }
}

function round6(n: number): number {
  return Math.round(n * 1_000_000) / 1_000_000
}
