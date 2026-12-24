// Browser test harness for the imaging pipeline (not part of the app build).
// Draws synthetic "photos" of a page on a textured table, runs the real pipeline on them and
// reports corner errors, output sizes and timings. Driven by run-browser.mjs via Playwright.
import type { FilterMode, Point, Quad, Rotation } from '../../../types'
import { detectCorners, normalizeImage, previewFilter, renderPage } from '../../imaging'
import { setImagingMode, type ImagingMode } from '../client'
import { applyHomography, squareToQuad } from '../pixels'

function rand(seed: number) {
  let s = seed >>> 0
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0
    return s / 4294967296
  }
}

function fillQuad(ctx: CanvasRenderingContext2D, pts: Point[]) {
  ctx.beginPath()
  ctx.moveTo(pts[0].x, pts[0].y)
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y)
  ctx.closePath()
  ctx.fill()
}

/** A page (with fake text lines and a lighting gradient) photographed on a dark wooden table. */
function drawScene(W: number, H: number, quad: Quad | null, seed: number): HTMLCanvasElement {
  const c = document.createElement('canvas')
  c.width = W
  c.height = H
  const ctx = c.getContext('2d')!
  const rnd = rand(seed)
  // Table: wood grain + noise.
  const id = ctx.createImageData(W, H)
  const d = id.data
  const f1 = 0.004 + rnd() * 0.004
  const f2 = 0.05 + rnd() * 0.05
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const grain = Math.sin(y * f2 + Math.sin(x * f1) * 6) * 12 + Math.sin(y * 0.31 + x * 0.002) * 4
      const n = (rnd() - 0.5) * 30
      const i = (y * W + x) * 4
      d[i] = 70 + grain + n
      d[i + 1] = 50 + grain * 0.8 + n
      d[i + 2] = 36 + grain * 0.6 + n
      d[i + 3] = 255
    }
  }
  ctx.putImageData(id, 0, 0)
  if (!quad) {
    // Some clutter, but no document.
    ctx.fillStyle = 'rgba(30,30,30,0.6)'
    ctx.beginPath()
    ctx.arc(W * 0.3, H * 0.6, H * 0.15, 0, Math.PI * 2)
    ctx.fill()
    return c
  }
  // Soft shadow under the paper.
  ctx.save()
  ctx.shadowColor = 'rgba(0,0,0,0.55)'
  ctx.shadowBlur = W * 0.01
  ctx.shadowOffsetX = W * 0.004
  ctx.shadowOffsetY = W * 0.006
  const grad = ctx.createLinearGradient(quad[0].x, quad[0].y, quad[2].x, quad[2].y)
  grad.addColorStop(0, 'rgb(246,242,232)')
  grad.addColorStop(1, 'rgb(196,190,176)')
  ctx.fillStyle = grad
  fillQuad(ctx, quad)
  ctx.restore()
  // Text lines mapped through the page homography.
  const Hm = squareToQuad(quad)
  ctx.fillStyle = 'rgb(35,35,40)'
  const map = (u: number, v: number) => applyHomography(Hm, u, v)
  for (let line = 0; line < 30; line++) {
    const v0 = 0.12 + line * 0.025
    if (v0 > 0.88) break
    let u = 0.1
    while (u < 0.88) {
      const wlen = 0.02 + rnd() * 0.07
      const u1 = Math.min(0.9, u + wlen)
      fillQuad(ctx, [map(u, v0), map(u1, v0), map(u1, v0 + 0.011), map(u, v0 + 0.011)])
      u = u1 + 0.015
    }
  }
  // Title block.
  fillQuad(ctx, [map(0.1, 0.05), map(0.55, 0.05), map(0.55, 0.08), map(0.1, 0.08)])
  // A shadow across part of the page (hand/phone shadow).
  ctx.fillStyle = 'rgba(0,0,0,0.25)'
  fillQuad(ctx, [map(0.6, -0.05), map(1.1, -0.05), map(1.1, 0.5), map(0.75, 0.5)])
  return c
}

const toBlob = (c: HTMLCanvasElement, type = 'image/jpeg', q = 0.92) =>
  new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('toBlob'))), type, q))

/** Insert an EXIF APP1 segment with the given Orientation tag right after SOI. */
async function withExifOrientation(jpeg: Blob, orientation: number): Promise<Blob> {
  const bytes = new Uint8Array(await jpeg.arrayBuffer())
  const tiff = [
    0x4d, 0x4d, 0x00, 0x2a, 0x00, 0x00, 0x00, 0x08, // big-endian TIFF header, IFD at 8
    0x00, 0x01, // 1 entry
    0x01, 0x12, 0x00, 0x03, 0x00, 0x00, 0x00, 0x01, 0x00, orientation, 0x00, 0x00, // Orientation SHORT
    0x00, 0x00, 0x00, 0x00, // next IFD
  ]
  const payload = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00, ...tiff] // "Exif\0\0"
  const len = payload.length + 2
  const app1 = [0xff, 0xe1, len >> 8, len & 0xff, ...payload]
  return new Blob([bytes.slice(0, 2), new Uint8Array(app1), bytes.slice(2)], { type: 'image/jpeg' })
}

async function blobSize(b: Blob) {
  const bmp = await createImageBitmap(b)
  const r = { width: bmp.width, height: bmp.height }
  bmp.close()
  return r
}

async function pixelAt(b: Blob, x: number, y: number) {
  const bmp = await createImageBitmap(b)
  const c = document.createElement('canvas')
  c.width = bmp.width
  c.height = bmp.height
  const ctx = c.getContext('2d')!
  ctx.drawImage(bmp, 0, 0)
  return Array.from(ctx.getImageData(x, y, 1, 1).data)
}

async function toBase64(b: Blob): Promise<string> {
  const buf = new Uint8Array(await b.arrayBuffer())
  let s = ''
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000))
  return btoa(s)
}

const W = 4032
const H = 3024
const CASES: Record<string, Quad | null> = {
  rotated: [
    { x: 1150, y: 380 },
    { x: 3050, y: 690 },
    { x: 2780, y: 2780 },
    { x: 820, y: 2480 },
  ],
  perspective: [
    { x: 1300, y: 500 },
    { x: 2750, y: 520 },
    { x: 3350, y: 2850 },
    { x: 650, y: 2800 },
  ],
  frontal: [
    { x: 700, y: 180 },
    { x: 3300, y: 200 },
    { x: 3320, y: 2880 },
    { x: 690, y: 2860 },
  ],
  empty: null,
}

const photos = new Map<string, Blob>()
const outputs = new Map<string, Blob>()

async function photo(name: string): Promise<Blob> {
  if (!photos.has(name)) photos.set(name, await toBlob(drawScene(W, H, CASES[name], name.length * 7919)))
  return photos.get(name)!
}

const harness = {
  setMode(m: ImagingMode) {
    setImagingMode(m)
  },

  async detectCase(name: string) {
    const file = await photo(name)
    const t0 = performance.now()
    const norm = await normalizeImage(file)
    const t1 = performance.now()
    const corners = await detectCorners(norm.blob)
    const t2 = performance.now()
    const truth = CASES[name]
    const s = norm.width / W
    let maxErrPct: number | null = null
    if (truth && corners) {
      const diag = Math.hypot(norm.width, norm.height)
      maxErrPct = Math.max(...truth.map((p, i) => Math.hypot(p.x * s - corners[i].x, p.y * s - corners[i].y) / diag)) * 100
    }
    outputs.set(`${name}-original`, norm.blob)
    return {
      name,
      inputBytes: file.size,
      normalized: { width: norm.width, height: norm.height, bytes: norm.blob.size, type: norm.blob.type },
      truth: truth?.map((p) => ({ x: Math.round(p.x * s), y: Math.round(p.y * s) })) ?? null,
      corners: corners?.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) })) ?? null,
      maxErrPct,
      normalizeMs: Math.round(t1 - t0),
      detectMs: Math.round(t2 - t1),
    }
  },

  async render(name: string, filter: FilterMode, rotation: Rotation, useCorners = true) {
    const orig = outputs.get(`${name}-original`) ?? (await normalizeImage(await photo(name))).blob
    const truth = CASES[name]
    const s = (await blobSize(orig)).width / W
    const corners = useCorners && truth ? (truth.map((p) => ({ x: p.x * s, y: p.y * s })) as Quad) : null
    const t0 = performance.now()
    const r = await renderPage(orig, corners, filter, rotation)
    const ms = performance.now() - t0
    outputs.set(`${name}-${filter}-${rotation}`, r.processed)
    outputs.set(`${name}-${filter}-${rotation}-thumb`, r.thumb)
    return {
      ms: Math.round(ms),
      width: r.width,
      height: r.height,
      processed: { ...(await blobSize(r.processed)), bytes: r.processed.size, type: r.processed.type },
      thumb: { ...(await blobSize(r.thumb)), bytes: r.thumb.size },
    }
  },

  async preview(name: string, filter: FilterMode, maxSize?: number) {
    const src = outputs.get(`${name}-original-0`) ?? (await photo(name))
    const t0 = performance.now()
    const b = await previewFilter(src, filter, maxSize)
    const ms = performance.now() - t0
    outputs.set(`${name}-preview-${filter}`, b)
    return { ms: Math.round(ms), ...(await blobSize(b)), bytes: b.size, type: b.type }
  },

  /** EXIF orientation 6 (rotate 90° CW to display): red marker at stored top-left must end up top-right. */
  async exif() {
    const c = document.createElement('canvas')
    c.width = 400
    c.height = 300
    const ctx = c.getContext('2d')!
    ctx.fillStyle = '#fff'
    ctx.fillRect(0, 0, 400, 300)
    ctx.fillStyle = '#f00'
    ctx.fillRect(0, 0, 80, 80)
    const jpeg = await withExifOrientation(await toBlob(c), 6)
    const n = await normalizeImage(jpeg)
    return { width: n.width, height: n.height, topRight: await pixelAt(n.blob, n.width - 20, 20), topLeft: await pixelAt(n.blob, 20, 20) }
  },

  async heic() {
    // A fake HEIC: valid ftyp box header, garbage after. No browser can decode it.
    const bytes = new Uint8Array(64)
    bytes.set([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x68, 0x65, 0x69, 0x63])
    const file = new File([bytes], 'IMG_0001.HEIC', { type: 'image/heic' })
    try {
      await normalizeImage(file)
      return { threw: false, message: '' }
    } catch (e) {
      return { threw: true, message: (e as Error).message }
    }
  },

  async garbageDetect() {
    return detectCorners(new Blob([new Uint8Array([1, 2, 3])], { type: 'image/jpeg' }))
  },

  async output(key: string) {
    const b = outputs.get(key)
    return b ? toBase64(b) : null
  },

  keys() {
    return [...outputs.keys()]
  },
}

declare global {
  interface Window {
    imagingHarness: typeof harness
  }
}
window.imagingHarness = harness
