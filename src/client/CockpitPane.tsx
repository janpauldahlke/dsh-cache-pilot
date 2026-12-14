import { useState } from 'react'
import type * as React from 'react'
import type { CompactionPolicy, NextCompactionOverride, UiMode } from '../shared/types.ts'
import { useCachePilotLocale } from './i18n.ts'
import { OptimumRadial } from './OptimumRadial.tsx'
import { useCachePilot } from './useCachePilot.ts'

export interface CockpitPaneProps {
  readonly sessionId?: string | null
}

function fmtUsd(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '$0.00'
  if (n < 0.01) return `$${n.toFixed(4)}`
  return `$${n.toFixed(2)}`
}

export function CockpitPane({ sessionId }: CockpitPaneProps): React.JSX.Element {
  const t = useCachePilotLocale()
  const {
    state,
    loading,
    error,
    syncing,
    updateSettings,
    syncPricing,
    overrideGuard,
    setNextCompactionOverride,
  } = useCachePilot(sessionId)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const handleCopy = async (id: string, snippet: string) => {
    try {
      await navigator.clipboard.writeText(snippet)
      setCopiedId(id)
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800)
    } catch {
      /* clipboard may be unavailable in restricted contexts */
    }
  }

  if (loading && !state) {
    return (
      <div style={{ padding: 14, fontSize: 12.5, opacity: 0.75 }}>
        {t.plugin.title}…
      </div>
    )
  }

  if (!state) {
    return (
      <div style={{ padding: 14, fontSize: 12.5 }}>
        <strong>{t.plugin.title}</strong>
        <p style={{ opacity: 0.75 }}>{error ?? 'Unavailable'}</p>
      </div>
    )
  }

  const {
    settings,
    activeSession,
    warmth,
    rollingWeekendUsd,
    ema,
    optimum,
    guard,
    nextCompactionOverride,
    callableModels,
    missingRecommendations,
  } = state
  const weekendPct = Math.min(100, Math.round((rollingWeekendUsd / Math.max(1, settings.weekendBudgetUsd)) * 100))

  const selectStyle: React.CSSProperties = {
    width: '100%',
    padding: '5px 7px',
    borderRadius: 6,
    border: '1px solid color-mix(in srgb, currentColor 24%, transparent)',
    background: 'transparent',
    color: 'inherit',
    fontSize: 12,
    marginTop: 3,
  }

  return (
    <div
      style={{
        padding: 12,
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        fontSize: 12,
        color: 'inherit',
      }}
    >
      {/* Runaway Circuit Breaker Tripped Banner */}
      {guard?.tripped && (
        <section
          role="alert"
          style={{
            border: '1px solid #dc2626',
            borderRadius: 10,
            padding: 12,
            background: 'color-mix(in srgb, #dc2626 12%, transparent)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <strong style={{ fontSize: 12.5, color: '#dc2626' }}>{t.guard.trippedTitle}</strong>
          <div style={{ fontSize: 11.5 }}>{guard.tripped.message}</div>
          <button
            type="button"
            onClick={() => void overrideGuard(5)}
            style={{
              alignSelf: 'flex-start',
              padding: '5px 10px',
              fontSize: 11.5,
              fontWeight: 600,
              borderRadius: 6,
              cursor: 'pointer',
              border: '1px solid #dc2626',
              background: '#dc2626',
              color: '#ffffff',
            }}
          >
            {t.guard.resumeOverride}
          </button>
        </section>
      )}

      {/* Top Telemetry Summary */}
      <section
        style={{
          border: '1px solid color-mix(in srgb, currentColor 16%, transparent)',
          borderRadius: 10,
          padding: 12,
          background: 'color-mix(in srgb, currentColor 3%, transparent)',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
          <strong style={{ fontSize: 13 }}>{t.plugin.title}</strong>
          <button
            type="button"
            disabled={syncing}
            onClick={() => void syncPricing(true)}
            style={{
              padding: '3px 8px',
              fontSize: 11,
              borderRadius: 6,
              cursor: syncing ? 'wait' : 'pointer',
              border: '1px solid color-mix(in srgb, currentColor 24%, transparent)',
              background: 'color-mix(in srgb, currentColor 6%, transparent)',
              color: 'inherit',
            }}
          >
            {syncing ? t.actions.syncing : t.actions.syncPricing}
          </button>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 8,
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          <div>
            <div style={{ fontSize: 10.5, opacity: 0.7 }}>{t.warmth.session}</div>
            <strong style={{ fontSize: 15 }}>{fmtUsd(activeSession?.totalCostUsd ?? 0)}</strong>
            <div style={{ fontSize: 10, opacity: 0.7 }}>
              {t.warmth.uncached} {fmtUsd(activeSession?.uncachedCostUsd ?? 0)} · {t.warmth.cached}{' '}
              {fmtUsd(activeSession?.cachedCostUsd ?? 0)} · {t.warmth.output}{' '}
              {fmtUsd(activeSession?.outputCostUsd ?? 0)}
            </div>
          </div>
          <div>
            <div style={{ fontSize: 10.5, opacity: 0.7 }}>{t.warmth.weekend}</div>
            <strong style={{ fontSize: 15 }}>
              {fmtUsd(rollingWeekendUsd)} <span style={{ fontSize: 11, opacity: 0.65 }}>/ ${settings.weekendBudgetUsd}</span>
            </strong>
            <div
              style={{
                height: 5,
                marginTop: 4,
                borderRadius: 999,
                background: 'color-mix(in srgb, currentColor 14%, transparent)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${weekendPct}%`,
                  height: '100%',
                  background: weekendPct > 85 ? '#dc2626' : '#16a34a',
                }}
              />
            </div>
          </div>
        </div>

        {warmth.state === 'red' && warmth.coldSendUsd > 0 && (
          <div
            style={{
              marginTop: 8,
              padding: '6px 8px',
              borderRadius: 6,
              border: '1px solid #dc2626',
              fontSize: 11.5,
            }}
          >
            <strong>{t.warmth.coldSend}: ~{fmtUsd(warmth.coldSendUsd)}</strong> — {t.warmth.hintCompactCheap}
          </div>
        )}
      </section>

      {/* Closed-Form EOQ Optimum Radial */}
      <OptimumRadial
        optimum={optimum}
        settings={settings}
        currentContextTokens={activeSession?.lastContextTokens ?? 0}
        onUpdateSettings={(patch) => void updateSettings(patch)}
      />

      {/* Smart Compaction Router & Callable Model Pickers */}
      <section
        style={{
          border: '1px solid color-mix(in srgb, currentColor 16%, transparent)',
          borderRadius: 10,
          padding: 12,
          background: 'color-mix(in srgb, currentColor 3%, transparent)',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <div>
          <strong style={{ fontSize: 12.5 }}>{t.router.title}</strong>
          <div style={{ fontSize: 10.5, opacity: 0.7 }}>{t.router.thinkingPinned}</div>
          {ema.compactionDurationSec != null && (
            <div style={{ fontSize: 10.5, opacity: 0.78, marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>
              {t.router.compactionSpeed}: ~{ema.compactionDurationSec.toFixed(1)}s
              {ema.compactionTokPerSec != null ? ` (${Math.round(ema.compactionTokPerSec)} tok/s)` : ''}
            </div>
          )}
        </div>

        <label style={{ fontSize: 11.5 }}>
          {t.router.policy}
          <select
            value={settings.policy}
            onChange={(e) => void updateSettings({ policy: e.target.value as CompactionPolicy })}
            style={selectStyle}
          >
            <option value="smart-auto">{t.router.smartAuto}</option>
            <option value="local-first">{t.router.localFirst}</option>
            <option value="pinned">{t.router.pinned}</option>
          </select>
        </label>

        {/* One-Shot Next-Compaction Steer */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={{ fontSize: 11.5 }}>{t.router.nextCompaction}</span>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 4 }}>
            {(
              [
                ['auto', t.router.nextAuto],
                ['local', t.router.nextLocal],
                ['cheap', t.router.nextCheap],
                ['self', t.router.nextSelf],
              ] as readonly [NextCompactionOverride, string][]
            ).map(([mode, label]) => {
              const active = (nextCompactionOverride ?? 'auto') === mode
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => void setNextCompactionOverride(mode)}
                  style={{
                    padding: '4px 6px',
                    fontSize: 11,
                    fontWeight: active ? 700 : 500,
                    borderRadius: 6,
                    cursor: 'pointer',
                    border: active
                      ? '1px solid #2563eb'
                      : '1px solid color-mix(in srgb, currentColor 22%, transparent)',
                    background: active
                      ? 'color-mix(in srgb, #2563eb 18%, transparent)'
                      : 'transparent',
                    color: 'inherit',
                  }}
                >
                  {label}
                </button>
              )
            })}
          </div>
        </div>

        <label style={{ fontSize: 11.5 }}>
          {t.router.normalModel}
          <select
            value={settings.normalModelId}
            onChange={(e) => void updateSettings({ normalModelId: e.target.value })}
            style={selectStyle}
          >
            <option value="">{t.router.autoDetect}</option>
            {callableModels.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>

        <label style={{ fontSize: 11.5 }}>
          {t.router.compactionModel}
          <select
            value={settings.compactionModelId}
            onChange={(e) => void updateSettings({ compactionModelId: e.target.value })}
            style={selectStyle}
          >
            <option value="">{t.router.none}</option>
            {callableModels.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>

        <label style={{ fontSize: 11.5 }}>
          {t.router.localModel}
          <select
            value={settings.localModelId}
            onChange={(e) => void updateSettings({ localModelId: e.target.value })}
            style={selectStyle}
          >
            <option value="">{t.router.none}</option>
            {callableModels
              .filter((m) => m.isLocal)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
          </select>
        </label>

        <label style={{ fontSize: 11.5 }}>
          {t.actions.uiMode}
          <select
            value={settings.uiMode}
            onChange={(e) => void updateSettings({ uiMode: e.target.value as UiMode })}
            style={selectStyle}
          >
            <option value="full">{t.actions.modeFull}</option>
            <option value="pill">{t.actions.modePill}</option>
            <option value="headless">{t.actions.modeHeadless}</option>
            <option value="off">{t.actions.modeOff}</option>
          </select>
        </label>
      </section>

      {/* Runaway Circuit Breaker Controls */}
      <section
        style={{
          border: '1px solid color-mix(in srgb, currentColor 16%, transparent)',
          borderRadius: 10,
          padding: 12,
          background: 'color-mix(in srgb, currentColor 3%, transparent)',
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong style={{ fontSize: 12.5 }}>{t.guard.title}</strong>
          <button
            type="button"
            onClick={() => void updateSettings({ guardEnabled: !settings.guardEnabled })}
            style={{
              padding: '3px 8px',
              fontSize: 11,
              fontWeight: 600,
              borderRadius: 6,
              cursor: 'pointer',
              border: settings.guardEnabled
                ? '1px solid #16a34a'
                : '1px solid color-mix(in srgb, currentColor 24%, transparent)',
              background: settings.guardEnabled
                ? 'color-mix(in srgb, #16a34a 15%, transparent)'
                : 'transparent',
              color: 'inherit',
            }}
          >
            {settings.guardEnabled ? t.guard.enabled : t.guard.disabled}
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <label style={{ fontSize: 11 }}>
            {t.guard.turnCap}
            <input
              type="number"
              min={0}
              max={1000}
              step={1}
              value={settings.maxTurnSpendUsd}
              onChange={(e) => {
                const v = Number(e.target.value)
                if (Number.isFinite(v) && v >= 0 && v <= 1000) {
                  void updateSettings({ maxTurnSpendUsd: v })
                }
              }}
              style={selectStyle}
            />
          </label>
          <label style={{ fontSize: 11 }}>
            {t.guard.sessionCap}
            <input
              type="number"
              min={0}
              max={10000}
              step={1}
              value={settings.maxSessionSpendUsd}
              onChange={(e) => {
                const v = Number(e.target.value)
                if (Number.isFinite(v) && v >= 0 && v <= 10000) {
                  void updateSettings({ maxSessionSpendUsd: v })
                }
              }}
              style={selectStyle}
            />
          </label>
        </div>
      </section>

      {/* Read-Only Copy :floor YAML Helper */}
      {missingRecommendations.length > 0 && (
        <section
          style={{
            border: '1px solid color-mix(in srgb, currentColor 16%, transparent)',
            borderRadius: 10,
            padding: 12,
            background: 'color-mix(in srgb, currentColor 3%, transparent)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <strong style={{ fontSize: 12 }}>{t.catalog.title}</strong>
          {missingRecommendations.map((rec) => (
            <div
              key={rec.id}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
                padding: '6px 8px',
                borderRadius: 6,
                background: 'color-mix(in srgb, currentColor 4%, transparent)',
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600, fontSize: 11.5 }}>{rec.label}</div>
                <div style={{ fontSize: 10.5, opacity: 0.72 }}>{rec.notes}</div>
              </div>
              <button
                type="button"
                onClick={() => void handleCopy(rec.id, rec.yamlSnippet)}
                style={{
                  flexShrink: 0,
                  padding: '4px 8px',
                  fontSize: 11,
                  fontWeight: 600,
                  borderRadius: 6,
                  cursor: 'pointer',
                  border: '1px solid color-mix(in srgb, currentColor 24%, transparent)',
                  background: 'transparent',
                  color: 'inherit',
                }}
              >
                {copiedId === rec.id ? t.catalog.copied : t.catalog.copyYaml}
              </button>
            </div>
          ))}
        </section>
      )}
    </div>
  )
}
