import type * as React from 'react'
import type { WarmthState } from '../shared/types.ts'
import { useCachePilotLocale } from './i18n.ts'
import { useCachePilot } from './useCachePilot.ts'

export interface CacheWarmthPillProps {
  readonly onOpen: () => void
  readonly sessionId?: string | null
}

const DOT_COLOR: Record<WarmthState, string> = {
  green: '#16a34a',
  amber: '#d97706',
  red: '#dc2626',
  blue: '#2563eb',
}

function formatUsd(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '$0.00'
  if (n < 0.01) return `$${n.toFixed(4)}`
  return `$${n.toFixed(2)}`
}

function formatIdle(sec: number): string {
  if (sec < 60) return `${sec}s`
  const m = Math.floor(sec / 60)
  const s = sec % 60
  return s > 0 ? `${m}m${s}s` : `${m}m`
}

export function CacheWarmthPill({ onOpen, sessionId }: CacheWarmthPillProps): React.JSX.Element | null {
  const t = useCachePilotLocale()
  const { state, nowMs } = useCachePilot(sessionId, { tickMs: 5_000 })

  if (!state) return null
  if (state.settings.uiMode === 'headless' || state.settings.uiMode === 'off') return null

  const { warmth, activeSession, rollingWeekendUsd, settings, guard } = state
  const isTripped = Boolean(guard?.tripped)
  const liveIdleSec =
    activeSession?.lastRequestAt != null
      ? Math.max(warmth.idleSec, Math.floor((nowMs - activeSession.lastRequestAt) / 1000))
      : warmth.idleSec

  // Live visual state upgrade between polls so the pill turns amber/red on the exact second
  let liveState: WarmthState = warmth.state
  if (liveState !== 'blue' && activeSession?.lastRequestAt != null) {
    if (liveIdleSec >= settings.warmRedSec) liveState = 'red'
    else if (liveIdleSec >= settings.warmAmberSec) liveState = 'amber'
  }

  const dot = DOT_COLOR[liveState]
  const stateLabel = t.warmth[liveState]
  const sessionUsd = activeSession?.totalCostUsd ?? 0
  const tierShort = warmth.tier === 'flex' ? ':floor' : warmth.tier === 'local' ? 'Local' : 'Std'

  const hintText =
    warmth.actionHint === 'hot'
      ? t.warmth.hintHot
      : warmth.actionHint === 'compact-warm'
        ? t.warmth.hintCompactWarm
        : warmth.actionHint === 'compact-cheap'
          ? t.warmth.hintCompactCheap
          : warmth.actionHint === 'local'
            ? t.warmth.hintLocal
            : t.warmth.hintContinue

  const tooltipLines = [
    `${t.plugin.title} · ${stateLabel} (${formatIdle(liveIdleSec)}) · ${t.tier[warmth.tier]}`,
    `${t.warmth.session}: ${formatUsd(sessionUsd)} (${t.warmth.uncached} ${formatUsd(activeSession?.uncachedCostUsd ?? 0)} / ${t.warmth.cached} ${formatUsd(activeSession?.cachedCostUsd ?? 0)} / ${t.warmth.output} ${formatUsd(activeSession?.outputCostUsd ?? 0)})`,
    `${t.warmth.weekend}: ${formatUsd(rollingWeekendUsd)} / $${settings.weekendBudgetUsd.toFixed(0)}`,
    liveState === 'red' && warmth.coldSendUsd > 0
      ? `${t.warmth.coldSend}: ~${formatUsd(warmth.coldSendUsd)}`
      : liveState === 'amber' && warmth.warmCompactUsd > 0
        ? `${t.warmth.warmCompact}: ~${formatUsd(warmth.warmCompactUsd)}`
        : '',
    isTripped && guard?.tripped ? `${t.guard.trippedTitle}: ${guard.tripped.message}` : '',
    hintText,
  ].filter(Boolean)

  const extraTag =
    liveState === 'red' && warmth.coldSendUsd > 0
      ? ` · ${formatUsd(warmth.coldSendUsd)}`
      : liveState === 'amber' && warmth.warmCompactUsd > 0
        ? ` · ~${formatUsd(warmth.warmCompactUsd)}`
        : ''

  const canOpenPane = settings.uiMode === 'full'

  return (
    <button
      type="button"
      onClick={canOpenPane ? onOpen : undefined}
      title={tooltipLines.join('\n')}
      aria-label={`${t.plugin.title}: ${stateLabel} ${formatUsd(sessionUsd)}`}
      data-cache-pilot-pill={liveState}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: 5,
        fontSize: 11.5,
        fontWeight: 600,
        letterSpacing: '0.02em',
        whiteSpace: 'nowrap',
        padding: '1px 8px',
        borderRadius: 999,
        border: isTripped
          ? '1px solid #dc2626'
          : '1px solid color-mix(in srgb, currentColor 22%, transparent)',
        background: isTripped
          ? 'color-mix(in srgb, #dc2626 16%, transparent)'
          : 'color-mix(in srgb, currentColor 6%, transparent)',
        color: 'inherit',
        fontVariantNumeric: 'tabular-nums',
        cursor: canOpenPane ? 'pointer' : 'default',
      }}
    >
      <span
        aria-hidden
        style={{
          width: 7,
          height: 7,
          borderRadius: '50%',
          background: isTripped ? '#dc2626' : dot,
          display: 'inline-block',
          boxShadow: isTripped
            ? '0 0 6px #dc2626'
            : liveState === 'green' || liveState === 'blue'
              ? `0 0 5px ${dot}`
              : 'none',
          flexShrink: 0,
        }}
      />
      <span>{isTripped ? t.guard.trippedBadge : stateLabel}</span>
      <span style={{ opacity: 0.72 }}>{formatUsd(sessionUsd)}</span>
      <span style={{ opacity: 0.58, fontSize: 10.5 }}>{tierShort}{extraTag}</span>
    </button>
  )
}
