import 'fake-indexeddb/auto'
import { clear, createStore, get, keys } from 'idb-keyval'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Page } from '../types'
import { MemDir, MemFile } from './opfs-mock.test-util'

type Store = typeof import('./store')
const raw = createStore('quire', 'kv')

function makePage(docId: string, id: string = crypto.randomUUID(), text = id): Page {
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

/** Fresh store module: its OPFS/backend detection is cached per module instance. */
async function loadStore(): Promise<Store> {
  vi.resetModules()
  return import('./store')
}

type Env = { name: string; opfs: 'opfs' | 'idb'; setup: () => MemDir | undefined }
const ENVS: Env[] = [
  {
    name: 'OPFS (createWritable)',
    opfs: 'opfs',
    setup: () => {
      const root = new MemDir('', { writable: true })
      vi.stubGlobal('navigator', { storage: { getDirectory: async () => root } })
      return root
    },
  },
  {
    name: 'IDB fallback: no OPFS',
    opfs: 'idb',
    setup: () => (vi.stubGlobal('navigator', { storage: {} }), undefined),
  },
  {
    name: 'IDB fallback: getDirectory throws (private mode)',
    opfs: 'idb',
    setup: () => {
      vi.stubGlobal('navigator', {
        storage: {
          getDirectory: async () => {
            throw new DOMException('denied', 'SecurityError')
          },
        },
      })
      return undefined
    },
  },
  {
    name: 'IDB fallback: OPFS without createWritable and no Worker',
    opfs: 'idb',
    setup: () => {
      const root = new MemDir('', { writable: false })
      vi.stubGlobal('navigator', { storage: { getDirectory: async () => root } })
      return root
    },
  },
]

beforeEach(async () => {
  await clear(raw)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

describe.each(ENVS)('store on $name', (env) => {
  let s: Store
  let root: MemDir | undefined
  beforeEach(async () => {
    root = env.setup()
    s = await loadStore()
  })

  describe('docs', () => {
    it('createDoc uses a local-time default name and persists', async () => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(new Date(2026, 11, 24, 19, 30, 12))
      const doc = await s.createDoc()
      expect(doc.name).toBe('Scan 2026-12-24 19:30')
      expect(doc.pageIds).toEqual([])
      expect(doc.createdAt).toBe(doc.updatedAt)
      expect(await s.getDoc(doc.id)).toEqual(doc)
    })

    it('createDoc keeps a given name; blank falls back to default', async () => {
      expect((await s.createDoc('Taxes')).name).toBe('Taxes')
      expect((await s.createDoc('  ')).name).toMatch(/^Scan \d{4}-\d{2}-\d{2} \d{2}:\d{2}$/)
    })

    it('getDoc returns undefined for unknown ids', async () => {
      expect(await s.getDoc('nope')).toBeUndefined()
    })

    it('saveDoc bumps updatedAt and listDocs sorts newest first', async () => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(1_000)
      const a = await s.createDoc('a')
      vi.setSystemTime(2_000)
      await s.createDoc('b')
      vi.setSystemTime(3_000)
      const c = await s.createDoc('c')
      vi.setSystemTime(4_000)
      const before = a.updatedAt
      a.name = 'a2'
      await s.saveDoc(a)
      vi.setSystemTime(5_000)
      expect(a.updatedAt).toBeGreaterThan(before)
      const stored = await s.getDoc(a.id)
      expect(stored?.name).toBe('a2')
      expect(stored?.updatedAt).toBe(a.updatedAt)
      await s.saveDoc(c)
      expect((await s.listDocs()).map((d) => d.name)).toEqual(['c', 'a2', 'b'])
    })

    it('saveDoc strictly increases updatedAt even within the same millisecond', async () => {
      vi.useFakeTimers({ toFake: ['Date'] })
      vi.setSystemTime(1_000)
      const d = await s.createDoc()
      await s.saveDoc(d)
      expect(d.updatedAt).toBe(1_001)
      await s.saveDoc(d)
      expect(d.updatedAt).toBe(1_002)
    })

    it('listDocs ignores pages', async () => {
      const d = await s.createDoc('x')
      await s.savePage(makePage(d.id))
      expect(await s.listDocs()).toHaveLength(1)
    })

    it('deleteDoc removes the doc, its listed pages and orphan pages, but not other docs', async () => {
      const d = await s.createDoc('d')
      const other = await s.createDoc('other')
      const p1 = makePage(d.id)
      const p2 = makePage(d.id)
      const orphan = makePage(d.id) // saved but never added to pageIds
      const keep = makePage(other.id)
      for (const p of [p1, p2, orphan, keep]) await s.savePage(p)
      d.pageIds = [p1.id, p2.id]
      await s.saveDoc(d)

      await s.deleteDoc(d.id)
      expect(await s.getDoc(d.id)).toBeUndefined()
      for (const p of [p1, p2, orphan]) {
        expect(await s.getPage(p.id)).toBeUndefined()
        expect(root?.at(`pages/${p.id}`)).toBeUndefined()
      }
      expect(await s.getPage(keep.id)).toBeDefined()
      expect((await s.listDocs()).map((x) => x.id)).toEqual([other.id])
      // Nothing of the deleted doc is left in IndexedDB.
      const left = (await keys<string>(raw)).filter((k) => [p1, p2, orphan].some((p) => k.includes(p.id)) || k.includes(d.id))
      expect(left).toEqual([])
    })

    it('deleteDoc on a missing id is a no-op', async () => {
      await expect(s.deleteDoc('missing')).resolves.toBeUndefined()
    })
  })

  describe('pages', () => {
    it('round-trips a page including blobs (content and type)', async () => {
      const d = await s.createDoc()
      const p = makePage(d.id, 'p1', 'hello')
      await s.savePage(p)
      const got = await s.getPage('p1')
      expect(got).toBeDefined()
      expect(got!.original).toBeInstanceOf(Blob)
      expect(await got!.original.text()).toBe('orig-hello')
      expect(await got!.processed.text()).toBe('proc-hello')
      expect(await got!.thumb.text()).toBe('thumb-hello')
      expect(got!.thumb.type).toBe('image/webp')
      expect(got!.processed.type).toBe('image/jpeg')
      // Exactly the Page shape: no internal fields leak out.
      expect(Object.keys(got!).sort()).toEqual(Object.keys(p).sort())
      const { original: _o, processed: _p, thumb: _t, ...meta } = got!
      const { original: _o2, processed: _p2, thumb: _t2, ...metaIn } = p
      expect(meta).toEqual(metaIn)
    })

    it(`keeps blob bytes in ${env.opfs === 'opfs' ? 'OPFS files, only metadata in IDB' : 'IndexedDB as ArrayBuffers'}`, async () => {
      const d = await s.createDoc()
      await s.savePage(makePage(d.id, 'p1', 'x'))
      const record = await get('page:p1', raw)
      expect(record.original).toBeUndefined()
      expect(record.processed).toBeUndefined()
      expect(record.thumb).toBeUndefined()
      const idbBlob = await get('blob:p1:processed', raw)
      if (env.opfs === 'opfs') {
        expect(idbBlob).toBeUndefined()
        for (const n of ['original', 'processed', 'thumb']) {
          expect(root!.at(`pages/p1/${n}.jpg`)).toBeInstanceOf(MemFile)
        }
        const f = root!.at('pages/p1/processed.jpg') as MemFile
        expect(new TextDecoder().decode(f.data)).toBe('proc-x')
        expect(root!.at('pages/.probe')).toBeUndefined()
      } else {
        expect(idbBlob.buf).toBeInstanceOf(ArrayBuffer)
        expect(root?.at('pages/p1')).toBeUndefined()
      }
    })

    it('survives a "reload" (new module instance)', async () => {
      const d = await s.createDoc()
      await s.savePage(makePage(d.id, 'p1', 'persist'))
      const s2 = await loadStore()
      expect(await (await s2.getPage('p1'))!.thumb.text()).toBe('thumb-persist')
    })

    it('savePage overwrites', async () => {
      const d = await s.createDoc()
      const p = makePage(d.id, 'p1', 'one')
      await s.savePage(p)
      await s.savePage({ ...p, filter: 'bw', rotation: 180, processed: new Blob(['new'], { type: 'image/jpeg' }) })
      const got = await s.getPage('p1')
      expect(got?.filter).toBe('bw')
      expect(got?.rotation).toBe(180)
      expect(await got!.processed.text()).toBe('new')
      expect(await got!.original.text()).toBe('orig-one')
    })

    it('savePage accepts the blobs it handed out (re-save of a loaded page)', async () => {
      const d = await s.createDoc()
      await s.savePage(makePage(d.id, 'p1', 'again'))
      const loaded = (await s.getPage('p1'))!
      await s.savePage({ ...loaded, filter: 'grayscale' })
      expect(await (await s.getPage('p1'))!.original.text()).toBe('orig-again')
    })

    it('getPages preserves order and skips missing', async () => {
      const d = await s.createDoc()
      for (const id of ['a', 'b', 'c']) await s.savePage(makePage(d.id, id))
      expect((await s.getPages(['c', 'missing', 'a', 'b'])).map((p) => p.id)).toEqual(['c', 'a', 'b'])
      expect(await s.getPages([])).toEqual([])
    })

    it('deletePage removes the page (and its files) but not the doc pageIds entry', async () => {
      const d = await s.createDoc()
      await s.savePage(makePage(d.id, 'p1'))
      d.pageIds = ['p1']
      await s.saveDoc(d)
      await s.deletePage('p1')
      expect(await s.getPage('p1')).toBeUndefined()
      expect(root?.at('pages/p1')).toBeUndefined()
      expect((await keys<string>(raw)).filter((k) => k.includes('p1'))).toEqual([])
      expect((await s.getDoc(d.id))?.pageIds).toEqual(['p1'])
      await expect(s.deletePage('p1')).resolves.toBeUndefined()
    })
  })
})

describe('OPFS specifics', () => {
  it('writes no metadata when a file write fails', async () => {
    const root = new MemDir('', { writable: true })
    vi.stubGlobal('navigator', { storage: { getDirectory: async () => root } })
    const s = await loadStore()
    const d = await s.createDoc()
    await s.savePage(makePage(d.id, 'warmup')) // detect backend while writes still work
    root.opts.failWrites = true
    await expect(s.savePage(makePage(d.id, 'p1'))).rejects.toThrow()
    expect(await get('page:p1', raw)).toBeUndefined()
    expect(await s.getPage('p1')).toBeUndefined()
  })

  it('treats a page whose files vanished (evicted) as missing', async () => {
    const root = new MemDir('', { writable: true })
    vi.stubGlobal('navigator', { storage: { getDirectory: async () => root } })
    const s = await loadStore()
    const d = await s.createDoc()
    await s.savePage(makePage(d.id, 'a'))
    await s.savePage(makePage(d.id, 'b'))
    await (root.at('pages') as MemDir).removeEntry('a', { recursive: true })
    expect(await s.getPage('a')).toBeUndefined()
    expect((await s.getPages(['a', 'b'])).map((p) => p.id)).toEqual(['b'])
  })

  it('reads pages saved under the IDB fallback after OPFS becomes available, and migrates on re-save', async () => {
    vi.stubGlobal('navigator', { storage: {} })
    const s1 = await loadStore()
    const d = await s1.createDoc()
    await s1.savePage(makePage(d.id, 'p1', 'old'))

    const root = new MemDir('', { writable: true })
    vi.stubGlobal('navigator', { storage: { getDirectory: async () => root } })
    const s2 = await loadStore()
    const loaded = (await s2.getPage('p1'))!
    expect(await loaded.processed.text()).toBe('proc-old')
    await s2.savePage(loaded)
    expect(root.at('pages/p1/processed.jpg')).toBeInstanceOf(MemFile)
    expect(await get('blob:p1:processed', raw)).toBeUndefined()
    expect(await (await s2.getPage('p1'))!.processed.text()).toBe('proc-old')
  })
})

describe('newId', () => {
  it('returns unique UUID-shaped ids', async () => {
    const { newId } = await loadStore()
    const ids = new Set(Array.from({ length: 100 }, newId))
    expect(ids.size).toBe(100)
    for (const id of ids) expect(id).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('falls back when randomUUID is unavailable', async () => {
    const { newId } = await loadStore()
    vi.stubGlobal('crypto', { getRandomValues: (b: Uint8Array) => b.fill(7) })
    expect(newId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    vi.stubGlobal('crypto', undefined)
    expect(newId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
  })
})

describe('requestPersistence', () => {
  it('returns false without the Storage API', async () => {
    vi.stubGlobal('navigator', {})
    expect(await (await loadStore()).requestPersistence()).toBe(false)
  })

  it('uses navigator.storage.persist', async () => {
    const persist = vi.fn(async () => true)
    vi.stubGlobal('navigator', { storage: { persist, persisted: async () => false } })
    expect(await (await loadStore()).requestPersistence()).toBe(true)
    expect(persist).toHaveBeenCalledOnce()
  })

  it('returns false when persist throws', async () => {
    vi.stubGlobal('navigator', {
      storage: {
        persist: async () => {
          throw new Error('x')
        },
      },
    })
    expect(await (await loadStore()).requestPersistence()).toBe(false)
  })
})
