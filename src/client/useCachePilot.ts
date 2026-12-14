import { useCallback, useEffect, useState } from 'react'
import type {
  CachePilotSettings,
  CachePilotStateDto,
  NextCompactionOverride,
} from '../shared/types.ts'

export interface UseCachePilotOptions {
  /** Optional local clock tick in ms (e.g. 5000 for DockPill). Default 0 = disabled (0 idle re-renders). */
  readonly tickMs?: number
}

export interface UseCachePilotResult {
  readonly state: CachePilotStateDto | null
  readonly loading: boolean
  readonly error: string | null
  readonly nowMs: number
  readonly syncing: boolean
  readonly refresh: () => Promise<void>
  readonly updateSettings: (patch: Partial<CachePilotSettings>) => Promise<void>
  readonly syncPricing: (force?: boolean) => Promise<void>
  readonly overrideGuard: (extraUsd?: number) => Promise<void>
  readonly setNextCompactionOverride: (mode: NextCompactionOverride) => Promise<void>
}

const POLL_MS = 5_000

interface SharedBucket {
  state: CachePilotStateDto | null
  fingerprint: string
  loading: boolean
  error: string | null
  syncing: boolean
  subscribers: Set<() => void>
  timer: ReturnType<typeof setInterval> | null
  inFlight: Promise<void> | null
}

const buckets = new Map<string, SharedBucket>()

/**
 * Computes a stable fingerprint ignoring volatile wall-clock fields (`nowMs`, `warmth.idleSec`),
 * so unchanged 5s background polls cause ZERO React re-renders.
 */
function computeStateFingerprint(dto: CachePilotStateDto): string {
  return JSON.stringify({
    ...dto,
    nowMs: 0,
    warmth: { ...dto.warmth, idleSec: 0 },
  })
}

function getBucket(url: string): SharedBucket {
  let b = buckets.get(url)
  if (!b) {
    b = {
      state: null,
      fingerprint: '',
      loading: true,
      error: null,
      syncing: false,
      subscribers: new Set(),
      timer: null,
      inFlight: null,
    }
    buckets.set(url, b)
  }
  return b
}

function notify(b: SharedBucket): void {
  for (const cb of b.subscribers) {
    try {
      cb()
    } catch {
      /* never break subscribers */
    }
  }
}

function applyDto(b: SharedBucket, dto: CachePilotStateDto): void {
  const fp = computeStateFingerprint(dto)
  const changed = fp !== b.fingerprint || b.loading || b.error !== null
  b.state = dto
  b.fingerprint = fp
  b.loading = false
  b.error = null
  if (changed) notify(b)
}

function pollBucket(url: string, b: SharedBucket): Promise<void> {
  if (b.inFlight) return b.inFlight
  if (typeof document !== 'undefined' && document.hidden && b.state !== null) {
    return Promise.resolve()
  }
  const p = (async () => {
    try {
      const res = await fetch(url, {
        headers: { accept: 'application/json' },
        cache: 'no-store',
      })
      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      const dto = (await res.json()) as CachePilotStateDto
      applyDto(b, dto)
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      const changed = b.loading || b.error !== msg
      b.loading = false
      b.error = msg
      if (changed) notify(b)
    } finally {
      b.inFlight = null
    }
  })()
  b.inFlight = p
  return p
}

export function useCachePilot(
  sessionId?: string | null,
  options?: UseCachePilotOptions,
): UseCachePilotResult {
  const stateUrl = sessionId
    ? `/api/cache-pilot/state?sessionId=${encodeURIComponent(sessionId)}`
    : '/api/cache-pilot/state'

  const bucket = getBucket(stateUrl)
  const [, setVersion] = useState(0)
  const [nowMs, setNowMs] = useState(() => Date.now())
  const tickMs = options?.tickMs ?? 0

  useEffect(() => {
    const onUpdate = () => setVersion((v) => v + 1)
    bucket.subscribers.add(onUpdate)

    // Start single shared poller on first subscriber
    if (bucket.subscribers.size === 1) {
      void pollBucket(stateUrl, bucket)
      bucket.timer = setInterval(() => {
        void pollBucket(stateUrl, bucket)
      }, POLL_MS)
    } else if (bucket.state === null) {
      void pollBucket(stateUrl, bucket)
    }

    const onVisibility = () => {
      if (typeof document !== 'undefined' && !document.hidden) {
        void pollBucket(stateUrl, bucket)
      }
    }
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility)
    }

    return () => {
      bucket.subscribers.delete(onUpdate)
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', onVisibility)
      }
      if (bucket.subscribers.size === 0 && bucket.timer !== null) {
        clearInterval(bucket.timer)
        bucket.timer = null
      }
    }
  }, [bucket, stateUrl])

  // Optional slow local clock tick (only enabled on CacheWarmthPill, never on CockpitPane)
  useEffect(() => {
    if (!tickMs || tickMs <= 0) return
    const id = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return
      if (bucket.state?.activeSession?.lastRequestAt != null) {
        setNowMs(Date.now())
      }
    }, tickMs)
    return () => clearInterval(id)
  }, [bucket, tickMs])

  const refresh = useCallback(() => pollBucket(stateUrl, bucket), [stateUrl, bucket])

  const updateSettings = useCallback(
    async (patch: Partial<CachePilotSettings>) => {
      try {
        const url = sessionId
          ? `/api/cache-pilot/settings?sessionId=${encodeURIComponent(sessionId)}`
          : '/api/cache-pilot/settings'
        const res = await fetch(url, {
          method: 'POST',
          headers: {
            'content-type': 'application/json',
            accept: 'application/json',
          },
          body: JSON.stringify(patch),
        })
        if (!res.ok) {
          const errBody = (await res.json().catch(() => null)) as { error?: string } | null
          throw new Error(errBody?.error ?? `HTTP ${res.status}`)
        }
        const dto = (await res.json()) as CachePilotStateDto
        applyDto(bucket, dto)
      } catch (err) {
        bucket.error = err instanceof Error ? err.message : String(err)
        notify(bucket)
      }
    },
    [bucket, sessionId],
  )

  const syncPricing = useCallback(
    async (force = true) => {
      bucket.syncing = true
      notify(bucket)
      try {
        await fetch('/api/cache-pilot/sync', {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({ force }),
        })
        await pollBucket(stateUrl, bucket)
      } catch (err) {
        bucket.error = err instanceof Error ? err.message : String(err)
      } finally {
        bucket.syncing = false
        notify(bucket)
      }
    },
    [bucket, stateUrl],
  )

  const overrideGuard = useCallback(
    async (extraUsd = 5) => {
      try {
        const url = sessionId
          ? `/api/cache-pilot/guard/override?sessionId=${encodeURIComponent(sessionId)}`
          : '/api/cache-pilot/guard/override'
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({ sessionId: sessionId ?? undefined, extraUsd }),
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const dto = (await res.json()) as CachePilotStateDto
        applyDto(bucket, dto)
      } catch (err) {
        bucket.error = err instanceof Error ? err.message : String(err)
        notify(bucket)
      }
    },
    [bucket, sessionId],
  )

  const setNextCompactionOverride = useCallback(
    async (mode: NextCompactionOverride) => {
      try {
        const url = sessionId
          ? `/api/cache-pilot/compaction-override?sessionId=${encodeURIComponent(sessionId)}`
          : '/api/cache-pilot/compaction-override'
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({ mode }),
        })
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        const dto = (await res.json()) as CachePilotStateDto
        applyDto(bucket, dto)
      } catch (err) {
        bucket.error = err instanceof Error ? err.message : String(err)
        notify(bucket)
      }
    },
    [bucket, sessionId],
  )

  return {
    state: bucket.state,
    loading: bucket.loading,
    error: bucket.error,
    nowMs,
    syncing: bucket.syncing,
    refresh,
    updateSettings,
    syncPricing,
    overrideGuard,
    setNextCompactionOverride,
  }
}
