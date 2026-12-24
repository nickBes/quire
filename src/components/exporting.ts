// OWNER: export screen agent. Export helpers shared by Export, Filter, Library and the page sheet.
import { translate } from '@/i18n'
import { buildPdf } from '../lib/pdf'
import { canShareFiles, download, shareOrDownload } from '../lib/share'
import { getPages } from '../lib/store'
import type { Page, PdfPageSize, ScanDoc } from '../types'
import { fileBase } from './hooks'

export type Quality = 'high' | 'medium' | 'small'
export type ExportSettings = { pageSize: PdfPageSize; quality: Quality }

export const QUALITY_VALUE: Record<Quality, number | undefined> = { high: undefined, medium: 0.7, small: 0.5 }
const KEY = 'quire.export'
const DEFAULTS: ExportSettings = { pageSize: 'a4', quality: 'high' }

export function getExportSettings(): ExportSettings {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<ExportSettings> | null
    const pageSize = s?.pageSize && ['a4', 'letter', 'fit'].includes(s.pageSize) ? s.pageSize : DEFAULTS.pageSize
    const quality = s?.quality && s.quality in QUALITY_VALUE ? s.quality : DEFAULTS.quality
    return { pageSize, quality }
  } catch {
    return DEFAULTS
  }
}

export function saveExportSettings(s: ExportSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s))
  } catch {
    /* private mode etc. */
  }
}

export type ExportKind = 'pdf' | 'images'
const KIND_KEY = 'quire.export.kind'

/** Last chosen tab on the Export step (PDF or JPEG images). */
export function getExportKind(): ExportKind {
  try {
    return localStorage.getItem(KIND_KEY) === 'images' ? 'images' : 'pdf'
  } catch {
    return 'pdf'
  }
}

export function saveExportKind(k: ExportKind) {
  try {
    localStorage.setItem(KIND_KEY, k)
  } catch {
    /* private mode etc. */
  }
}

export const pdfFileName = (doc: ScanDoc) => `${fileBase(doc.name)}.pdf`
export const imageFileName = (doc: ScanDoc, index: number) => `${fileBase(doc.name)} - p${index + 1}.jpg`

export function makePdf(doc: ScanDoc, pages: Page[], s: ExportSettings): Promise<Blob> {
  return buildPdf(pages, { pageSize: s.pageSize, quality: QUALITY_VALUE[s.quality], title: doc.name })
}

/** One-tap PDF download with the last-used (or default) settings. */
export async function quickDownloadPdf(doc: ScanDoc): Promise<void> {
  const pages = await getPages(doc.pageIds)
  if (!pages.length) throw new Error(translate('export', 'noPages'))
  download(await makePdf(doc, pages, getExportSettings()), pdfFileName(doc))
}

export function safeCanShare(): boolean {
  try {
    return canShareFiles()
  } catch {
    return false
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms))

/** Download every page as JPEG. Small gaps between files so browsers don't drop any. */
export async function downloadImages(doc: ScanDoc, pages: Page[]) {
  for (let i = 0; i < pages.length; i++) {
    download(pages[i].processed, imageFileName(doc, i))
    if (i < pages.length - 1) await sleep(350)
  }
}

/**
 * Share all page JPEGs in one share sheet. share.ts only takes one blob, so for several files we call
 * navigator.share directly; falls back to shareOrDownload for a single page or when multi-file share isn't supported.
 */
export async function shareImages(doc: ScanDoc, pages: Page[]): Promise<'shared' | 'downloaded' | 'cancelled'> {
  if (pages.length === 1) return shareOrDownload(pages[0].processed, imageFileName(doc, 0))
  const files = pages.map((p, i) => new File([p.processed], imageFileName(doc, i), { type: 'image/jpeg' }))
  if (navigator.canShare?.({ files })) {
    try {
      await navigator.share({ files, title: doc.name })
      return 'shared'
    } catch (e) {
      if (e instanceof DOMException && e.name === 'AbortError') return 'cancelled'
      throw e
    }
  }
  await downloadImages(doc, pages)
  return 'downloaded'
}
