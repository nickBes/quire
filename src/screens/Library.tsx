import { useEffect, useState } from 'preact/hooks'
import { useCapture, type CaptureResult } from '../components/capture'
import { confirm } from '../components/confirm'
import { quickDownloadPdf } from '../components/exporting'
import { errorMessage, formatDate, useBlobUrl } from '../components/hooks'
import { IconCamera, IconDoc, IconDownload, IconImages, IconMore, IconTrash } from '../components/icons'
import { navigate, paths } from '../components/nav'
import { Sheet } from '../components/Sheet'
import { toast } from '../components/toast'
import { deleteDoc, getPage, listDocs, requestPersistence } from '../lib/store'
import type { ScanDoc } from '../types'

let persistenceAsked = false

type Item = { doc: ScanDoc; thumb?: Blob }

export function LibraryScreen() {
  const [items, setItems] = useState<Item[] | null>(null)
  const [menuFor, setMenuFor] = useState<ScanDoc | null>(null)
  const [working, setWorking] = useState(false)

  const load = async () => {
    try {
      const docs = await listDocs()
      const withThumbs = await Promise.all(
        docs.map(async (doc) => ({
          doc,
          thumb: doc.pageIds[0] ? (await getPage(doc.pageIds[0]).catch(() => undefined))?.thumb : undefined,
        })),
      )
      setItems(withThumbs)
    } catch (e) {
      setItems([])
      toast(`Couldn't load your scans: ${errorMessage(e)}`, 'error')
    }
  }

  useEffect(() => {
    load()
    if (!persistenceAsked) {
      persistenceAsked = true
      requestPersistence().catch(() => false)
    }
  }, [])

  const capture = useCapture({
    onDone: ({ doc, pageIds, source }: CaptureResult) => {
      navigate(paths.doc(doc.id))
      if (source === 'camera' && pageIds.length === 1) navigate(paths.crop(doc.id, pageIds[0]))
    },
  })

  const remove = async (doc: ScanDoc) => {
    setMenuFor(null)
    const n = doc.pageIds.length
    const ok = await confirm({
      title: `Delete “${doc.name}”?`,
      message: `${n} page${n === 1 ? '' : 's'} will be removed from this device. This can't be undone.`,
      confirmLabel: 'Delete',
      danger: true,
    })
    if (!ok) return
    try {
      await deleteDoc(doc.id)
      setItems((list) => list?.filter((i) => i.doc.id !== doc.id) ?? null)
      toast('Deleted')
    } catch (e) {
      toast(`Couldn't delete: ${errorMessage(e)}`, 'error')
    }
  }

  const downloadPdf = async (doc: ScanDoc) => {
    setMenuFor(null)
    setWorking(true)
    try {
      await quickDownloadPdf(doc)
    } catch (e) {
      toast(`Couldn't create the PDF: ${errorMessage(e)}`, 'error')
    } finally {
      setWorking(false)
    }
  }

  return (
    <div class="screen">
      <header class="topbar">
        <h1 class="brand">Quire</h1>
        <div class="topbar-actions">
          <button class="btn btn-ghost" onClick={capture.openGallery} disabled={capture.busy}>
            <IconImages /> Import
          </button>
        </div>
      </header>

      <main class="content library">
        {items === null ? (
          <div class="center-fill">
            <div class="spinner" aria-label="Loading" />
          </div>
        ) : items.length === 0 ? (
          <div class="empty">
            <DemoVideo />
            <h2>No scans yet</h2>
            <p>Photograph a document with the Scan button, or import photos you already have.</p>
            <button class="btn btn-secondary" onClick={capture.openGallery}>
              <IconImages /> Import from gallery
            </button>
          </div>
        ) : (
          <ul class="doc-list" aria-label="Documents">
            {items.map((it) => (
              <DocRow key={it.doc.id} item={it} onMenu={() => setMenuFor(it.doc)} />
            ))}
          </ul>
        )}
      </main>

      <div class="fab-bar">
        <button class="fab" onClick={capture.openCamera} disabled={capture.busy}>
          <IconCamera /> <span>Scan</span>
        </button>
      </div>

      {menuFor && (
        <Sheet title={menuFor.name} onClose={() => setMenuFor(null)}>
          <div class="menu-list">
            <button class="menu-item" onClick={() => downloadPdf(menuFor)} disabled={!menuFor.pageIds.length}>
              <IconDownload /> Download PDF
            </button>
            <button class="menu-item danger" onClick={() => remove(menuFor)}>
              <IconTrash /> Delete
            </button>
          </div>
        </Sheet>
      )}
      {working && (
        <div class="modal-backdrop">
          <div class="modal progress-modal">
            <div class="spinner" aria-hidden="true" />
            <p>Creating PDF…</p>
          </div>
        </div>
      )}
      {capture.ui}
    </div>
  )
}

function DocRow({ item, onMenu }: { item: Item; onMenu: () => void }) {
  const url = useBlobUrl(item.thumb)
  const { doc } = item
  const n = doc.pageIds.length
  return (
    <li class="doc-row">
      <a class="doc-link" href={paths.doc(doc.id)} onClick={(e) => (e.preventDefault(), navigate(paths.doc(doc.id)))}>
        <span class="doc-thumb">{url ? <img src={url} alt="" /> : <IconDoc />}</span>
        <span class="doc-meta">
          <span class="doc-name">{doc.name}</span>
          <span class="doc-sub">
            {n} page{n === 1 ? '' : 's'} · {formatDate(doc.updatedAt)}
          </span>
        </span>
      </a>
      <button class="icon-btn" aria-label={`More options for ${doc.name}`} onClick={onMenu}>
        <IconMore />
      </button>
    </li>
  )
}

/** Looping demo clip for the empty state. Loaded as a blob so it plays from the precache offline
 *  (a plain <video src> makes range requests, which the service worker precache can't answer). */
function DemoVideo() {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let url: string | null = null
    let alive = true
    fetch(`${import.meta.env.BASE_URL}demo/demo.mp4`)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((b) => {
        if (!alive) return
        url = URL.createObjectURL(b)
        setSrc(url)
      })
      .catch(() => {})
    return () => {
      alive = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [])
  return (
    <video
      class="demo-video"
      src={src ?? undefined}
      poster={`${import.meta.env.BASE_URL}demo/demo-poster.jpg`}
      autoplay
      muted
      loop
      playsInline
      aria-label="Demo: scanning a page, adjusting corners, choosing a filter and downloading the PDF"
    />
  )
}
