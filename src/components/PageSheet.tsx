// Bottom sheet for one page: preview, filter, rotate, re-crop, move, download, delete.
import { useEffect, useState } from 'preact/hooks'
import { renderPage } from '../lib/imaging'
import type { FilterMode, Page, Rotation } from '../types'
import { FilterPicker } from './FilterPicker'
import { useBlobUrl } from './hooks'
import { IconCrop, IconDownload, IconLeft, IconRight, IconRotate, IconTrash } from './icons'
import { Sheet } from './Sheet'

type Props = {
  page: Page
  index: number
  total: number
  busy: boolean
  onClose: () => void
  onChange: (filter: FilterMode, rotation: Rotation) => void
  onCrop: () => void
  onMove: (delta: -1 | 1) => void
  onDownload: () => void
  onDelete: () => void
}

export function PageSheet(p: Props) {
  const { page } = p
  const url = useBlobUrl(page.processed)
  // Unfiltered, cropped, rotated thumb as the source for filter swatches.
  const [source, setSource] = useState<Blob | null>(null)
  const cornersKey = JSON.stringify(page.corners)
  useEffect(() => {
    let alive = true
    if (page.filter === 'original') {
      setSource(page.thumb)
      return
    }
    renderPage(page.original, page.corners, 'original', page.rotation)
      .then((r) => alive && setSource(r.thumb))
      .catch(() => alive && setSource(page.thumb))
    return () => void (alive = false)
  }, [page.id, cornersKey, page.rotation])

  return (
    <Sheet title={`Page ${p.index + 1} of ${p.total}`} onClose={p.onClose} class="page-sheet">
      <div class="sheet-preview">
        {url && <img src={url} alt={`Page ${p.index + 1}`} />}
        {p.busy && (
          <div class="preview-busy">
            <div class="spinner" aria-label="Updating" />
          </div>
        )}
      </div>
      <FilterPicker source={source} value={page.filter} onChange={(f) => p.onChange(f, page.rotation)} disabled={p.busy} />
      <div class="action-row">
        <button class="action" disabled={p.busy} onClick={() => p.onChange(page.filter, (((page.rotation + 90) % 360) as Rotation))}>
          <IconRotate /> <span>Rotate</span>
        </button>
        <button class="action" disabled={p.busy} onClick={p.onCrop}>
          <IconCrop /> <span>Crop</span>
        </button>
        <button class="action" disabled={p.busy || p.index === 0} onClick={() => p.onMove(-1)} aria-label="Move page earlier">
          <IconLeft /> <span>Earlier</span>
        </button>
        <button class="action" disabled={p.busy || p.index === p.total - 1} onClick={() => p.onMove(1)} aria-label="Move page later">
          <IconRight /> <span>Later</span>
        </button>
      </div>
      <div class="action-row">
        <button class="action" disabled={p.busy} onClick={p.onDownload}>
          <IconDownload /> <span>Download image</span>
        </button>
        <button class="action danger" disabled={p.busy} onClick={p.onDelete}>
          <IconTrash /> <span>Delete page</span>
        </button>
      </div>
    </Sheet>
  )
}
