import { useEffect, useState } from 'preact/hooks'
import { CornerEditor, isConvex } from '../components/CornerEditor'
import { errorMessage, useBlobUrl } from '../components/hooks'
import { IconBack, IconCheck, IconExpand, IconReset } from '../components/icons'
import { goBack, paths } from '../components/nav'
import { toast } from '../components/toast'
import { detectCorners, renderPage } from '../lib/imaging'
import { getPage, savePage } from '../lib/store'
import type { Page, Quad } from '../types'

const fullQuad = (w: number, h: number): Quad => [
  { x: 0, y: 0 },
  { x: w, y: 0 },
  { x: w, y: h },
  { x: 0, y: h },
]
const isFull = (q: Quad, w: number, h: number) => fullQuad(w, h).every((p, i) => Math.abs(p.x - q[i].x) <= 1 && Math.abs(p.y - q[i].y) <= 1)
const sameQuad = (a: Quad | null, b: Quad | null) =>
  a === b || (!!a && !!b && a.every((p, i) => p.x === b[i].x && p.y === b[i].y))

export function AdjustScreen({ docId, pageId }: { docId: string; pageId: string }) {
  const [page, setPage] = useState<Page | null>(null)
  const [quad, setQuad] = useState<Quad | null>(null)
  const [detected, setDetected] = useState<Quad | null | 'pending'>('pending')
  const [saving, setSaving] = useState(false)
  const url = useBlobUrl(page?.original)
  const back = () => goBack(paths.doc(docId))

  useEffect(() => {
    let alive = true
    getPage(pageId)
      .then((p) => {
        if (!alive) return
        if (!p) {
          toast('That page no longer exists', 'error')
          return back()
        }
        setPage(p)
        setQuad(p.corners ?? fullQuad(p.originalWidth, p.originalHeight))
        detectCorners(p.original)
          .catch(() => null)
          .then((q) => alive && setDetected(q))
      })
      .catch((e) => toast(errorMessage(e), 'error'))
    return () => void (alive = false)
  }, [pageId])

  const reset = () => {
    if (!page) return
    if (detected === 'pending') return toast('Still looking for the document edges…')
    if (!detected) return toast('No document edges found in this photo')
    setQuad(detected)
  }

  const done = async () => {
    if (!page || !quad) return
    if (!isConvex(quad)) return toast('The corners cross over. Drag them into a simple four-sided shape.', 'error')
    const corners = isFull(quad, page.originalWidth, page.originalHeight) ? null : quad
    if (sameQuad(corners, page.corners)) return back()
    setSaving(true)
    try {
      const r = await renderPage(page.original, corners, page.filter, page.rotation)
      await savePage({ ...page, corners, ...r })
      back()
    } catch (e) {
      setSaving(false)
      toast(`Couldn't apply the crop: ${errorMessage(e)}`, 'error')
    }
  }

  return (
    <div class="screen crop-screen">
      <header class="topbar">
        <button class="icon-btn" aria-label="Back" onClick={back}>
          <IconBack />
        </button>
        <h1 class="title">Adjust corners</h1>
        <div class="topbar-actions">
          <button class="btn btn-primary" onClick={done} disabled={!page || saving}>
            <IconCheck /> Done
          </button>
        </div>
      </header>
      <div class="crop-stage">
        {page && url && quad ? (
          <CornerEditor src={url} width={page.originalWidth} height={page.originalHeight} value={quad} onChange={setQuad} />
        ) : (
          <div class="center-fill">
            <div class="spinner" aria-label="Loading" />
          </div>
        )}
      </div>
      <div class="toolbar">
        <button class="tool" onClick={reset} disabled={!page || detected === null}>
          <IconReset /> <span>Reset to detected</span>
        </button>
        <button class="tool" onClick={() => page && setQuad(fullQuad(page.originalWidth, page.originalHeight))} disabled={!page}>
          <IconExpand /> <span>Full image</span>
        </button>
      </div>
      {saving && (
        <div class="modal-backdrop">
          <div class="modal progress-modal">
            <div class="spinner" aria-hidden="true" />
            <p>Applying crop…</p>
          </div>
        </div>
      )}
    </div>
  )
}
