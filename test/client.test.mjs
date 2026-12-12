import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import vm from 'node:vm'

const __dirname = dirname(fileURLToPath(import.meta.url))
const repoRoot = resolve(__dirname, '..')

function flattenKeys(obj, prefix = '') {
  const keys = []
  for (const [k, v] of Object.entries(obj)) {
    const p = prefix ? `${prefix}.${k}` : k
    if (v && typeof v === 'object' && !Array.isArray(v)) {
      keys.push(...flattenKeys(v, p))
    } else {
      keys.push(p)
    }
  }
  return keys.sort()
}

describe('client face (lib/client.js) & locales', () => {
  it('keeps locale/en.json and locale/de.json key trees in sync', () => {
    const en = JSON.parse(readFileSync(join(repoRoot, 'locale', 'en.json'), 'utf8'))
    const de = JSON.parse(readFileSync(join(repoRoot, 'locale', 'de.json'), 'utf8'))
    assert.deepEqual(flattenKeys(en), flattenKeys(de))
  })

  it('registers composer dock + right-sidebar slots, responds to ctx.locale.getSnapshot().active, and disposes cleanly', () => {
    const clientCode = readFileSync(join(repoRoot, 'lib', 'client.js'), 'utf8')
    let loaded = null
    vm.runInNewContext(
      clientCode,
      {
        window: {
          __ModuleLoader__: {
            load(entry) {
              loaded = entry
            },
          },
        },
        console,
      },
      { filename: 'lib/client.js' },
    )
    assert.ok(loaded && typeof loaded.factory === 'function')

    const stubRequire = () =>
      new Proxy(
        function () {
          return null
        },
        {
          get(_t, prop) {
            if (prop === '__esModule') return true
            return () => null
          },
        },
      )

    const mod = loaded.factory(stubRequire)
    assert.equal(typeof mod.apply, 'function')

    const registeredSlots = new Set()
    let registeredTab = null
    const disposers = []
    let activeLocale = 'en'
    let localeListener = null

    const ctx = {
      locale: {
        getSnapshot: () => ({ active: activeLocale }),
        subscribe(cb) {
          localeListener = cb
          return () => {
            localeListener = null
          }
        },
      },
      sidebarRight: { openTab() {} },
      sidebarRightTabs: {
        register(def) {
          registeredTab = def
          return () => {
            registeredTab = null
          }
        },
      },
      slots: {
        inject(_slotName, fn) {
          return fn()
        },
        register(opts) {
          registeredSlots.add(opts.name)
          return () => registeredSlots.delete(opts.name)
        },
      },
      inject(_deps, cb) {
        cb(ctx)
        return () => {}
      },
      effect(fn) {
        const d = fn()
        assert.equal(typeof d, 'function')
        disposers.push(d)
        return d
      },
    }

    mod.apply(ctx)

    assert.ok(registeredSlots.has('conversation.composer.dock'))
    assert.ok(registeredSlots.has('sidebar.right.pane.tab'))
    assert.ok(registeredSlots.has('sidebar.right.pane.tab.title'))
    assert.ok(registeredTab)
    assert.equal(registeredTab.guide[0].description(), 'KV-cache warmth, smart compaction routing, and EOQ cost optimum')

    // Switch locale to German via ctx.locale.getSnapshot().active
    activeLocale = 'de-DE'
    localeListener?.()
    assert.equal(
      registeredTab.guide[0].description(),
      'KV-Cache-Wärme, smartes Compaction-Routing und EOQ-Kostenoptimum',
    )

    // Dispose cleanly
    for (const d of disposers.reverse()) d()
    assert.equal(registeredSlots.size, 0)
    assert.equal(registeredTab, null)
    assert.equal(localeListener, null)
  })
})
