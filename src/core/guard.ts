import type {
  CachePilotSettings,
  GuardTriggerKind,
  GuardTripInfo,
  SessionGuardSnapshot,
} from '../shared/types.ts'

export const DEFAULT_GUARD_OVERRIDE_USD = 5
export const PAID_OFFLOAD_CONTEXT_MIN_TOKENS = 80_000
export const CACHE_COLLAPSE_CONTEXT_MIN_TOKENS = 100_000
export const CACHE_COLLAPSE_WARM_BASELINE_RATIO = 0.7
export const CACHE_COLLAPSE_DROP_RATIO = 0.25
export const CACHE_COLLAPSE_CONSECUTIVE_STEPS = 2
export const DUPLICATE_READ_IMAGE_TRIP_COUNT = 2
export const BULK_READ_IMAGE_TRIP_COUNT = 8

export interface SessionGuardState {
  readonly turnSpendUsd: number
  readonly sessionSpendUsd: number
  readonly overrideGrantUsd: number
  readonly offloadCount: number
  readonly totalReadImageCalls: number
  readonly readImageCounts: Readonly<Record<string, number>>
  readonly hadWarmBaseline: boolean
  readonly consecutiveCollapseSteps: number
  readonly lastCacheHitRatio: number | null
  readonly tripped: GuardTripInfo | null
}

/**
 * Non-retryable error thrown from `llm/stream` when the Runaway Circuit Breaker trips.
 * Uses `code = 'ABORTED'` and `name = 'AbortError'` so `dsh`'s retry policy halts
 * immediately on the first hit with 0 automatic retries.
 */
export class RunawayGuardError extends Error {
  readonly code = 'ABORTED' as const
  readonly retryable = false as const
  readonly trip: GuardTripInfo

  constructor(trip: GuardTripInfo) {
    super(
      `[dsh-cache-pilot guard: ${trip.kind}] ${trip.message} ` +
        `Run /compact or use "Resume (+$${DEFAULT_GUARD_OVERRIDE_USD})" in Cache Pilot to continue this turn.`,
    )
    this.name = 'AbortError'
    this.trip = trip
  }
}

export type GuardSettingsSlice = Pick<
  CachePilotSettings,
  'guardEnabled' | 'maxTurnSpendUsd' | 'maxSessionSpendUsd'
>

export function createInitialGuardState(): SessionGuardState {
  return {
    turnSpendUsd: 0,
    sessionSpendUsd: 0,
    overrideGrantUsd: 0,
    offloadCount: 0,
    totalReadImageCalls: 0,
    readImageCounts: {},
    hadWarmBaseline: false,
    consecutiveCollapseSteps: 0,
    lastCacheHitRatio: null,
    tripped: null,
  }
}

function round4(n: number): number {
  return Math.round(n * 10_000) / 10_000
}

function makeTrip(
  state: SessionGuardState,
  kind: GuardTriggerKind,
  message: string,
  nowMs: number,
): GuardTripInfo {
  return {
    kind,
    message,
    trippedAt: nowMs,
    turnSpendUsd: round4(state.turnSpendUsd),
    sessionSpendUsd: round4(state.sessionSpendUsd),
    offloadCount: state.offloadCount,
    readImageCount: state.totalReadImageCalls,
    lastCacheHitRatio: state.lastCacheHitRatio,
  }
}

/**
 * Resets per-turn counters when a new human `user/message` starts a fresh turn.
 * Preserves cumulative `sessionSpendUsd` and `hadWarmBaseline`.
 */
export function onGuardUserMessage(state: SessionGuardState): SessionGuardState {
  const preserveSessionTrip = state.tripped?.kind === 'session_spend'
  return {
    ...state,
    turnSpendUsd: 0,
    overrideGrantUsd: preserveSessionTrip ? state.overrideGrantUsd : 0,
    offloadCount: 0,
    totalReadImageCalls: 0,
    readImageCounts: {},
    consecutiveCollapseSteps: 0,
    tripped: preserveSessionTrip ? state.tripped : null,
  }
}

export interface ImageOffloadObservation {
  readonly contextTokens: number
  readonly isLocal: boolean
  readonly settings: GuardSettingsSlice
  readonly nowMs?: number
}

/**
 * Trigger B — `image/offload` prefix-shred detector.
 * - Paid cloud route with >= 80k context: trips immediately on the 1st offload event.
 * - Any route (including local `llama-server`): trips on the 2nd offload event in one turn.
 */
export function onGuardImageOffload(
  state: SessionGuardState,
  obs: ImageOffloadObservation,
): SessionGuardState {
  const nowMs = obs.nowMs ?? Date.now()
  const nextOffloadCount = state.offloadCount + 1
  const next: SessionGuardState = {
    ...state,
    offloadCount: nextOffloadCount,
  }
  if (!obs.settings.guardEnabled || next.tripped !== null) {
    return next
  }

  if (!obs.isLocal && obs.contextTokens >= PAID_OFFLOAD_CONTEXT_MIN_TOKENS && nextOffloadCount >= 1) {
    const ctxK = Math.round(obs.contextTokens / 1000)
    return {
      ...next,
      tripped: makeTrip(
        next,
        'image_offload',
        `image/offload mutated prefix on a ~${ctxK}k-token paid session (KV cache invalidated).`,
        nowMs,
      ),
    }
  }

  if (nextOffloadCount >= 2) {
    return {
      ...next,
      tripped: makeTrip(
        next,
        'image_offload',
        `${nextOffloadCount} image/offload events in a single turn (prefix-shred / vision re-prefill loop).`,
        nowMs,
      ),
    }
  }

  return next
}

export interface ToolCallObservation {
  readonly toolName: string
  readonly filePath?: string | null
  readonly contextTokens: number
  readonly isLocal: boolean
  readonly settings: GuardSettingsSlice
  readonly nowMs?: number
}

/**
 * Trigger D — Duplicate & bulk `read_image` loop detector.
 * - Trips if the exact same `file_path` is called >= 2 times in one turn.
 * - Trips if total `read_image` calls in one turn exceed 8 on a >= 100k paid context.
 */
export function onGuardToolCall(
  state: SessionGuardState,
  obs: ToolCallObservation,
): SessionGuardState {
  if (obs.toolName !== 'read_image') return state
  const nowMs = obs.nowMs ?? Date.now()
  const totalReadImageCalls = state.totalReadImageCalls + 1
  const cleanPath = typeof obs.filePath === 'string' ? obs.filePath.trim() : ''
  const nextCounts: Record<string, number> = { ...state.readImageCounts }
  let pathCount = 0
  if (cleanPath) {
    pathCount = (nextCounts[cleanPath] ?? 0) + 1
    nextCounts[cleanPath] = pathCount
  }

  const next: SessionGuardState = {
    ...state,
    totalReadImageCalls,
    readImageCounts: nextCounts,
  }

  if (!obs.settings.guardEnabled || next.tripped !== null) {
    return next
  }

  if (cleanPath && pathCount >= DUPLICATE_READ_IMAGE_TRIP_COUNT) {
    return {
      ...next,
      tripped: makeTrip(
        next,
        'duplicate_read_image',
        `read_image called ${pathCount}x on "${cleanPath}" in one turn (vision re-read loop).`,
        nowMs,
      ),
    }
  }

  if (
    !obs.isLocal &&
    obs.contextTokens >= CACHE_COLLAPSE_CONTEXT_MIN_TOKENS &&
    totalReadImageCalls > BULK_READ_IMAGE_TRIP_COUNT
  ) {
    const ctxK = Math.round(obs.contextTokens / 1000)
    return {
      ...next,
      tripped: makeTrip(
        next,
        'duplicate_read_image',
        `${totalReadImageCalls} read_image calls in one turn on a ~${ctxK}k-token paid context.`,
        nowMs,
      ),
    }
  }

  return next
}

export interface UsageStepObservation {
  readonly stepCostUsd: number
  readonly sessionTotalCostUsd: number
  readonly uncachedInputTokens: number
  readonly cachedInputTokens: number
  readonly isCompaction: boolean
  readonly wasColdPause: boolean
  readonly modelSwitched: boolean
  readonly settings: GuardSettingsSlice
  readonly nowMs?: number
}

/**
 * Triggers A & C — Spend velocity caps + generic prefix cache-collapse detector.
 */
export function onGuardUsageStep(
  state: SessionGuardState,
  obs: UsageStepObservation,
): SessionGuardState {
  const nowMs = obs.nowMs ?? Date.now()
  const stepUsd = Number.isFinite(obs.stepCostUsd) && obs.stepCostUsd > 0 ? obs.stepCostUsd : 0
  const turnSpendUsd = round4(state.turnSpendUsd + stepUsd)
  const sessionSpendUsd = round4(
    Number.isFinite(obs.sessionTotalCostUsd) && obs.sessionTotalCostUsd >= 0
      ? obs.sessionTotalCostUsd
      : state.sessionSpendUsd + stepUsd,
  )

  const totalCtx = Math.max(0, obs.uncachedInputTokens) + Math.max(0, obs.cachedInputTokens)
  const hitRatio = totalCtx > 0 ? Math.max(0, obs.cachedInputTokens) / totalCtx : null

  const legitimateColdTransition = obs.isCompaction || obs.wasColdPause || obs.modelSwitched

  let consecutiveCollapseSteps = state.consecutiveCollapseSteps
  if (
    !legitimateColdTransition &&
    state.hadWarmBaseline &&
    totalCtx >= CACHE_COLLAPSE_CONTEXT_MIN_TOKENS &&
    obs.uncachedInputTokens >= CACHE_COLLAPSE_CONTEXT_MIN_TOKENS &&
    hitRatio !== null &&
    hitRatio < CACHE_COLLAPSE_DROP_RATIO
  ) {
    consecutiveCollapseSteps += 1
  } else {
    consecutiveCollapseSteps = 0
  }

  let hadWarmBaseline = state.hadWarmBaseline
  if (legitimateColdTransition) {
    hadWarmBaseline = false
  } else if (
    totalCtx >= CACHE_COLLAPSE_CONTEXT_MIN_TOKENS &&
    hitRatio !== null &&
    hitRatio >= CACHE_COLLAPSE_WARM_BASELINE_RATIO
  ) {
    hadWarmBaseline = true
  }

  const next: SessionGuardState = {
    ...state,
    turnSpendUsd,
    sessionSpendUsd,
    hadWarmBaseline,
    consecutiveCollapseSteps,
    lastCacheHitRatio: hitRatio !== null ? round4(hitRatio) : state.lastCacheHitRatio,
  }

  if (!obs.settings.guardEnabled || next.tripped !== null) {
    return next
  }

  // Trigger A1: Turn spend cap
  const effectiveTurnBudget =
    obs.settings.maxTurnSpendUsd > 0 ? obs.settings.maxTurnSpendUsd + state.overrideGrantUsd : 0
  if (effectiveTurnBudget > 0 && turnSpendUsd >= effectiveTurnBudget) {
    return {
      ...next,
      tripped: makeTrip(
        next,
        'turn_spend',
        `Turn spend $${turnSpendUsd.toFixed(2)} reached cap $${effectiveTurnBudget.toFixed(2)}.`,
        nowMs,
      ),
    }
  }

  // Trigger A2: Session spend cap
  const effectiveSessionBudget =
    obs.settings.maxSessionSpendUsd > 0 ? obs.settings.maxSessionSpendUsd + state.overrideGrantUsd : 0
  if (effectiveSessionBudget > 0 && sessionSpendUsd >= effectiveSessionBudget) {
    return {
      ...next,
      tripped: makeTrip(
        next,
        'session_spend',
        `Session spend $${sessionSpendUsd.toFixed(2)} reached cap $${effectiveSessionBudget.toFixed(2)}.`,
        nowMs,
      ),
    }
  }

  // Trigger C: Generic mid-prefix cache collapse (2 consecutive collapsed steps)
  if (consecutiveCollapseSteps >= CACHE_COLLAPSE_CONSECUTIVE_STEPS) {
    const pct = hitRatio !== null ? Math.round(hitRatio * 100) : 0
    const ctxK = Math.round(totalCtx / 1000)
    return {
      ...next,
      tripped: makeTrip(
        next,
        'cache_collapse',
        `KV-cache hit collapsed to ${pct}% for ${consecutiveCollapseSteps} consecutive steps on ~${ctxK}k tokens (mid-prefix mutation suspected).`,
        nowMs,
      ),
    }
  }

  return next
}

/**
 * Grants a scoped turn override (e.g. +$5) and clears the tripped state for the current turn.
 */
export function applyGuardOverride(
  state: SessionGuardState,
  extraUsd = DEFAULT_GUARD_OVERRIDE_USD,
): SessionGuardState {
  const grant = Number.isFinite(extraUsd) && extraUsd > 0 ? round4(extraUsd) : DEFAULT_GUARD_OVERRIDE_USD
  return {
    ...state,
    overrideGrantUsd: round4(state.overrideGrantUsd + grant),
    offloadCount: 0,
    totalReadImageCalls: 0,
    readImageCounts: {},
    consecutiveCollapseSteps: 0,
    tripped: null,
  }
}

export function toGuardSnapshot(
  state: SessionGuardState,
  settings: GuardSettingsSlice,
): SessionGuardSnapshot {
  const turnBudgetUsd =
    settings.maxTurnSpendUsd > 0 ? round4(settings.maxTurnSpendUsd + state.overrideGrantUsd) : 0
  const sessionBudgetUsd =
    settings.maxSessionSpendUsd > 0 ? round4(settings.maxSessionSpendUsd + state.overrideGrantUsd) : 0
  return {
    enabled: settings.guardEnabled,
    tripped: state.tripped,
    turnSpendUsd: round4(state.turnSpendUsd),
    turnBudgetUsd,
    sessionBudgetUsd,
    offloadCount: state.offloadCount,
    readImageCount: state.totalReadImageCalls,
    consecutiveCollapseSteps: state.consecutiveCollapseSteps,
    overrideGrantUsd: round4(state.overrideGrantUsd),
  }
}
