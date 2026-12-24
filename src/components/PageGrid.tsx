// OWNER: filter screen agent. Grid of page tiles: tap a tile to open it; drag the grip (touch, pen or
// mouse) to reorder, with auto-scroll near the edges; arrow keys on the grip move a page one place.
import { useEffect, useRef, useState } from 'preact/hooks'
import { GripVertical } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { useT } from '@/i18n'
import { cn } from '@/lib/utils'
import type { Page } from '../types'
import { useFilterName } from './FilterPicker'
import { useBlobUrl } from './hooks'

type Drag = {
  from: number
  pointerId: number
  sx: number
  sy: number
  scroll0: number
  dx: number
  dy: number
  over: number
  rects: { x: number; y: number; w: number; h: number }[] // page coordinates
  /** Viewport band where auto-scroll kicks in: below the sticky sign band, above the action bar. */
  top: number
  bottom: number
  /** Scroll limit at drag start: the lifted tile's transform must not grow the page and scroll forever. */
  maxScroll: number
}

type Props = {
  pages: Page[]
  onOpen: (index: number) => void
  onReorder: (from: number, to: number) => void
  /** Pages being re-rendered show a pulse and can't be opened. */
  disabled?: boolean
}

const GRID = 'grid grid-cols-2 gap-3 min-[540px]:grid-cols-3'

export function PageGridSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div class={GRID} aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} class="rounded-xl border bg-card p-2">
          <Skeleton className="aspect-[3/4] rounded-lg" />
          <div class="mt-2 flex items-center justify-between">
            <Skeleton className="size-6 rounded-full" />
            <Skeleton className="h-5 w-16 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  )
}

export function PageGrid({ pages, onOpen, onReorder, disabled }: Props) {
  const t = useT('filter')
  const listRef = useRef<HTMLOListElement>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const [announce, setAnnounce] = useState('')
  const dragRef = useRef<Drag | null>(null)
  dragRef.current = drag
  const lastY = useRef(0)

  const update = (d: Drag, clientX: number, clientY: number): Drag => {
    const px = clientX + scrollX
    const py = clientY + scrollY
    let over = d.over
    let best = Infinity
    d.rects.forEach((r, i) => {
      const inside = px >= r.x && px <= r.x + r.w && py >= r.y && py <= r.y + r.h
      const dist = inside ? -1 : Math.hypot(px - (r.x + r.w / 2), py - (r.y + r.h / 2))
      if (dist < best) {
        best = dist
        over = i
      }
    })
    return { ...d, dx: clientX - d.sx, dy: clientY - d.sy, over }
  }

  // Auto-scroll while dragging near the top or bottom of the visible work area.
  useEffect(() => {
    if (!drag) return
    let raf = 0
    const tick = () => {
      const d = dragRef.current
      if (d) {
        const y = lastY.current
        const edge = 72
        const v = y < d.top + edge ? -(d.top + edge - y) / 5 : y > d.bottom - edge ? (y - (d.bottom - edge)) / 5 : 0
        const step = Math.max(-24, Math.min(24, v))
        const to = Math.max(0, Math.min(d.maxScroll, scrollY + step))
        if (to !== scrollY) {
          window.scrollTo(0, to)
          setDrag(update(d, d.sx + d.dx, y))
        }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    const stop = (e: TouchEvent) => e.preventDefault()
    document.addEventListener('touchmove', stop, { passive: false })
    return () => {
      cancelAnimationFrame(raf)
      document.removeEventListener('touchmove', stop)
    }
  }, [drag !== null])

  const onDown = (i: number) => (e: PointerEvent) => {
    if (disabled || (e.button !== 0 && e.pointerType === 'mouse')) return
    e.preventDefault()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    const tiles = Array.from(listRef.current?.children ?? []) as HTMLElement[]
    const rects = tiles.map((el) => {
      const r = el.getBoundingClientRect()
      return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }
    })
    const header = document.querySelector('header')?.getBoundingClientRect().bottom ?? 0
    const bar = listRef.current?.closest('main')?.nextElementSibling?.getBoundingClientRect().top ?? innerHeight
    lastY.current = e.clientY
    setDrag({
      from: i,
      pointerId: e.pointerId,
      sx: e.clientX,
      sy: e.clientY,
      scroll0: scrollY,
      dx: 0,
      dy: 0,
      over: i,
      rects,
      top: Math.max(0, header),
      bottom: Math.min(innerHeight, bar),
      maxScroll: Math.max(0, document.documentElement.scrollHeight - innerHeight),
    })
  }
  const onMove = (e: PointerEvent) => {
    const d = dragRef.current
    if (!d || e.pointerId !== d.pointerId) return
    lastY.current = e.clientY
    setDrag(update(d, e.clientX, e.clientY))
  }
  const onUp = (e: PointerEvent) => {
    const d = dragRef.current
    if (!d || e.pointerId !== d.pointerId) return
    setDrag(null)
    if (e.type === 'pointerup' && d.over !== d.from) {
      onReorder(d.from, d.over)
      setAnnounce(t('movedTo', { n: d.over + 1 }))
    }
  }
  const onKey = (i: number) => (e: KeyboardEvent) => {
    if (disabled) return
    const rtl = document.documentElement.dir === 'rtl'
    // Earlier = up, or the start side (left in LTR, right in RTL).
    const back = e.key === 'ArrowUp' || e.key === (rtl ? 'ArrowRight' : 'ArrowLeft')
    const fwd = e.key === 'ArrowDown' || e.key === (rtl ? 'ArrowLeft' : 'ArrowRight')
    let to = i
    if (back && i > 0) to = i - 1
    else if (fwd && i < pages.length - 1) to = i + 1
    else if (!back && !fwd) return
    e.preventDefault()
    if (to === i) return
    onReorder(i, to)
    setAnnounce(t('movedTo', { n: to + 1 }))
    // Keep focus on the moved page's grip.
    requestAnimationFrame(() => (listRef.current?.children[to]?.querySelector('[data-grip]') as HTMLElement | null)?.focus())
  }

  return (
    <>
      <ol ref={listRef} class={cn(GRID, drag && 'select-none')} aria-label={t('pagesLabel')}>
        {pages.map((p, i) => {
          const dragging = drag?.from === i
          const target = drag && !dragging && drag.over === i
          return (
            <li
              key={p.id}
              class={cn(
                'relative rounded-xl',
                dragging ? 'z-20 cursor-grabbing shadow-[0_12px_28px_rgb(0_0_0/0.25)]' : 'transition-transform duration-200',
                target && 'outline-2 outline-offset-2 outline-dashed outline-primary',
              )}
              style={
                dragging
                  ? { transform: `translate(${drag.dx}px, ${drag.dy + (scrollY - drag.scroll0)}px) scale(1.04)` }
                  : undefined
              }
            >
              <Tile page={p} index={i} total={pages.length} onOpen={() => onOpen(i)} disabled={disabled} />
              <button
                type="button"
                data-grip
                aria-label={t('reorderPage', { n: i + 1 })}
                disabled={disabled}
                onPointerDown={onDown(i)}
                onPointerMove={onMove}
                onPointerUp={onUp}
                onPointerCancel={onUp}
                onKeyDown={onKey(i)}
                onClick={(e) => e.preventDefault()}
                class={cn(
                  'absolute end-3 top-3 grid size-11 touch-none place-items-center rounded-lg bg-card/90 text-foreground shadow-[0_1px_4px_rgb(0_0_0/0.18)] backdrop-blur-sm',
                  'hover:bg-card disabled:opacity-50',
                  dragging ? 'cursor-grabbing' : 'cursor-grab',
                )}
              >
                <GripVertical className="size-5" aria-hidden="true" />
              </button>
            </li>
          )
        })}
      </ol>
      <p class="sr-only" aria-live="polite">
        {announce}
      </p>
    </>
  )
}

function Tile({ page, index, total, onOpen, disabled }: { page: Page; index: number; total: number; onOpen: () => void; disabled?: boolean }) {
  const t = useT('filter')
  const name = useFilterName()
  const url = useBlobUrl(page.thumb)
  return (
    <button
      type="button"
      onClick={onOpen}
      disabled={disabled}
      aria-label={t('openPage', { n: index + 1, total, filter: name(page.filter) })}
      class="block w-full rounded-xl border bg-card p-2 text-start text-card-foreground transition-[background-color,box-shadow] duration-150 hover:bg-muted hover:shadow-[0_2px_8px_rgb(0_0_0/0.08)] disabled:cursor-progress"
    >
      <span class="grid aspect-[3/4] place-items-center overflow-hidden rounded-lg bg-muted">
        {url && (
          <img
            src={url}
            alt=""
            draggable={false}
            class={cn('max-h-full max-w-full object-contain shadow-[0_1px_3px_rgb(0_0_0/0.15)]', disabled && 'animate-pulse')}
          />
        )}
      </span>
      <span class="mt-2 flex items-center justify-between gap-2" aria-hidden="true">
        <span class="tabular grid size-7 shrink-0 place-items-center rounded-full bg-sign text-[14px] font-bold text-sign-foreground">
          {index + 1}
        </span>
        <Badge variant="secondary" className="min-w-0 truncate">
          {name(page.filter)}
        </Badge>
      </span>
    </button>
  )
}
