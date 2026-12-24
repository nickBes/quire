// Grid of page thumbnails. Tap a tile to open it; drag the grip (touch, pen or mouse) to reorder.
import { useEffect, useRef, useState } from 'preact/hooks'
import type { Page } from '../types'
import { useBlobUrl } from './hooks'
import { IconGrip } from './icons'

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
}

type Props = {
  pages: Page[]
  onOpen: (index: number) => void
  onReorder: (from: number, to: number) => void
}

export function PageGrid({ pages, onOpen, onReorder }: Props) {
  const listRef = useRef<HTMLOListElement>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const dragRef = useRef<Drag | null>(null)
  dragRef.current = drag
  const lastY = useRef(0)

  // Auto-scroll when dragging near the top/bottom edge of the viewport.
  useEffect(() => {
    if (!drag) return
    let raf = 0
    const tick = () => {
      const y = lastY.current
      const edge = 80
      const v = y < edge ? -(edge - y) / 6 : y > innerHeight - edge ? (y - (innerHeight - edge)) / 6 : 0
      if (v) {
        window.scrollBy(0, v)
        const d = dragRef.current
        if (d) setDrag(update(d, d.sx + d.dx, y))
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

  const onDown = (i: number) => (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return
    e.preventDefault()
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    const tiles = Array.from(listRef.current?.children ?? []) as HTMLElement[]
    const rects = tiles.map((t) => {
      const r = t.getBoundingClientRect()
      return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }
    })
    lastY.current = e.clientY
    setDrag({ from: i, pointerId: e.pointerId, sx: e.clientX, sy: e.clientY, scroll0: scrollY, dx: 0, dy: 0, over: i, rects })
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
    if (e.type === 'pointerup' && d.over !== d.from) onReorder(d.from, d.over)
  }
  const onKey = (i: number) => (e: KeyboardEvent) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      if (i > 0) onReorder(i, i - 1)
    } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      if (i < pages.length - 1) onReorder(i, i + 1)
    } else return
    e.preventDefault()
    // keep focus on the moved page's grip
    requestAnimationFrame(() => {
      const to = e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? i - 1 : i + 1
      ;(listRef.current?.children[to]?.querySelector('.grip') as HTMLElement | null)?.focus()
    })
  }

  return (
    <ol class={`page-grid ${drag ? 'is-dragging' : ''}`} ref={listRef} aria-label="Pages">
      {pages.map((p, i) => {
        let cls = 'tile'
        let style: Record<string, string> | undefined
        if (drag) {
          if (i === drag.from) {
            cls += ' dragging'
            style = { transform: `translate(${drag.dx}px, ${drag.dy + (scrollY - drag.scroll0)}px) scale(1.04)` }
          } else if (i === drag.over) cls += drag.over < drag.from ? ' drop-before' : ' drop-after'
        }
        return (
          <li key={p.id} class={cls} style={style}>
            <Tile page={p} index={i} total={pages.length} onOpen={() => onOpen(i)} />
            <button
              type="button"
              class="grip"
              aria-label={`Reorder page ${i + 1}. Drag, or use arrow keys.`}
              onPointerDown={onDown(i)}
              onPointerMove={onMove}
              onPointerUp={onUp}
              onPointerCancel={onUp}
              onKeyDown={onKey(i)}
              onClick={(e) => e.preventDefault()}
            >
              <IconGrip size={20} />
            </button>
          </li>
        )
      })}
    </ol>
  )
}

function Tile({ page, index, total, onOpen }: { page: Page; index: number; total: number; onOpen: () => void }) {
  const url = useBlobUrl(page.thumb)
  return (
    <button type="button" class="tile-open" onClick={onOpen} aria-label={`Page ${index + 1} of ${total}. Open page options.`}>
      <span class="tile-img" style={{ aspectRatio: `${page.width} / ${page.height}` }}>
        {url && <img src={url} alt="" draggable={false} />}
      </span>
      <span class="tile-num" aria-hidden="true">
        {index + 1}
      </span>
    </button>
  )
}
