import { PDFDocument } from 'pdf-lib'
import { describe, expect, it } from 'vitest'
import type { Page } from '../types'
import { buildPdf } from './pdf'
import { JPEG_LANDSCAPE_B64, JPEG_PORTRAIT_B64, jpegBlob } from './fixtures.test-util'

function page(b64: string, width: number, height: number): Page {
  const blob = jpegBlob(b64)
  return {
    id: crypto.randomUUID(),
    docId: 'd',
    original: blob,
    originalWidth: width,
    originalHeight: height,
    corners: null,
    filter: 'original',
    rotation: 0,
    processed: blob,
    thumb: blob,
    width,
    height,
  }
}

const pages = [page(JPEG_PORTRAIT_B64, 6, 8), page(JPEG_LANDSCAPE_B64, 8, 6)]

async function parse(blob: Blob) {
  expect(blob.type).toBe('application/pdf')
  const bytes = new Uint8Array(await blob.arrayBuffer())
  expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-')
  return PDFDocument.load(bytes, { updateMetadata: false })
}

const sizes = (doc: PDFDocument) => doc.getPages().map((p) => p.getSize())

describe('buildPdf', () => {
  it('A4: one page per scan, auto-landscape, metadata', async () => {
    const doc = await parse(await buildPdf(pages, { pageSize: 'a4', title: 'My scan' }))
    expect(doc.getPageCount()).toBe(2)
    const [p1, p2] = sizes(doc)
    expect(p1.width).toBeCloseTo(595.28, 1)
    expect(p1.height).toBeCloseTo(841.89, 1)
    expect(p2.width).toBeCloseTo(841.89, 1)
    expect(p2.height).toBeCloseTo(595.28, 1)
    expect(doc.getTitle()).toBe('My scan')
    expect(doc.getCreator()).toBe('Quire')
    expect(doc.getProducer()).toContain('Quire')
  })

  it('Letter sizes', async () => {
    const doc = await parse(await buildPdf(pages, { pageSize: 'letter' }))
    const [p1, p2] = sizes(doc)
    expect([p1.width, p1.height]).toEqual([612, 792])
    expect([p2.width, p2.height]).toEqual([792, 612])
  })

  it('fit: page matches image aspect', async () => {
    const doc = await parse(await buildPdf(pages, { pageSize: 'fit' }))
    const [p1, p2] = sizes(doc)
    expect(p1.width / p1.height).toBeCloseTo(6 / 8, 3)
    expect(p2.width / p2.height).toBeCloseTo(8 / 6, 3)
    expect(Math.max(p1.width, p1.height)).toBeCloseTo(841.89, 1)
  })

  it('quality set but no canvas available: falls back to original bytes', async () => {
    const doc = await parse(await buildPdf(pages, { pageSize: 'a4', quality: 0.5 }))
    expect(doc.getPageCount()).toBe(2)
  })

  it('empty input still produces a valid PDF', async () => {
    const blob = await buildPdf([], { pageSize: 'a4' })
    expect(blob.type).toBe('application/pdf')
  })
})
