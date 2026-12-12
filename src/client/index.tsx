import type * as React from 'react'
import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-client-ui-renderer/client'
import type { SidebarRightTabDefinition } from '@deepseek-ai/dsh-client-ui-sidebar-right/client'
import type {} from '@deepseek-ai/dsh-client-ui-chat/client'
import { PLUGIN_NAME } from '../shared/types.ts'
import { CacheWarmthPill } from './CacheWarmthPill.tsx'
import { CockpitPane } from './CockpitPane.tsx'
import { getLocaleDict, setActiveLocale, useCachePilotLocale } from './i18n.ts'

const TAB_ID = PLUGIN_NAME
const TAB_KIND = 'cache-pilot'

export const name = PLUGIN_NAME
export const inject = ['slots', 'sidebarRight', 'sidebarRightTabs']

function CachePilotIcon({ size = 16 }: { size?: number }): React.JSX.Element {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M4.93 19.07A10 10 0 1 1 19.07 19.07" />
      <path d="M12 12l4.2-4.2" />
      <circle cx={12} cy={12} r={1.6} fill="currentColor" stroke="none" />
      <path d="M8 17h8" />
    </svg>
  )
}

function TabTitle(): React.JSX.Element {
  const t = useCachePilotLocale()
  return <span>{t.plugin.title}</span>
}

export function apply(ctx: Context): void {
  // Optional locale subscription via ctx.locale.getSnapshot().active (never .current)
  if (typeof ctx.inject === 'function') {
    ctx.inject(['locale'], (innerCtx) => {
      const locale = innerCtx.locale
      if (!locale || typeof locale.getSnapshot !== 'function') return
      setActiveLocale(locale.getSnapshot()?.active)
      if (typeof locale.subscribe === 'function') {
        const unsub = locale.subscribe(() => {
          setActiveLocale(locale.getSnapshot()?.active)
        })
        innerCtx.effect(() => unsub, `${PLUGIN_NAME}: locale subscription`)
      }
    })
  }

  const disposers: Array<() => void> = []

  if (ctx.sidebarRightTabs && typeof ctx.sidebarRightTabs.register === 'function') {
    const definition: SidebarRightTabDefinition = {
      id: TAB_ID,
      kind: TAB_KIND,
      title: () => getLocaleDict().plugin.title,
      guide: [
        {
          id: TAB_KIND,
          order: 310,
          title: () => getLocaleDict().plugin.title,
          description: () => getLocaleDict().plugin.description,
          icon: CachePilotIcon,
        },
      ],
    }
    disposers.push(ctx.sidebarRightTabs.register(definition))
  }

  if (ctx.slots && typeof ctx.slots.register === 'function') {
    const registerIn = (slotName: string, reg: () => () => void) => {
      if (typeof ctx.slots?.inject === 'function') {
        return ctx.slots.inject(slotName, reg)
      }
      return reg()
    }

    disposers.push(
      registerIn('sidebar.right.pane.tab', () =>
        ctx.slots!.register({ name: 'sidebar.right.pane.tab', key: TAB_ID }, CockpitPane),
      ),
    )

    disposers.push(
      registerIn('sidebar.right.pane.tab.title', () =>
        ctx.slots!.register({ name: 'sidebar.right.pane.tab.title', key: TAB_ID }, TabTitle),
      ),
    )

    const DockSeat = (props?: { sessionId?: string | null }) => (
      <CacheWarmthPill
        sessionId={typeof props?.sessionId === 'string' && props.sessionId.trim() ? props.sessionId.trim() : null}
        onOpen={() => ctx.sidebarRight?.openTab(TAB_KIND)}
      />
    )

    disposers.push(
      registerIn('conversation.composer.dock', () =>
        ctx.slots!.register({ name: 'conversation.composer.dock', id: TAB_KIND, order: -8 }, DockSeat),
      ),
    )
  }

  ctx.effect(
    () => () => {
      for (const d of disposers.reverse()) {
        try {
          d()
        } catch {
          /* ignore teardown errors */
        }
      }
    },
    `${PLUGIN_NAME}: client slots`,
  )
}
