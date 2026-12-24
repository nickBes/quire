import { useEffect, useState } from 'preact/hooks'
import { useCapture } from '../components/capture'
import { confirm } from '../components/confirm'
import { imageFileName, quickDownloadPdf } from '../components/exporting'
import { errorMessage } from '../components/hooks'
import { IconBack, IconCamera, IconDoc, IconDownload, IconImages, IconPencil, IconShare } from '../components/icons'
import { goBack, navigate, paths } from '../components/nav'
import { PageGrid } from '../components/PageGrid'
import { PageSheet } from '../components/PageSheet'
import { toast } from '../components/toast'
import { renderPage } from '../lib/imaging'
import { download } from '../lib/share'
import { deletePage, getDoc, getPages, saveDoc, savePage } from '../lib/store'
import type { FilterMode, Page, Rotation, ScanDoc } from '../types'

export function DocumentScreen({ docId }: { docId: string }) {
  const [doc, setDoc] = useState<ScanDoc | null>(null)
  const [pages, setPages] = useState<Page[] | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [pdfBusy, setPdfBusy] = useState(false)
  const [name, setName] = useState('')

  const load = async () => {
    try {
      const d = await getDoc(docId)
      if (!d) {
        toast('Document not found', 'error')
        return navigate(paths.library(), { replace: true })
      }
      const ps = await getPages(d.pageIds)
      // Drop ids whose pages went missing, so order ops stay consistent.
      const clean = ps.length !== d.pageIds.length ? { ...d, pageIds: ps.map((p) => p.id) } : d
      setDoc(clean)
      setName(clean.name)
      setPages(ps)
    } catch (e) {
      toast(`Couldn't open the document: ${errorMessage(e)}`, 'error')
    }
  }
  useEffect(() => void load(), [docId])

  const capture = useCapture({
    docId,
    onDone: ({ doc: d, pageIds, source }) => {
      if (source === 'camera' && pageIds.length === 1) navigate(paths.crop(d.id, pageIds[0]))
      else load()
    },
  })

  const persistOrder = async (nextPages: Page[]) => {
    if (!doc) return
    const next = { ...doc, pageIds: nextPages.map((p) => p.id) }
    setPages(nextPages)
    setDoc(next)
    try {
      await saveDoc(next)
    } catch (e) {
      toast(`Couldn't save: ${errorMessage(e)}`, 'error')
    }
  }

  const reorder = (from: number, to: number) => {
    if (!pages || from === to) return
    const next = [...pages]
    const [m] = next.splice(from, 1)
    next.splice(to, 0, m)
    persistOrder(next)
  }

  const rename = async () => {
    if (!doc) return
    const n = name.trim()
    if (!n) return setName(doc.name)
    if (n === doc.name) return
    const next = { ...doc, name: n }
    setDoc(next)
    setName(n)
    try {
      await saveDoc(next)
    } catch (e) {
      toast(`Couldn't rename: ${errorMessage(e)}`, 'error')
    }
  }

  const changePage = async (page: Page, filter: FilterMode, rotation: Rotation) => {
    setBusy(true)
    try {
      const r = await renderPage(page.original, page.corners, filter, rotation)
      const next = { ...page, filter, rotation, ...r }
      await savePage(next)
      setPages((ps) => ps?.map((p) => (p.id === page.id ? next : p)) ?? null)
      if (doc) saveDoc(doc).catch(() => {}) // bump updatedAt
    } catch (e) {
      toast(`Couldn't update the page: ${errorMessage(e)}`, 'error')
    } finally {
      setBusy(false)
    }
  }

  const removePage = async (page: Page) => {
    if (!doc || !pages) return
    const ok = await confirm({ title: 'Delete this page?', message: "It will be removed from this document. This can't be undone.", confirmLabel: 'Delete', danger: true })
    if (!ok) return
    setOpenId(null)
    const rest = pages.filter((p) => p.id !== page.id)
    await persistOrder(rest)
    try {
      await deletePage(page.id)
    } catch (e) {
      console.warn(e)
    }
  }

  const quickPdf = async () => {
    if (!doc) return
    setPdfBusy(true)
    try {
      await quickDownloadPdf(doc)
    } catch (e) {
      toast(`Couldn't create the PDF: ${errorMessage(e)}`, 'error')
    } finally {
      setPdfBusy(false)
    }
  }

  const openIndex = pages?.findIndex((p) => p.id === openId) ?? -1
  const openPage = openIndex >= 0 ? pages![openIndex] : null
  const n = pages?.length ?? 0
  const empty = pages !== null && n === 0

  return (
    <div class="screen">
      <header class="topbar">
        <button class="icon-btn" aria-label="Back to library" onClick={() => goBack(paths.library())}>
          <IconBack />
        </button>
        <span class="spacer" />
        <div class="topbar-actions">
          <button class="icon-btn" aria-label="Download PDF" title="Download PDF" onClick={quickPdf} disabled={!n || pdfBusy}>
            {pdfBusy ? <span class="spinner small" /> : <IconDownload />}
          </button>
          <button class="btn btn-primary" onClick={() => navigate(paths.export(docId))} disabled={!n}>
            <IconShare /> Export
          </button>
        </div>
      </header>

      <main class="content">
        {doc && (
          <div class="doc-head">
            <label class="rename">
              <span class="visually-hidden">Document name</span>
              <input
                class="rename-input"
                value={name}
                maxLength={120}
                enterKeyHint="done"
                onInput={(e) => setName(e.currentTarget.value)}
                onBlur={rename}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.currentTarget.blur()
                  if (e.key === 'Escape') {
                    setName(doc.name)
                    requestAnimationFrame(() => (e.target as HTMLInputElement).blur())
                  }
                }}
              />
              <IconPencil size={18} />
            </label>
            <p class="doc-sub">
              {n} page{n === 1 ? '' : 's'}
              {n > 1 && ' · drag ⠿ to reorder'}
            </p>
          </div>
        )}
        {pages === null ? (
          <div class="center-fill">
            <div class="spinner" aria-label="Loading" />
          </div>
        ) : empty ? (
          <div class="empty">
            <div class="empty-art" aria-hidden="true">
              <IconDoc size={48} />
            </div>
            <h2>No pages</h2>
            <p>Add a page with the camera or from your gallery.</p>
          </div>
        ) : (
          <PageGrid pages={pages} onOpen={(i) => setOpenId(pages[i].id)} onReorder={reorder} />
        )}
      </main>

      <div class="fab-bar">
        <button class="fab fab-secondary" onClick={capture.openGallery} disabled={capture.busy} aria-label="Add pages from gallery">
          <IconImages />
        </button>
        <button class="fab" onClick={capture.openCamera} disabled={capture.busy}>
          <IconCamera /> <span>Add page</span>
        </button>
      </div>

      {openPage && doc && (
        <PageSheet
          page={openPage}
          index={openIndex}
          total={n}
          busy={busy}
          onClose={() => setOpenId(null)}
          onChange={(f, r) => changePage(openPage, f, r)}
          onCrop={() => navigate(paths.crop(docId, openPage.id))}
          onMove={(d) => reorder(openIndex, openIndex + d)}
          onDownload={() => download(openPage.processed, imageFileName(doc, openIndex))}
          onDelete={() => removePage(openPage)}
        />
      )}
      {capture.ui}
    </div>
  )
}
