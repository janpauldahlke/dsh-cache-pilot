import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import {
  DEFAULT_EMA_PRIORS,
  DEFAULT_SETTINGS,
  ConfigValidationError,
  buildCombinedYamlSnippet,
  calculateUsageCost,
  computeOptimum,
  computeWarmthSnapshot,
  createCompactionRouterHandler,
  decideCompactionRoute,
  detectPricingTier,
  findMissingRecommendations,
  isLocalProvider,
  parseOpenRouterModelsPayload,
  resolveModelPricing,
  resolveSettings,
  updateCompactionOutputEma,
  updateEmaStats,
  validateSettingsPatch,
} from '../lib/core.mjs'

describe('config', () => {
  it('resolves defaults fail-open when raw config is missing or invalid', () => {
    const s = resolveSettings({ uiMode: 'invalid', coherenceBias: 99, warmAmberSec: 300, warmRedSec: 100 })
    assert.equal(s.uiMode, 'full')
    assert.equal(s.coherenceBias, 1)
    assert.ok(s.warmRedSec > s.warmAmberSec)
  })

  it('validates settings patch fail-loud', () => {
    const ok = validateSettingsPatch(DEFAULT_SETTINGS, {
      uiMode: 'pill',
      policy: 'local-first',
      controlMode: 'auto',
      coherenceBias: 0.75,
      weekendBudgetUsd: 15,
    })
    assert.equal(ok.uiMode, 'pill')
    assert.equal(ok.policy, 'local-first')
    assert.equal(ok.controlMode, 'auto')
    assert.equal(ok.coherenceBias, 0.75)

    const off = validateSettingsPatch(DEFAULT_SETTINGS, { uiMode: 'off' })
    assert.equal(off.uiMode, 'off')
    assert.equal(resolveSettings({ uiMode: 'off' }).uiMode, 'off')

    assert.throws(
      () => validateSettingsPatch(DEFAULT_SETTINGS, { uiMode: 'bogus' }),
      ConfigValidationError,
    )
    assert.throws(
      () => validateSettingsPatch(DEFAULT_SETTINGS, { warmAmberSec: 300, warmRedSec: 200 }),
      ConfigValidationError,
    )
    assert.throws(
      () => validateSettingsPatch(DEFAULT_SETTINGS, { coherenceBias: 1.5 }),
      ConfigValidationError,
    )
  })
})

describe('catalog & pricing', () => {
  it('detects missing curated :floor recommendations and builds YAML snippet', () => {
    const missing = findMissingRecommendations([
      {
        id: 'openrouter:google/gemini-4-neon:floor',
        provider: 'openrouter',
        model: 'google/gemini-4-neon:floor',
        label: 'Neon Flex',
        contextWindow: 1_048_576,
        isLocal: false,
        tier: 'flex',
      },
    ])
    assert.equal(missing.length, 2)
    assert.ok(missing.some((m) => m.model === 'google/gemini-4-hydrogen:floor'))
    assert.ok(missing.some((m) => m.model === 'qwen/qwen3.8-27b'))
    const yaml = buildCombinedYamlSnippet(missing)
    assert.ok(yaml.includes('google/gemini-4-hydrogen:floor'))
    assert.ok(yaml.includes('qwen/qwen3.8-27b'))
  })

  it('detects local providers and parses OpenRouter /api/v1/models payload', () => {
    assert.equal(isLocalProvider('llama-local'), true)
    assert.equal(isLocalProvider('custom', 'http://127.0.0.1:8080/v1'), true)
    assert.equal(isLocalProvider('openrouter', 'https://openrouter.ai/api/v1'), false)
    assert.equal(detectPricingTier('openrouter', 'google/gemini-4-neon:floor'), 'flex')

    const parsed = parseOpenRouterModelsPayload(
      {
        data: [
          {
            id: 'google/gemini-4-neon',
            context_length: 1_048_576,
            pricing: {
              prompt: '0.000003',
              completion: '0.000015',
              input_cache_read: '0.00000015',
            },
          },
        ],
      },
      '2026-12-12T01:00:00.000Z',
    )
    assert.equal(parsed['google/gemini-4-neon'].inputPerM, 3)
    assert.equal(parsed['google/gemini-4-neon'].outputPerM, 15)
    assert.equal(parsed['google/gemini-4-neon'].cacheReadPerM, 0.15)

    const neonFloor = resolveModelPricing('openrouter', 'google/gemini-4-neon:floor', parsed)
    assert.equal(neonFloor.inputPerM, 1.5)
    assert.equal(neonFloor.cacheReadPerM, 0.075)
    assert.equal(neonFloor.tier, 'flex')

    const localPricing = resolveModelPricing('llama-local', 'qwen4-35b-a3b', parsed)
    assert.equal(localPricing.inputPerM, 0)
    assert.equal(localPricing.tier, 'local')

    const cost = calculateUsageCost(
      { uncachedInputTokens: 100_000, cachedInputTokens: 200_000, outputTokens: 2_000 },
      neonFloor,
    )
    assert.equal(cost.uncachedCostUsd, 0.15)
    assert.equal(cost.cachedCostUsd, 0.015)
    assert.equal(cost.outputCostUsd, 0.015)
    assert.equal(cost.totalCostUsd, 0.18)
  })
})

describe('ema & optimum EOQ', () => {
  it('updates EMA online while clamping extreme outliers', () => {
    let ema = DEFAULT_EMA_PRIORS
    ema = updateEmaStats(ema, {
      deltaTokens: 8_000,
      outputTokens: 2_000,
      wasColdPause: false,
      observedIdleSec: 360,
      cacheHitRatio: 0.92,
      nowIso: '2026-12-12T02:00:00.000Z',
    })
    assert.equal(ema.sampleCount, 1)
    assert.ok(ema.deltaTokensPerStep > 4_000)
    assert.ok(ema.ttlSec > 300)

    const afterOutlier = updateEmaStats(ema, {
      deltaTokens: 999_999,
      outputTokens: 999_999,
      wasColdPause: true,
    })
    assert.ok(afterOutlier.deltaTokensPerStep < 30_000)

    const withCompactSpeed = updateCompactionOutputEma(afterOutlier, 2_400, '2026-12-12T02:05:00.000Z', 12)
    assert.equal(withCompactSpeed.compactionDurationSec, 12)
    assert.equal(withCompactSpeed.compactionTokPerSec, 200)
  })

  it('computes closed-form EOQ optimum and responds monotonically to Coherence Bias', () => {
    const neonFloor = resolveModelPricing('openrouter', 'google/gemini-4-neon:floor')
    const qwen = resolveModelPricing('openrouter', 'qwen/qwen3.8-27b')

    const economy = computeOptimum({
      normalPricing: neonFloor,
      compactionPricing: qwen,
      ema: DEFAULT_EMA_PRIORS,
      settings: { controlMode: 'auto', manualThresholdTokens: 160_000, coherenceBias: 0 },
    })
    const balanced = computeOptimum({
      normalPricing: neonFloor,
      compactionPricing: qwen,
      ema: DEFAULT_EMA_PRIORS,
      settings: { controlMode: 'auto', manualThresholdTokens: 160_000, coherenceBias: 0.5 },
    })
    const deep = computeOptimum({
      normalPricing: neonFloor,
      compactionPricing: qwen,
      ema: DEFAULT_EMA_PRIORS,
      settings: { controlMode: 'auto', manualThresholdTokens: 160_000, coherenceBias: 1 },
    })

    assert.ok(economy.optimumTokens < balanced.optimumTokens)
    assert.ok(balanced.optimumTokens < deep.optimumTokens)
    assert.equal(balanced.activeThresholdTokens, balanced.optimumTokens)
    assert.equal(balanced.confidenceLabel, 'Default Prior')
    assert.ok(balanced.costPer100StepsUsd > 0)
    assert.ok(balanced.rationale.includes('Balanced'))

    const manual = computeOptimum({
      normalPricing: neonFloor,
      compactionPricing: qwen,
      ema: { ...DEFAULT_EMA_PRIORS, sampleCount: 14 },
      settings: { controlMode: 'manual', manualThresholdTokens: 180_000, coherenceBias: 0.5 },
    })
    assert.equal(manual.activeThresholdTokens, 180_000)
    assert.equal(manual.confidenceLabel, 'Live Calibrated (14 steps)')
  })
})

describe('cache-state warmth machine', () => {
  const neonFloor = resolveModelPricing('openrouter', 'google/gemini-4-neon:floor')
  const localPricing = resolveModelPricing('llama-local', 'qwen4-35b-a3b')
  const thresholds = { warmAmberSec: 150, warmRedSec: 240 }

  it('transitions Green -> Amber -> Red and reports exact cold-send USD', () => {
    const t0 = 1_000_000
    const green = computeWarmthSnapshot({
      nowMs: t0 + 60_000,
      lastRequestAt: t0,
      lastContextTokens: 200_000,
      modelSwitched: false,
      pricing: neonFloor,
      settings: thresholds,
    })
    assert.equal(green.state, 'green')
    assert.equal(green.coldSendUsd, 0)

    const amber = computeWarmthSnapshot({
      nowMs: t0 + 180_000,
      lastRequestAt: t0,
      lastContextTokens: 200_000,
      modelSwitched: false,
      pricing: neonFloor,
      settings: thresholds,
    })
    assert.equal(amber.state, 'amber')
    assert.equal(amber.canCompactWarm, true)

    const red = computeWarmthSnapshot({
      nowMs: t0 + 300_000,
      lastRequestAt: t0,
      lastContextTokens: 200_000,
      modelSwitched: false,
      pricing: neonFloor,
      settings: thresholds,
    })
    assert.equal(red.state, 'red')
    assert.equal(red.coldSendUsd, 0.3) // 200k * $1.50/M
    assert.equal(red.actionHint, 'compact-cheap')

    const blue = computeWarmthSnapshot({
      nowMs: t0 + 600_000,
      lastRequestAt: t0,
      lastContextTokens: 40_000,
      modelSwitched: false,
      pricing: localPricing,
      settings: thresholds,
    })
    assert.equal(blue.state, 'blue')
    assert.equal(blue.coldSendUsd, 0)
  })
})

describe('smart compaction router', () => {
  const callableModels = [
    {
      id: 'openrouter:google/gemini-4-neon:floor',
      provider: 'openrouter',
      model: 'google/gemini-4-neon:floor',
      label: 'Neon Flex',
      contextWindow: 1_048_576,
      isLocal: false,
      tier: 'flex',
    },
    {
      id: 'openrouter:qwen/qwen3.8-27b',
      provider: 'openrouter',
      model: 'qwen/qwen3.8-27b',
      label: 'Qwen 3.8 27B',
      contextWindow: 262_144,
      isLocal: false,
      tier: 'standard',
    },
    {
      id: 'llama-local:qwen4-35b-a3b',
      provider: 'llama-local',
      model: 'qwen4-35b-a3b',
      label: 'Local Qwen4',
      contextWindow: 65_536,
      isLocal: true,
      tier: 'local',
    },
  ]

  it('routes warm smart-auto to self and cold smart-auto to cheap model with thinking pinned low', () => {
    const baseSettings = {
      policy: 'smart-auto',
      normalModelId: 'openrouter:google/gemini-4-neon:floor',
      compactionModelId: 'openrouter:qwen/qwen3.8-27b',
      localModelId: 'llama-local:qwen4-35b-a3b',
      localContextBudgetTokens: 48_000,
    }
    const opts = Object.freeze({
      purpose: 'compaction',
      provider: 'openrouter',
      model: 'google/gemini-4-neon:floor',
      reasoningEffort: 'high',
      messages: Object.freeze([]),
    })

    const warm = decideCompactionRoute({
      options: opts,
      warmthState: 'green',
      estimatedContextTokens: 150_000,
      settings: baseSettings,
      callableModels,
    })
    assert.equal(warm.reason, 'warm-self')
    assert.equal(warm.targetModel, 'google/gemini-4-neon:floor')
    assert.equal(warm.pinThinkingOff, true)

    const cold = decideCompactionRoute({
      options: opts,
      warmthState: 'red',
      estimatedContextTokens: 150_000,
      settings: baseSettings,
      callableModels,
    })
    assert.equal(cold.reason, 'cold-cheap')
    assert.equal(cold.targetModel, 'qwen/qwen3.8-27b')

    const localOk = decideCompactionRoute({
      options: opts,
      warmthState: 'red',
      estimatedContextTokens: 32_000,
      settings: { ...baseSettings, policy: 'local-first' },
      callableModels,
    })
    assert.equal(localOk.reason, 'local-first')
    assert.equal(localOk.targetProvider, 'llama-local')

    const localSpill = decideCompactionRoute({
      options: opts,
      warmthState: 'red',
      estimatedContextTokens: 120_000,
      settings: { ...baseSettings, policy: 'local-first' },
      callableModels,
    })
    assert.equal(localSpill.reason, 'local-spillover')
    assert.equal(localSpill.targetModel, 'qwen/qwen3.8-27b')
  })

  it('guards recursion with WeakSet and never mutates frozen options', () => {
    const dispatched = []
    const runtime = {
      stream(opts) {
        dispatched.push(opts)
        // Simulate re-entering the same waterfall listener
        return handler.call(runtime, opts, () => (async function* () {})())
      },
    }

    const handler = createCompactionRouterHandler({
      resolveRoute: (opts) =>
        decideCompactionRoute({
          options: opts,
          warmthState: 'red',
          estimatedContextTokens: 120_000,
          settings: {
            policy: 'smart-auto',
            normalModelId: 'openrouter:google/gemini-4-neon:floor',
            compactionModelId: 'openrouter:qwen/qwen3.8-27b',
            localModelId: '',
            localContextBudgetTokens: 64_000,
          },
          callableModels,
        }),
      getRuntime: () => runtime,
    })

    const frozen = Object.freeze({
      purpose: 'compaction',
      provider: 'openrouter',
      model: 'google/gemini-4-neon:floor',
      reasoningEffort: 'high',
      thinking: { type: 'enabled' },
      messages: Object.freeze([]),
    })

    handler.call(runtime, frozen, () => {
      throw new Error('should not call next on first cold-routed call')
    })

    assert.equal(dispatched.length, 1)
    assert.equal(dispatched[0].model, 'qwen/qwen3.8-27b')
    assert.equal(dispatched[0].reasoningEffort, 'low')
    assert.equal('thinking' in dispatched[0], false)
    assert.equal(frozen.model, 'google/gemini-4-neon:floor')
    assert.equal(frozen.reasoningEffort, 'high')
  })
})
