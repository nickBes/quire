// Camera / gallery capture: hidden file inputs + the normalize → detect → render → save pipeline.
import { useRef, useState } from 'preact/hooks'
import { Progress } from '@/components/ui/progress'
import { useT, translate } from '@/i18n'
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
      if (failed)
        toast(failed === files.length ? translate('scan', 'readFailedAll') : translate('scan', 'readFailedSome', { count: failed }), 'error')
      if (pageIds.length) opts.onDone({ doc, pageIds, source })
    } catch (e) {
      console.error(e)
      toast(`${translate('common', 'errorGeneric')} (${errorMessage(e)})`, 'error')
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
      {progress && <ProcessingOverlay done={progress.done} total={progress.total} />}
    </>
  )

  return {
    ui,
    busy: progress !== null,
    openCamera: () => camRef.current?.click(),
    openGallery: () => galRef.current?.click(),
  }
}

/** Full-screen "Preparing page 2 of 3" overlay while photos are normalized, detected and rendered. */
function ProcessingOverlay(props: { done: number; total: number }) {
  const t = useT('scan')
  const n = Math.min(props.done + 1, props.total)
  const label = props.total > 1 ? t('processingMany', { n, total: props.total }) : t('processingOne')
  return (
    <div role="alertdialog" aria-modal="true" aria-label={label} class="fixed inset-0 z-50 grid place-items-center bg-black/45 p-6 backdrop-blur-[2px]">
      <div class="w-full max-w-xs rounded-2xl bg-card p-5 text-card-foreground shadow-xl">
        <p class="text-[17px] font-semibold" aria-live="polite">{label}</p>
        <p class="mt-1 text-[15px] text-muted-foreground">{t('processingHint')}</p>
        <Progress className="mt-4" value={props.total ? ((props.done + 0.35) / props.total) * 100 : null} aria-label={label} />
      </div>
    </div>
  )
}
