import { useEffect, useRef, useState } from 'preact/hooks'
import {
  downloadImages,
  getExportSettings,
  makePdf,
  pdfFileName,
  safeCanShare,
  saveExportSettings,
  shareImages,
  type ExportSettings,
  type Quality,
} from '../components/exporting'
import { errorMessage, formatBytes } from '../components/hooks'
import { IconBack, IconDownload, IconImages, IconPdf, IconShare } from '../components/icons'
import { goBack, navigate, paths } from '../components/nav'
import { Segmented } from '../components/Segmented'
import { toast } from '../components/toast'
import { download, shareOrDownload } from '../lib/share'
import { getDoc, getPages, saveDoc } from '../lib/store'
import type { Page, PdfPageSize, ScanDoc } from '../types'

const SIZES: { id: PdfPageSize; label: string }[] = [
  { id: 'a4', label: 'A4' },
  { id: 'letter', label: 'Letter' },
  { id: 'fit', label: 'Fit' },
]
const QUALITIES: { id: Quality; label: string }[] = [
  { id: 'high', label: 'High' },
  { id: 'medium', label: 'Medium' },
  { id: 'small', label: 'Small' },
]

export function ExportScreen({ docId }: { docId: string }) {
  const [doc, setDoc] = useState<ScanDoc | null>(null)
  const [pages, setPages] = useState<Page[] | null>(null)
  const [settings, setSettings] = useState<ExportSettings>(getExportSettings)
  const [pdf, setPdf] = useState<{ blob: Blob; key: string } | null>(null)
  const [pdfError, setPdfError] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [sharing, setSharing] = useState(false)
  const canShare = safeCanShare()
  const buildSeq = useRef(0)
  const key = JSON.stringify(settings)

  useEffect(() => {
    ;(async () => {
      const d = await getDoc(docId)
      if (!d) return navigate(paths.library(), { replace: true })
      setDoc(d)
      setName(d.name)
      setPages(await getPages(d.pageIds))
    })().catch((e) => toast(errorMessage(e), 'error'))
  }, [docId])

  // Build the PDF up front so Share runs straight from the tap (iOS needs a fresh user gesture).
  useEffect(() => {
    if (!doc || !pages?.length) return
    const seq = ++buildSeq.current
    setPdfError(null)
    makePdf(doc, pages, settings)
      .then((blob) => seq === buildSeq.current && setPdf({ blob, key }))
      .catch((e) => seq === buildSeq.current && setPdfError(errorMessage(e)))
  }, [doc?.id, doc?.name, pages, key])

  const update = (s: ExportSettings) => {
    setSettings(s)
    saveExportSettings(s)
  }

  const rename = async () => {
    if (!doc) return
    const n = name.trim()
    if (!n || n === doc.name) return setName(doc.name)
    const next = { ...doc, name: n }
    setDoc(next)
    setName(n)
    await saveDoc(next).catch((e) => toast(`Couldn't rename: ${errorMessage(e)}`, 'error'))
  }

  const ready = pdf && pdf.key === key ? pdf.blob : null
  const filename = doc ? pdfFileName({ ...doc, name: name.trim() || doc.name }) : ''
  const imagesSize = pages?.reduce((s, p) => s + p.processed.size, 0) ?? 0
  const n = pages?.length ?? 0

  const sharePdf = async () => {
    if (!ready) return
    try {
      const r = await shareOrDownload(ready, filename)
      if (r === 'downloaded') toast('Downloaded')
    } catch (e) {
      toast(`Couldn't share: ${errorMessage(e)}`, 'error')
    }
  }
  const shareJpegs = async () => {
    if (!doc || !pages) return
    setSharing(true)
    try {
      const r = await shareImages(doc, pages)
      if (r === 'downloaded') toast('Downloaded')
    } catch (e) {
      toast(`Couldn't share: ${errorMessage(e)}`, 'error')
    } finally {
      setSharing(false)
    }
  }

  return (
    <div class="screen">
      <header class="topbar">
        <button class="icon-btn" aria-label="Back to document" onClick={() => goBack(paths.doc(docId))}>
          <IconBack />
        </button>
        <h1 class="title">Export</h1>
      </header>
      <main class="content export">
        {!doc || !pages ? (
          <div class="center-fill">
            <div class="spinner" aria-label="Loading" />
          </div>
        ) : (
          <>
            <label class="field">
              <span class="field-label">File name</span>
              <input
                class="text-input"
                value={name}
                maxLength={120}
                onInput={(e) => setName(e.currentTarget.value)}
                onBlur={rename}
                onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              />
            </label>

            <section class="card" aria-labelledby="pdf-h">
              <h2 id="pdf-h" class="card-title">
                <IconPdf /> PDF
              </h2>
              <Segmented label="Page size" options={SIZES} value={settings.pageSize} onChange={(pageSize) => update({ ...settings, pageSize })} />
              <Segmented label="Quality" options={QUALITIES} value={settings.quality} onChange={(quality) => update({ ...settings, quality })} />
              <p class="file-line" aria-live="polite">
                <span class="file-name">{filename}</span>
                <span class="file-size">
                  {pdfError ? 'Failed' : ready ? `${n} page${n === 1 ? '' : 's'} · ${formatBytes(ready.size)}` : 'Preparing…'}
                </span>
              </p>
              {pdfError && <p class="error-text">Couldn't create the PDF: {pdfError}</p>}
              <div class={`btn-pair ${canShare ? '' : 'single'}`}>
                <button class="btn btn-primary btn-lg" disabled={!ready} onClick={() => ready && download(ready, filename)}>
                  <IconDownload /> Download PDF
                </button>
                {canShare && (
                  <button class="btn btn-primary btn-lg" disabled={!ready} onClick={sharePdf}>
                    <IconShare /> Share
                  </button>
                )}
              </div>
            </section>

            <section class="card" aria-labelledby="img-h">
              <h2 id="img-h" class="card-title">
                <IconImages /> Images
              </h2>
              <p class="file-line">
                <span class="file-name">
                  {n} JPEG{n === 1 ? '' : 's'}
                </span>
                <span class="file-size">{formatBytes(imagesSize)}</span>
              </p>
              <div class={`btn-pair ${canShare ? '' : 'single'}`}>
                <button class="btn btn-secondary btn-lg" disabled={!n} onClick={() => doc && downloadImages(doc, pages)}>
                  <IconDownload /> Download JPEGs
                </button>
                {canShare && (
                  <button class="btn btn-secondary btn-lg" disabled={!n || sharing} onClick={shareJpegs}>
                    <IconShare /> Share
                  </button>
                )}
              </div>
            </section>
            <p class="note">Files are created on this device. Nothing is uploaded.</p>
          </>
        )}
      </main>
    </div>
  )
}
