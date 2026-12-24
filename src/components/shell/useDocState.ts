// OWNER: shell (lead). Loads a document and its pages for a step screen, plus the step-reachability rule.
import { useCallback, useEffect, useState } from 'preact/hooks'
import { getDoc, getPages } from '@/lib/store'
import type { Page, ScanDoc } from '@/types'
import { formatSize } from '@/i18n'
import type { Step } from '../nav'

export type DocState =
  | { status: 'loading' }
  | { status: 'missing' }
  | { status: 'ready'; doc: ScanDoc; pages: Page[] }

export function useDocState(docId: string) {
  const [state, setState] = useState<DocState>({ status: 'loading' })
  const reload = useCallback(async () => {
    const doc = await getDoc(docId)
    if (!doc) return setState({ status: 'missing' })
    const pages = await getPages(doc.pageIds)
    setState({ status: 'ready', doc, pages })
  }, [docId])
  useEffect(() => {
    void reload()
  }, [reload])
  const pages = state.status === 'ready' ? state.pages : []
  /** Scan is always reachable; every later step needs at least one page. */
  const reachable = (s: Step) => s === 'scan' || pages.length > 0
  const bytes = pages.reduce((n, p) => n + p.processed.size, 0)
  return { state, reload, setState, reachable, pageCount: pages.length, size: formatSize(bytes) }
}
