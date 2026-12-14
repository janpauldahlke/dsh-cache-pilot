export {
  PLUGIN_NAME,
  PLUGIN_VERSION,
} from '../shared/types.ts'
export type {
  CachePilotHealthDto,
  CachePilotSettings,
  CachePilotStateDto,
  CallableModel,
  CatalogRecommendation,
  CompactionPolicy,
  CompactionRouteDecision,
  ControlMode,
  EmaStats,
  GuardTriggerKind,
  GuardTripInfo,
  ModelPricing,
  NextCompactionOverride,
  ObserverErrorRecordDto,
  OptimumResult,
  PricingSource,
  PricingTier,
  SessionGuardSnapshot,
  SessionTelemetry,
  UiMode,
  UsageCostBreakdown,
  UsageTokens,
  WarmthActionHint,
  WarmthSnapshot,
  WarmthState,
} from '../shared/types.ts'

export {
  COMPACTION_POLICIES,
  CONTROL_MODES,
  ConfigValidationError,
  DEFAULT_SETTINGS,
  NEXT_COMPACTION_OVERRIDES,
  UI_MODES,
  resolveSettings,
  validateSettingsPatch,
} from './config.ts'

export {
  CURATED_RECOMMENDATIONS,
  OFFLINE_FALLBACK_PRICING,
  buildCombinedYamlSnippet,
  findMissingRecommendations,
} from './catalog.ts'

export {
  CONSERVATIVE_DEFAULT_PRICING,
  calculateUsageCost,
  detectPricingTier,
  isLocalProvider,
  parseOpenRouterModelsPayload,
  resolveModelPricing,
} from './pricing.ts'

export {
  DEFAULT_EMA_PRIORS,
  resolveEmaStats,
  updateCompactionOutputEma,
  updateEmaStats,
  type StepObservation,
} from './ema.ts'

export {
  computeOptimum,
  estimateCompactionCallCost,
  type ComputeOptimumInput,
} from './optimum.ts'

export {
  computeWarmthSnapshot,
  type ComputeWarmthInput,
} from './cache-state.ts'

export {
  buildRewrittenCompactionOptions,
  createCompactionRouterHandler,
  decideCompactionRoute,
  estimateOptionsTokens,
  pickLowestReasoningEffort,
  type CompactionRouterHandlerInit,
  type DecideRouteInput,
  type GenerateOptionsLike,
  type LlmRuntimeLike,
} from './routing.ts'

export {
  BULK_READ_IMAGE_TRIP_COUNT,
  CACHE_COLLAPSE_CONSECUTIVE_STEPS,
  CACHE_COLLAPSE_CONTEXT_MIN_TOKENS,
  CACHE_COLLAPSE_DROP_RATIO,
  CACHE_COLLAPSE_WARM_BASELINE_RATIO,
  DEFAULT_GUARD_OVERRIDE_USD,
  DUPLICATE_READ_IMAGE_TRIP_COUNT,
  PAID_OFFLOAD_CONTEXT_MIN_TOKENS,
  RunawayGuardError,
  applyGuardOverride,
  createInitialGuardState,
  onGuardImageOffload,
  onGuardToolCall,
  onGuardUsageStep,
  onGuardUserMessage,
  toGuardSnapshot,
  type GuardSettingsSlice,
  type ImageOffloadObservation,
  type SessionGuardState,
  type ToolCallObservation,
  type UsageStepObservation,
} from './guard.ts'
