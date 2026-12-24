// Tiny hash router. The scan flow is four steps, each with its own route:
//   #/                                 Library (outside the flow)
//   #/doc/:id/scan                     1 Scan    take photos / import, see what's captured
//   #/doc/:id/adjust[/:pageId]         2 Adjust  corners, one page at a time (defaults to the first page)
//   #/doc/:id                          3 Filter  page grid: filter, rotate, reorder, delete
//   #/doc/:id/export                   4 Export  PDF / images, download or share
// Old #/doc/:id/crop/:pageId links still open Adjust.
import { useEffect, useState } from 'preact/hooks'

export type Step = 'scan' | 'adjust' | 'filter' | 'export'
export const STEPS: readonly Step[] = ['scan', 'adjust', 'filter', 'export']

export type Route =
  | { name: 'library' }
  | { name: 'scan'; id: string }
  | { name: 'adjust'; id: string; pageId?: string }
  | { name: 'filter'; id: string }
  | { name: 'export'; id: string }

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent)
  if (parts[0] === 'doc' && parts[1]) {
    const id = parts[1]
    if (parts[2] === 'scan') return { name: 'scan', id }
    if (parts[2] === 'adjust' || parts[2] === 'crop') return { name: 'adjust', id, pageId: parts[3] }
    if (parts[2] === 'export') return { name: 'export', id }
    if (parts.length === 2) return { name: 'filter', id }
  }
  return { name: 'library' }
}

const d = (id: string) => `#/doc/${encodeURIComponent(id)}`
export const paths = {
  library: () => '#/',
  scan: (id: string) => `${d(id)}/scan`,
  adjust: (id: string, pageId?: string) => `${d(id)}/adjust${pageId ? `/${encodeURIComponent(pageId)}` : ''}`,
  filter: (id: string) => d(id),
  export: (id: string) => `${d(id)}/export`,
  /** @deprecated use filter */
  doc: (id: string) => d(id),
  /** @deprecated use adjust */
  crop: (id: string, pageId: string) => `${d(id)}/adjust/${encodeURIComponent(pageId)}`,
  step: (step: Step, id: string) => (step === 'filter' ? d(id) : step === 'adjust' ? `${d(id)}/adjust` : `${d(id)}/${step}`),
}

const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

/** Depth of in-app history entries above the entry the app was opened on. */
function depth(): number {
  const s = history.state as { quireDepth?: number } | null
  return s?.quireDepth ?? 0
}

export function navigate(to: string, opts: { replace?: boolean } = {}) {
  if (location.hash === to && !opts.replace) return
  if (opts.replace) history.replaceState({ quireDepth: depth() }, '', to)
  else history.pushState({ quireDepth: depth() + 1 }, '', to)
  notify()
}

/** Go back if we got here inside the app; otherwise replace with the parent route. */
export function goBack(parent: string) {
  if (depth() > 0) history.back()
  else navigate(parent, { replace: true })
}

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', notify)
  window.addEventListener('hashchange', notify)
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(location.hash))
  useEffect(() => {
    const l = () => setRoute(parseHash(location.hash))
    listeners.add(l)
    return () => void listeners.delete(l)
  }, [])
  return route
}
