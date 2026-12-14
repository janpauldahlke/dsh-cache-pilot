export const PLUGIN_NAME = 'dsh-cache-pilot' as const
export const PLUGIN_VERSION = '0.2.0' as const

export type UiMode = 'off' | 'headless' | 'pill' | 'full'
export type CompactionPolicy = 'smart-auto' | 'local-first' | 'pinned'
export type NextCompactionOverride = 'auto' | 'local' | 'cheap' | 'self'
export type ControlMode = 'manual' | 'auto'
export type WarmthState = 'green' | 'amber' | 'red' | 'blue'
export type PricingTier = 'flex' | 'standard' | 'local'
export type PricingSource = 'live' | 'fallback' | 'local'
export type WarmthActionHint = 'hot' | 'compact-warm' | 'compact-cheap' | 'continue' | 'local'
export type GuardTriggerKind =
  | 'turn_spend'
  | 'session_spend'
  | 'image_offload'
  | 'cache_collapse'
  | 'duplicate_read_image'

export interface GuardTripInfo {
  readonly kind: GuardTriggerKind
  readonly message: string
  readonly trippedAt: number
  readonly turnSpendUsd: number
  readonly sessionSpendUsd: number
  readonly offloadCount: number
  readonly readImageCount: number
  readonly lastCacheHitRatio: number | null
}

export interface SessionGuardSnapshot {
  readonly enabled: boolean
  readonly tripped: GuardTripInfo | null
  readonly turnSpendUsd: number
  readonly turnBudgetUsd: number
  readonly sessionBudgetUsd: number
  readonly offloadCount: number
  readonly readImageCount: number
  readonly consecutiveCollapseSteps: number
  readonly overrideGrantUsd: number
}

export interface ModelPricing {
  readonly id: string
  readonly inputPerM: number
  readonly outputPerM: number
  readonly cacheReadPerM: number
  readonly cacheWritePerM: number
  readonly contextWindow: number
  readonly tier: PricingTier
  readonly source: PricingSource
  readonly updatedAt: string | null
}

export interface CallableModel {
  readonly id: string
  readonly provider: string
  readonly model: string
  readonly label: string
  readonly contextWindow: number
  readonly isLocal: boolean
  readonly tier: PricingTier
  /**
   * Declared selectable `reasoningEffort` IDs from least to greatest.
   * - `undefined`: capabilities not yet resolved / unknown.
   * - `[]`: explicitly non-reasoning (`reasoningEfforts: false` / `reasoning === undefined`); passing any `reasoningEffort` is rejected by DSH.
   * - non-empty: exact supported effort IDs (e.g. `['off', 'low', 'medium', 'high']`).
   */
  readonly reasoningEfforts?: readonly string[]
}

export interface CatalogRecommendation {
  readonly id: string
  readonly provider: string
  readonly model: string
  readonly label: string
  readonly tier: PricingTier
  readonly contextWindow: number
  readonly inputPerM: number
  readonly outputPerM: number
  readonly cacheReadPerM: number
  readonly notes: string
  readonly yamlSnippet: string
}

export interface CachePilotSettings {
  readonly uiMode: UiMode
  readonly policy: CompactionPolicy
  readonly controlMode: ControlMode
  readonly manualThresholdTokens: number
  readonly coherenceBias: number
  readonly normalModelId: string
  readonly compactionModelId: string
  readonly localModelId: string
  readonly localContextBudgetTokens: number
  readonly weekendBudgetUsd: number
  readonly warmAmberSec: number
  readonly warmRedSec: number
  readonly guardEnabled: boolean
  readonly maxTurnSpendUsd: number
  readonly maxSessionSpendUsd: number
}

export interface EmaStats {
  readonly sampleCount: number
  readonly deltaTokensPerStep: number
  readonly pauseProbability: number
  readonly outputTokensPerStep: number
  readonly compactionOutputTokens: number
  readonly compactionDurationSec: number | null
  readonly compactionTokPerSec: number | null
  readonly ttlSec: number
  readonly lastUpdatedAt: string | null
}

export interface OptimumResult {
  readonly rawEoqTokens: number
  readonly optimumTokens: number
  readonly activeThresholdTokens: number
  readonly retainedFloorTokens: number
  readonly compactionCostUsd: number
  readonly costPer100StepsUsd: number
  readonly costPerColdPauseUsd: number
  readonly compactionsPer100Steps: number
  readonly confidenceLabel: string
  readonly rationale: string
}

export interface UsageTokens {
  readonly uncachedInputTokens: number
  readonly cachedInputTokens: number
  readonly outputTokens: number
}

export interface UsageCostBreakdown {
  readonly uncachedCostUsd: number
  readonly cachedCostUsd: number
  readonly outputCostUsd: number
  readonly totalCostUsd: number
}

export interface SessionTelemetry {
  readonly sessionId: string
  readonly cwd: string | null
  readonly provider: string
  readonly model: string
  readonly lastRequestAt: number | null
  readonly lastContextTokens: number
  readonly uncachedInputTokens: number
  readonly cachedInputTokens: number
  readonly outputTokens: number
  readonly uncachedCostUsd: number
  readonly cachedCostUsd: number
  readonly outputCostUsd: number
  readonly totalCostUsd: number
  readonly stepCount: number
  readonly compactionCount: number
  readonly modelSwitched: boolean
}

export interface WarmthSnapshot {
  readonly state: WarmthState
  readonly idleSec: number
  readonly coldSendUsd: number
  readonly warmCompactUsd: number
  readonly tier: PricingTier
  readonly actionHint: WarmthActionHint
  readonly canCompactWarm: boolean
}

export interface CompactionRouteDecision {
  readonly intercepted: boolean
  readonly targetProvider: string
  readonly targetModel: string
  readonly pinThinkingOff: boolean
  /**
   * Resolved `reasoningEffort` to apply when `pinThinkingOff` is true:
   * - `string`: set `reasoningEffort` to this lowest supported effort (preferring `'off'` / `'none'`).
   * - `null`: explicitly omit/delete `reasoningEffort` (non-reasoning model, or cross-model route with unknown capabilities).
   * - `undefined`: capabilities unknown on same-model route; preserve incoming `reasoningEffort` untouched.
   */
  readonly targetReasoningEffort?: string | null
  readonly reason:
    | 'passthrough'
    | 'warm-self'
    | 'cold-cheap'
    | 'overflow-cheap'
    | 'local-first'
    | 'local-spillover'
    | 'pinned'
    | 'pinned-overflow-fallback'
    | 'override-local'
    | 'override-cheap'
    | 'override-self'
}

export interface ObserverErrorRecordDto {
  readonly at: string
  readonly site: string
  readonly message: string
}

export interface CachePilotHealthDto {
  readonly ok: boolean
  readonly plugin: typeof PLUGIN_NAME
  readonly version: typeof PLUGIN_VERSION
  readonly uiMode: UiMode
  readonly enabled: boolean
  readonly pricingSource: PricingSource
  readonly pricingUpdatedAt: string | null
  readonly activeSessions: number
  readonly observerErrors: number
  readonly lastObserverError: ObserverErrorRecordDto | null
}

export interface CachePilotStateDto {
  readonly plugin: typeof PLUGIN_NAME
  readonly version: typeof PLUGIN_VERSION
  readonly nowMs: number
  readonly settings: CachePilotSettings
  readonly pricingSource: PricingSource
  readonly pricingUpdatedAt: string | null
  readonly callableModels: readonly CallableModel[]
  readonly missingRecommendations: readonly CatalogRecommendation[]
  readonly activeSession: SessionTelemetry | null
  readonly warmth: WarmthSnapshot
  readonly rollingWeekendUsd: number
  readonly ema: EmaStats
  readonly optimum: OptimumResult
  readonly guard: SessionGuardSnapshot
  readonly nextCompactionOverride: NextCompactionOverride
  readonly observerErrors: number
}
