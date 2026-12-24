// OWNER: data agent. On-device persistence. All data stays on the device.
//
// Metadata lives in IndexedDB (idb-keyval). idb-keyval's createStore only supports one object
// store per database cleanly, so there is one database "quire" with one store "kv" and prefixed keys:
//   doc:<docId>               -> ScanDoc
//   page:<pageId>             -> PageMeta (Page without blobs + where/what type the blobs are)
//   owner:<docId>:<pageId>    -> 1  (lets deleteDoc find every page of a doc, even ones no longer
//                                    listed in doc.pageIds, without reading page records)
//   blob:<pageId>:<name>      -> { buf, type }  (IDB fallback only)
//
// Image blobs (original / processed / thumb) live in the Origin Private File System:
//   pages/<pageId>/original.jpg, processed.jpg, thumb.jpg
// Backend, detected once and cached:
//   1. 'opfs'         main-thread FileSystemFileHandle.createWritable() (Chromium, Firefox, Safari 17+)
//   2. 'opfs-worker'  createWritable missing (Safari < 17): a tiny inline Worker writes with
//                     createSyncAccessHandle(). Reading uses getFile() on the main thread.
//   3. 'idb'          OPFS missing or getDirectory() throws (e.g. private mode): blobs go into
//                     IndexedDB as ArrayBuffer + type (works around old WebKit Blob-in-IDB bugs).
// Each page record remembers which store holds its blobs, so reading always works no matter
// which backend is active now. Files are written before the metadata record, and the record is
// deleted before the files, so a crash never leaves a page record pointing at missing files.
import { createStore, delMany, get, getMany, keys, set, setMany, type UseStore } from 'idb-keyval'
import type { Page, ScanDoc } from '../types'

const BLOB_NAMES = ['original', 'processed', 'thumb'] as const
type BlobName = (typeof BLOB_NAMES)[number]
type StoredBlob = { buf: ArrayBuffer; type: string }
type PageMeta = Omit<Page, BlobName> & {
  blobStore: 'opfs' | 'idb'
  types: Record<BlobName, string>
}
type BackendKind = 'opfs' | 'opfs-worker' | 'idb'

const PAGES_DIR = 'pages'
const fileName = (name: BlobName) => `${name}.jpg`

let kv: UseStore | undefined
function db(): UseStore {
  return (kv ??= createStore('quire', 'kv'))
}

const docKey = (id: string) => `doc:${id}`
const pageKey = (id: string) => `page:${id}`
const blobKey = (id: string, name: BlobName) => `blob:${id}:${name}`
const blobKeys = (id: string) => BLOB_NAMES.map((n) => blobKey(id, n))
const ownerPrefix = (docId: string) => `owner:${docId}:`

// ---------------------------------------------------------------------------------------------
// OPFS

let rootP: Promise<FileSystemDirectoryHandle | undefined> | undefined
/** OPFS root, or undefined when unavailable. Cached. */
function opfsRoot(): Promise<FileSystemDirectoryHandle | undefined> {
  return (rootP ??= (async () => {
    try {
      const storage = typeof navigator !== 'undefined' ? navigator.storage : undefined
      if (!storage || typeof storage.getDirectory !== 'function') return undefined
      return await storage.getDirectory()
    } catch {
      return undefined
    }
  })())
}

async function pageDir(id: string, create: boolean): Promise<FileSystemDirectoryHandle | undefined> {
  const root = await opfsRoot()
  if (!root) return undefined
  try {
    const pages = await root.getDirectoryHandle(PAGES_DIR, { create })
    return await pages.getDirectoryHandle(id, { create })
  } catch (err) {
    if (create) throw err
    return undefined
  }
}

async function writeFileWritable(dir: FileSystemDirectoryHandle, name: string, data: Blob | ArrayBuffer): Promise<void> {
  const fh = await dir.getFileHandle(name, { create: true })
  const w = await fh.createWritable()
  try {
    await w.write(data)
    await w.close()
  } catch (err) {
    await w.abort().catch(() => {})
    throw err
  }
}

async function removePageDir(id: string): Promise<void> {
  const root = await opfsRoot()
  if (!root) return
  try {
    const pages = await root.getDirectoryHandle(PAGES_DIR)
    await pages.removeEntry(id, { recursive: true })
  } catch {
    // NotFoundError: nothing to delete.
  }
}

async function readOpfsBlobs(meta: PageMeta): Promise<Record<BlobName, Blob> | undefined> {
  const dir = await pageDir(meta.id, false)
  if (!dir) return undefined
  try {
    const out = {} as Record<BlobName, Blob>
    for (const name of BLOB_NAMES) {
      const file = await (await dir.getFileHandle(fileName(name))).getFile()
      // Copy into memory: an OPFS-backed File becomes unreadable once the file is rewritten
      // (e.g. after a re-crop), which would break Blobs callers still hold.
      out[name] = new Blob([await file.arrayBuffer()], { type: meta.types[name] })
    }
    return out
  } catch {
    return undefined
  }
}

// Worker fallback for Safari < 17 (no createWritable on the main thread). Inlined as a Blob URL so
// it needs no separate bundle entry. Sync access handle methods returned promises before
// Safari 16.4, so every call is awaited (harmless when they are synchronous).
const WORKER_SRC = `
self.onmessage = async (e) => {
  const { id, dir, files } = e.data
  try {
    let d = await navigator.storage.getDirectory()
    for (const part of dir) d = await d.getDirectoryHandle(part, { create: true })
    for (const [name, buf] of files) {
      const fh = await d.getFileHandle(name, { create: true })
      const h = await fh.createSyncAccessHandle()
      try {
        await h.truncate(0)
        await h.write(new Uint8Array(buf), { at: 0 })
        await h.flush()
      } finally {
        await h.close()
      }
    }
    self.postMessage({ id, ok: true })
  } catch (err) {
    self.postMessage({ id, ok: false, error: String((err && err.message) || err) })
  }
}
`

type Pending = { resolve: () => void; reject: (e: Error) => void }
let worker: Worker | undefined
let workerSeq = 0
const pending = new Map<number, Pending>()

function getWorker(): Worker {
  if (worker) return worker
  const url = URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' }))
  const w = new Worker(url)
  URL.revokeObjectURL(url)
  w.onmessage = (e: MessageEvent<{ id: number; ok: boolean; error?: string }>) => {
    const p = pending.get(e.data.id)
    if (!p) return
    pending.delete(e.data.id)
    if (e.data.ok) p.resolve()
    else p.reject(new Error(e.data.error ?? 'OPFS worker write failed'))
  }
  w.onerror = (e) => {
    e.preventDefault()
    for (const p of pending.values()) p.reject(new Error(e.message || 'OPFS worker error'))
    pending.clear()
    worker = undefined
  }
  return (worker = w)
}

async function writeViaWorker(dir: string[], files: [string, ArrayBuffer][], timeoutMs?: number): Promise<void> {
  const w = getWorker()
  const id = ++workerSeq
  const done = new Promise<void>((resolve, reject) => pending.set(id, { resolve, reject }))
  w.postMessage({ id, dir, files }, files.map(([, buf]) => buf))
  if (timeoutMs === undefined) return done
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      pending.delete(id)
      reject(new Error('OPFS worker timeout'))
    }, timeoutMs)
  })
  try {
    return await Promise.race([done, timeout])
  } finally {
    clearTimeout(timer)
  }
}

// ---------------------------------------------------------------------------------------------
// Backend detection (once)

let backendP: Promise<BackendKind> | undefined
function backend(): Promise<BackendKind> {
  return (backendP ??= detectBackend())
}

async function detectBackend(): Promise<BackendKind> {
  const root = await opfsRoot()
  if (!root) return 'idb'
  const probe = '.probe'
  try {
    const pages = await root.getDirectoryHandle(PAGES_DIR, { create: true })
    const fh = await pages.getFileHandle(probe, { create: true })
    if (typeof (fh as { createWritable?: unknown }).createWritable === 'function') {
      try {
        await writeFileWritable(pages, probe, new Uint8Array([1]).buffer)
        return 'opfs'
      } catch {
        // fall through to the worker probe
      }
    }
    if (typeof Worker !== 'undefined') {
      try {
        await writeViaWorker([PAGES_DIR], [[probe, new Uint8Array([1]).buffer]], 5000)
        return 'opfs-worker'
      } catch {
        // fall through
      }
    }
    return 'idb'
  } catch {
    return 'idb'
  } finally {
    await root
      .getDirectoryHandle(PAGES_DIR)
      .then((d) => d.removeEntry(probe))
      .catch(() => {})
  }
}

// ---------------------------------------------------------------------------------------------
// Helpers

function pad(n: number): string {
  return String(n).padStart(2, '0')
}
function defaultName(d = new Date()): string {
  return `Scan ${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

async function hydrate(meta: PageMeta | undefined): Promise<Page | undefined> {
  if (!meta) return undefined
  let blobs: Record<BlobName, Blob> | undefined
  if (meta.blobStore === 'opfs') {
    blobs = await readOpfsBlobs(meta)
  } else {
    const stored = await getMany<StoredBlob>(blobKeys(meta.id), db())
    if (stored.every(Boolean)) {
      blobs = {} as Record<BlobName, Blob>
      BLOB_NAMES.forEach((n, i) => (blobs![n] = new Blob([stored[i]!.buf], { type: stored[i]!.type })))
    }
  }
  if (!blobs) return undefined // files lost (e.g. evicted): treat the page as missing
  const { blobStore: _s, types: _t, ...rest } = meta
  return { ...rest, ...blobs }
}

// ---------------------------------------------------------------------------------------------
// Public API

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
  const pageIds = [...new Set([...(doc?.pageIds ?? []), ...ownerKeys.map((k) => k.slice(prefix.length))])]
  // Metadata first, then files.
  await delMany([docKey(id), ...ownerKeys, ...pageIds.flatMap((p) => [pageKey(p), ...blobKeys(p)])], db())
  await Promise.all(pageIds.map(removePageDir))
}

export async function getPage(id: string): Promise<Page | undefined> {
  return hydrate(await get<PageMeta>(pageKey(id), db()))
}

/** preserves order, skips missing */
export async function getPages(ids: string[]): Promise<Page[]> {
  if (ids.length === 0) return []
  const metas = await getMany<PageMeta>(ids.map(pageKey), db())
  const pages = await Promise.all(metas.map(hydrate))
  return pages.filter((p): p is Page => !!p)
}

export async function savePage(page: Page): Promise<void> {
  const kind = await backend()
  const { original, processed, thumb, ...rest } = page
  const blobs: Record<BlobName, Blob> = { original, processed, thumb }
  const meta: PageMeta = {
    ...rest,
    blobStore: kind === 'idb' ? 'idb' : 'opfs',
    types: { original: original.type, processed: processed.type, thumb: thumb.type },
  }
  const metaEntries: [IDBValidKey, unknown][] = [
    [pageKey(page.id), meta],
    [ownerPrefix(page.docId) + page.id, 1],
  ]

  if (kind === 'idb') {
    const stored = await Promise.all(BLOB_NAMES.map(async (n) => ({ buf: await blobs[n].arrayBuffer(), type: blobs[n].type })))
    // One transaction: blobs and metadata land together.
    await setMany([...BLOB_NAMES.map((n, i) => [blobKey(page.id, n), stored[i]] as [IDBValidKey, unknown]), ...metaEntries], db())
    return
  }

  // Files first, metadata only once every file is written.
  if (kind === 'opfs') {
    const dir = (await pageDir(page.id, true))!
    for (const n of BLOB_NAMES) await writeFileWritable(dir, fileName(n), blobs[n])
  } else {
    // Read everything before posting, so a source Blob backed by the same file is never read mid-rewrite.
    const files = await Promise.all(BLOB_NAMES.map(async (n) => [fileName(n), await blobs[n].arrayBuffer()] as [string, ArrayBuffer]))
    await writeViaWorker([PAGES_DIR, page.id], files)
  }
  await setMany(metaEntries, db())
  // Drop IDB copies left over if this page was saved earlier under the IDB fallback.
  await delMany(blobKeys(page.id), db())
}

/** does NOT touch doc.pageIds */
export async function deletePage(id: string): Promise<void> {
  const meta = await get<PageMeta>(pageKey(id), db())
  const extra = meta ? [ownerPrefix(meta.docId) + id] : []
  // Metadata first, then files.
  await delMany([pageKey(id), ...blobKeys(id), ...extra], db())
  await removePageDir(id)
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

/** Ask the browser not to evict our storage, IndexedDB and OPFS alike (important on iOS/Android). */
export async function requestPersistence(): Promise<boolean> {
  try {
    const storage = typeof navigator !== 'undefined' ? navigator.storage : undefined
    if (!storage?.persist) return false
    // persist() is idempotent (no repeated prompt once granted), so always call it.
    return await storage.persist()
  } catch {
    return false
  }
}
