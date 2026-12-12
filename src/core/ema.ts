import type { EmaStats } from '../shared/types.ts'

export const DEFAULT_EMA_PRIORS: EmaStats = Object.freeze({
  sampleCount: 0,
  deltaTokensPerStep: 4_000,
  pauseProbability: 0.04,
  outputTokensPerStep: 1_200,
  compactionOutputTokens: 3_500,
  compactionDurationSec: null,
  compactionTokPerSec: null,
  ttlSec: 300,
  lastUpdatedAt: null,
})

export interface StepObservation {
  readonly deltaTokens: number
  readonly outputTokens: number
  readonly wasColdPause: boolean
  readonly observedIdleSec?: number
  readonly cacheHitRatio?: number
  readonly nowIso?: string
}

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n))
}

/**
 * Continuous online EMA update on each `session/event` assistant step.
 * Uses a faster learning rate (`0.25`) for the first 10 steps, then stabilizes at `0.12`.
 * Outliers are clamped so a single huge file read does not destabilize the EOQ needle.
 */
export function updateEmaStats(prev: EmaStats, obs: StepObservation): EmaStats {
  const alpha = prev.sampleCount < 10 ? 0.25 : 0.12
  const delta = clamp(Number.isFinite(obs.deltaTokens) ? obs.deltaTokens : prev.deltaTokensPerStep, 250, 60_000)
  const output = clamp(Number.isFinite(obs.outputTokens) ? obs.outputTokens : prev.outputTokensPerStep, 50, 16_000)
  const pauseSample = obs.wasColdPause ? 1 : 0

  let ttlSec = prev.ttlSec
  if (
    typeof obs.observedIdleSec === 'number' &&
    Number.isFinite(obs.observedIdleSec) &&
    obs.observedIdleSec >= 60 &&
    typeof obs.cacheHitRatio === 'number' &&
    Number.isFinite(obs.cacheHitRatio)
  ) {
    // If cache stayed hot (>70% hit) past current TTL estimate, gently raise TTL.
    // If cache dropped (<30% hit) below current TTL estimate, gently lower TTL.
    if (obs.cacheHitRatio >= 0.7 && obs.observedIdleSec > ttlSec) {
      ttlSec = clamp(ttlSec + alpha * (obs.observedIdleSec - ttlSec), 120, 900)
    } else if (obs.cacheHitRatio <= 0.3 && obs.observedIdleSec < ttlSec) {
      ttlSec = clamp(ttlSec + alpha * (obs.observedIdleSec - ttlSec), 120, 900)
    }
  }

  return {
    sampleCount: prev.sampleCount + 1,
    deltaTokensPerStep: Math.round(prev.deltaTokensPerStep * (1 - alpha) + delta * alpha),
    pauseProbability: Math.round((prev.pauseProbability * (1 - alpha) + pauseSample * alpha) * 10_000) / 10_000,
    outputTokensPerStep: Math.round(prev.outputTokensPerStep * (1 - alpha) + output * alpha),
    compactionOutputTokens: prev.compactionOutputTokens,
    compactionDurationSec: prev.compactionDurationSec,
    compactionTokPerSec: prev.compactionTokPerSec,
    ttlSec: Math.round(ttlSec),
    lastUpdatedAt: obs.nowIso ?? new Date().toISOString(),
  }
}

/**
 * Updates observed compaction summary output length and wall-clock speed via EMA
 * whenever a compaction call completes (works identically for OpenRouter & local GPUs).
 */
export function updateCompactionOutputEma(
  prev: EmaStats,
  compactionOutputTokens: number,
  nowIso?: string,
  durationSec?: number | null,
): EmaStats {
  if (!Number.isFinite(compactionOutputTokens) || compactionOutputTokens <= 0) return prev
  const alpha = 0.25
  const clampedOut = clamp(compactionOutputTokens, 800, 24_000)

  let nextDuration = prev.compactionDurationSec
  let nextTps = prev.compactionTokPerSec
  if (typeof durationSec === 'number' && Number.isFinite(durationSec) && durationSec >= 0.1) {
    const clampedDur = clamp(durationSec, 0.5, 300)
    const sampleTps = clamp(compactionOutputTokens / clampedDur, 1, 2_000)
    nextDuration =
      prev.compactionDurationSec == null
        ? Math.round(clampedDur * 10) / 10
        : Math.round((prev.compactionDurationSec * (1 - alpha) + clampedDur * alpha) * 10) / 10
    nextTps =
      prev.compactionTokPerSec == null
        ? Math.round(sampleTps * 10) / 10
        : Math.round((prev.compactionTokPerSec * (1 - alpha) + sampleTps * alpha) * 10) / 10
  }

  return {
    ...prev,
    compactionOutputTokens: Math.round(prev.compactionOutputTokens * (1 - alpha) + clampedOut * alpha),
    compactionDurationSec: nextDuration,
    compactionTokPerSec: nextTps,
    lastUpdatedAt: nowIso ?? new Date().toISOString(),
  }
}

export function resolveEmaStats(raw?: Partial<EmaStats> | null): EmaStats {
  if (!raw || typeof raw !== 'object') return DEFAULT_EMA_PRIORS
  const sampleCount =
    typeof raw.sampleCount === 'number' && Number.isFinite(raw.sampleCount) && raw.sampleCount >= 0
      ? Math.round(raw.sampleCount)
      : 0
  return {
    sampleCount,
    deltaTokensPerStep:
      typeof raw.deltaTokensPerStep === 'number' && Number.isFinite(raw.deltaTokensPerStep) && raw.deltaTokensPerStep > 0
        ? clamp(Math.round(raw.deltaTokensPerStep), 250, 60_000)
        : DEFAULT_EMA_PRIORS.deltaTokensPerStep,
    pauseProbability:
      typeof raw.pauseProbability === 'number' && Number.isFinite(raw.pauseProbability)
        ? clamp(raw.pauseProbability, 0.002, 0.5)
        : DEFAULT_EMA_PRIORS.pauseProbability,
    outputTokensPerStep:
      typeof raw.outputTokensPerStep === 'number' && Number.isFinite(raw.outputTokensPerStep) && raw.outputTokensPerStep > 0
        ? clamp(Math.round(raw.outputTokensPerStep), 50, 16_000)
        : DEFAULT_EMA_PRIORS.outputTokensPerStep,
    compactionOutputTokens:
      typeof raw.compactionOutputTokens === 'number' && Number.isFinite(raw.compactionOutputTokens) && raw.compactionOutputTokens > 0
        ? clamp(Math.round(raw.compactionOutputTokens), 800, 24_000)
        : DEFAULT_EMA_PRIORS.compactionOutputTokens,
    compactionDurationSec:
      typeof raw.compactionDurationSec === 'number' && Number.isFinite(raw.compactionDurationSec) && raw.compactionDurationSec > 0
        ? Math.round(clamp(raw.compactionDurationSec, 0.5, 300) * 10) / 10
        : null,
    compactionTokPerSec:
      typeof raw.compactionTokPerSec === 'number' && Number.isFinite(raw.compactionTokPerSec) && raw.compactionTokPerSec > 0
        ? Math.round(clamp(raw.compactionTokPerSec, 1, 2_000) * 10) / 10
        : null,
    ttlSec:
      typeof raw.ttlSec === 'number' && Number.isFinite(raw.ttlSec) && raw.ttlSec > 0
        ? clamp(Math.round(raw.ttlSec), 120, 900)
        : DEFAULT_EMA_PRIORS.ttlSec,
    lastUpdatedAt: typeof raw.lastUpdatedAt === 'string' ? raw.lastUpdatedAt : null,
  }
}
