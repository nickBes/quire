// DEV MOCK of src/lib/imaging.ts: canvas-based approximations (bounding-box crop, CSS filters).
import type { FilterMode, Quad, RenderResult, Rotation } from '../../types'

const CSS: Record<FilterMode, string> = {
  original: 'none',
  enhance: 'contrast(1.25) brightness(1.08) saturate(1.1)',
  grayscale: 'grayscale(1) contrast(1.1)',
  bw: 'grayscale(1) contrast(6) brightness(1.2)',
}
const toBlob = (c: HTMLCanvasElement, q = 0.88) =>
  new Promise<Blob>((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('toBlob failed'))), 'image/jpeg', q))
const canvas = (w: number, h: number) => Object.assign(document.createElement('canvas'), { width: w, height: h })
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

async function scaled(src: Blob, max: number, filter: FilterMode = 'original') {
  const bmp = await createImageBitmap(src)
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = canvas(Math.round(bmp.width * s), Math.round(bmp.height * s))
  const ctx = c.getContext('2d')!
  ctx.filter = CSS[filter]
  ctx.drawImage(bmp, 0, 0, c.width, c.height)
  return c
}

export async function normalizeImage(file: Blob) {
  await wait(250)
  const c = await scaled(file, 3000)
  return { blob: await toBlob(c, 0.92), width: c.width, height: c.height }
}

export async function detectCorners(image: Blob): Promise<Quad | null> {
  const bmp = await createImageBitmap(image)
  const { width: w, height: h } = bmp
  return [
    { x: Math.round(w * 0.12), y: Math.round(h * 0.1) },
    { x: Math.round(w * 0.86), y: Math.round(h * 0.08) },
    { x: Math.round(w * 0.9), y: Math.round(h * 0.9) },
    { x: Math.round(w * 0.1), y: Math.round(h * 0.92) },
  ]
}

export async function renderPage(original: Blob, corners: Quad | null, filter: FilterMode, rotation: Rotation): Promise<RenderResult> {
  await wait(300)
  const bmp = await createImageBitmap(original)
  const xs = corners ? corners.map((p) => p.x) : [0, bmp.width]
  const ys = corners ? corners.map((p) => p.y) : [0, bmp.height]
  const sx = Math.min(...xs), sy = Math.min(...ys)
  const sw = Math.max(1, Math.max(...xs) - sx), sh = Math.max(1, Math.max(...ys) - sy)
  const swap = rotation === 90 || rotation === 270
  const c = canvas(swap ? sh : sw, swap ? sw : sh)
  const ctx = c.getContext('2d')!
  ctx.filter = CSS[filter]
  ctx.translate(c.width / 2, c.height / 2)
  ctx.rotate((rotation * Math.PI) / 180)
  ctx.drawImage(bmp, sx, sy, sw, sh, -sw / 2, -sh / 2, sw, sh)
  const processed = await toBlob(c)
  const t = 320 / Math.max(c.width, c.height)
  const tc = canvas(Math.round(c.width * t), Math.round(c.height * t))
  tc.getContext('2d')!.drawImage(c, 0, 0, tc.width, tc.height)
  return { processed, thumb: await toBlob(tc, 0.8), width: c.width, height: c.height }
}

export async function previewFilter(source: Blob, filter: FilterMode, maxSize = 200): Promise<Blob> {
  await wait(60)
  return toBlob(await scaled(source, maxSize, filter), 0.8)
}
