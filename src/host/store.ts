import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import {
  DEFAULT_EMA_PRIORS,
  DEFAULT_SETTINGS,
  PLUGIN_NAME,
  resolveEmaStats,
  resolveSettings,
} from '../core/index.ts'
import type {
  CachePilotSettings,
  EmaStats,
  ModelPricing,
  SessionTelemetry,
} from '../shared/types.ts'
import type { ObserverErrorTracker } from './host-kit.ts'

export interface SpendEntry {
  readonly ts: number
  readonly usd: number
}

export interface PersistedTelemetry {
  readonly ema: EmaStats
  readonly spendLog: readonly SpendEntry[]
}

export interface PersistedPricingCache {
  readonly updatedAt: string | null
  readonly models: Record<string, ModelPricing>
}

const WEEKEND_WINDOW_MS = 72 * 3600 * 1000
const RETENTION_WINDOW_MS = 14 * 24 * 3600 * 1000

function safeReadJson<T>(filePath: string, tracker?: ObserverErrorTracker): T | null {
  if (!existsSync(filePath)) return null
  try {
    return JSON.parse(readFileSync(filePath, 'utf8')) as T
  } catch (err) {
    tracker?.record(`store.read(${filePath})`, err)
    return null
  }
}

function atomicWriteJson(filePath: string, data: unknown, tracker?: ObserverErrorTracker): void {
  try {
    const dir = join(filePath, '..')
    mkdirSync(dir, { recursive: true })
    const tmp = `${filePath}.${process.pid}.tmp`
    writeFileSync(tmp, JSON.stringify(data, null, 2) + '\n', 'utf8')
    renameSync(tmp, filePath)
  } catch (err) {
    tracker?.record(`store.write(${filePath})`, err)
  }
}

export function resolveVaultDir(baseDir?: string | null): string {
  if (typeof baseDir === 'string' && baseDir.trim() && baseDir.trim() !== '/') {
    return join(baseDir.trim(), '.dsh', 'storages', PLUGIN_NAME)
  }
  const envDir = process.env.DSH_CACHE_PILOT_DIR
  if (typeof envDir === 'string' && envDir.trim()) {
    return envDir.trim()
  }
  const dshHome = process.env.DSH_HOME
  if (typeof dshHome === 'string' && dshHome.trim()) {
    return join(dshHome.trim(), 'storages', PLUGIN_NAME)
  }
  return join(homedir(), '.dsh', 'storages', PLUGIN_NAME)
}

export class CachePilotStore {
  readonly vaultDir: string
  private readonly settingsPath: string
  private readonly telemetryPath: string
  private readonly pricingPath: string
  private readonly tracker?: ObserverErrorTracker

  private settings: CachePilotSettings
  private ema: EmaStats
  private spendLog: SpendEntry[]
  private pricingCache: PersistedPricingCache
  private readonly sessions = new Map<string, SessionTelemetry>()
  private lastActiveSessionId: string | null = null

  constructor(opts: {
    vaultDir?: string | null
    initialConfig?: Record<string, unknown> | null
    tracker?: ObserverErrorTracker
  }) {
    this.vaultDir = opts.vaultDir ? opts.vaultDir : resolveVaultDir()
    this.settingsPath = join(this.vaultDir, 'settings.json')
    this.telemetryPath = join(this.vaultDir, 'telemetry.json')
    this.pricingPath = join(this.vaultDir, 'pricing-cache.json')
    this.tracker = opts.tracker

    const persistedSettings = safeReadJson<Record<string, unknown>>(this.settingsPath, this.tracker)
    this.settings = resolveSettings({
      ...DEFAULT_SETTINGS,
      ...(opts.initialConfig ?? {}),
      ...(persistedSettings ?? {}),
    })

    const persistedTelemetry = safeReadJson<Partial<PersistedTelemetry>>(this.telemetryPath, this.tracker)
    this.ema = resolveEmaStats(persistedTelemetry?.ema ?? DEFAULT_EMA_PRIORS)
    this.spendLog = Array.isArray(persistedTelemetry?.spendLog)
      ? persistedTelemetry.spendLog.filter(
          (e): e is SpendEntry =>
            Boolean(e) &&
            typeof e.ts === 'number' &&
            Number.isFinite(e.ts) &&
            typeof e.usd === 'number' &&
            Number.isFinite(e.usd) &&
            e.usd >= 0,
        )
      : []

    const persistedPricing = safeReadJson<Partial<PersistedPricingCache>>(this.pricingPath, this.tracker)
    this.pricingCache = {
      updatedAt: typeof persistedPricing?.updatedAt === 'string' ? persistedPricing.updatedAt : null,
      models:
        persistedPricing?.models && typeof persistedPricing.models === 'object'
          ? persistedPricing.models
          : {},
    }
  }

  getSettings(): CachePilotSettings {
    return this.settings
  }

  saveSettings(next: CachePilotSettings): void {
    this.settings = next
    atomicWriteJson(this.settingsPath, next, this.tracker)
  }

  getEma(): EmaStats {
    return this.ema
  }

  setEma(next: EmaStats): void {
    this.ema = next
    this.persistTelemetry()
  }

  recordSpend(usd: number, nowMs = Date.now()): void {
    if (!Number.isFinite(usd) || usd <= 0) return
    this.spendLog.push({ ts: nowMs, usd })
    const cutoff = nowMs - RETENTION_WINDOW_MS
    if (this.spendLog.length > 200) {
      this.spendLog = this.spendLog.filter((e) => e.ts >= cutoff)
    }
    this.persistTelemetry()
  }

  getRollingWeekendUsd(nowMs = Date.now()): number {
    const cutoff = nowMs - WEEKEND_WINDOW_MS
    let sum = 0
    for (const entry of this.spendLog) {
      if (entry.ts >= cutoff) sum += entry.usd
    }
    return Math.round(sum * 10_000) / 10_000
  }

  getPricingCache(): PersistedPricingCache {
    return this.pricingCache
  }

  savePricingCache(next: PersistedPricingCache): void {
    this.pricingCache = next
    atomicWriteJson(this.pricingPath, next, this.tracker)
  }

  getSession(sessionId: string): SessionTelemetry | undefined {
    return this.sessions.get(sessionId)
  }

  upsertSession(telemetry: SessionTelemetry): void {
    this.sessions.set(telemetry.sessionId, telemetry)
    this.lastActiveSessionId = telemetry.sessionId
  }

  getActiveSession(preferredSessionId?: string | null): SessionTelemetry | null {
    const cleanId = typeof preferredSessionId === 'string' ? preferredSessionId.trim() : ''
    if (cleanId) {
      // Strictly isolate per-chat telemetry: never leak another chat's model or spend
      return this.sessions.get(cleanId) ?? null
    }
    if (this.lastActiveSessionId && this.sessions.has(this.lastActiveSessionId)) {
      return this.sessions.get(this.lastActiveSessionId) ?? null
    }
    return null
  }

  getSessionCount(): number {
    return this.sessions.size
  }

  private persistTelemetry(): void {
    atomicWriteJson(
      this.telemetryPath,
      { ema: this.ema, spendLog: this.spendLog } satisfies PersistedTelemetry,
      this.tracker,
    )
  }
}
