// DEV MOCK of src/lib/pdf.ts: not a real PDF, just a blob whose size roughly tracks the options.
import type { Page, PdfPageSize } from '../../types'

export interface PdfOptions {
  pageSize: PdfPageSize
  quality?: number
  title?: string
}

export async function buildPdf(pages: Page[], opts: PdfOptions): Promise<Blob> {
  await new Promise((r) => setTimeout(r, 400))
  const parts: BlobPart[] = [`%PDF-1.7 mock ${opts.pageSize} ${opts.title ?? ''}\n`]
  for (const p of pages) parts.push(opts.quality ? p.processed.slice(0, Math.round(p.processed.size * opts.quality * 0.6)) : p.processed)
  return new Blob(parts, { type: 'application/pdf' })
}
