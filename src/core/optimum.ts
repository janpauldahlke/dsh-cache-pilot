import type {
  CachePilotSettings,
  EmaStats,
  ModelPricing,
  OptimumResult,
} from '../shared/types.ts'

export interface ComputeOptimumInput {
  readonly normalPricing: ModelPricing
  readonly compactionPricing?: ModelPricing | null
  readonly ema: EmaStats
  readonly settings: Pick<CachePilotSettings, 'controlMode' | 'manualThresholdTokens' | 'coherenceBias'>
  readonly retainedFloorTokens?: number
}

const DEFAULT_COMPACTION_OUTPUT_TOKENS = 3_500

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n))
}

function round4(n: number): number {
  return Math.round(n * 10_000) / 10_000
}

function round2(n: number): number {
  return Math.round(n * 100) / 100
}

/**
 * Estimates the USD cost of a single compaction call at a representative context size.
 * Warm self-summarize reads mostly cached tokens; cold cheap compaction reads uncached tokens.
 * Output tokens come from observed EMA (`ema.compactionOutputTokens`) or scale gently with context.
 */
export function estimateCompactionCallCost(
  contextTokens: number,
  normalPricing: ModelPricing,
  compactionPricing?: ModelPricing | null,
  isWarmSelfSummarize = true,
  compactionOutputTokens?: number,
): number {
  const target = isWarmSelfSummarize ? normalPricing : (compactionPricing ?? normalPricing)
  if (target.tier === 'local') return 0
  const inputRatePerM = isWarmSelfSummarize ? target.cacheReadPerM : target.inputPerM
  const inputUsd = (Math.max(0, contextTokens) / 1_000_000) * inputRatePerM
  const estOutputTokens =
    typeof compactionOutputTokens === 'number' && Number.isFinite(compactionOutputTokens) && compactionOutputTokens > 0
      ? compactionOutputTokens
      : Math.max(DEFAULT_COMPACTION_OUTPUT_TOKENS, Math.round(Math.max(0, contextTokens) * 0.02))
  const outputUsd = (estOutputTokens / 1_000_000) * target.outputPerM
  return round4(inputUsd + outputUsd)
}

/**
 * Closed-form EOQ Optimum Radial with Coherence Bias:
 *   C* = R + sqrt( (Delta * Cost_compact) / (0.5 * (P_cache_read + p_pause * P_in)) )
 */
export function computeOptimum(input: ComputeOptimumInput): OptimumResult {
  const { normalPricing, compactionPricing, ema, settings } = input
  const ctxWindow = Math.max(32_000, normalPricing.contextWindow || 200_000)
  const retainedFloorTokens = clamp(
    Math.round(input.retainedFloorTokens ?? 24_000),
    8_000,
    Math.round(ctxWindow * 0.25),
  )

  const maxThreshold = Math.min(Math.round(ctxWindow * 0.85), 750_000)
  const minThreshold = Math.min(maxThreshold, Math.max(48_000, retainedFloorTokens * 2))

  // Local ($0) model: maximize coherence within practical window without cost pressure
  if (normalPricing.tier === 'local') {
    const bias = clamp(settings.coherenceBias, 0, 1)
    const optimumTokens = Math.round(
      clamp(minThreshold + (maxThreshold - minThreshold) * (0.5 + bias * 0.4), minThreshold, maxThreshold),
    )
    const activeThresholdTokens =
      settings.controlMode === 'auto'
        ? optimumTokens
        : clamp(Math.round(settings.manualThresholdTokens), minThreshold, maxThreshold)
    const compactionsPer100Steps = round2((100 * ema.deltaTokensPerStep) / Math.max(1, activeThresholdTokens - retainedFloorTokens))

    return {
      rawEoqTokens: optimumTokens,
      optimumTokens,
      activeThresholdTokens,
      retainedFloorTokens,
      compactionCostUsd: 0,
      costPer100StepsUsd: 0,
      costPerColdPauseUsd: 0,
      compactionsPer100Steps,
      confidenceLabel: ema.sampleCount > 0 ? `Live Calibrated (${ema.sampleCount} steps)` : 'Default Prior',
      rationale: `Local $0 KV-cache — optimum sits at ${Math.round(optimumTokens / 1000)}k tokens for coherence.`,
    }
  }

  const pIn = normalPricing.inputPerM / 1_000_000
  const pCacheRead = normalPricing.cacheReadPerM / 1_000_000
  const pPause = clamp(ema.pauseProbability, 0.002, 0.5)
  const delta = Math.max(250, ema.deltaTokensPerStep)

  // Representative compaction cost (evaluated at 160k nominal midpoint; $0.03 implicit floor
  // reflects non-zero latency & coherence cost even when compacting on a $0 local GPU)
  const nominalCtx = clamp(160_000, minThreshold, maxThreshold)
  const warmCost = estimateCompactionCallCost(
    nominalCtx,
    normalPricing,
    compactionPricing,
    true,
    ema.compactionOutputTokens,
  )
  const coldCost = estimateCompactionCallCost(
    nominalCtx,
    normalPricing,
    compactionPricing,
    false,
    ema.compactionOutputTokens,
  )
  const blendedCompactCost = Math.max(0.03, warmCost * (1 - pPause) + coldCost * pPause)

  const denom = 0.5 * (pCacheRead + pPause * pIn)
  const rawDelta = denom > 0 ? Math.sqrt((delta * blendedCompactCost) / denom) : 140_000
  const rawEoqTokens = Math.round(retainedFloorTokens + rawDelta)

  // Coherence Bias slider: 0 (Economy) -> 0.65x, 0.5 (Balanced) -> 1.00x, 1.0 (Deep Coherence) -> 1.55x
  const bias = clamp(settings.coherenceBias, 0, 1)
  const biasMultiplier = bias <= 0.5 ? 0.65 + (bias / 0.5) * 0.35 : 1.0 + ((bias - 0.5) / 0.5) * 0.55
  const biasedTokens = Math.round(retainedFloorTokens + rawDelta * biasMultiplier)
  const optimumTokens = Math.round(clamp(biasedTokens, minThreshold, maxThreshold) / 1000) * 1000

  const activeThresholdTokens =
    settings.controlMode === 'auto'
      ? optimumTokens
      : clamp(Math.round(settings.manualThresholdTokens), minThreshold, maxThreshold)

  const avgCtx = (retainedFloorTokens + activeThresholdTokens) / 2
  const compactionsPer100Steps = round2((100 * delta) / Math.max(1, activeThresholdTokens - retainedFloorTokens))
  const costPerColdPauseUsd = round4((avgCtx / 1_000_000) * normalPricing.inputPerM)
  const stepInputUsd = (avgCtx / 1_000_000) * (normalPricing.cacheReadPerM + pPause * normalPricing.inputPerM)
  const stepOutputUsd = (ema.outputTokensPerStep / 1_000_000) * normalPricing.outputPerM
  const costPer100StepsUsd = round4(100 * (stepInputUsd + stepOutputUsd) + compactionsPer100Steps * blendedCompactCost)

  const confidenceLabel =
    ema.sampleCount > 0 ? `Live Calibrated (${ema.sampleCount} steps)` : 'Default Prior'

  const biasName = bias < 0.33 ? 'Economy' : bias > 0.67 ? 'Deep Coherence' : 'Balanced'
  const rationale =
    `${biasName} bias on ${normalPricing.id} ($${normalPricing.inputPerM}/M in, $${normalPricing.cacheReadPerM}/M cache): ` +
    `EOQ targets ${Math.round(optimumTokens / 1000)}k (~${compactionsPer100Steps} compactions / 100 steps, ` +
    `$${costPerColdPauseUsd.toFixed(2)} avg cold pause).`

  return {
    rawEoqTokens,
    optimumTokens,
    activeThresholdTokens,
    retainedFloorTokens,
    compactionCostUsd: round4(blendedCompactCost),
    costPer100StepsUsd,
    costPerColdPauseUsd,
    compactionsPer100Steps,
    confidenceLabel,
    rationale,
  }
}
