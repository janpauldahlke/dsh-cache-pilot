import type {
  CachePilotSettings,
  CallableModel,
  CompactionRouteDecision,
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

/**
 * Pure Smart Compaction Router decision logic (`smart-auto`, `local-first`, `pinned`).
 * Always pins compaction thinking OFF when intercepting `purpose === 'compaction'`.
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

  if (settings.policy === 'local-first') {
    if (localTarget && ctxTokens <= settings.localContextBudgetTokens && fitsContextWindow(localTarget, ctxTokens)) {
      return {
        intercepted: true,
        targetProvider: localTarget.provider,
        targetModel: localTarget.model,
        pinThinkingOff: true,
        reason: 'local-first',
      }
    }
    if (cheapTarget && fitsContextWindow(cheapTarget, ctxTokens)) {
      return {
        intercepted: true,
        targetProvider: cheapTarget.provider,
        targetModel: cheapTarget.model,
        pinThinkingOff: true,
        reason: 'local-spillover',
      }
    }
    return {
      intercepted: true,
      targetProvider: origProvider,
      targetModel: origModel,
      pinThinkingOff: true,
      reason: 'warm-self',
    }
  }

  if (settings.policy === 'pinned') {
    if (cheapTarget && fitsContextWindow(cheapTarget, ctxTokens)) {
      return {
        intercepted: true,
        targetProvider: cheapTarget.provider,
        targetModel: cheapTarget.model,
        pinThinkingOff: true,
        reason: 'pinned',
      }
    }
    return {
      intercepted: true,
      targetProvider: origProvider,
      targetModel: origModel,
      pinThinkingOff: true,
      reason: 'pinned-overflow-fallback',
    }
  }

  // Default: `smart-auto`
  const isWarm = warmthState === 'green' || warmthState === 'amber' || warmthState === 'blue'
  if (!origFits && cheapTarget && fitsContextWindow(cheapTarget, ctxTokens)) {
    return {
      intercepted: true,
      targetProvider: cheapTarget.provider,
      targetModel: cheapTarget.model,
      pinThinkingOff: true,
      reason: 'overflow-cheap',
    }
  }

  if (!isWarm && cheapTarget && fitsContextWindow(cheapTarget, ctxTokens)) {
    return {
      intercepted: true,
      targetProvider: cheapTarget.provider,
      targetModel: cheapTarget.model,
      pinThinkingOff: true,
      reason: 'cold-cheap',
    }
  }

  return {
    intercepted: true,
    targetProvider: origProvider,
    targetModel: origModel,
    pinThinkingOff: true,
    reason: 'warm-self',
  }
}

/**
 * Builds a detached frozen `GenerateOptions` object (never mutating the original frozen `options`),
 * applying the routed provider/model and pinning thinking/reasoning OFF.
 */
export function buildRewrittenCompactionOptions(
  options: GenerateOptionsLike,
  decision: CompactionRouteDecision,
): GenerateOptionsLike {
  const clone: Record<string, unknown> = { ...options }
  if (decision.targetProvider) clone.provider = decision.targetProvider
  if (decision.targetModel) clone.model = decision.targetModel

  if (decision.pinThinkingOff) {
    // Pin compaction reasoning OFF / lowest effort cleanly without breaking provider adapters
    clone.reasoningEffort = 'low'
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
      (!decision.pinThinkingOff || (options.reasoningEffort === 'low' && !('thinking' in options)))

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
