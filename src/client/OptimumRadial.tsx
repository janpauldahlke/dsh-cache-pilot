import { useEffect, useRef, useState } from 'react'
import type * as React from 'react'
import type { CachePilotSettings, OptimumResult } from '../shared/types.ts'
import { useCachePilotLocale } from './i18n.ts'

export interface OptimumRadialProps {
  readonly optimum: OptimumResult
  readonly settings: CachePilotSettings
  readonly currentContextTokens: number
  readonly onUpdateSettings: (patch: Partial<CachePilotSettings>) => void
}

const DIAL_MIN = 48_000
const DIAL_MAX = 500_000

function polar(cx: number, cy: number, r: number, angleDeg: number): { x: number; y: number } {
  const rad = ((angleDeg - 90) * Math.PI) / 180
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) }
}

function arcPath(cx: number, cy: number, r: number, startDeg: number, endDeg: number): string {
  const s = polar(cx, cy, r, startDeg)
  const e = polar(cx, cy, r, endDeg)
  const large = Math.abs(endDeg - startDeg) > 180 ? 1 : 0
  return `M ${s.x.toFixed(1)} ${s.y.toFixed(1)} A ${r} ${r} 0 ${large} 1 ${e.x.toFixed(1)} ${e.y.toFixed(1)}`
}

function tokensToAngle(tokens: number): number {
  const ratio = Math.min(1, Math.max(0, (tokens - DIAL_MIN) / (DIAL_MAX - DIAL_MIN)))
  return -120 + ratio * 240
}

function fmtK(tokens: number): string {
  return `${Math.round(tokens / 1000)}k`
}

export function OptimumRadial({
  optimum,
  settings,
  currentContextTokens,
  onUpdateSettings,
}: OptimumRadialProps): React.JSX.Element {
  const t = useCachePilotLocale()
  const [draftThreshold, setDraftThreshold] = useState(settings.manualThresholdTokens)
  const [draftBias, setDraftBias] = useState(settings.coherenceBias)
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => {
    setDraftThreshold(settings.manualThresholdTokens)
  }, [settings.manualThresholdTokens])

  useEffect(() => {
    setDraftBias(settings.coherenceBias)
  }, [settings.coherenceBias])

  useEffect(() => {
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current)
    }
  }, [])

  const schedulePatch = (patch: Partial<CachePilotSettings>) => {
    if (debounceRef.current) clearTimeout(debounceRef.current)
    debounceRef.current = setTimeout(() => {
      debounceRef.current = null
      onUpdateSettings(patch)
    }, 150)
  }

  const cx = 110
  const cy = 92
  const r = 68

  const isAuto = settings.controlMode === 'auto'
  const displayedActiveTokens = isAuto ? optimum.optimumTokens : draftThreshold

  const optAngle = tokensToAngle(optimum.optimumTokens)
  const activeAngle = tokensToAngle(displayedActiveTokens)
  const ctxAngle = tokensToAngle(Math.max(DIAL_MIN, currentContextTokens))

  const optNeedle = polar(cx, cy, r - 6, optAngle)
  const activeMarker = polar(cx, cy, r + 6, activeAngle)

  return (
    <section
      style={{
        border: '1px solid color-mix(in srgb, currentColor 16%, transparent)',
        borderRadius: 10,
        padding: 12,
        background: 'color-mix(in srgb, currentColor 3%, transparent)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
        <strong style={{ fontSize: 12.5 }}>{t.radial.title}</strong>
        <span
          style={{
            fontSize: 10.5,
            padding: '2px 7px',
            borderRadius: 999,
            border: '1px solid color-mix(in srgb, currentColor 20%, transparent)',
            opacity: 0.85,
          }}
        >
          {optimum.confidenceLabel}
        </span>
      </div>

      {/* Interactive SVG Gauge */}
      <div style={{ display: 'flex', justifyContent: 'center' }}>
        <svg
          viewBox="0 0 220 148"
          width="220"
          height="148"
          role="img"
          aria-label={`${t.radial.title}: ${t.radial.optimum} ${fmtK(optimum.optimumTokens)}, ${t.radial.threshold} ${fmtK(optimum.activeThresholdTokens)}`}
        >
          {/* Background track */}
          <path
            d={arcPath(cx, cy, r, -120, 120)}
            fill="none"
            stroke="currentColor"
            strokeOpacity={0.18}
            strokeWidth={10}
            strokeLinecap="round"
          />
          {/* Current session context arc */}
          {currentContextTokens > 0 && (
            <path
              d={arcPath(cx, cy, r, -120, Math.max(-116, ctxAngle))}
              fill="none"
              stroke="#2563eb"
              strokeWidth={10}
              strokeLinecap="round"
            />
          )}
          {/* EOQ Optimum needle */}
          <line
            x1={cx}
            y1={cy}
            x2={optNeedle.x}
            y2={optNeedle.y}
            stroke="#16a34a"
            strokeWidth={2.6}
            strokeLinecap="round"
          />
          <circle cx={cx} cy={cy} r={4} fill="currentColor" />
          {/* Active threshold marker */}
          <circle
            cx={activeMarker.x}
            cy={activeMarker.y}
            r={4.5}
            fill={isAuto ? '#16a34a' : '#d97706'}
          />
          {/* Center readout */}
          <text
            x={cx}
            y={cy + 26}
            textAnchor="middle"
            fill="currentColor"
            style={{ fontSize: 18, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}
          >
            {fmtK(displayedActiveTokens)}
          </text>
          <text
            x={cx}
            y={cy + 42}
            textAnchor="middle"
            fill="currentColor"
            fillOpacity={0.7}
            style={{ fontSize: 10.5 }}
          >
            {t.radial.optimum}: {fmtK(optimum.optimumTokens)}
          </text>
          <text x={24} y={142} fill="currentColor" fillOpacity={0.65} style={{ fontSize: 10 }}>
            48k
          </text>
          <text x={174} y={142} fill="currentColor" fillOpacity={0.65} style={{ fontSize: 10 }}>
            500k
          </text>
        </svg>
      </div>

      {/* Manual <-> Auto Toggle */}
      <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
        <button
          type="button"
          onClick={() => onUpdateSettings({ controlMode: 'manual' })}
          aria-pressed={!isAuto}
          style={{
            flex: 1,
            padding: '5px 8px',
            fontSize: 11.5,
            fontWeight: !isAuto ? 700 : 500,
            borderRadius: 6,
            cursor: 'pointer',
            border: '1px solid color-mix(in srgb, currentColor 24%, transparent)',
            background: !isAuto ? 'color-mix(in srgb, currentColor 14%, transparent)' : 'transparent',
            color: 'inherit',
          }}
        >
          {t.radial.manual}
        </button>
        <button
          type="button"
          onClick={() => onUpdateSettings({ controlMode: 'auto' })}
          aria-pressed={isAuto}
          style={{
            flex: 1,
            padding: '5px 8px',
            fontSize: 11.5,
            fontWeight: isAuto ? 700 : 500,
            borderRadius: 6,
            cursor: 'pointer',
            border: '1px solid color-mix(in srgb, currentColor 24%, transparent)',
            background: isAuto ? 'color-mix(in srgb, currentColor 14%, transparent)' : 'transparent',
            color: 'inherit',
          }}
        >
          {t.radial.auto}
        </button>
      </div>

      {/* Manual threshold slider (active in Manual mode) */}
      {!isAuto && (
        <label style={{ display: 'block', marginTop: 10, fontSize: 11.5 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
            <span>{t.radial.threshold}</span>
            <strong style={{ fontVariantNumeric: 'tabular-nums' }}>
              {fmtK(draftThreshold)}
            </strong>
          </div>
          <input
            type="range"
            min={48_000}
            max={500_000}
            step={8_000}
            value={draftThreshold}
            onChange={(e) => {
              const v = Number(e.target.value)
              setDraftThreshold(v)
              schedulePatch({ manualThresholdTokens: v })
            }}
            style={{ width: '100%' }}
          />
        </label>
      )}

      {/* Coherence Bias slider */}
      <label style={{ display: 'block', marginTop: 10, fontSize: 11.5 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 3 }}>
          <span>{t.radial.coherenceBias}</span>
          <span style={{ opacity: 0.78 }}>
            {draftBias < 0.33
              ? t.radial.economy
              : draftBias > 0.67
                ? t.radial.deep
                : t.radial.balanced}
          </span>
        </div>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={draftBias}
          onChange={(e) => {
            const v = Number(e.target.value)
            setDraftBias(v)
            schedulePatch({ coherenceBias: v })
          }}
          style={{ width: '100%' }}
        />
      </label>

      {/* Live EOQ Readouts */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: 6,
          marginTop: 10,
          textAlign: 'center',
          fontVariantNumeric: 'tabular-nums',
        }}
      >
        <div
          style={{
            padding: '6px 4px',
            borderRadius: 6,
            background: 'color-mix(in srgb, currentColor 5%, transparent)',
          }}
        >
          <div style={{ fontSize: 10, opacity: 0.7 }}>{t.radial.per100Steps}</div>
          <strong style={{ fontSize: 12.5 }}>${optimum.costPer100StepsUsd.toFixed(2)}</strong>
        </div>
        <div
          style={{
            padding: '6px 4px',
            borderRadius: 6,
            background: 'color-mix(in srgb, currentColor 5%, transparent)',
          }}
        >
          <div style={{ fontSize: 10, opacity: 0.7 }}>{t.radial.perColdPause}</div>
          <strong style={{ fontSize: 12.5 }}>${optimum.costPerColdPauseUsd.toFixed(2)}</strong>
        </div>
        <div
          style={{
            padding: '6px 4px',
            borderRadius: 6,
            background: 'color-mix(in srgb, currentColor 5%, transparent)',
          }}
        >
          <div style={{ fontSize: 10, opacity: 0.7 }}>{t.radial.compactionsPer100}</div>
          <strong style={{ fontSize: 12.5 }}>{optimum.compactionsPer100Steps.toFixed(1)}</strong>
        </div>
      </div>

      <p style={{ margin: '8px 0 0', fontSize: 11, lineHeight: 1.4, opacity: 0.8 }}>
        {optimum.rationale}
      </p>
    </section>
  )
}
