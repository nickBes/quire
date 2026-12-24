// Camera / gallery capture: hidden file inputs + the normalize → detect → render → save pipeline.
import { useRef, useState } from 'preact/hooks'
import { detectCorners, normalizeImage, renderPage } from '../lib/imaging'
import { createDoc, getDoc, newId, saveDoc, savePage } from '../lib/store'
import type { Page, ScanDoc } from '../types'
import { errorMessage } from './hooks'
import { toast } from './toast'

export type CaptureSource = 'camera' | 'gallery'
export type CaptureResult = { doc: ScanDoc; pageIds: string[]; source: CaptureSource }

/** Process files one by one and append them to the doc (created if docId is undefined). */
export async function addFilesToDoc(
  docId: string | undefined,
  files: File[],
  onProgress: (done: number, total: number) => void,
): Promise<{ doc: ScanDoc; pageIds: string[]; failed: number }> {
  let doc = (docId && (await getDoc(docId))) || (await createDoc())
  const pageIds: string[] = []
  let failed = 0
  onProgress(0, files.length)
  for (let i = 0; i < files.length; i++) {
    try {
      const norm = await normalizeImage(files[i])
      const corners = await detectCorners(norm.blob)
      const r = await renderPage(norm.blob, corners, 'enhance', 0)
      const page: Page = {
        id: newId(),
        docId: doc.id,
        original: norm.blob,
        originalWidth: norm.width,
        originalHeight: norm.height,
        corners,
        filter: 'enhance',
        rotation: 0,
        processed: r.processed,
        thumb: r.thumb,
        width: r.width,
        height: r.height,
      }
      await savePage(page)
      doc = { ...doc, pageIds: [...doc.pageIds, page.id] }
      await saveDoc(doc)
      pageIds.push(page.id)
    } catch (e) {
      console.error('Failed to add page', e)
      failed++
    }
    onProgress(i + 1, files.length)
  }
  return { doc, pageIds, failed }
}

/**
 * Hidden inputs + progress overlay. Render `ui` somewhere in the screen and call openCamera/openGallery
 * from a click handler (must be a user gesture).
 */
export function useCapture(opts: { docId?: string; onDone: (r: CaptureResult) => void }) {
  const camRef = useRef<HTMLInputElement>(null)
  const galRef = useRef<HTMLInputElement>(null)
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null)

  const handle = async (input: HTMLInputElement, source: CaptureSource) => {
    const files = Array.from(input.files ?? [])
    input.value = '' // allow picking the same file again
    if (!files.length || progress) return
    try {
      const { doc, pageIds, failed } = await addFilesToDoc(opts.docId, files, (done, total) =>
        setProgress({ done, total }),
      )
      if (failed) toast(failed === files.length ? 'Could not read that image' : `${failed} image(s) could not be read`, 'error')
      if (pageIds.length) opts.onDone({ doc, pageIds, source })
    } catch (e) {
      toast(`Something went wrong: ${errorMessage(e)}`, 'error')
    } finally {
      setProgress(null)
    }
  }

  const ui = (
    <>
      <input
        ref={camRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        aria-hidden="true"
        tabIndex={-1}
        data-testid="camera-input"
        onChange={(e) => handle(e.currentTarget, 'camera')}
      />
      <input
        ref={galRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        aria-hidden="true"
        tabIndex={-1}
        data-testid="gallery-input"
        onChange={(e) => handle(e.currentTarget, 'gallery')}
      />
      {progress && (
        <div class="modal-backdrop" role="alertdialog" aria-modal="true" aria-label="Processing">
          <div class="modal progress-modal">
            <div class="spinner" aria-hidden="true" />
            <p>
              {progress.total > 1
                ? `Processing page ${Math.min(progress.done + 1, progress.total)} of ${progress.total}…`
                : 'Processing…'}
            </p>
            <progress max={progress.total} value={progress.done} aria-label="Progress" />
          </div>
        </div>
      )}
    </>
  )

  return {
    ui,
    busy: progress !== null,
    openCamera: () => camRef.current?.click(),
    openGallery: () => galRef.current?.click(),
  }
}
