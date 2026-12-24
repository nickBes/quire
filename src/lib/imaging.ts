// OWNER: imaging agent. Image loading, document detection (scanic), perspective warp, filters.
// The pipeline lives in ./imaging/core.ts (pure pixel math in ./imaging/pixels.ts) and runs in a
// Web Worker when OffscreenCanvas is available there, else on the main thread (./imaging/client.ts).
import type { FilterMode, Quad, RenderResult, Rotation } from '../types'
import { run } from './imaging/client'

/** Decode a camera/gallery file, bake EXIF orientation, downscale to max 3000px, re-encode JPEG. */
export async function normalizeImage(file: Blob): Promise<{ blob: Blob; width: number; height: number }> {
  return run('normalize', [file], (core) => core.normalizeImageCore(file))
}

/** Detect document corners. Returns null when nothing confident is found. Never throws. */
export async function detectCorners(image: Blob): Promise<Quad | null> {
  try {
    return await run('detect', [image], (core) => core.detectCornersCore(image))
  } catch {
    return null
  }
}

/** Crop (perspective-correct) + filter + rotate, producing final + thumbnail JPEGs. */
export async function renderPage(
  original: Blob,
  corners: Quad | null,
  filter: FilterMode,
  rotation: Rotation,
): Promise<RenderResult> {
  return run('render', [original, corners, filter, rotation], (core) =>
    core.renderPageCore(original, corners, filter, rotation),
  )
}

/** Fast low-res preview of a filter, for the filter picker. Returns an object URL-able blob. */
export async function previewFilter(source: Blob, filter: FilterMode, maxSize?: number): Promise<Blob> {
  return run('preview', [source, filter, maxSize], (core) => core.previewFilterCore(source, filter, maxSize))
}
