import { useCallback, useEffect, useState } from 'react'
import type { CachePilotSettings, CachePilotStateDto } from '../shared/types.ts'

export interface UseCachePilotResult {
  readonly state: CachePilotStateDto | null
  readonly loading: boolean
  readonly error: string | null
  readonly nowMs: number
  readonly syncing: boolean
  readonly refresh: () => Promise<void>
  readonly updateSettings: (patch: Partial<CachePilotSettings>) => Promise<void>
  readonly syncPricing: (force?: boolean) => Promise<void>
}

const POLL_MS = 2_500

export function useCachePilot(sessionId?: string | null): UseCachePilotResult {
  const [state, setState] = useState<CachePilotStateDto | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [nowMs, setNowMs] = useState(() => Date.now())

  const stateUrl = sessionId
    ? `/api/cache-pilot/state?sessionId=${encodeURIComponent(sessionId)}`
    : '/api/cache-pilot/state'

  const refresh = useCallback(async () => {
    try {
      const res = await fetch(stateUrl, {
        headers: { accept: 'application/json' },
        cache: 'no-store',
      })
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`)
      }
      const dto = (await res.json()) as CachePilotStateDto
      setState(dto)
      setError(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setLoading(false)
    }
  }, [stateUrl])

  useEffect(() => {
    let active = true
    const run = async () => {
      if (!active) return
      await refresh()
    }
    void run()
    const pollId = setInterval(() => {
      if (active) void refresh()
    }, POLL_MS)
    const tickId = setInterval(() => {
      if (active) setNowMs(Date.now())
    }, 1_000)
    return () => {
      active = false
      clearInterval(pollId)
      clearInterval(tickId)
    }
  }, [refresh])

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
        setState(dto)
        setError(null)
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      }
    },
    [sessionId],
  )

  const syncPricing = useCallback(
    async (force = true) => {
      setSyncing(true)
      try {
        await fetch('/api/cache-pilot/sync', {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({ force }),
        })
        await refresh()
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err))
      } finally {
        setSyncing(false)
      }
    },
    [refresh],
  )

  return {
    state,
    loading,
    error,
    nowMs,
    syncing,
    refresh,
    updateSettings,
    syncPricing,
  }
}
