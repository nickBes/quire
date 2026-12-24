// OWNER: data agent. IndexedDB persistence (idb-keyval). All data stays on the device.
//
// Layout: one IndexedDB database "quire" with one object store "kv" (idb-keyval's createStore
// only supports a single object store per DB cleanly), using prefixed keys:
//   doc:<docId>                -> ScanDoc
//   page:<pageId>              -> StoredPage (blobs as ArrayBuffer + type, see below)
//   owner:<docId>:<pageId>     -> 1   (lets deleteDoc find every page of a doc, even orphans
//                                      no longer listed in doc.pageIds, without loading blobs)
//
// Blobs are stored as { buf: ArrayBuffer, type } and rebuilt on read. Older Safari/WebKit
// versions failed or corrupted Blob values in IndexedDB; ArrayBuffers work everywhere. This is
// transparent to callers: getPage/getPages always return real Blobs.
import { createStore, del, delMany, get, getMany, keys, set, setMany, type UseStore } from 'idb-keyval'
import type { Page, ScanDoc } from '../types'

type StoredBlob = { buf: ArrayBuffer; type: string }
type StoredPage = Omit<Page, 'original' | 'processed' | 'thumb'> & {
  original: StoredBlob
  processed: StoredBlob
  thumb: StoredBlob
}

let kv: UseStore | undefined
function db(): UseStore {
  return (kv ??= createStore('quire', 'kv'))
}

const docKey = (id: string) => `doc:${id}`
const pageKey = (id: string) => `page:${id}`
const ownerPrefix = (docId: string) => `owner:${docId}:`

async function toStored(blob: Blob): Promise<StoredBlob> {
  return { buf: await blob.arrayBuffer(), type: blob.type }
}
function fromStored(s: StoredBlob | Blob): Blob {
  // Tolerate a raw Blob in case one was written directly.
  if (s instanceof Blob) return s
  return new Blob([s.buf], { type: s.type })
}
function toPage(s: StoredPage | undefined): Page | undefined {
  if (!s) return undefined
  return { ...s, original: fromStored(s.original), processed: fromStored(s.processed), thumb: fromStored(s.thumb) }
}

function pad(n: number): string {
  return String(n).padStart(2, '0')
}
function defaultName(d = new Date()): string {
  return `Scan ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** newest updatedAt first */
export async function listDocs(): Promise<ScanDoc[]> {
  const docKeys = (await keys<string>(db())).filter((k) => typeof k === 'string' && k.startsWith('doc:'))
  const docs = (await getMany<ScanDoc>(docKeys, db())).filter((d): d is ScanDoc => !!d)
  return docs.sort((a, b) => b.updatedAt - a.updatedAt)
}

export async function getDoc(id: string): Promise<ScanDoc | undefined> {
  return get<ScanDoc>(docKey(id), db())
}

/** default name "Scan 2026-12-24 19:30" (local time) */
export async function createDoc(name?: string): Promise<ScanDoc> {
  const now = Date.now()
  const doc: ScanDoc = {
    id: newId(),
    name: name?.trim() || defaultName(new Date(now)),
    createdAt: now,
    updatedAt: now,
    pageIds: [],
  }
  await set(docKey(doc.id), doc, db())
  return doc
}

/** bumps updatedAt (also on the passed object, so callers stay in sync) */
export async function saveDoc(doc: ScanDoc): Promise<void> {
  // Strictly increasing so rapid consecutive saves still sort correctly.
  doc.updatedAt = Math.max(Date.now(), doc.updatedAt + 1)
  await set(docKey(doc.id), { ...doc, pageIds: [...doc.pageIds] }, db())
}

/** also deletes its pages */
export async function deleteDoc(id: string): Promise<void> {
  const doc = await getDoc(id)
  const prefix = ownerPrefix(id)
  const ownerKeys = (await keys<string>(db())).filter((k) => typeof k === 'string' && k.startsWith(prefix))
  const pageIds = new Set([...(doc?.pageIds ?? []), ...ownerKeys.map((k) => k.slice(prefix.length))])
  await delMany([docKey(id), ...ownerKeys, ...[...pageIds].map(pageKey)], db())
}

export async function getPage(id: string): Promise<Page | undefined> {
  return toPage(await get<StoredPage>(pageKey(id), db()))
}

/** preserves order, skips missing */
export async function getPages(ids: string[]): Promise<Page[]> {
  if (ids.length === 0) return []
  const stored = await getMany<StoredPage>(ids.map(pageKey), db())
  return stored.map(toPage).filter((p): p is Page => !!p)
}

export async function savePage(page: Page): Promise<void> {
  const [original, processed, thumb] = await Promise.all([
    toStored(page.original),
    toStored(page.processed),
    toStored(page.thumb),
  ])
  const stored: StoredPage = { ...page, original, processed, thumb }
  await setMany(
    [
      [pageKey(page.id), stored],
      [ownerPrefix(page.docId) + page.id, 1],
    ],
    db(),
  )
}

/** does NOT touch doc.pageIds */
export async function deletePage(id: string): Promise<void> {
  const stored = await get<StoredPage>(pageKey(id), db())
  if (stored) await delMany([pageKey(id), ownerPrefix(stored.docId) + id], db())
  else await del(pageKey(id), db())
}

export function newId(): string {
  const c = globalThis.crypto
  if (c && typeof c.randomUUID === 'function') return c.randomUUID()
  // Fallback (insecure contexts / old browsers): RFC 4122 v4 from getRandomValues or Math.random.
  const b = new Uint8Array(16)
  if (c && typeof c.getRandomValues === 'function') c.getRandomValues(b)
  else for (let i = 0; i < 16; i++) b[i] = Math.floor(Math.random() * 256)
  b[6] = (b[6] & 0x0f) | 0x40
  b[8] = (b[8] & 0x3f) | 0x80
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

/** Ask the browser not to evict our storage (important on iOS/Android). */
export async function requestPersistence(): Promise<boolean> {
  try {
    const storage = typeof navigator !== 'undefined' ? navigator.storage : undefined
    if (!storage?.persist) return false
    if (storage.persisted && (await storage.persisted())) return true
    return await storage.persist()
  } catch {
    return false
  }
}
