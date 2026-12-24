// Tiny i18n: English + Hebrew (RTL). Each screen owns a dictionary file in ./strings and reads it with useT('<ns>').
//
//   const t = useT('scan')
//   t('title')                       -> string
//   t('pages', { count: 3 })         -> picks pages_one / pages_two / pages_other by Intl.PluralRules, then fills {count}
//   t('saved', { name: doc.name })   -> fills {name}
//
// Hebrew strings must have the same keys as English (enforced by the Dict type in ./strings/*).
import { useEffect, useState } from 'preact/hooks'
import { strings, type Namespace } from './strings'

export type Lang = 'en' | 'he'
export const LANGS: { id: Lang; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'he', label: 'עברית' },
]

const KEY = 'quire.lang'
const listeners = new Set<() => void>()

function detect(): Lang {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved === 'en' || saved === 'he') return saved
  } catch {
    /* storage unavailable */
  }
  return typeof navigator !== 'undefined' && /^(he|iw)\b/i.test(navigator.language) ? 'he' : 'en'
}

let current: Lang = detect()

function apply(lang: Lang) {
  if (typeof document === 'undefined') return
  document.documentElement.lang = lang
  document.documentElement.dir = lang === 'he' ? 'rtl' : 'ltr'
}
apply(current)

export function getLang(): Lang {
  return current
}

export function isRtl(): boolean {
  return current === 'he'
}

export function setLang(lang: Lang) {
  if (lang === current) return
  current = lang
  try {
    localStorage.setItem(KEY, lang)
  } catch {
    /* storage unavailable */
  }
  apply(lang)
  listeners.forEach((l) => l())
}

/** Re-render on language change. */
export function useLang(): Lang {
  const [lang, set] = useState(current)
  useEffect(() => {
    const l = () => set(current)
    listeners.add(l)
    return () => void listeners.delete(l)
  }, [])
  return lang
}

type Vars = Record<string, string | number>

/** Base keys of a namespace: plural variants (x_one, x_two, x_other) collapse to x. */
type Keys<N extends Namespace> = keyof (typeof strings)[N]['en'] extends infer K
  ? K extends `${infer B}_${'zero' | 'one' | 'two' | 'few' | 'many' | 'other'}`
    ? B
    : K
  : never

export function translate(ns: Namespace, key: string, vars?: Vars, lang: Lang = current): string {
  const dict = strings[ns][lang] as Record<string, string>
  const fallback = strings[ns].en as Record<string, string>
  let k = key
  if (vars && typeof vars.count === 'number') {
    const rule = new Intl.PluralRules(lang).select(vars.count)
    const plural = `${key}_${rule}`
    if (plural in dict || plural in fallback) k = plural
    else if (`${key}_other` in dict || `${key}_other` in fallback) k = `${key}_other`
  }
  let s = dict[k] ?? fallback[k] ?? key
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      const v = typeof value === 'number' ? formatNumber(value, lang) : value
      s = s.split(`{${name}}`).join(v)
    }
  }
  return s
}

/** Translator for one namespace; re-renders the component when the language changes. */
export function useT<N extends Namespace>(ns: N) {
  const lang = useLang()
  return (key: Keys<N>, vars?: Vars) => translate(ns, key as string, vars, lang)
}

export function formatNumber(n: number, lang: Lang = current): string {
  return new Intl.NumberFormat(lang === 'he' ? 'he-IL' : 'en', { maximumFractionDigits: 1 }).format(n)
}

/** "0.4 MB" / "820 KB", localized. */
export function formatSize(bytes: number, lang: Lang = current): string {
  const mb = bytes / (1024 * 1024)
  // First-strong isolate keeps "173 KB" in order inside Hebrew text.
  return '\u2068' + (mb >= 1
    ? translate('common', 'sizeMb', { n: Math.round(mb * 10) / 10 }, lang)
    : translate('common', 'sizeKb', { n: Math.max(1, Math.round(bytes / 1024)) }, lang)) + '\u2069'
}

export function formatDate(ts: number, lang: Lang = current): string {
  return new Intl.DateTimeFormat(lang === 'he' ? 'he-IL' : 'en', { dateStyle: 'medium', timeStyle: 'short' }).format(ts)
}
