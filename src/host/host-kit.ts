import type { IncomingMessage, ServerResponse } from 'node:http'
import type { ObserverErrorRecordDto } from '../shared/types.ts'

export const DEFAULT_MAX_JSON_BODY_BYTES = 128 * 1024

export type JsonBodyErrorCode =
  | 'PAYLOAD_TOO_LARGE'
  | 'EMPTY_BODY'
  | 'INVALID_JSON'
  | 'NOT_AN_OBJECT'

export interface ReadJsonBodyOptions {
  readonly maxBytes?: number
  readonly allowEmpty?: boolean
}

export class JsonBodyError extends Error {
  readonly statusCode: 400 | 413
  readonly code: JsonBodyErrorCode

  constructor(statusCode: 400 | 413, code: JsonBodyErrorCode, message: string) {
    super(message)
    this.name = 'JsonBodyError'
    this.statusCode = statusCode
    this.code = code
  }
}

export interface HttpResponseLike {
  writeHead(statusCode: number, headers?: Record<string, string | number>): unknown
  end(chunk?: string | Buffer): unknown
}

export interface CordisContextLike {
  get?(name: string): unknown
  inject?(deps: string[], callback: (ctx: any) => void): unknown
  logger?(name: string): { warn?(...args: unknown[]): void; error?(...args: unknown[]): void }
}

/**
 * Cordis-5 safe optional service lookup. Never throws on uninjected proxy keys.
 */
export function safeGet<T>(ctx: object | undefined | null, key: string): T | undefined {
  if (!ctx || typeof ctx !== 'object') return undefined
  const c = ctx as CordisContextLike & Record<string, unknown>
  if (typeof c.get === 'function') {
    try {
      const val = c.get(key)
      if (val !== undefined && val !== null) return val as T
    } catch {
      /* fall through */
    }
  }
  try {
    const val = c[key]
    return val !== undefined && val !== null ? (val as T) : undefined
  } catch {
    return undefined
  }
}

/**
 * Attaches to an optional Cordis service via `ctx.inject([serviceName], ...)` when available,
 * falling back to `safeGet` in minimal test harnesses.
 */
export function withOptionalService<T extends object, TCtx extends object = any>(
  ctx: TCtx,
  serviceName: string,
  fn: (innerCtx: TCtx, svc: T) => void,
): void {
  const c = ctx as CordisContextLike
  if (typeof c.inject === 'function') {
    c.inject([serviceName], (innerCtx: TCtx) => {
      const svc = safeGet<T>(innerCtx, serviceName)
      if (svc) fn(innerCtx, svc)
    })
    return
  }
  const svc = safeGet<T>(ctx, serviceName)
  if (svc) fn(ctx, svc)
}

export function sendJson(
  res: ServerResponse | HttpResponseLike,
  statusCode: number,
  payload: unknown,
): void {
  const body = JSON.stringify(payload)
  res.writeHead(statusCode, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(body),
  })
  res.end(body)
}

export async function readJsonBody(
  req: IncomingMessage | AsyncIterable<Buffer | string>,
  opts?: ReadJsonBodyOptions,
): Promise<Record<string, unknown>> {
  const maxBytes = opts?.maxBytes ?? DEFAULT_MAX_JSON_BODY_BYTES
  const chunks: Buffer[] = []
  let totalBytes = 0

  for await (const chunk of req) {
    const buf = typeof chunk === 'string' ? Buffer.from(chunk, 'utf8') : chunk
    totalBytes += buf.byteLength
    if (totalBytes > maxBytes) {
      throw new JsonBodyError(413, 'PAYLOAD_TOO_LARGE', `Request body exceeds ${maxBytes} bytes`)
    }
    chunks.push(buf)
  }

  const raw = Buffer.concat(chunks).toString('utf8').trim()
  if (!raw) {
    if (opts?.allowEmpty) return {}
    throw new JsonBodyError(400, 'EMPTY_BODY', 'Request body is empty')
  }

  let parsed: unknown
  try {
    parsed = JSON.parse(raw)
  } catch {
    throw new JsonBodyError(400, 'INVALID_JSON', 'Request body is not valid JSON')
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new JsonBodyError(400, 'NOT_AN_OBJECT', 'Request body must be a JSON object')
  }

  return parsed as Record<string, unknown>
}

export interface ObserverErrorSnapshot {
  readonly observerErrors: number
  readonly lastObserverError: ObserverErrorRecordDto | null
}

export interface ObserverErrorTracker {
  record(site: string, err: unknown): void
  snapshot(): ObserverErrorSnapshot
  reset(): void
}

export interface ObserverErrorTrackerOptions {
  readonly maxBurstLogs?: number
  readonly throttleMs?: number
}

/**
 * Fail-open != fail-silent error tracker surfaced on `GET /api/cache-pilot/health`.
 */
export function createObserverErrorTracker(
  ctx: object | undefined,
  scope: string,
  opts?: ObserverErrorTrackerOptions,
): ObserverErrorTracker {
  const maxBurstLogs = opts?.maxBurstLogs ?? 5
  const throttleMs = opts?.throttleMs ?? 30_000

  let count = 0
  let last: ObserverErrorRecordDto | null = null
  let windowStart = 0
  let windowLogs = 0

  return {
    record(site: string, err: unknown) {
      count += 1
      const message = err instanceof Error ? err.message : String(err)
      last = { at: new Date().toISOString(), site, message }

      const now = Date.now()
      if (now - windowStart >= throttleMs) {
        windowStart = now
        windowLogs = 0
      }
      if (windowLogs < maxBurstLogs) {
        windowLogs += 1
        try {
          const c = ctx as CordisContextLike | undefined
          c?.logger?.(scope)?.warn?.('[%s] observer error at %s: %s', scope, site, message)
        } catch {
          /* logger must never throw */
        }
      }
    },
    snapshot(): ObserverErrorSnapshot {
      return { observerErrors: count, lastObserverError: last }
    },
    reset() {
      count = 0
      last = null
      windowStart = 0
      windowLogs = 0
    },
  }
}
