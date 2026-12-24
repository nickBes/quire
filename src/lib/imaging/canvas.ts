// Canvas helpers that work both in a Web Worker (OffscreenCanvas) and on the main thread
// (HTMLCanvasElement fallback for older Safari).
import type { Pixels } from './pixels'

export type AnyCanvas = OffscreenCanvas | HTMLCanvasElement
export type Ctx2D = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D

const hasDocument = typeof document !== 'undefined' && typeof document.createElement === 'function'

let offscreen2dOk: boolean | undefined
function offscreen2d(): boolean {
  if (offscreen2dOk === undefined) {
    try {
      offscreen2dOk = typeof OffscreenCanvas !== 'undefined' && !!new OffscreenCanvas(1, 1).getContext('2d')
    } catch {
      offscreen2dOk = false
    }
  }
  return offscreen2dOk
}

export function canUseOffscreen(): boolean {
  return offscreen2d() && typeof createImageBitmap === 'function'
}

export function createCanvas(width: number, height: number): { canvas: AnyCanvas; ctx: Ctx2D } {
  let canvas: AnyCanvas
  if (offscreen2d()) {
    canvas = new OffscreenCanvas(width, height)
  } else if (hasDocument) {
    canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
  } else {
    throw new Error('No 2D canvas available in this context')
  }
  const ctx = canvas.getContext('2d', { willReadFrequently: true }) as Ctx2D | null
  if (!ctx) throw new Error('Could not get a 2D canvas context (out of memory?)')
  return { canvas, ctx }
}

/** Release canvas memory early (Safari keeps a tight canvas memory budget). */
export function releaseCanvas(canvas: AnyCanvas): void {
  canvas.width = 1
  canvas.height = 1
}

export async function canvasToBlob(canvas: AnyCanvas, type: string, quality: number): Promise<Blob> {
  if ('convertToBlob' in canvas) return canvas.convertToBlob({ type, quality })
  return new Promise((resolve, reject) =>
    (canvas as HTMLCanvasElement).toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Canvas encoding failed'))),
      type,
      quality,
    ),
  )
}

export interface Decoded {
  source: CanvasImageSource
  width: number
  height: number
  close(): void
}

function looksLikeHeic(head: Uint8Array, blob: Blob): boolean {
  const type = (blob.type || '').toLowerCase()
  if (type.includes('heic') || type.includes('heif')) return true
  const name = (blob as File).name?.toLowerCase() ?? ''
  if (name.endsWith('.heic') || name.endsWith('.heif')) return true
  // ISO-BMFF 'ftyp' box with a HEIF brand.
  if (head.length >= 12 && String.fromCharCode(head[4], head[5], head[6], head[7]) === 'ftyp') {
    const brand = String.fromCharCode(head[8], head[9], head[10], head[11])
    return ['heic', 'heix', 'heim', 'heis', 'hevc', 'hevx', 'mif1', 'msf1'].includes(brand)
  }
  return false
}

function decodeWithImg(blob: Blob): Promise<Decoded> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(blob)
    const img = new Image()
    img.decoding = 'async'
    img.onload = () => {
      if (!img.naturalWidth || !img.naturalHeight) {
        URL.revokeObjectURL(url)
        reject(new Error('Image has no size'))
        return
      }
      resolve({
        source: img,
        width: img.naturalWidth,
        height: img.naturalHeight,
        close: () => URL.revokeObjectURL(url),
      })
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('The browser could not decode this image'))
    }
    img.src = url
  })
}

function fromBitmap(bmp: ImageBitmap): Decoded {
  return { source: bmp, width: bmp.width, height: bmp.height, close: () => bmp.close() }
}

/**
 * Decode an image Blob with EXIF orientation applied.
 * 1. createImageBitmap(blob, {imageOrientation: 'from-image'}) (modern browsers, works in workers)
 * 2. <img> element (main thread only; browsers apply EXIF orientation by default)
 * 3. plain createImageBitmap(blob) as a last resort
 * Throws a clear Error, with a HEIC-specific message where relevant.
 */
export async function decodeImage(blob: Blob): Promise<Decoded> {
  if (!blob || blob.size === 0) throw new Error('The image file is empty')
  const errors: unknown[] = []
  if (typeof createImageBitmap === 'function') {
    try {
      return fromBitmap(await createImageBitmap(blob, { imageOrientation: 'from-image' }))
    } catch (e) {
      errors.push(e)
    }
  }
  if (hasDocument && typeof Image !== 'undefined') {
    try {
      return await decodeWithImg(blob)
    } catch (e) {
      errors.push(e)
    }
  }
  if (typeof createImageBitmap === 'function') {
    try {
      return fromBitmap(await createImageBitmap(blob))
    } catch (e) {
      errors.push(e)
    }
  }
  const head = new Uint8Array(await blob.slice(0, 16).arrayBuffer())
  if (looksLikeHeic(head, blob)) {
    throw new Error(
      'This browser cannot open HEIC/HEIF photos. On iPhone, use Safari, or set Camera > Formats to ' +
        '"Most Compatible", or pick the photo again so it is shared as JPEG.',
    )
  }
  throw new Error(`Could not read this image (unsupported or damaged file${blob.type ? `: ${blob.type}` : ''}).`)
}

/** Draw a decoded image (or canvas) scaled to w x h with high-quality smoothing, stepping down by halves for big ratios. */
export function drawScaled(source: CanvasImageSource, sw: number, sh: number, w: number, h: number): { canvas: AnyCanvas; ctx: Ctx2D } {
  let src: CanvasImageSource = source
  let cw = sw
  let ch = sh
  let tmp: AnyCanvas | null = null
  // Halve while more than 2x too big: avoids aliasing in browsers whose 'high' quality is just bilinear.
  while (cw > w * 2 || ch > h * 2) {
    const nw = Math.max(w, Math.round(cw / 2))
    const nh = Math.max(h, Math.round(ch / 2))
    const step = createCanvas(nw, nh)
    step.ctx.imageSmoothingEnabled = true
    step.ctx.imageSmoothingQuality = 'high'
    step.ctx.drawImage(src, 0, 0, cw, ch, 0, 0, nw, nh)
    if (tmp) releaseCanvas(tmp)
    tmp = step.canvas
    src = step.canvas
    cw = nw
    ch = nh
  }
  const out = createCanvas(w, h)
  out.ctx.imageSmoothingEnabled = true
  out.ctx.imageSmoothingQuality = 'high'
  out.ctx.drawImage(src, 0, 0, cw, ch, 0, 0, w, h)
  if (tmp) releaseCanvas(tmp)
  return out
}

export function readPixels(ctx: Ctx2D, w: number, h: number): Pixels {
  const id = ctx.getImageData(0, 0, w, h)
  return { data: id.data, width: w, height: h }
}

export function pixelsToCanvas(p: Pixels): { canvas: AnyCanvas; ctx: Ctx2D } {
  const c = createCanvas(p.width, p.height)
  c.ctx.putImageData(new ImageData(p.data as Uint8ClampedArray<ArrayBuffer>, p.width, p.height), 0, 0)
  return c
}
