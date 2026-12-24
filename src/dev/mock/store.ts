// DEV MOCK of src/lib/store.ts (in-memory). Only used via src/dev/vite.mock.config.mjs.
import type { Page, ScanDoc } from '../../types'

const docs = new Map<string, ScanDoc>()
const pages = new Map<string, Page>()
const delay = () => new Promise((r) => setTimeout(r, 30))
const pad = (n: number) => String(n).padStart(2, '0')

export async function listDocs(): Promise<ScanDoc[]> {
  await delay()
  return [...docs.values()].sort((a, b) => b.updatedAt - a.updatedAt).map((d) => ({ ...d }))
}
export async function getDoc(id: string) {
  await delay()
  const d = docs.get(id)
  return d && { ...d, pageIds: [...d.pageIds] }
}
export async function createDoc(name?: string): Promise<ScanDoc> {
  const now = new Date()
  const d: ScanDoc = {
    id: newId(),
    name: name ?? `Scan ${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`,
    createdAt: now.getTime(),
    updatedAt: now.getTime(),
    pageIds: [],
  }
  docs.set(d.id, d)
  return { ...d }
}
export async function saveDoc(doc: ScanDoc) {
  docs.set(doc.id, { ...doc, pageIds: [...doc.pageIds], updatedAt: Date.now() })
}
export async function deleteDoc(id: string) {
  docs.get(id)?.pageIds.forEach((p) => pages.delete(p))
  docs.delete(id)
}
export async function getPage(id: string) {
  return pages.get(id)
}
export async function getPages(ids: string[]) {
  return ids.map((i) => pages.get(i)).filter((p): p is Page => !!p)
}
export async function savePage(page: Page) {
  pages.set(page.id, page)
}
export async function deletePage(id: string) {
  pages.delete(id)
}
export function newId() {
  return crypto.randomUUID()
}
export async function requestPersistence() {
  return true
}
