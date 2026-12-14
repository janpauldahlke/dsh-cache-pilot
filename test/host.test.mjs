import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'
import { apply } from '../lib/index.js'

function makeMockRes() {
  let statusCode = 0
  let headers = {}
  let body = ''
  return {
    writeHead(code, h) {
      statusCode = code
      headers = h ?? {}
    },
    end(chunk) {
      body = chunk ? String(chunk) : ''
    },
    get result() {
      return { statusCode, headers, json: body ? JSON.parse(body) : null }
    },
  }
}

function makeMockReq(method, url, payload) {
  const raw = payload === undefined ? '' : typeof payload === 'string' ? payload : JSON.stringify(payload)
  const req = Readable.from(raw ? [Buffer.from(raw, 'utf8')] : [])
  req.method = method
  req.url = url
  return req
}

describe('host face (lib/index.js)', () => {
  it('registers 4 HTTP routes, tracks session/event telemetry, persists settings, and routes cold compaction', async () => {
    const tmp = mkdtempSync(join(tmpdir(), 'dsh-cache-pilot-host-'))
    const prevDir = process.env.DSH_CACHE_PILOT_DIR
    const prevNoSync = process.env.DSH_CACHE_PILOT_NO_AUTO_SYNC
    process.env.DSH_CACHE_PILOT_DIR = join(tmp, 'vault')
    process.env.DSH_CACHE_PILOT_NO_AUTO_SYNC = '1'

    try {
      const routes = new Map()
      const listeners = new Map()
      const disposers = []
      const dispatchedStreams = []

      const llmSvc = {
        listProviders: () => [{ id: 'openrouter', name: 'OpenRouter' }],
        listModels: (provider) => {
          assert.equal(provider, 'openrouter')
          return [
            {
              id: 'google/gemini-4-neon:floor',
              name: 'Neon Flex',
              contextWindow: 1_048_576,
            },
            {
              id: 'qwen/qwen3.8-27b',
              name: 'Qwen 3.8 27B',
              contextWindow: 262_144,
              reasoning: {
                efforts: [
                  { id: 'low', name: 'Low' },
                  { id: 'medium', name: 'Medium' },
                  { id: 'high', name: 'High' },
                ],
              },
            },
          ]
        },
        stream(opts) {
          dispatchedStreams.push(opts)
          const fn = listeners.get('llm/stream')
          return fn.call(llmSvc, opts, () => (async function* () { yield { type: 'done' } })())
        },
      }

      const webServerSvc = {
        register(route) {
          routes.set(route.path, route.handler)
          return () => routes.delete(route.path)
        },
      }

      const makeCtx = () => ({
        config: { uiMode: 'full' },
        logger: () => ({ debug() {}, info() {}, warn() {}, error() {} }),
        get(key) {
          if (key === 'llm') return llmSvc
          if (key === 'webServer') return webServerSvc
          if (key === 'config') return this.config
          return undefined
        },
        effect(fn) {
          const d = fn()
          assert.equal(typeof d, 'function')
          disposers.push(d)
          return d
        },
        inject(_deps, cb) {
          cb(makeCtx())
          return () => {}
        },
        on(event, fn, opts) {
          assert.equal(opts?.global, true, `${event} must be registered with { global: true }`)
          listeners.set(event, fn)
          return () => listeners.delete(event)
        },
      })

      apply(makeCtx())

      assert.equal(routes.size, 6)
      assert.ok(routes.has('/api/cache-pilot/health'))
      assert.ok(routes.has('/api/cache-pilot/state'))
      assert.ok(routes.has('/api/cache-pilot/settings'))
      assert.ok(routes.has('/api/cache-pilot/sync'))
      assert.ok(routes.has('/api/cache-pilot/guard/override'))
      assert.ok(routes.has('/api/cache-pilot/compaction-override'))

      // 1. GET /health
      const resHealth = makeMockRes()
      await routes.get('/api/cache-pilot/health')(makeMockReq('GET', '/api/cache-pilot/health'), resHealth)
      assert.equal(resHealth.result.statusCode, 200)
      assert.equal(resHealth.result.json.ok, true)
      assert.equal(resHealth.result.json.observerErrors, 0)
      assert.equal(resHealth.result.json.uiMode, 'full')
      assert.equal(resHealth.result.json.enabled, true)

      // 2. Emit real DSH 2-arg session/event (step/start route + assistant/message usage)
      const sessionListener = listeners.get('session/event')
      const mockSession = { id: 'sess-1', header: { id: 'sess-1', cwd: '/tmp/repo' } }
      sessionListener(mockSession, {
        type: 'step/start',
        data: { route: { provider: 'openrouter', model: 'google/gemini-4-neon:floor' } },
      })
      sessionListener(mockSession, {
        type: 'assistant/message',
        data: {
          usage: {
            inputTokens: 50_000,
            cacheReadTokens: 150_000,
            outputTokens: 1_500,
          },
        },
      })

      // 3. GET /state reflects telemetry + callable models + 1 missing recommendation (hydrogen:floor)
      const resState = makeMockRes()
      await routes.get('/api/cache-pilot/state')(
        makeMockReq('GET', '/api/cache-pilot/state?sessionId=sess-1'),
        resState,
      )
      assert.equal(resState.result.statusCode, 200)
      const state = resState.result.json
      assert.equal(state.activeSession.sessionId, 'sess-1')
      assert.equal(state.activeSession.lastContextTokens, 200_000)
      assert.equal(state.ema.sampleCount, 1)
      assert.ok(state.rollingWeekendUsd > 0)
      assert.equal(state.callableModels.length, 2)
      assert.equal(state.missingRecommendations.length, 1)
      assert.equal(state.missingRecommendations[0].model, 'google/gemini-4-hydrogen:floor')

      // 3b. Requesting a different chat's sessionId must NOT leak sess-1's model or spend
      const resOther = makeMockRes()
      await routes.get('/api/cache-pilot/state')(
        makeMockReq('GET', '/api/cache-pilot/state?sessionId=sess-other'),
        resOther,
      )
      assert.equal(resOther.result.statusCode, 200)
      assert.equal(resOther.result.json.activeSession, null)

      // 4. POST /settings valid + invalid + oversized
      const resSettings = makeMockRes()
      await routes.get('/api/cache-pilot/settings')(
        makeMockReq('POST', '/api/cache-pilot/settings', {
          policy: 'pinned',
          compactionModelId: 'openrouter:qwen/qwen3.8-27b',
          controlMode: 'auto',
          coherenceBias: 0.7,
        }),
        resSettings,
      )
      assert.equal(resSettings.result.statusCode, 200)
      assert.equal(resSettings.result.json.settings.policy, 'pinned')
      assert.equal(resSettings.result.json.settings.controlMode, 'auto')

      const resBad = makeMockRes()
      await routes.get('/api/cache-pilot/settings')(
        makeMockReq('POST', '/api/cache-pilot/settings', { uiMode: 'broken' }),
        resBad,
      )
      assert.equal(resBad.result.statusCode, 400)

      const resHuge = makeMockRes()
      await routes.get('/api/cache-pilot/settings')(
        makeMockReq('POST', '/api/cache-pilot/settings', 'x'.repeat(200_000)),
        resHuge,
      )
      assert.equal(resHuge.result.statusCode, 413)

      // 5. llm/stream routes pinned compaction to qwen/qwen3.8-27b with reasoningEffort='low'
      const streamListener = listeners.get('llm/stream')
      const frozenOpts = Object.freeze({
        purpose: 'compaction',
        sessionId: 'sess-1',
        provider: 'openrouter',
        model: 'google/gemini-4-neon:floor',
        reasoningEffort: 'high',
        messages: Object.freeze([]),
      })
      streamListener.call(llmSvc, frozenOpts, () => {
        throw new Error('should have re-dispatched rewritten compaction options')
      })
      assert.equal(dispatchedStreams.length, 1)
      assert.equal(dispatchedStreams[0].model, 'qwen/qwen3.8-27b')
      assert.equal(dispatchedStreams[0].reasoningEffort, 'low')

      // 6. Clean teardown
      for (const dispose of disposers.reverse()) {
        await dispose()
      }
      assert.equal(routes.size, 0)
    } finally {
      if (prevDir === undefined) delete process.env.DSH_CACHE_PILOT_DIR
      else process.env.DSH_CACHE_PILOT_DIR = prevDir
      if (prevNoSync === undefined) delete process.env.DSH_CACHE_PILOT_NO_AUTO_SYNC
      else process.env.DSH_CACHE_PILOT_NO_AUTO_SYNC = prevNoSync
      rmSync(tmp, { recursive: true, force: true })
    }
  })

  it('persists uiMode: "off" across reload, reports enabled: false on /health, and short-circuits llm/stream and session/event', async () => {
    const tmp = mkdtempSync(join(tmpdir(), 'dsh-cache-pilot-off-'))
    const prevDir = process.env.DSH_CACHE_PILOT_DIR
    const prevNoSync = process.env.DSH_CACHE_PILOT_NO_AUTO_SYNC
    process.env.DSH_CACHE_PILOT_DIR = join(tmp, 'vault')
    process.env.DSH_CACHE_PILOT_NO_AUTO_SYNC = '1'

    const bootHost = () => {
      const routes = new Map()
      const listeners = new Map()
      const disposers = []
      const dispatchedStreams = []

      const llmSvc = {
        listProviders: () => [{ id: 'openrouter', name: 'OpenRouter' }],
        listModels: () => [
          { id: 'google/gemini-4-neon:floor', name: 'Neon Flex', contextWindow: 1_048_576 },
          { id: 'qwen/qwen3.8-27b', name: 'Qwen 3.8 27B', contextWindow: 262_144 },
        ],
        stream(opts) {
          dispatchedStreams.push(opts)
          const fn = listeners.get('llm/stream')
          return fn.call(llmSvc, opts, () => (async function* () { yield { type: 'done' } })())
        },
      }

      const webServerSvc = {
        register(route) {
          routes.set(route.path, route.handler)
          return () => routes.delete(route.path)
        },
      }

      const makeCtx = () => ({
        config: { uiMode: 'full' },
        logger: () => ({ debug() {}, info() {}, warn() {}, error() {} }),
        get(key) {
          if (key === 'llm') return llmSvc
          if (key === 'webServer') return webServerSvc
          if (key === 'config') return this.config
          return undefined
        },
        effect(fn) {
          const d = fn()
          disposers.push(d)
          return d
        },
        inject(_deps, cb) {
          cb(makeCtx())
          return () => {}
        },
        on(event, fn, opts) {
          assert.equal(opts?.global, true)
          listeners.set(event, fn)
          return () => listeners.delete(event)
        },
      })

      apply(makeCtx())

      return {
        routes,
        listeners,
        llmSvc,
        dispatchedStreams,
        async dispose() {
          for (const d of disposers.reverse()) await d()
        },
      }
    }

    try {
      // Boot #1: set policy + compactionModelId + uiMode: 'off'
      const host1 = bootHost()
      const resSettings = makeMockRes()
      await host1.routes.get('/api/cache-pilot/settings')(
        makeMockReq('POST', '/api/cache-pilot/settings', {
          uiMode: 'off',
          policy: 'pinned',
          compactionModelId: 'openrouter:qwen/qwen3.8-27b',
        }),
        resSettings,
      )
      assert.equal(resSettings.result.statusCode, 200)
      assert.equal(resSettings.result.json.settings.uiMode, 'off')

      // GET /health reports uiMode: 'off', enabled: false
      const resHealth1 = makeMockRes()
      await host1.routes.get('/api/cache-pilot/health')(
        makeMockReq('GET', '/api/cache-pilot/health'),
        resHealth1,
      )
      assert.equal(resHealth1.result.statusCode, 200)
      assert.equal(resHealth1.result.json.ok, true)
      assert.equal(resHealth1.result.json.uiMode, 'off')
      assert.equal(resHealth1.result.json.enabled, false)

      // llm/stream passes straight through next() untouched even for compaction
      const sentinel1 = (async function* () { yield { type: 'passthrough' } })()
      let nextCalled1 = 0
      const frozenOpts = Object.freeze({
        purpose: 'compaction',
        sessionId: 'sess-off',
        provider: 'openrouter',
        model: 'google/gemini-4-neon:floor',
        reasoningEffort: 'high',
        messages: Object.freeze([]),
      })
      const streamRes1 = host1.listeners.get('llm/stream').call(host1.llmSvc, frozenOpts, () => {
        nextCalled1 += 1
        return sentinel1
      })
      assert.equal(nextCalled1, 1)
      assert.equal(streamRes1, sentinel1)
      assert.equal(host1.dispatchedStreams.length, 0)

      // session/event returns immediately without recording telemetry
      host1.listeners.get('session/event')(
        { id: 'sess-off', header: { id: 'sess-off', cwd: '/tmp/repo' } },
        {
          type: 'assistant/message',
          data: {
            provider: 'openrouter',
            model: 'google/gemini-4-neon:floor',
            usage: { inputTokens: 50_000, cacheReadTokens: 100_000, outputTokens: 1_000 },
          },
        },
      )
      const resState1 = makeMockRes()
      await host1.routes.get('/api/cache-pilot/state')(
        makeMockReq('GET', '/api/cache-pilot/state?sessionId=sess-off'),
        resState1,
      )
      assert.equal(resState1.result.json.activeSession, null)
      assert.equal(resState1.result.json.ema.sampleCount, 0)
      assert.equal(resState1.result.json.rollingWeekendUsd, 0)

      await host1.dispose()

      // Boot #2 (reload from same vault): uiMode: 'off' persists and still short-circuits
      const host2 = bootHost()
      const resHealth2 = makeMockRes()
      await host2.routes.get('/api/cache-pilot/health')(
        makeMockReq('GET', '/api/cache-pilot/health'),
        resHealth2,
      )
      assert.equal(resHealth2.result.statusCode, 200)
      assert.equal(resHealth2.result.json.ok, true)
      assert.equal(resHealth2.result.json.uiMode, 'off')
      assert.equal(resHealth2.result.json.enabled, false)

      const sentinel2 = (async function* () { yield { type: 'passthrough-reloaded' } })()
      let nextCalled2 = 0
      const streamRes2 = host2.listeners.get('llm/stream').call(host2.llmSvc, frozenOpts, () => {
        nextCalled2 += 1
        return sentinel2
      })
      assert.equal(nextCalled2, 1)
      assert.equal(streamRes2, sentinel2)
      assert.equal(host2.dispatchedStreams.length, 0)

      await host2.dispose()
    } finally {
      if (prevDir === undefined) delete process.env.DSH_CACHE_PILOT_DIR
      else process.env.DSH_CACHE_PILOT_DIR = prevDir
      if (prevNoSync === undefined) delete process.env.DSH_CACHE_PILOT_NO_AUTO_SYNC
      else process.env.DSH_CACHE_PILOT_NO_AUTO_SYNC = prevNoSync
      rmSync(tmp, { recursive: true, force: true })
    }
  })

  it('resolves model reasoning capabilities via resolveModelInfo and never injects reasoningEffort on non-reasoning compaction models', async () => {
    const tmp = mkdtempSync(join(tmpdir(), 'dsh-cache-pilot-pauline-'))
    const prevDir = process.env.DSH_CACHE_PILOT_DIR
    const prevNoSync = process.env.DSH_CACHE_PILOT_NO_AUTO_SYNC
    process.env.DSH_CACHE_PILOT_DIR = join(tmp, 'vault')
    process.env.DSH_CACHE_PILOT_NO_AUTO_SYNC = '1'

    try {
      const routes = new Map()
      const listeners = new Map()
      const disposers = []
      const dispatchedStreams = []

      const llmSvc = {
        listProviders: () => [
          { id: 'pauline', name: 'Pauline' },
          { id: 'pauline-compact', name: 'Pauline Compaction' },
        ],
        listModels: (provider) => {
          if (provider === 'pauline') {
            return [{ provider: 'pauline', id: 'qwen3.6:27b', name: 'Qwen 3.8 27B' }]
          }
          return [{ provider: 'pauline-compact', id: 'qwen3.6:27b', name: 'Qwen 3.8 27B compact' }]
        },
        resolveModelInfo: async (provider, model) => {
          if (provider === 'pauline-compact' && model === 'qwen3.6:27b') {
            // Non-reasoning model (`reasoningEfforts: false` -> `reasoning: undefined`)
            return {
              provider,
              id: model,
              name: 'Qwen 3.8 27B compact',
              context: { contextWindow: 116_072 },
            }
          }
          return {
            provider,
            id: model,
            name: 'Qwen 3.8 27B',
            context: { contextWindow: 131_072 },
            reasoning: {
              efforts: [
                { id: 'off', name: 'Off' },
                { id: 'low', name: 'Low' },
                { id: 'medium', name: 'Medium' },
                { id: 'high', name: 'High' },
              ],
              defaultEffort: 'medium',
            },
          }
        },
        stream(opts) {
          // Strict DSH llm validation: non-reasoning model rejects ANY reasoningEffort
          if (opts.provider === 'pauline-compact' && opts.reasoningEffort !== undefined) {
            throw new Error(
              `provider "${opts.provider}" model "${opts.model}" does not support reasoning effort "${opts.reasoningEffort}"`,
            )
          }
          dispatchedStreams.push(opts)
          const fn = listeners.get('llm/stream')
          return fn.call(llmSvc, opts, () => (async function* () { yield { type: 'done' } })())
        },
      }

      const webServerSvc = {
        register(route) {
          routes.set(route.path, route.handler)
          return () => routes.delete(route.path)
        },
      }

      const makeCtx = () => ({
        config: { uiMode: 'headless' },
        logger: () => ({ debug() {}, info() {}, warn() {}, error() {} }),
        get(key) {
          if (key === 'llm') return llmSvc
          if (key === 'webServer') return webServerSvc
          if (key === 'config') return this.config
          return undefined
        },
        effect(fn) {
          const d = fn()
          disposers.push(d)
          return d
        },
        inject(_deps, cb) {
          cb(makeCtx())
          return () => {}
        },
        on(event, fn) {
          listeners.set(event, fn)
          return () => listeners.delete(event)
        },
      })

      apply(makeCtx())

      // Wait for GET /state to ensure resolveModelInfo has populated callableModels
      const resState = makeMockRes()
      await routes.get('/api/cache-pilot/state')(makeMockReq('GET', '/api/cache-pilot/state'), resState)
      assert.equal(resState.result.statusCode, 200)
      const byId = new Map(resState.result.json.callableModels.map((m) => [m.id, m]))
      assert.equal(byId.get('pauline-compact:qwen3.6:27b')?.contextWindow, 116_072)
      assert.deepEqual(byId.get('pauline-compact:qwen3.6:27b')?.reasoningEfforts, [])
      assert.equal(byId.get('pauline:qwen3.6:27b')?.contextWindow, 131_072)
      assert.deepEqual(byId.get('pauline:qwen3.6:27b')?.reasoningEfforts, ['off', 'low', 'medium', 'high'])

      // Compaction on pauline-compact passes through untouched (no reasoningEffort injected!)
      let nextCalled = 0
      const streamHandler = listeners.get('llm/stream')
      streamHandler.call(
        llmSvc,
        Object.freeze({
          purpose: 'compaction',
          provider: 'pauline-compact',
          model: 'qwen3.6:27b',
          messages: Object.freeze([]),
        }),
        () => {
          nextCalled += 1
          return (async function* () { yield { type: 'done' } })()
        },
      )
      assert.equal(nextCalled, 1)
      assert.equal(dispatchedStreams.length, 0)

      // Compaction on pauline (reasoning model) pins reasoningEffort to 'off'
      streamHandler.call(
        llmSvc,
        Object.freeze({
          purpose: 'compaction',
          provider: 'pauline',
          model: 'qwen3.6:27b',
          reasoningEffort: 'medium',
          messages: Object.freeze([]),
        }),
        () => {
          throw new Error('should rewrite to pin reasoningEffort off')
        },
      )
      assert.equal(dispatchedStreams.length, 1)
      assert.equal(dispatchedStreams[0].reasoningEffort, 'off')

      for (const d of disposers) d()
    } finally {
      if (prevDir === undefined) delete process.env.DSH_CACHE_PILOT_DIR
      else process.env.DSH_CACHE_PILOT_DIR = prevDir
      if (prevNoSync === undefined) delete process.env.DSH_CACHE_PILOT_NO_AUTO_SYNC
      else process.env.DSH_CACHE_PILOT_NO_AUTO_SYNC = prevNoSync
      rmSync(tmp, { recursive: true, force: true })
    }
  })

  it('enforces Runaway Guard in llm/stream (non-retryable), allows /compact & override, and runs Autopilot on agent/pre-step', async () => {
    const tmp = mkdtempSync(join(tmpdir(), 'dsh-cache-pilot-guard-host-'))
    const prevDir = process.env.DSH_CACHE_PILOT_DIR
    const prevNoSync = process.env.DSH_CACHE_PILOT_NO_AUTO_SYNC
    process.env.DSH_CACHE_PILOT_DIR = tmp
    process.env.DSH_CACHE_PILOT_NO_AUTO_SYNC = '1'

    try {
      const routes = new Map()
      const listeners = new Map()
      const disposers = []
      const dispatchedStreams = []
      const compactCalls = []

      const llmSvc = {
        async listModels() {
          return [
            {
              provider: 'openrouter',
              model: 'google/gemini-4-neon:floor',
              label: 'Neon',
              contextWindow: 1_000_000,
              reasoning: { efforts: [{ id: 'off' }, { id: 'low' }] },
            },
            {
              provider: 'llama-local',
              model: 'qwen3.8-27b',
              label: 'Local Qwen',
              contextWindow: 262_144,
            },
          ]
        },
        stream(opts) {
          dispatchedStreams.push(opts)
          return (async function* () {
            yield { type: 'done' }
          })()
        },
      }

      const compactionSvc = {
        async compactIfNeeded(agent, trigger, signal) {
          compactCalls.push({ agent, trigger, signal })
          return { compactionId: 'c-1' }
        },
      }

      const webServer = {
        register(route) {
          routes.set(route.path, route.handler)
          return () => routes.delete(route.path)
        },
      }

      const makeCtx = () => ({
        get(key) {
          if (key === 'llm') return llmSvc
          if (key === 'webServer') return webServer
          if (key === 'compaction') return compactionSvc
          return undefined
        },
        effect(fn) {
          const d = fn()
          disposers.push(d)
          return d
        },
        inject(_deps, cb) {
          cb(makeCtx())
          return () => {}
        },
        on(event, fn, opts) {
          assert.equal(opts?.global, true, `${event} must be registered with { global: true }`)
          listeners.set(event, fn)
          return () => listeners.delete(event)
        },
      })

      apply(makeCtx())

      // Configure local model & enable Autopilot
      const resCfg = makeMockRes()
      await routes.get('/api/cache-pilot/settings')(
        makeMockReq('POST', '/api/cache-pilot/settings?sessionId=sess-g', {
          controlMode: 'auto',
          policy: 'local-first',
          localModelId: 'llama-local:qwen3.8-27b',
          guardEnabled: true,
        }),
        resCfg,
      )
      assert.equal(resCfg.result.statusCode, 200)

      // Seed session at 220k tokens (> EOQ activeThresholdTokens)
      const sessionListener = listeners.get('session/event')
      const mockSession = { id: 'sess-g', header: { id: 'sess-g', cwd: '/tmp/repo' } }
      sessionListener(mockSession, {
        type: 'step/start',
        data: { route: { provider: 'openrouter', model: 'google/gemini-4-neon:floor' } },
      })
      sessionListener(mockSession, {
        type: 'assistant/message',
        data: {
          usage: { inputTokens: 20_000, cacheReadTokens: 200_000, outputTokens: 1_000 },
        },
      })

      // 1. Autopilot triggers compactIfNeeded on agent/pre-step when context >= activeThresholdTokens
      const preStep = listeners.get('agent/pre-step')
      let preStepNextCalled = 0
      await preStep(
        { agent: { session: mockSession }, signal: new AbortController().signal },
        () => {
          preStepNextCalled += 1
          return { continue: true }
        },
      )
      assert.equal(preStepNextCalled, 1)
      assert.equal(compactCalls.length, 1)
      assert.equal(compactCalls[0].trigger, 'context-overflow')

      // Cooldown prevents immediate repeat compaction on next step
      await preStep(
        { agent: { session: mockSession }, signal: new AbortController().signal },
        () => ({ continue: true }),
      )
      assert.equal(compactCalls.length, 1)

      // 2. One-shot next-compaction override forces local model and auto-resets to 'auto'
      const resOv = makeMockRes()
      await routes.get('/api/cache-pilot/compaction-override')(
        makeMockReq('POST', '/api/cache-pilot/compaction-override?sessionId=sess-g', { mode: 'local' }),
        resOv,
      )
      assert.equal(resOv.result.statusCode, 200)
      assert.equal(resOv.result.json.nextCompactionOverride, 'local')

      const streamHandler = listeners.get('llm/stream')
      streamHandler.call(
        llmSvc,
        Object.freeze({
          purpose: 'compaction',
          sessionId: 'sess-g',
          provider: 'openrouter',
          model: 'google/gemini-4-neon:floor',
          messages: Object.freeze([]),
        }),
        () => {
          throw new Error('expected compaction rewrite')
        },
      )
      assert.equal(dispatchedStreams.length, 1)
      assert.equal(dispatchedStreams[0].provider, 'llama-local')
      assert.equal(dispatchedStreams[0].model, 'qwen3.8-27b')

      // Override auto-cleared back to 'auto'
      const resAfterCompact = makeMockRes()
      await routes.get('/api/cache-pilot/state')(
        makeMockReq('GET', '/api/cache-pilot/state?sessionId=sess-g'),
        resAfterCompact,
      )
      assert.equal(resAfterCompact.result.json.nextCompactionOverride, 'auto')

      // 3. Emit image/offload on 220k paid context -> trips guard -> non-compaction llm/stream throws ABORTED
      sessionListener(mockSession, { type: 'image/offload', data: { targets: [{ seq: 1, imageIndexes: [0] }] } })

      assert.throws(
        () =>
          streamHandler.call(
            llmSvc,
            Object.freeze({
              sessionId: 'sess-g',
              provider: 'openrouter',
              model: 'google/gemini-4-neon:floor',
              messages: Object.freeze([]),
            }),
            () => {
              throw new Error('must not reach next() when guard tripped')
            },
          ),
        (err) => err?.code === 'ABORTED' && err?.retryable === false && err?.trip?.kind === 'image_offload',
      )

      // Compaction is STILL allowed while guard is tripped (recovery escape valve)
      let compactAllowed = 0
      streamHandler.call(
        llmSvc,
        Object.freeze({
          purpose: 'compaction',
          sessionId: 'sess-g',
          provider: 'openrouter',
          model: 'google/gemini-4-neon:floor',
          messages: Object.freeze([]),
        }),
        () => {
          compactAllowed += 1
          return (async function* () { yield { type: 'done' } })()
        },
      )
      assert.ok(compactAllowed === 1 || dispatchedStreams.length >= 2)

      // 4. POST /api/cache-pilot/guard/override clears trip and allows normal llm/stream again
      const resGuardOv = makeMockRes()
      await routes.get('/api/cache-pilot/guard/override')(
        makeMockReq('POST', '/api/cache-pilot/guard/override?sessionId=sess-g', { extraUsd: 5 }),
        resGuardOv,
      )
      assert.equal(resGuardOv.result.statusCode, 200)
      assert.equal(resGuardOv.result.json.guard.tripped, null)
      assert.equal(resGuardOv.result.json.guard.overrideGrantUsd, 5)

      let resumedNext = 0
      streamHandler.call(
        llmSvc,
        Object.freeze({
          sessionId: 'sess-g',
          provider: 'openrouter',
          model: 'google/gemini-4-neon:floor',
          messages: Object.freeze([]),
        }),
        () => {
          resumedNext += 1
          return (async function* () { yield { type: 'done' } })()
        },
      )
      assert.equal(resumedNext, 1)

      for (const d of disposers) d()
    } finally {
      if (prevDir === undefined) delete process.env.DSH_CACHE_PILOT_DIR
      else process.env.DSH_CACHE_PILOT_DIR = prevDir
      if (prevNoSync === undefined) delete process.env.DSH_CACHE_PILOT_NO_AUTO_SYNC
      else process.env.DSH_CACHE_PILOT_NO_AUTO_SYNC = prevNoSync
      rmSync(tmp, { recursive: true, force: true })
    }
  })
})
