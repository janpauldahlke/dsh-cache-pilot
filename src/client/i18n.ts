import { useEffect, useState } from 'react'
import en from '../../locale/en.json'
import de from '../../locale/de.json'

export type LocaleDict = typeof en
export type SupportedLocale = 'en' | 'de'

let currentLocale: SupportedLocale = 'en'
const listeners = new Set<() => void>()

export function normalizeLocale(raw?: string | null): SupportedLocale {
  if (typeof raw === 'string' && raw.toLowerCase().startsWith('de')) {
    return 'de'
  }
  return 'en'
}

export function setActiveLocale(raw?: string | null): void {
  const next = normalizeLocale(raw)
  if (next === currentLocale) return
  currentLocale = next
  for (const cb of listeners) {
    try {
      cb()
    } catch {
      /* never break subscribers */
    }
  }
}

export function getLocaleDict(): LocaleDict {
  return currentLocale === 'de' ? de : en
}

export function useCachePilotLocale(): LocaleDict {
  const [loc, setLoc] = useState<SupportedLocale>(() => currentLocale)
  useEffect(() => {
    const onChange = () => setLoc(currentLocale)
    listeners.add(onChange)
    return () => {
      listeners.delete(onChange)
    }
  }, [])
  return loc === 'de' ? de : en
}
