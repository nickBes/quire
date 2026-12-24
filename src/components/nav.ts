// Tiny hash router: #/, #/doc/:id, #/doc/:id/crop/:pageId, #/doc/:id/export
import { useEffect, useState } from 'preact/hooks'

export type Route =
  | { name: 'library' }
  | { name: 'doc'; id: string }
  | { name: 'crop'; id: string; pageId: string }
  | { name: 'export'; id: string }

export function parseHash(hash: string): Route {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent)
  if (parts[0] === 'doc' && parts[1]) {
    if (parts[2] === 'crop' && parts[3]) return { name: 'crop', id: parts[1], pageId: parts[3] }
    if (parts[2] === 'export') return { name: 'export', id: parts[1] }
    if (parts.length === 2) return { name: 'doc', id: parts[1] }
  }
  return { name: 'library' }
}

export const paths = {
  library: () => '#/',
  doc: (id: string) => `#/doc/${encodeURIComponent(id)}`,
  crop: (id: string, pageId: string) => `#/doc/${encodeURIComponent(id)}/crop/${encodeURIComponent(pageId)}`,
  export: (id: string) => `#/doc/${encodeURIComponent(id)}/export`,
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
