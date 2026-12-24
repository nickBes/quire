import 'fake-indexeddb/auto'
import { clear, createStore, get, set } from 'idb-keyval'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Page } from '../types'
import {
  createDoc,
  deleteDoc,
  deletePage,
  getDoc,
  getPage,
  getPages,
  listDocs,
  newId,
  requestPersistence,
  saveDoc,
  savePage,
} from './store'

const raw = createStore('quire', 'kv')

function makePage(docId: string, id = newId(), text = id): Page {
  return {
    id,
    docId,
    original: new Blob([`orig-${text}`], { type: 'image/jpeg' }),
    originalWidth: 3000,
    originalHeight: 2000,
    corners: [
      { x: 1, y: 2 },
      { x: 3, y: 4 },
      { x: 5, y: 6 },
      { x: 7, y: 8 },
    ],
    filter: 'enhance',
    rotation: 90,
    processed: new Blob([`proc-${text}`], { type: 'image/jpeg' }),
    thumb: new Blob([`thumb-${text}`], { type: 'image/webp' }),
    width: 1200,
    height: 1600,
  }
}

beforeEach(async () => {
  await clear(raw)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe('docs', () => {
  it('createDoc uses a local-time default name and persists', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date(2026, 11, 24, 19, 30, 12))
    const doc = await createDoc()
    expect(doc.name).toBe('Scan 2026-12-24 19:30')
    expect(doc.pageIds).toEqual([])
    expect(doc.createdAt).toBe(doc.updatedAt)
    expect(await getDoc(doc.id)).toEqual(doc)
  })

  it('createDoc keeps a given name; blank falls back to default', async () => {
    expect((await createDoc('Taxes')).name).toBe('Taxes')
    expect((await createDoc('  ')).name).toMatch(/^Scan \d{4}-\d{2}-\d{2} \d{2}:\d{2}$/)
  })

  it('getDoc returns undefined for unknown ids', async () => {
    expect(await getDoc('nope')).toBeUndefined()
  })

  it('saveDoc bumps updatedAt and listDocs sorts newest first', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(1_000)
    const a = await createDoc('a')
    vi.setSystemTime(2_000)
    await createDoc('b')
    vi.setSystemTime(3_000)
    const c = await createDoc('c')
    vi.setSystemTime(4_000)
    const before = a.updatedAt
    a.name = 'a2'
    await saveDoc(a)
    vi.setSystemTime(5_000)
    expect(a.updatedAt).toBeGreaterThan(before)
    const stored = await getDoc(a.id)
    expect(stored?.name).toBe('a2')
    expect(stored?.updatedAt).toBe(a.updatedAt)
    await saveDoc(c)
    expect((await listDocs()).map((d) => d.name)).toEqual(['c', 'a2', 'b'])
  })

  it('saveDoc strictly increases updatedAt even within the same millisecond', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(1_000)
    const d = await createDoc()
    await saveDoc(d)
    expect(d.updatedAt).toBe(1_001)
    await saveDoc(d)
    expect(d.updatedAt).toBe(1_002)
  })

  it('listDocs ignores pages', async () => {
    const d = await createDoc('x')
    await savePage(makePage(d.id))
    expect(await listDocs()).toHaveLength(1)
  })

  it('deleteDoc removes the doc, its listed pages and orphan pages, but not other docs', async () => {
    const d = await createDoc('d')
    const other = await createDoc('other')
    const p1 = makePage(d.id)
    const p2 = makePage(d.id)
    const orphan = makePage(d.id) // saved but never added to pageIds
    const keep = makePage(other.id)
    for (const p of [p1, p2, orphan, keep]) await savePage(p)
    d.pageIds = [p1.id, p2.id]
    await saveDoc(d)

    await deleteDoc(d.id)
    expect(await getDoc(d.id)).toBeUndefined()
    expect(await getPage(p1.id)).toBeUndefined()
    expect(await getPage(p2.id)).toBeUndefined()
    expect(await getPage(orphan.id)).toBeUndefined()
    expect(await getPage(keep.id)).toBeDefined()
    expect((await listDocs()).map((x) => x.id)).toEqual([other.id])
  })

  it('deleteDoc on a missing id is a no-op', async () => {
    await expect(deleteDoc('missing')).resolves.toBeUndefined()
  })
})

describe('pages', () => {
  it('round-trips a page including blobs (content and type)', async () => {
    const d = await createDoc()
    const p = makePage(d.id, 'p1', 'hello')
    await savePage(p)
    const got = await getPage('p1')
    expect(got).toBeDefined()
    expect(got!.original).toBeInstanceOf(Blob)
    expect(await got!.original.text()).toBe('orig-hello')
    expect(await got!.processed.text()).toBe('proc-hello')
    expect(await got!.thumb.text()).toBe('thumb-hello')
    expect(got!.thumb.type).toBe('image/webp')
    expect(got!.processed.type).toBe('image/jpeg')
    const { original: _o, processed: _p, thumb: _t, ...meta } = got!
    const { original: _o2, processed: _p2, thumb: _t2, ...metaIn } = p
    expect(meta).toEqual(metaIn)
  })

  it('stores blobs as ArrayBuffers (Safari-safe) but tolerates raw Blobs', async () => {
    const d = await createDoc()
    await savePage(makePage(d.id, 'p1'))
    const stored = await get(`page:p1`, raw)
    expect(stored.processed.buf).toBeInstanceOf(ArrayBuffer)
    await set('page:legacy', makePage(d.id, 'legacy', 'L'), raw)
    expect(await (await getPage('legacy'))!.processed.text()).toBe('proc-L')
  })

  it('savePage overwrites', async () => {
    const d = await createDoc()
    const p = makePage(d.id, 'p1')
    await savePage(p)
    await savePage({ ...p, filter: 'bw', rotation: 180 })
    const got = await getPage('p1')
    expect(got?.filter).toBe('bw')
    expect(got?.rotation).toBe(180)
  })

  it('getPages preserves order and skips missing', async () => {
    const d = await createDoc()
    for (const id of ['a', 'b', 'c']) await savePage(makePage(d.id, id))
    expect((await getPages(['c', 'missing', 'a', 'b'])).map((p) => p.id)).toEqual(['c', 'a', 'b'])
    expect(await getPages([])).toEqual([])
  })

  it('deletePage removes the page but not the doc pageIds entry', async () => {
    const d = await createDoc()
    const p = makePage(d.id, 'p1')
    await savePage(p)
    d.pageIds = ['p1']
    await saveDoc(d)
    await deletePage('p1')
    expect(await getPage('p1')).toBeUndefined()
    expect((await getDoc(d.id))?.pageIds).toEqual(['p1'])
    await expect(deletePage('p1')).resolves.toBeUndefined()
  })
})

describe('newId', () => {
  it('returns unique UUID-shaped ids', () => {
    const ids = new Set(Array.from({ length: 100 }, newId))
    expect(ids.size).toBe(100)
    for (const id of ids) expect(id).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('falls back when randomUUID is unavailable', () => {
    vi.stubGlobal('crypto', { getRandomValues: (b: Uint8Array) => b.fill(7) })
    expect(newId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    vi.stubGlobal('crypto', undefined)
    expect(newId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })
})

describe('requestPersistence', () => {
  it('returns false without the Storage API', async () => {
    vi.stubGlobal('navigator', {})
    expect(await requestPersistence()).toBe(false)
  })

  it('uses navigator.storage.persist', async () => {
    const persist = vi.fn(async () => true)
    vi.stubGlobal('navigator', { storage: { persist, persisted: async () => false } })
    expect(await requestPersistence()).toBe(true)
    expect(persist).toHaveBeenCalledOnce()
  })

  it('returns false when persist throws', async () => {
    vi.stubGlobal('navigator', { storage: { persist: async () => { throw new Error('x') } } })
    expect(await requestPersistence()).toBe(false)
  })
})
