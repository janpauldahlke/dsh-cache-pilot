import type {
  CachePilotSettings,
  CompactionPolicy,
  ControlMode,
  NextCompactionOverride,
  UiMode,
} from '../shared/types.ts'

export const UI_MODES: readonly UiMode[] = ['off', 'headless', 'pill', 'full']
export const COMPACTION_POLICIES: readonly CompactionPolicy[] = ['smart-auto', 'local-first', 'pinned']
export const NEXT_COMPACTION_OVERRIDES: readonly NextCompactionOverride[] = ['auto', 'local', 'cheap', 'self']
export const CONTROL_MODES: readonly ControlMode[] = ['manual', 'auto']

export const DEFAULT_SETTINGS: CachePilotSettings = Object.freeze({
  uiMode: 'full',
  policy: 'smart-auto',
  controlMode: 'manual',
  manualThresholdTokens: 160_000,
  coherenceBias: 0.5,
  normalModelId: '',
  compactionModelId: '',
  localModelId: '',
  localContextBudgetTokens: 64_000,
  weekendBudgetUsd: 20,
  warmAmberSec: 150,
  warmRedSec: 240,
  guardEnabled: true,
  maxTurnSpendUsd: 3,
  maxSessionSpendUsd: 15,
})

export class ConfigValidationError extends Error {
  readonly field: string
  constructor(field: string, message: string) {
    super(`Invalid setting "${field}": ${message}`)
    this.name = 'ConfigValidationError'
    this.field = field
  }
}

function isOneOf<T extends string>(value: unknown, allowed: readonly T[]): value is T {
  return typeof value === 'string' && (allowed as readonly string[]).includes(value)
}

function isFinitePositive(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
}

/**
 * Fail-open normalizer used when reading persisted vault files or Cordis config.
 */
export function resolveSettings(raw?: Record<string, unknown> | Partial<CachePilotSettings> | null): CachePilotSettings {
  const src = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const warmAmberSec = isFinitePositive(src.warmAmberSec) ? Math.round(src.warmAmberSec) : DEFAULT_SETTINGS.warmAmberSec
  const rawRed = isFinitePositive(src.warmRedSec) ? Math.round(src.warmRedSec) : DEFAULT_SETTINGS.warmRedSec
  const warmRedSec = rawRed > warmAmberSec ? rawRed : Math.max(warmAmberSec + 30, DEFAULT_SETTINGS.warmRedSec)

  const coherenceBias =
    typeof src.coherenceBias === 'number' && Number.isFinite(src.coherenceBias)
      ? Math.min(1, Math.max(0, src.coherenceBias))
      : DEFAULT_SETTINGS.coherenceBias

  const manualThresholdTokens =
    isFinitePositive(src.manualThresholdTokens)
      ? Math.min(900_000, Math.max(24_000, Math.round(src.manualThresholdTokens)))
      : DEFAULT_SETTINGS.manualThresholdTokens

  const localContextBudgetTokens =
    isFinitePositive(src.localContextBudgetTokens)
      ? Math.min(512_000, Math.max(8_000, Math.round(src.localContextBudgetTokens)))
      : DEFAULT_SETTINGS.localContextBudgetTokens

  const weekendBudgetUsd =
    typeof src.weekendBudgetUsd === 'number' && Number.isFinite(src.weekendBudgetUsd) && src.weekendBudgetUsd >= 1
      ? Math.round(src.weekendBudgetUsd * 100) / 100
      : DEFAULT_SETTINGS.weekendBudgetUsd

  const guardEnabled = typeof src.guardEnabled === 'boolean' ? src.guardEnabled : DEFAULT_SETTINGS.guardEnabled

  const maxTurnSpendUsd =
    typeof src.maxTurnSpendUsd === 'number' && Number.isFinite(src.maxTurnSpendUsd) && src.maxTurnSpendUsd >= 0
      ? Math.min(1_000, Math.round(src.maxTurnSpendUsd * 100) / 100)
      : DEFAULT_SETTINGS.maxTurnSpendUsd

  const maxSessionSpendUsd =
    typeof src.maxSessionSpendUsd === 'number' &&
    Number.isFinite(src.maxSessionSpendUsd) &&
    src.maxSessionSpendUsd >= 0
      ? Math.min(10_000, Math.round(src.maxSessionSpendUsd * 100) / 100)
      : DEFAULT_SETTINGS.maxSessionSpendUsd

  return {
    uiMode: isOneOf(src.uiMode, UI_MODES) ? src.uiMode : DEFAULT_SETTINGS.uiMode,
    policy: isOneOf(src.policy, COMPACTION_POLICIES) ? src.policy : DEFAULT_SETTINGS.policy,
    controlMode: isOneOf(src.controlMode, CONTROL_MODES) ? src.controlMode : DEFAULT_SETTINGS.controlMode,
    manualThresholdTokens,
    coherenceBias,
    normalModelId: typeof src.normalModelId === 'string' ? src.normalModelId.trim() : DEFAULT_SETTINGS.normalModelId,
    compactionModelId:
      typeof src.compactionModelId === 'string' ? src.compactionModelId.trim() : DEFAULT_SETTINGS.compactionModelId,
    localModelId: typeof src.localModelId === 'string' ? src.localModelId.trim() : DEFAULT_SETTINGS.localModelId,
    localContextBudgetTokens,
    weekendBudgetUsd,
    warmAmberSec,
    warmRedSec,
    guardEnabled,
    maxTurnSpendUsd,
    maxSessionSpendUsd,
  }
}

/**
 * Fail-loud validator for HTTP `POST /api/cache-pilot/settings`.
 * Returns the merged, validated `CachePilotSettings` or throws `ConfigValidationError`.
 */
export function validateSettingsPatch(
  current: CachePilotSettings,
  patch: Record<string, unknown>,
): CachePilotSettings {
  if (!patch || typeof patch !== 'object' || Array.isArray(patch)) {
    throw new ConfigValidationError('body', 'Settings patch must be a JSON object')
  }

  const next: Record<string, unknown> = { ...current }

  if ('uiMode' in patch) {
    if (!isOneOf(patch.uiMode, UI_MODES)) {
      throw new ConfigValidationError('uiMode', `must be one of ${UI_MODES.join(', ')}`)
    }
    next.uiMode = patch.uiMode
  }

  if ('policy' in patch) {
    if (!isOneOf(patch.policy, COMPACTION_POLICIES)) {
      throw new ConfigValidationError('policy', `must be one of ${COMPACTION_POLICIES.join(', ')}`)
    }
    next.policy = patch.policy
  }

  if ('controlMode' in patch) {
    if (!isOneOf(patch.controlMode, CONTROL_MODES)) {
      throw new ConfigValidationError('controlMode', `must be one of ${CONTROL_MODES.join(', ')}`)
    }
    next.controlMode = patch.controlMode
  }

  if ('manualThresholdTokens' in patch) {
    if (
      typeof patch.manualThresholdTokens !== 'number' ||
      !Number.isFinite(patch.manualThresholdTokens) ||
      patch.manualThresholdTokens < 24_000 ||
      patch.manualThresholdTokens > 900_000
    ) {
      throw new ConfigValidationError('manualThresholdTokens', 'must be a finite number between 24000 and 900000')
    }
    next.manualThresholdTokens = Math.round(patch.manualThresholdTokens)
  }

  if ('coherenceBias' in patch) {
    if (
      typeof patch.coherenceBias !== 'number' ||
      !Number.isFinite(patch.coherenceBias) ||
      patch.coherenceBias < 0 ||
      patch.coherenceBias > 1
    ) {
      throw new ConfigValidationError('coherenceBias', 'must be a finite number between 0 and 1')
    }
    next.coherenceBias = patch.coherenceBias
  }

  for (const key of ['normalModelId', 'compactionModelId', 'localModelId'] as const) {
    if (key in patch) {
      if (typeof patch[key] !== 'string') {
        throw new ConfigValidationError(key, 'must be a string')
      }
      next[key] = patch[key].trim()
    }
  }

  if ('localContextBudgetTokens' in patch) {
    if (
      typeof patch.localContextBudgetTokens !== 'number' ||
      !Number.isFinite(patch.localContextBudgetTokens) ||
      patch.localContextBudgetTokens < 8_000 ||
      patch.localContextBudgetTokens > 512_000
    ) {
      throw new ConfigValidationError('localContextBudgetTokens', 'must be between 8000 and 512000')
    }
    next.localContextBudgetTokens = Math.round(patch.localContextBudgetTokens)
  }

  if ('weekendBudgetUsd' in patch) {
    if (
      typeof patch.weekendBudgetUsd !== 'number' ||
      !Number.isFinite(patch.weekendBudgetUsd) ||
      patch.weekendBudgetUsd < 1 ||
      patch.weekendBudgetUsd > 10_000
    ) {
      throw new ConfigValidationError('weekendBudgetUsd', 'must be between 1 and 10000')
    }
    next.weekendBudgetUsd = Math.round(patch.weekendBudgetUsd * 100) / 100
  }

  if ('warmAmberSec' in patch) {
    if (
      typeof patch.warmAmberSec !== 'number' ||
      !Number.isFinite(patch.warmAmberSec) ||
      patch.warmAmberSec < 30 ||
      patch.warmAmberSec > 3600
    ) {
      throw new ConfigValidationError('warmAmberSec', 'must be between 30 and 3600 seconds')
    }
    next.warmAmberSec = Math.round(patch.warmAmberSec)
  }

  if ('warmRedSec' in patch) {
    if (
      typeof patch.warmRedSec !== 'number' ||
      !Number.isFinite(patch.warmRedSec) ||
      patch.warmRedSec < 60 ||
      patch.warmRedSec > 7200
    ) {
      throw new ConfigValidationError('warmRedSec', 'must be between 60 and 7200 seconds')
    }
    next.warmRedSec = Math.round(patch.warmRedSec)
  }

  if ((next.warmRedSec as number) <= (next.warmAmberSec as number)) {
    throw new ConfigValidationError('warmRedSec', 'must be strictly greater than warmAmberSec')
  }

  if ('guardEnabled' in patch) {
    if (typeof patch.guardEnabled !== 'boolean') {
      throw new ConfigValidationError('guardEnabled', 'must be a boolean')
    }
    next.guardEnabled = patch.guardEnabled
  }

  if ('maxTurnSpendUsd' in patch) {
    if (
      typeof patch.maxTurnSpendUsd !== 'number' ||
      !Number.isFinite(patch.maxTurnSpendUsd) ||
      patch.maxTurnSpendUsd < 0 ||
      patch.maxTurnSpendUsd > 1_000
    ) {
      throw new ConfigValidationError('maxTurnSpendUsd', 'must be between 0 and 1000')
    }
    next.maxTurnSpendUsd = Math.round(patch.maxTurnSpendUsd * 100) / 100
  }

  if ('maxSessionSpendUsd' in patch) {
    if (
      typeof patch.maxSessionSpendUsd !== 'number' ||
      !Number.isFinite(patch.maxSessionSpendUsd) ||
      patch.maxSessionSpendUsd < 0 ||
      patch.maxSessionSpendUsd > 10_000
    ) {
      throw new ConfigValidationError('maxSessionSpendUsd', 'must be between 0 and 10000')
    }
    next.maxSessionSpendUsd = Math.round(patch.maxSessionSpendUsd * 100) / 100
  }

  return resolveSettings(next)
}
