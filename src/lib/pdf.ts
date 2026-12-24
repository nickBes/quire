// OWNER: data agent. PDF generation with pdf-lib.
import type { Page, PdfPageSize } from '../types'

export interface PdfOptions {
  pageSize: PdfPageSize
  /** 0..1 JPEG quality used when re-encoding to shrink the file; undefined = embed processed JPEGs as-is. */
  quality?: number
  title?: string
}

export async function buildPdf(_pages: Page[], _opts: PdfOptions): Promise<Blob> { throw new Error('TODO') }
