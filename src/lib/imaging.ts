// OWNER: imaging agent. Image loading, document detection (scanic), perspective warp, filters.
import type { FilterMode, Quad, RenderResult, Rotation } from '../types'

/** Decode a camera/gallery file, bake EXIF orientation, downscale to max 3000px, re-encode JPEG. */
export async function normalizeImage(_file: Blob): Promise<{ blob: Blob; width: number; height: number }> {
  throw new Error('TODO')
}

/** Detect document corners. Returns null when nothing confident is found. Never throws. */
export async function detectCorners(_image: Blob): Promise<Quad | null> {
  throw new Error('TODO')
}

/** Crop (perspective-correct) + filter + rotate, producing final + thumbnail JPEGs. */
export async function renderPage(
  _original: Blob,
  _corners: Quad | null,
  _filter: FilterMode,
  _rotation: Rotation,
): Promise<RenderResult> {
  throw new Error('TODO')
}

/** Fast low-res preview of a filter, for the filter picker. Returns an object URL-able blob. */
export async function previewFilter(_source: Blob, _filter: FilterMode, _maxSize?: number): Promise<Blob> {
  throw new Error('TODO')
}
