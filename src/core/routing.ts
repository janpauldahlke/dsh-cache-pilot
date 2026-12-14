import type {
  CachePilotSettings,
  CallableModel,
  CompactionRouteDecision,
  NextCompactionOverride,
  WarmthState,
} from '../shared/types.ts'

export interface GenerateOptionsLike {
  readonly purpose?: string
  readonly provider?: string
  readonly model?: string
  readonly messages?: readonly unknown[]
  readonly reasoningEffort?: string
  readonly thinking?: unknown
  readonly [key: string]: unknown
}

export interface LlmRuntimeLike {
  stream(options: GenerateOptionsLike): AsyncIterable<unknown>
}

export interface DecideRouteInput {
  readonly options: GenerateOptionsLike
  readonly warmthState: WarmthState
  readonly estimatedContextTokens: number
  readonly settings: Pick<
    CachePilotSettings,
    'policy' | 'normalModelId' | 'compactionModelId' | 'localModelId' | 'localContextBudgetTokens'
  >
  readonly callableModels: readonly CallableModel[]
  /** Optional one-shot UI override for the next compaction call (`'auto'` = follow policy). */
  readonly nextCompactionOverride?: NextCompactionOverride
}

function findCallableById(
  callableModels: readonly CallableModel[],
  id: string,
): CallableModel | undefined {
  const clean = id.trim().toLowerCase()
  if (!clean) return undefined
  return callableModels.find(
    (m) => m.id.toLowerCase() === clean || m.model.toLowerCase() === clean,
  )
}

function fitsContextWindow(model: CallableModel, tokens: number): boolean {
  if (tokens <= 0) return true
  // Leave 12% headroom for summary output & system overhead
  return tokens <= Math.floor(model.contextWindow * 0.88)
}

/**
 * Rough token estimator when session telemetry is unavailable (~4 chars/token).
 */
export function estimateOptionsTokens(options: GenerateOptionsLike): number {
  const msgs = options.messages
  if (!Array.isArray(msgs) || msgs.length === 0) return 0
  let chars = 0
  for (const m of msgs) {
    if (!m || typeof m !== 'object') continue
    const content = (m as { content?: unknown }).content
    if (typeof content === 'string') {
      chars += content.length
    } else if (Array.isArray(content)) {
      for (const part of content) {
        if (part && typeof part === 'object' && typeof (part as { text?: unknown }).text === 'string') {
          chars += ((part as { text: string }).text).length
        }
      }
    }
  }
  return Math.ceil(chars / 4)
}

const LOWEST_EFFORT_PREFERENCE = ['off', 'none', 'minimal', 'low'] as const

/**
 * Picks the lowest selectable reasoning effort supported by a target model for compaction
 * (preferring thinking completely OFF: `off` -> `none` -> `minimal` -> `low` -> first declared).
 * Returns `null` when the model is explicitly non-reasoning (`supportedEfforts.length === 0`),
 * signalling that `reasoningEffort` must be omitted from the request.
 */
export function pickLowestReasoningEffort(supportedEfforts: readonly string[]): string | null {
  if (supportedEfforts.length === 0) return null
  for (const preferred of LOWEST_EFFORT_PREFERENCE) {
    const match = supportedEfforts.find((e) => e.toLowerCase() === preferred)
    if (match) return match
  }
  return supportedEfforts[0] ?? null
}

function resolveTargetReasoningEffort(
  target: CallableModel | undefined,
  sameModel: boolean,
): string | null | undefined {
  if (target && Array.isArray(target.reasoningEfforts)) {
    return pickLowestReasoningEffort(target.reasoningEfforts)
  }
  // Capabilities unknown: when switching to a different model, strip any incoming
  // `reasoningEffort` so we never forward an incompatible effort; on the same model,
  // preserve incoming options rather than blindly injecting `'low'`.
  return sameModel ? undefined : null
}

/**
 * Pure Smart Compaction Router decision logic (`smart-auto`, `local-first`, `pinned`).
 * Always pins compaction thinking OFF / lowest supported effort when intercepting `purpose === 'compaction'`,
 * respecting each target model's declared `reasoningEfforts` (omitting `reasoningEffort` on non-reasoning models).
 */
export function decideCompactionRoute(input: DecideRouteInput): CompactionRouteDecision {
  const { options, warmthState, estimatedContextTokens, settings, callableModels } = input
  const origProvider = typeof options.provider === 'string' ? options.provider : ''
  const origModel = typeof options.model === 'string' ? options.model : ''

  if (options.purpose !== 'compaction') {
    return {
      intercepted: false,
      targetProvider: origProvider,
      targetModel: origModel,
      pinThinkingOff: false,
      reason: 'passthrough',
    }
  }

  const ctxTokens = estimatedContextTokens > 0 ? estimatedContextTokens : estimateOptionsTokens(options)
  const cheapTarget = findCallableById(callableModels, settings.compactionModelId)
  const localTarget = findCallableById(callableModels, settings.localModelId)
  const origCallable = callableModels.find(
    (m) => m.provider === origProvider && m.model === origModel,
  )
  const origFits = origCallable ? fitsContextWindow(origCallable, ctxTokens) : true

  const makeDecision = (
    targetProvider: string,
    targetModel: string,
    targetCallable: CallableModel | undefined,
    reason: CompactionRouteDecision['reason'],
  ): CompactionRouteDecision => {
    const sameModel = targetProvider === origProvider && targetModel === origModel
    return {
      intercepted: true,
      targetProvider,
      targetModel,
      pinThinkingOff: true,
      targetReasoningEffort: resolveTargetReasoningEffort(targetCallable, sameModel),
      reason,
    }
  }

  // One-shot UI override takes precedence over policy when explicitly selected
  const override = input.nextCompactionOverride ?? 'auto'
  if (override === 'local' && localTarget && fitsContextWindow(localTarget, ctxTokens)) {
    return makeDecision(localTarget.provider, localTarget.model, localTarget, 'override-local')
  }
  if (override === 'cheap' && cheapTarget && fitsContextWindow(cheapTarget, ctxTokens)) {
    return makeDecision(cheapTarget.provider, cheapTarget.model, cheapTarget, 'override-cheap')
  }
  if (override === 'self') {
    return makeDecision(origProvider, origModel, origCallable, 'override-self')
  }

  if (settings.policy === 'local-first') {
    if (localTarget && ctxTokens <= settings.localContextBudgetTokens && fitsContextWindow(localTarget, ctxTokens)) {
      return makeDecision(localTarget.provider, localTarget.model, localTarget, 'local-first')
    }
    if (cheapTarget && fitsContextWindow(cheapTarget, ctxTokens)) {
      return makeDecision(cheapTarget.provider, cheapTarget.model, cheapTarget, 'local-spillover')
    }
    return makeDecision(origProvider, origModel, origCallable, 'warm-self')
  }

  if (settings.policy === 'pinned') {
    if (cheapTarget && fitsContextWindow(cheapTarget, ctxTokens)) {
      return makeDecision(cheapTarget.provider, cheapTarget.model, cheapTarget, 'pinned')
    }
    return makeDecision(origProvider, origModel, origCallable, 'pinned-overflow-fallback')
  }

  // Default: `smart-auto`
  const isWarm = warmthState === 'green' || warmthState === 'amber' || warmthState === 'blue'
  if (!origFits && cheapTarget && fitsContextWindow(cheapTarget, ctxTokens)) {
    return makeDecision(cheapTarget.provider, cheapTarget.model, cheapTarget, 'overflow-cheap')
  }

  if (!isWarm && cheapTarget && fitsContextWindow(cheapTarget, ctxTokens)) {
    return makeDecision(cheapTarget.provider, cheapTarget.model, cheapTarget, 'cold-cheap')
  }

  return makeDecision(origProvider, origModel, origCallable, 'warm-self')
}

/**
 * Builds a detached frozen `GenerateOptions` object (never mutating the original frozen `options`),
 * applying the routed provider/model and pinning thinking/reasoning OFF or to the lowest supported effort.
 */
export function buildRewrittenCompactionOptions(
  options: GenerateOptionsLike,
  decision: CompactionRouteDecision,
): GenerateOptionsLike {
  const clone: Record<string, unknown> = { ...options }
  if (decision.targetProvider) clone.provider = decision.targetProvider
  if (decision.targetModel) clone.model = decision.targetModel

  if (decision.pinThinkingOff) {
    if (typeof decision.targetReasoningEffort === 'string' && decision.targetReasoningEffort.length > 0) {
      clone.reasoningEffort = decision.targetReasoningEffort
    } else if (decision.targetReasoningEffort === null) {
      delete clone.reasoningEffort
    }
    if ('thinking' in clone) {
      delete clone.thinking
    }
  }

  return Object.freeze(clone) as GenerateOptionsLike
}

export interface CompactionRouterHandlerInit {
  readonly resolveRoute: (options: GenerateOptionsLike) => CompactionRouteDecision
  readonly getRuntime: () => LlmRuntimeLike | undefined
  readonly onDecision?: (decision: CompactionRouteDecision) => void
  readonly onWarn?: (message: string) => void
}

function reasoningEffortMatches(
  options: GenerateOptionsLike,
  decision: CompactionRouteDecision,
): boolean {
  if (!decision.pinThinkingOff) return true
  if ('thinking' in options) return false
  if (decision.targetReasoningEffort === null) {
    return options.reasoningEffort === undefined
  }
  if (typeof decision.targetReasoningEffort === 'string') {
    return options.reasoningEffort === decision.targetReasoningEffort
  }
  return true
}

/**
 * Creates a Cordis `llm/stream` waterfall listener (`{ global: true }`) with a `WeakSet<object>`
 * recursion guard so re-dispatched rewritten options pass straight through to `next()`,
 * coexisting cleanly with `dsh-compaction-studio`.
 */
export function createCompactionRouterHandler(init: CompactionRouterHandlerInit) {
  const seen = new WeakSet<object>()

  return function handleLlmStream(
    this: LlmRuntimeLike | undefined,
    options: GenerateOptionsLike,
    next: () => AsyncIterable<unknown>,
  ): AsyncIterable<unknown> {
    if (!options || typeof options !== 'object' || seen.has(options)) {
      return next()
    }

    if (options.purpose !== 'compaction') {
      return next()
    }

    let decision: CompactionRouteDecision
    try {
      decision = init.resolveRoute(options)
    } catch (err) {
      init.onWarn?.(`compaction router failed (fail-open): ${err instanceof Error ? err.message : String(err)}`)
      return next()
    }

    if (!decision.intercepted) {
      return next()
    }

    const sameTarget =
      decision.targetProvider === options.provider &&
      decision.targetModel === options.model &&
      reasoningEffortMatches(options, decision)

    init.onDecision?.(decision)

    if (sameTarget) {
      return next()
    }

    const runtime = (this && typeof this.stream === 'function' ? this : undefined) ?? init.getRuntime()
    if (!runtime || typeof runtime.stream !== 'function') {
      init.onWarn?.('compaction router: no llm runtime available for re-dispatch; passing through')
      return next()
    }

    const rewritten = buildRewrittenCompactionOptions(options, decision)
    seen.add(rewritten)
    return runtime.stream(rewritten)
  }
}
