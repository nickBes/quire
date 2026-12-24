// The actual imaging pipeline. Runs inside the worker (worker.ts) or, as a fallback,
// on the main thread. Everything here is environment-agnostic except decodeImage's <img> path.
import { scanDocument } from 'scanic'
import type { FilterMode, Quad, RenderResult, Rotation } from '../../types'
import { canvasToBlob, createCanvas, decodeImage, drawScaled, pixelsToCanvas, readPixels, releaseCanvas } from './canvas'
import {
  applyFilter,
  clampQuad,
  fitSize,
  isPlausibleQuad,
  orderQuad,
  rotatePixels,
  rotateQuad,
  warpOutputSize,
  warpPerspective,
} from './pixels'

export const MAX_ORIGINAL = 3000
export const MAX_OUTPUT = 2400
export const DETECT_SIZE = 800
export const THUMB_SIZE = 320
export const ORIGINAL_QUALITY = 0.9
export const OUTPUT_QUALITY = 0.85
export const THUMB_QUALITY = 0.8
export const PREVIEW_QUALITY = 0.8
/** Minimum scanic confidence. Quads failing scanic's own geometry checks score <= ~0.33. */
export const MIN_CONFIDENCE = 0.45

export async function normalizeImageCore(file: Blob): Promise<{ blob: Blob; width: number; height: number }> {
  const img = await decodeImage(file)
  try {
    const { width, height } = fitSize(img.width, img.height, MAX_ORIGINAL)
    const { canvas } = drawScaled(img.source, img.width, img.height, width, height)
    const blob = await canvasToBlob(canvas, 'image/jpeg', ORIGINAL_QUALITY)
    releaseCanvas(canvas)
    return { blob, width, height }
  } finally {
    img.close()
  }
}

export async function detectCornersCore(image: Blob): Promise<Quad | null> {
  try {
    const img = await decodeImage(image)
    const small = fitSize(img.width, img.height, DETECT_SIZE)
    let id: ImageData
    try {
      const { canvas, ctx } = drawScaled(img.source, img.width, img.height, small.width, small.height)
      id = ctx.getImageData(0, 0, small.width, small.height)
      releaseCanvas(canvas)
    } finally {
      img.close()
    }
    const res = await scanDocument(id, { mode: 'detect', maxProcessingDimension: DETECT_SIZE })
    if (!res.success || !res.corners) return null
    if (res.isValid === false) return null
    if (typeof res.confidence === 'number' && res.confidence < MIN_CONFIDENCE) return null
    const sx = img.width / small.width
    const sy = img.height / small.height
    const c = res.corners
    const q = orderQuad(
      [c.topLeft, c.topRight, c.bottomRight, c.bottomLeft].map((p) => ({ x: p.x * sx, y: p.y * sy })),
    )
    if (!isPlausibleQuad(q, img.width, img.height, 0.15)) return null
    return clampQuad(q, img.width, img.height)
  } catch {
    return null
  }
}

/** Crop/warp + filter + rotate, returning the processed pixels' canvas. */
async function renderCanvas(original: Blob, corners: Quad | null, filter: FilterMode, rotation: Rotation, maxLong: number) {
  const img = await decodeImage(original)
  let pixels
  try {
    const quad = corners ? clampQuad(orderQuad(corners), img.width, img.height) : null
    if (quad && isPlausibleQuad(quad, img.width, img.height, 0.0005, 0.01)) {
      // Read back only the quad's bounding box: less memory and a smaller getImageData.
      const x0 = Math.max(0, Math.floor(Math.min(...quad.map((p) => p.x))))
      const y0 = Math.max(0, Math.floor(Math.min(...quad.map((p) => p.y))))
      const x1 = Math.min(img.width, Math.ceil(Math.max(...quad.map((p) => p.x))))
      const y1 = Math.min(img.height, Math.ceil(Math.max(...quad.map((p) => p.y))))
      const bw = Math.max(1, x1 - x0)
      const bh = Math.max(1, y1 - y0)
      const { canvas, ctx } = createCanvas(bw, bh)
      ctx.drawImage(img.source, x0, y0, bw, bh, 0, 0, bw, bh)
      const src = readPixels(ctx, bw, bh)
      releaseCanvas(canvas)
      const local = quad.map((p) => ({ x: p.x - x0, y: p.y - y0 })) as Quad
      // Rotation is folded into the warp (corner order), saving a full-size copy.
      const q = rotateQuad(local, rotation)
      const out = warpOutputSize(q, maxLong)
      pixels = warpPerspective(src, q, out.width, out.height)
    } else {
      // No crop (or a degenerate one): full image, downscaled by the canvas.
      const out = fitSize(img.width, img.height, maxLong)
      const { canvas, ctx } = drawScaled(img.source, img.width, img.height, out.width, out.height)
      pixels = rotatePixels(readPixels(ctx, out.width, out.height), rotation)
      releaseCanvas(canvas)
    }
  } finally {
    img.close()
  }
  applyFilter(pixels, filter, Math.max(pixels.width, pixels.height) < 600)
  return { ...pixelsToCanvas(pixels), width: pixels.width, height: pixels.height }
}

export async function renderPageCore(
  original: Blob,
  corners: Quad | null,
  filter: FilterMode,
  rotation: Rotation,
): Promise<RenderResult> {
  const { canvas, width, height } = await renderCanvas(original, corners, filter, rotation, MAX_OUTPUT)
  const processed = await canvasToBlob(canvas, 'image/jpeg', OUTPUT_QUALITY)
  const t = fitSize(width, height, THUMB_SIZE)
  const thumbCanvas = drawScaled(canvas, width, height, t.width, t.height).canvas
  releaseCanvas(canvas)
  const thumb = await canvasToBlob(thumbCanvas, 'image/jpeg', THUMB_QUALITY)
  releaseCanvas(thumbCanvas)
  return { processed, thumb, width, height }
}

export async function previewFilterCore(source: Blob, filter: FilterMode, maxSize = 256): Promise<Blob> {
  const img = await decodeImage(source)
  let pixels
  try {
    const out = fitSize(img.width, img.height, maxSize)
    const { canvas, ctx } = drawScaled(img.source, img.width, img.height, out.width, out.height)
    pixels = readPixels(ctx, out.width, out.height)
    releaseCanvas(canvas)
  } finally {
    img.close()
  }
  applyFilter(pixels, filter, true)
  const { canvas } = pixelsToCanvas(pixels)
  const blob = await canvasToBlob(canvas, 'image/jpeg', PREVIEW_QUALITY)
  releaseCanvas(canvas)
  return blob
}
