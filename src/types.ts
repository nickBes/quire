// Shared contracts between modules. Change only with care: every module depends on these.

export type Point = { x: number; y: number }
/** Document corners in ORIGINAL image pixel coords, order: top-left, top-right, bottom-right, bottom-left. */
export type Quad = [Point, Point, Point, Point]

export type FilterMode = 'original' | 'enhance' | 'grayscale' | 'bw'
export type Rotation = 0 | 90 | 180 | 270

export interface Page {
  id: string
  docId: string
  /** Original photo, EXIF-orientation baked in, downscaled to max 3000px long edge, JPEG. */
  original: Blob
  originalWidth: number
  originalHeight: number
  /** null = use the full image (no crop). */
  corners: Quad | null
  filter: FilterMode
  rotation: Rotation
  /** Final result after crop + filter + rotation, JPEG. */
  processed: Blob
  /** ~320px long edge JPEG for lists/grids. */
  thumb: Blob
  width: number
  height: number
}

export interface ScanDoc {
  id: string
  name: string
  createdAt: number
  updatedAt: number
  /** Ordered page ids. */
  pageIds: string[]
}

export type PdfPageSize = 'a4' | 'letter' | 'fit'

export interface RenderResult {
  processed: Blob
  thumb: Blob
  width: number
  height: number
}
