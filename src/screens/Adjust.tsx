// OWNER: adjust screen agent. Step 2, Adjust: fix the corners of each page, one page at a time.
// Corner coordinates are ORIGINAL image pixels (see src/types.ts). Moving to another page or on to Filter
// saves the page first (re-render + savePage) when its corners changed, so edits are never lost.
import { useEffect, useMemo, useRef, useState } from 'preact/hooks'
import { ChevronLeft, ChevronRight, LoaderCircle, Maximize, ScanLine, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { CornerEditor, isConvex } from '@/components/CornerEditor'
import { errorMessage } from '@/components/hooks'
import { navigate, paths } from '@/components/nav'
import { NextButton, StepShell } from '@/components/shell/StepShell'
import { MissingDoc } from '@/components/shell/MissingDoc'
import { useDocState } from '@/components/shell/useDocState'
import { toast } from '@/components/toast'
import { useT } from '@/i18n'
import { detectCorners, renderPage } from '@/lib/imaging'
import { savePage } from '@/lib/store'
import { cn } from '@/lib/utils'
import type { Page, Quad } from '@/types'

const fullQuad = (w: number, h: number): Quad => [
  { x: 0, y: 0 },
  { x: w, y: 0 },
  { x: w, y: h },
  { x: 0, y: h },
]
const near = (a: Quad, b: Quad) => a.every((p, i) => Math.abs(p.x - b[i].x) <= 1 && Math.abs(p.y - b[i].y) <= 1)
const isFull = (q: Quad, w: number, h: number) => near(q, fullQuad(w, h))
const sameQuad = (a: Quad | null, b: Quad | null) =>
  a === b || (!!a && !!b && a.every((p, i) => p.x === b[i].x && p.y === b[i].y))
const initialQuad = (p: Page) => p.corners ?? fullQuad(p.originalWidth, p.originalHeight)
/** What gets stored: null means "use the full photo". */
const toCorners = (p: Page, q: Quad) => (isFull(q, p.originalWidth, p.originalHeight) ? null : q)

// The two corner tools; the pressed one says which automatic choice is in use right now.
const TOOL =
  'h-auto min-h-11 gap-1.5 px-2.5 py-2 text-[15px] leading-tight whitespace-normal aria-pressed:bg-accent aria-pressed:text-accent-foreground aria-pressed:ring-2 aria-pressed:ring-primary/40'

export function AdjustScreen({ docId, pageId }: { docId: string; pageId?: string }) {
  const t = useT('adjust')
  const tc = useT('common')
  const { state, setState, reachable, pageCount, size } = useDocState(docId)
  const pages = state.status === 'ready' ? state.pages : []

  // The page on screen. Starts from the route ('' or unknown → first page); afterwards this screen owns it
  // and only mirrors it into the URL, so switching pages doesn't remount (or reload) the screen.
  const [currentId, setCurrentId] = useState(pageId || '')
  const index = Math.max(0, pages.findIndex((p) => p.id === currentId))
  const page: Page | undefined = pages[index]

  // Unsaved corner edits per page, and detection results per page (null = nothing found).
  const [drafts, setDrafts] = useState<Record<string, Quad>>({})
  const [detected, setDetected] = useState<Record<string, Quad | null>>({})
  const [saving, setSaving] = useState(false)
  const url = useUrlFor(page?.original)

  const quad = page ? (drafts[page.id] ?? initialQuad(page)) : null
  const valid = quad ? isConvex(quad) : true

  // No pages yet: Adjust has nothing to do, go back to Scan.
  useEffect(() => {
    if (state.status === 'ready' && state.pages.length === 0) navigate(paths.scan(docId), { replace: true })
  }, [state.status, pages.length])

  // Detect edges for "Reset to detected", once per page.
  useEffect(() => {
    if (!page || page.id in detected) return
    let alive = true
    const id = page.id
    detectCorners(page.original)
      .catch(() => null)
      .then((q) => alive && setDetected((d) => ({ ...d, [id]: q })))
    return () => void (alive = false)
  }, [page?.id])

  // Leaving the step another way (Library, a stop on the line, back gesture): save in the background.
  const latest = useRef({ pages, drafts })
  latest.current = { pages, drafts }
  useEffect(
    () => () => {
      const { pages, drafts } = latest.current
      for (const p of pages) {
        const q = drafts[p.id]
        if (!q || !isConvex(q)) continue
        const corners = toCorners(p, q)
        if (sameQuad(corners, p.corners)) continue
        void renderPage(p.original, corners, p.filter, p.rotation)
          .then((r) => savePage({ ...p, corners, ...r }))
          .catch(() => {})
      }
    },
    [],
  )

  if (state.status === 'missing') return <MissingDoc />
  const doc = state.status === 'ready' ? state.doc : null
  const multi = pages.length > 1
  const isLast = index >= pages.length - 1
  const det = page ? detected[page.id] : undefined
  const source = !page || !quad || det === undefined ? null : isFull(quad, page.originalWidth, page.originalHeight) ? 'full' : det && near(quad, det) ? 'detected' : 'manual'

  const setQuad = (q: Quad) => page && setDrafts((d) => ({ ...d, [page.id]: q }))

  /** Save the current page if its corners changed. Resolves false (and stays put) when it couldn't. */
  const commit = async (): Promise<boolean> => {
    if (!page || !quad) return false
    if (!isConvex(quad)) {
      toast(t('invalid'), 'error')
      return false
    }
    const corners = toCorners(page, quad)
    if (sameQuad(corners, page.corners)) return true
    setSaving(true)
    try {
      const r = await renderPage(page.original, corners, page.filter, page.rotation)
      const saved: Page = { ...page, corners, ...r }
      await savePage(saved)
      const swap = (list: Page[]) => list.map((p) => (p.id === saved.id ? saved : p))
      const { [saved.id]: _, ...rest } = drafts
      // Update the unmount-save snapshot now: navigating away may unmount before the next render.
      latest.current = { pages: swap(latest.current.pages), drafts: rest }
      setState((s) => (s.status === 'ready' ? { ...s, pages: swap(s.pages) } : s))
      setDrafts(rest)
      return true
    } catch (e) {
      toast(t('saveFailed', { reason: errorMessage(e) }), 'error')
      return false
    } finally {
      setSaving(false)
    }
  }

  const goTo = async (i: number) => {
    const target = pages[i]
    if (!target || saving || target.id === page?.id) return
    if (!(await commit())) return
    setCurrentId(target.id)
    // Keep the URL on this page (reload / share-to-self lands here) without stacking history per page.
    history.replaceState(history.state, '', paths.adjust(docId, target.id))
  }

  const next = async () => {
    if (saving) return
    if (!isLast) return goTo(index + 1)
    if (await commit()) navigate(paths.filter(docId))
  }

  const reset = () => {
    if (!page) return
    if (det === undefined) return toast(t('stillDetecting'))
    if (!det) return toast(t('noEdgesFound'))
    setQuad(det)
  }

  const meta = page
    ? multi
      ? `${tc('pageOf', { n: index + 1, total: pages.length })} · ${size}`
      : `${tc('pages', { count: pageCount })} · ${size}`
    : undefined

  return (
    <StepShell
      step="adjust"
      docId={docId}
      docName={doc?.name ?? ''}
      instruction={t('instruction')}
      meta={meta}
      reachable={reachable}
      actions={
        isLast ? (
          <NextButton to="filter" onClick={next} busy={saving} disabled={!page || !valid} />
        ) : (
          <NextButton label={t('nextPage')} onClick={next} busy={saving} disabled={!page || !valid} />
        )
      }
    >
      <div class="flex flex-1 flex-col gap-3 px-4 py-3">
        {multi && (
          <nav aria-label={tc('pageOf', { n: index + 1, total: pages.length })} class="flex items-center justify-center gap-2">
            <Button
              variant="ghost"
              size="icon-touch"
              aria-label={t('prevPageLabel')}
              disabled={index === 0 || saving}
              onClick={() => void goTo(index - 1)}
            >
              <ChevronLeft className="rtl:rotate-180" aria-hidden="true" />
            </Button>
            <p class="tabular min-w-28 text-center text-[16px] font-medium" aria-live="polite">
              {tc('pageOf', { n: index + 1, total: pages.length })}
            </p>
            <Button
              variant="ghost"
              size="icon-touch"
              aria-label={t('nextPageLabel')}
              disabled={isLast || saving}
              onClick={() => void goTo(index + 1)}
            >
              <ChevronRight className="rtl:rotate-180" aria-hidden="true" />
            </Button>
          </nav>
        )}

        <section
          aria-label={t('editorLabel')}
          class={cn(
            'relative min-h-[300px] flex-1 overflow-hidden rounded-2xl bg-[color-mix(in_oklch,var(--sign),black_40%)] ring-2 transition-[box-shadow] duration-200',
            valid ? 'ring-transparent' : 'ring-destructive',
          )}
        >
          {page && url && quad ? (
            <div class="absolute inset-0">
              <CornerEditor
                key={page.id}
                src={url}
                width={page.originalWidth}
                height={page.originalHeight}
                value={quad}
                onChange={setQuad}
                alt={t('photoAlt', { n: index + 1 })}
              />
            </div>
          ) : (
            <div class="absolute inset-0 grid place-items-center p-8" aria-label={tc('loading')} role="status">
              <Skeleton className="aspect-[3/4] h-full max-h-[420px] rounded-md bg-sign-line/40" />
            </div>
          )}
          <div aria-live="polite" class="pointer-events-none absolute inset-x-2.5 bottom-2.5 z-30 flex justify-center">
            {!valid && (
              <p class="flex items-center gap-2 rounded-xl border border-destructive bg-background px-3 py-2 text-[14px] leading-snug font-medium text-destructive shadow-[0_4px_14px_rgb(0_0_0/0.3)]">
                <TriangleAlert className="size-4 shrink-0" aria-hidden="true" />
                {t('invalid')}
              </p>
            )}
          </div>
        </section>

        <div class="grid grid-cols-2 gap-3">
          <Button
            variant="secondary"
            size="touch"
            className={TOOL}
            onClick={reset}
            disabled={!page || saving}
            aria-pressed={source === 'detected'}
          >
            {page && det === undefined ? (
              <LoaderCircle className="motion-safe:animate-spin" aria-hidden="true" />
            ) : (
              <ScanLine aria-hidden="true" />
            )}
            {t('resetDetected')}
          </Button>
          <Button
            variant="secondary"
            size="touch"
            className={TOOL}
            onClick={() => page && setQuad(fullQuad(page.originalWidth, page.originalHeight))}
            disabled={!page || saving}
            aria-pressed={source === 'full'}
          >
            <Maximize aria-hidden="true" />
            {t('useFullPhoto')}
          </Button>
        </div>
      </div>
    </StepShell>
  )
}

/** Object URL for a blob that is only returned once it belongs to that blob (no stale photo when switching pages). */
function useUrlFor(blob: Blob | undefined): string | undefined {
  const url = useMemo(() => (blob ? URL.createObjectURL(blob) : undefined), [blob])
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url])
  return url
}
