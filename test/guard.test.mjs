import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import {
  DEFAULT_SETTINGS,
  RunawayGuardError,
  applyGuardOverride,
  createInitialGuardState,
  decideCompactionRoute,
  onGuardImageOffload,
  onGuardToolCall,
  onGuardUsageStep,
  onGuardUserMessage,
  toGuardSnapshot,
} from '../lib/core.mjs'

const GUARD_SETTINGS = {
  guardEnabled: true,
  maxTurnSpendUsd: 3,
  maxSessionSpendUsd: 15,
}

describe('runaway circuit breaker (CR-CP-01)', () => {
  it('Trigger A: trips on turn spend cap, resets on user/message, and respects override grant', () => {
    let s = createInitialGuardState()
    s = onGuardUsageStep(s, {
      stepCostUsd: 1.5,
      sessionTotalCostUsd: 1.5,
      uncachedInputTokens: 20_000,
      cachedInputTokens: 80_000,
      isCompaction: false,
      wasColdPause: false,
      modelSwitched: false,
      settings: GUARD_SETTINGS,
      nowMs: 1_000,
    })
    assert.equal(s.tripped, null)

    s = onGuardUsageStep(s, {
      stepCostUsd: 1.6,
      sessionTotalCostUsd: 3.1,
      uncachedInputTokens: 20_000,
      cachedInputTokens: 80_000,
      isCompaction: false,
      wasColdPause: false,
      modelSwitched: false,
      settings: GUARD_SETTINGS,
      nowMs: 2_000,
    })
    assert.equal(s.tripped?.kind, 'turn_spend')

    const err = new RunawayGuardError(s.tripped)
    assert.equal(err.code, 'ABORTED')
    assert.equal(err.name, 'AbortError')
    assert.equal(err.retryable, false)

    // Override grants +$5 and clears trip for the current turn
    const resumed = applyGuardOverride(s, 5)
    assert.equal(resumed.tripped, null)
    assert.equal(resumed.overrideGrantUsd, 5)
    assert.equal(toGuardSnapshot(resumed, GUARD_SETTINGS).turnBudgetUsd, 8)

    // New user/message resets per-turn counters
    const freshTurn = onGuardUserMessage(s)
    assert.equal(freshTurn.tripped, null)
    assert.equal(freshTurn.turnSpendUsd, 0)
  })

  it('Trigger B: trips immediately on 1st image/offload on >=80k paid context and on 2nd offload on local GPU', () => {
    // Paid >= 80k: 1st offload trips immediately
    let paid = createInitialGuardState()
    paid = onGuardImageOffload(paid, {
      contextTokens: 405_000,
      isLocal: false,
      settings: GUARD_SETTINGS,
      nowMs: 1_000,
    })
    assert.equal(paid.tripped?.kind, 'image_offload')

    // Local GPU: 1st offload allowed, 2nd in same turn trips
    let local = createInitialGuardState()
    local = onGuardImageOffload(local, {
      contextTokens: 43_000,
      isLocal: true,
      settings: GUARD_SETTINGS,
      nowMs: 1_000,
    })
    assert.equal(local.tripped, null)
    local = onGuardImageOffload(local, {
      contextTokens: 43_000,
      isLocal: true,
      settings: GUARD_SETTINGS,
      nowMs: 2_000,
    })
    assert.equal(local.tripped?.kind, 'image_offload')
  })

  it('Trigger C: trips on 2 consecutive KV-cache collapses while ignoring cold pause, compaction, and model switch', () => {
    let s = createInitialGuardState()
    // Establish warm baseline (>= 100k ctx, >= 70% cached)
    s = onGuardUsageStep(s, {
      stepCostUsd: 0.1,
      sessionTotalCostUsd: 0.1,
      uncachedInputTokens: 20_000,
      cachedInputTokens: 380_000,
      isCompaction: false,
      wasColdPause: false,
      modelSwitched: false,
      settings: GUARD_SETTINGS,
    })
    assert.equal(s.hadWarmBaseline, true)

    // Legitimate cold pause must NOT trip even if cache drops to 3%
    const afterCold = onGuardUsageStep(s, {
      stepCostUsd: 1.0,
      sessionTotalCostUsd: 1.1,
      uncachedInputTokens: 390_000,
      cachedInputTokens: 12_000,
      isCompaction: false,
      wasColdPause: true,
      modelSwitched: false,
      settings: GUARD_SETTINGS,
    })
    assert.equal(afterCold.tripped, null)
    assert.equal(afterCold.consecutiveCollapseSteps, 0)

    // Now test 2 consecutive uncached collapses without cold pause / compaction / model switch
    let c = s
    c = onGuardUsageStep(c, {
      stepCostUsd: 1.0,
      sessionTotalCostUsd: 1.1,
      uncachedInputTokens: 390_000,
      cachedInputTokens: 12_000,
      isCompaction: false,
      wasColdPause: false,
      modelSwitched: false,
      settings: GUARD_SETTINGS,
    })
    assert.equal(c.tripped, null)
    assert.equal(c.consecutiveCollapseSteps, 1)

    c = onGuardUsageStep(c, {
      stepCostUsd: 1.0,
      sessionTotalCostUsd: 2.1,
      uncachedInputTokens: 395_000,
      cachedInputTokens: 12_000,
      isCompaction: false,
      wasColdPause: false,
      modelSwitched: false,
      settings: GUARD_SETTINGS,
    })
    assert.equal(c.tripped?.kind, 'cache_collapse')
  })

  it('Trigger D: trips on duplicate read_image path in same turn', () => {
    let s = createInitialGuardState()
    s = onGuardToolCall(s, {
      toolName: 'read_image',
      filePath: '/tmp/photo-01.jpg',
      contextTokens: 200_000,
      isLocal: false,
      settings: GUARD_SETTINGS,
    })
    assert.equal(s.tripped, null)

    s = onGuardToolCall(s, {
      toolName: 'read_image',
      filePath: '/tmp/photo-01.jpg',
      contextTokens: 200_000,
      isLocal: false,
      settings: GUARD_SETTINGS,
    })
    assert.equal(s.tripped?.kind, 'duplicate_read_image')
  })

  it('supports one-shot nextCompactionOverride (local / cheap / self) over policy', () => {
    const models = [
      {
        id: 'openrouter:google/gemini-4-neon:floor',
        provider: 'openrouter',
        model: 'google/gemini-4-neon:floor',
        label: 'Neon',
        contextWindow: 1_000_000,
        isLocal: false,
        tier: 'flex',
        reasoningEfforts: ['off', 'low', 'medium', 'high'],
      },
      {
        id: 'openrouter:google/gemini-4-hydrogen:floor',
        provider: 'openrouter',
        model: 'google/gemini-4-hydrogen:floor',
        label: 'Hydrogen',
        contextWindow: 1_000_000,
        isLocal: false,
        tier: 'flex',
        reasoningEfforts: ['off', 'low'],
      },
      {
        id: 'llama-local:qwen3.8-27b',
        provider: 'llama-local',
        model: 'qwen3.8-27b',
        label: 'Local Qwen',
        contextWindow: 131_072,
        isLocal: true,
        tier: 'local',
        reasoningEfforts: [],
      },
    ]

    const settings = {
      ...DEFAULT_SETTINGS,
      policy: 'smart-auto',
      compactionModelId: 'openrouter:google/gemini-4-hydrogen:floor',
      localModelId: 'llama-local:qwen3.8-27b',
    }

    const baseOpts = {
      purpose: 'compaction',
      provider: 'openrouter',
      model: 'google/gemini-4-neon:floor',
    }

    const localDecision = decideCompactionRoute({
      options: baseOpts,
      warmthState: 'green',
      estimatedContextTokens: 50_000,
      settings,
      callableModels: models,
      nextCompactionOverride: 'local',
    })
    assert.equal(localDecision.reason, 'override-local')
    assert.equal(localDecision.targetProvider, 'llama-local')
    assert.equal(localDecision.targetModel, 'qwen3.8-27b')
    assert.equal(localDecision.targetReasoningEffort, null)

    const cheapDecision = decideCompactionRoute({
      options: baseOpts,
      warmthState: 'green',
      estimatedContextTokens: 50_000,
      settings,
      callableModels: models,
      nextCompactionOverride: 'cheap',
    })
    assert.equal(cheapDecision.reason, 'override-cheap')
    assert.equal(cheapDecision.targetModel, 'google/gemini-4-hydrogen:floor')

    const selfDecision = decideCompactionRoute({
      options: baseOpts,
      warmthState: 'red',
      estimatedContextTokens: 50_000,
      settings,
      callableModels: models,
      nextCompactionOverride: 'self',
    })
    assert.equal(selfDecision.reason, 'override-self')
    assert.equal(selfDecision.targetModel, 'google/gemini-4-neon:floor')
  })
})
