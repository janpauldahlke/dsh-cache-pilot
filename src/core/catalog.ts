import type { CallableModel, CatalogRecommendation, ModelPricing } from '../shared/types.ts'

export const CURATED_RECOMMENDATIONS: readonly CatalogRecommendation[] = Object.freeze([
  {
    id: 'openrouter:google/gemini-4-neon:floor',
    provider: 'openrouter',
    model: 'google/gemini-4-neon:floor',
    label: 'Gemini 4 Neon (Flex :floor · 50% off)',
    tier: 'flex',
    contextWindow: 1_048_576,
    inputPerM: 1.5,
    outputPerM: 7.5,
    cacheReadPerM: 0.075,
    notes: 'Google AI Studio Flex tier — 50% off Standard with ~91% live cache hit rate.',
    yamlSnippet: [
      '- id: google/gemini-4-neon:floor',
      '  name: Gemini 4 Neon (Flex :floor)',
      '  contextWindow: 1048576',
      '  maxTokens: 65536',
      '  reasoning: true',
    ].join('\n'),
  },
  {
    id: 'openrouter:google/gemini-4-hydrogen:floor',
    provider: 'openrouter',
    model: 'google/gemini-4-hydrogen:floor',
    label: 'Gemini 4 Hydrogen (Flex :floor · Fast Cheap)',
    tier: 'flex',
    contextWindow: 1_048_576,
    inputPerM: 0.75,
    outputPerM: 3.75,
    cacheReadPerM: 0.0375,
    notes: '1M context cheap summarizer & fast coding fallback ($0.75/$3.75/$0.0375).',
    yamlSnippet: [
      '- id: google/gemini-4-hydrogen:floor',
      '  name: Gemini 4 Hydrogen (Flex :floor)',
      '  contextWindow: 1048576',
      '  maxTokens: 65536',
      '  reasoning: true',
    ].join('\n'),
  },
  {
    id: 'openrouter:qwen/qwen3.8-27b',
    provider: 'openrouter',
    model: 'qwen/qwen3.8-27b',
    label: 'Qwen 3.8 27B (Ultra-Cheap Cold Compaction)',
    tier: 'standard',
    contextWindow: 262_144,
    inputPerM: 0.24,
    outputPerM: 2.2,
    cacheReadPerM: 0.05,
    notes: 'Best cold-pause summarizer up to 240k tokens (~6¢ per cold compaction).',
    yamlSnippet: [
      '- id: qwen/qwen3.8-27b',
      '  name: Qwen 3.8 27B',
      '  contextWindow: 262144',
      '  maxTokens: 32768',
    ].join('\n'),
  },
])

/**
 * Bundled offline fallback pricing table (USD per 1M tokens).
 * Used when OpenRouter /api/v1/models has not been synced yet or host is offline.
 */
export const OFFLINE_FALLBACK_PRICING: Readonly<Record<string, Omit<ModelPricing, 'id' | 'source' | 'updatedAt'>>> =
  Object.freeze({
    'google/gemini-4-neon:floor': {
      inputPerM: 1.5,
      outputPerM: 7.5,
      cacheReadPerM: 0.075,
      cacheWritePerM: 1.5,
      contextWindow: 1_048_576,
      tier: 'flex',
    },
    'google/gemini-4-neon': {
      inputPerM: 3.0,
      outputPerM: 15.0,
      cacheReadPerM: 0.15,
      cacheWritePerM: 3.0,
      contextWindow: 1_048_576,
      tier: 'standard',
    },
    'google/gemini-4-hydrogen:floor': {
      inputPerM: 0.75,
      outputPerM: 3.75,
      cacheReadPerM: 0.0375,
      cacheWritePerM: 0.75,
      contextWindow: 1_048_576,
      tier: 'flex',
    },
    'google/gemini-4-hydrogen': {
      inputPerM: 1.5,
      outputPerM: 7.5,
      cacheReadPerM: 0.075,
      cacheWritePerM: 1.5,
      contextWindow: 1_048_576,
      tier: 'standard',
    },
    'google/gemini-4-carbon': {
      inputPerM: 5.0,
      outputPerM: 25.0,
      cacheReadPerM: 0.25,
      cacheWritePerM: 5.0,
      contextWindow: 1_048_576,
      tier: 'standard',
    },
    'qwen/qwen3.8-27b': {
      inputPerM: 0.24,
      outputPerM: 2.2,
      cacheReadPerM: 0.05,
      cacheWritePerM: 0.24,
      contextWindow: 262_144,
      tier: 'standard',
    },
    'deepseek/deepseek-chat': {
      inputPerM: 0.28,
      outputPerM: 0.42,
      cacheReadPerM: 0.028,
      cacheWritePerM: 0.28,
      contextWindow: 131_072,
      tier: 'standard',
    },
  })

/**
 * Returns curated recommendations whose model id is not currently present in `ctx.llm.listModels()`.
 */
export function findMissingRecommendations(
  callableModels: readonly CallableModel[],
): readonly CatalogRecommendation[] {
  const present = new Set(callableModels.map((m) => m.model.toLowerCase()))
  return CURATED_RECOMMENDATIONS.filter((rec) => !present.has(rec.model.toLowerCase()))
}

/**
 * Formats a combined read-only YAML snippet for all missing recommended models.
 */
export function buildCombinedYamlSnippet(recommendations: readonly CatalogRecommendation[]): string {
  if (recommendations.length === 0) return ''
  return [
    '# Paste under your openrouter provider models[] in cordis.patch.yml:',
    ...recommendations.map((r) => r.yamlSnippet),
  ].join('\n')
}
