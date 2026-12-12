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
  ModelPricing,
  ObserverErrorRecordDto,
  OptimumResult,
  PricingSource,
  PricingTier,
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
