// OWNER: data agent. PDF generation with pdf-lib.
import { PDFDocument, rgb } from 'pdf-lib'
import type { Page, PdfPageSize } from '../types'

export interface PdfOptions {
  pageSize: PdfPageSize
  /** 0..1 JPEG quality used when re-encoding to shrink the file; undefined = embed processed JPEGs as-is. */
  quality?: number
  title?: string
}

/** Page sizes in PDF points (1/72 inch), portrait. */
const PAPER: Record<Exclude<PdfPageSize, 'fit'>, [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
}

/**
 * 'fit' pages: the long edge is fixed to the A4 long edge (~11.7 in) so the PDF opens at a sensible
 * size in viewers and prints at roughly A4 scale, whatever the photo's pixel count.
 */
const FIT_LONG_EDGE = PAPER.a4[1]

export async function buildPdf(pages: Page[], opts: PdfOptions): Promise<Blob> {
  const pdf = await PDFDocument.create()
  const now = new Date()
  if (opts.title) pdf.setTitle(opts.title)
  pdf.setCreator('Quire')
  pdf.setProducer('Quire (pdf-lib)')
  pdf.setCreationDate(now)
  pdf.setModificationDate(now)

  for (const page of pages) {
    const bytes =
      opts.quality === undefined
        ? new Uint8Array(await page.processed.arrayBuffer())
        : await reencodeJpeg(page.processed, opts.quality)
    const img = await pdf.embedJpg(bytes)
    // Trust the JPEG's own dimensions over page.width/height in case they disagree.
    const iw = img.width
    const ih = img.height
    const landscape = iw > ih

    if (opts.pageSize === 'fit') {
      const scale = FIT_LONG_EDGE / Math.max(iw, ih)
      const w = iw * scale
      const h = ih * scale
      const p = pdf.addPage([w, h])
      p.drawImage(img, { x: 0, y: 0, width: w, height: h })
      continue
    }

    const [pw0, ph0] = PAPER[opts.pageSize]
    const [pw, ph] = landscape ? [ph0, pw0] : [pw0, ph0]
    const p = pdf.addPage([pw, ph])
    p.drawRectangle({ x: 0, y: 0, width: pw, height: ph, color: rgb(1, 1, 1) })
    // Full-bleed fit: scale to touch the page edges on one axis, keep aspect, center.
    const scale = Math.min(pw / iw, ph / ih)
    const w = iw * scale
    const h = ih * scale
    p.drawImage(img, { x: (pw - w) / 2, y: (ph - h) / 2, width: w, height: h })
  }

  const out = await pdf.save()
  return new Blob([out as Uint8Array<ArrayBuffer>], { type: 'application/pdf' })
}

/** Re-encode a JPEG at the given quality via (Offscreen)Canvas. Falls back to the original bytes on failure. */
async function reencodeJpeg(blob: Blob, quality: number): Promise<Uint8Array> {
  const q = Math.min(1, Math.max(0.05, quality))
  try {
    const bitmap = await createImageBitmap(blob)
    try {
      const { width, height } = bitmap
      let out: Blob | null
      if (typeof OffscreenCanvas !== 'undefined') {
        const canvas = new OffscreenCanvas(width, height)
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('no 2d context')
        ctx.drawImage(bitmap, 0, 0)
        out = await canvas.convertToBlob({ type: 'image/jpeg', quality: q })
      } else {
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        if (!ctx) throw new Error('no 2d context')
        ctx.drawImage(bitmap, 0, 0)
        out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', q))
      }
      if (!out) throw new Error('encode failed')
      // Only keep the re-encoded version if it actually got smaller.
      if (out.size >= blob.size) return new Uint8Array(await blob.arrayBuffer())
      return new Uint8Array(await out.arrayBuffer())
    } finally {
      bitmap.close()
    }
  } catch {
    return new Uint8Array(await blob.arrayBuffer())
  }
}
