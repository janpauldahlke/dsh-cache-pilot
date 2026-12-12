import type {
  CachePilotSettings,
  ModelPricing,
  WarmthSnapshot,
} from '../shared/types.ts'
import { estimateCompactionCallCost } from './optimum.ts'

export interface ComputeWarmthInput {
  readonly nowMs: number
  readonly lastRequestAt: number | null
  readonly lastContextTokens: number
  readonly modelSwitched: boolean
  readonly pricing: ModelPricing
  readonly settings: Pick<CachePilotSettings, 'warmAmberSec' | 'warmRedSec'>
}

function round4(n: number): number {
  return Math.round(n * 10_000) / 10_000
}

/**
 * Pure Green / Amber / Red / Blue KV-cache warmth state machine.
 */
export function computeWarmthSnapshot(input: ComputeWarmthInput): WarmthSnapshot {
  const { nowMs, lastRequestAt, lastContextTokens, modelSwitched, pricing, settings } = input
  const ctx = Math.max(0, lastContextTokens)

  if (pricing.tier === 'local') {
    return {
      state: 'blue',
      idleSec: lastRequestAt != null ? Math.max(0, Math.floor((nowMs - lastRequestAt) / 1000)) : 0,
      coldSendUsd: 0,
      warmCompactUsd: 0,
      tier: 'local',
      actionHint: 'local',
      canCompactWarm: false,
    }
  }

  const coldSendUsd = round4((ctx / 1_000_000) * pricing.inputPerM)
  const warmCompactUsd = estimateCompactionCallCost(ctx, pricing, null, true)

  if (modelSwitched && ctx > 0) {
    return {
      state: 'red',
      idleSec: lastRequestAt != null ? Math.max(0, Math.floor((nowMs - lastRequestAt) / 1000)) : 0,
      coldSendUsd,
      warmCompactUsd,
      tier: pricing.tier,
      actionHint: ctx >= 100_000 ? 'compact-cheap' : 'continue',
      canCompactWarm: false,
    }
  }

  if (lastRequestAt == null) {
    return {
      state: 'green',
      idleSec: 0,
      coldSendUsd: 0,
      warmCompactUsd,
      tier: pricing.tier,
      actionHint: 'hot',
      canCompactWarm: false,
    }
  }

  const idleSec = Math.max(0, Math.floor((nowMs - lastRequestAt) / 1000))

  if (idleSec < settings.warmAmberSec) {
    return {
      state: 'green',
      idleSec,
      coldSendUsd: 0,
      warmCompactUsd,
      tier: pricing.tier,
      actionHint: 'hot',
      canCompactWarm: false,
    }
  }

  if (idleSec < settings.warmRedSec) {
    return {
      state: 'amber',
      idleSec,
      coldSendUsd,
      warmCompactUsd,
      tier: pricing.tier,
      actionHint: 'compact-warm',
      canCompactWarm: ctx > 0,
    }
  }

  return {
    state: 'red',
    idleSec,
    coldSendUsd,
    warmCompactUsd,
    tier: pricing.tier,
    actionHint: ctx >= 100_000 ? 'compact-cheap' : 'continue',
    canCompactWarm: false,
  }
}
