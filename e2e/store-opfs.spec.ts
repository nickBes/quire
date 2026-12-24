// Verifies the real OPFS path of src/lib/store.ts in Chromium: write a page, reload, read back
// identical bytes. Runs the store module straight from the Vite dev server.
import { expect, test, type Page as PwPage } from '@playwright/test'

const STORE = '/src/lib/store.ts'

async function writePage(page: PwPage) {
  return page.evaluate(async (storeUrl) => {
    const s = await import(/* @vite-ignore */ storeUrl)
    const bytes = (n: number, seed: number) => {
      const b = new Uint8Array(n)
      let x = seed
      for (let i = 0; i < n; i++) b[i] = (x = (x * 1103515245 + 12345) >>> 0) >>> 24
      return b
    }
    const doc = await s.createDoc('E2E')
    const id = s.newId()
    const original = bytes(300_000, 1)
    const processed = bytes(120_000, 2)
    const thumb = bytes(9_000, 3)
    await s.savePage({
      id,
      docId: doc.id,
      original: new Blob([original], { type: 'image/jpeg' }),
      originalWidth: 3000,
      originalHeight: 2000,
      corners: null,
      filter: 'bw',
      rotation: 270,
      processed: new Blob([processed], { type: 'image/jpeg' }),
      thumb: new Blob([thumb], { type: 'image/webp' }),
      width: 1000,
      height: 1400,
    })
    doc.pageIds.push(id)
    await s.saveDoc(doc)
    const hex = async (b: Uint8Array) =>
      [...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map((x) => x.toString(16).padStart(2, '0')).join('')
    return {
      docId: doc.id,
      pageId: id,
      hashes: { original: await hex(original), processed: await hex(processed), thumb: await hex(thumb) },
      persisted: await s.requestPersistence(),
    }
  }, STORE)
}

async function readBack(page: PwPage, docId: string, pageId: string) {
  return page.evaluate(
    async ({ storeUrl, docId, pageId }) => {
      const s = await import(/* @vite-ignore */ storeUrl)
      const doc = await s.getDoc(docId)
      const [p] = await s.getPages(doc.pageIds)
      const hex = async (b: Blob) =>
        [...new Uint8Array(await crypto.subtle.digest('SHA-256', await b.arrayBuffer()))]
          .map((x) => x.toString(16).padStart(2, '0'))
          .join('')
      // Look at OPFS directly: the files must be there.
      const root = await navigator.storage.getDirectory()
      const dir = await (await root.getDirectoryHandle('pages')).getDirectoryHandle(pageId)
      const sizes: Record<string, number> = {}
      for (const n of ['original', 'processed', 'thumb']) sizes[n] = (await (await dir.getFileHandle(`${n}.jpg`)).getFile()).size
      // And IndexedDB must hold metadata only.
      const record = await new Promise<Record<string, unknown>>((resolve, reject) => {
        const req = indexedDB.open('quire')
        req.onerror = () => reject(req.error)
        req.onsuccess = () => {
          const get = req.result.transaction('kv').objectStore('kv').get(`page:${pageId}`)
          get.onsuccess = () => resolve(get.result)
          get.onerror = () => reject(get.error)
        }
      })
      return {
        id: p.id,
        filter: p.filter,
        rotation: p.rotation,
        types: { original: p.original.type, processed: p.processed.type, thumb: p.thumb.type },
        hashes: { original: await hex(p.original), processed: await hex(p.processed), thumb: await hex(p.thumb) },
        sizes,
        recordKeys: Object.keys(record).sort(),
        blobStore: record.blobStore,
      }
    },
    { storeUrl: STORE, docId, pageId },
  )
}

async function deleteAndCheck(page: PwPage, docId: string, pageId: string) {
  return page.evaluate(
    async ({ storeUrl, docId, pageId }) => {
      const s = await import(/* @vite-ignore */ storeUrl)
      await s.deleteDoc(docId)
      const pages = await (await navigator.storage.getDirectory()).getDirectoryHandle('pages')
      let exists = true
      try {
        await pages.getDirectoryHandle(pageId)
      } catch {
        exists = false
      }
      return { exists, page: (await s.getPage(pageId)) ?? null, docs: (await s.listDocs()).length }
    },
    { storeUrl: STORE, docId, pageId },
  )
}

for (const variant of ['createWritable', 'worker (no createWritable, like Safari < 17)'] as const) {
  test(`OPFS via ${variant}: write, reload, read back identical bytes`, async ({ page }) => {
    if (variant !== 'createWritable') {
      await page.addInitScript(() => {
        // @ts-expect-error simulate Safari < 17 on the main thread
        delete FileSystemFileHandle.prototype.createWritable
      })
    }
    await page.goto('/')
    const written = await writePage(page)

    await page.reload()
    const got = await readBack(page, written.docId, written.pageId)
    expect(got.id).toBe(written.pageId)
    expect(got.filter).toBe('bw')
    expect(got.rotation).toBe(270)
    expect(got.types).toEqual({ original: 'image/jpeg', processed: 'image/jpeg', thumb: 'image/webp' })
    expect(got.hashes).toEqual(written.hashes)
    expect(got.sizes).toEqual({ original: 300_000, processed: 120_000, thumb: 9_000 })
    expect(got.blobStore).toBe('opfs')
    expect(got.recordKeys).not.toContain('original')
    expect(got.recordKeys).not.toContain('processed')
    expect(got.recordKeys).not.toContain('thumb')

    const del = await deleteAndCheck(page, written.docId, written.pageId)
    expect(del).toEqual({ exists: false, page: null, docs: 0 })
  })
}
