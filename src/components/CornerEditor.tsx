// Four draggable corner handles over a photo. All coordinates in `value` are ORIGINAL image pixels.
// Pointer, touch and keyboard (arrow keys, Shift for bigger steps); a loupe magnifies the corner being dragged.
// The photo is laid out in physical coordinates (it never mirrors in RTL): a corner is where it is on the paper.
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { cn } from '@/lib/utils'
import { useT } from '@/i18n'
import type { Point, Quad } from '../types'

const PAD = 28 // room around the image so edge handles stay grabbable
const HANDLE = 44 // hit area of a handle (CSS px)
const LOUPE = 120 // loupe diameter (CSS px)
const ZOOM = 2.5 // loupe magnification relative to the on-screen image
const LABELS = ['cornerTopLeft', 'cornerTopRight', 'cornerBottomRight', 'cornerBottomLeft'] as const

type Props = {
  src: string
  width: number
  height: number
  value: Quad
  onChange: (q: Quad) => void
  /** Alt text for the photo. */
  alt?: string
}

export function isConvex(q: Quad): boolean {
  let sign = 0
  for (let i = 0; i < 4; i++) {
    const a = q[i], b = q[(i + 1) % 4], c = q[(i + 2) % 4]
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x)
    if (Math.abs(cross) < 1e-6) continue
    const s = Math.sign(cross)
    if (sign && s !== sign) return false
    sign = s
  }
  return sign !== 0
}

export function CornerEditor({ src, width, height, value, onChange, alt }: Props) {
  const t = useT('adjust')
  const boxRef = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState({ w: 0, h: 0 })
  const [drag, setDrag] = useState<{ idx: number; pointerId: number; sx: number; sy: number; start: Point } | null>(null)

  useLayoutEffect(() => {
    const el = boxRef.current
    if (!el) return
    const measure = () => setBox({ w: el.clientWidth, h: el.clientHeight })
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const scale = box.w && box.h ? Math.max(0, Math.min((box.w - PAD * 2) / width, (box.h - PAD * 2) / height)) : 0
  const dw = width * scale
  const dh = height * scale
  const ox = (box.w - dw) / 2
  const oy = (box.h - dh) / 2
  const toScreen = (p: Point) => ({ x: ox + p.x * scale, y: oy + p.y * scale })
  const clamp = (p: Point): Point => ({
    x: Math.round(Math.min(width, Math.max(0, p.x))),
    y: Math.round(Math.min(height, Math.max(0, p.y))),
  })
  const setCorner = (idx: number, p: Point) => {
    const next = [...value] as Quad
    next[idx] = clamp(p)
    onChange(next)
  }

  // Don't let the page scroll/zoom while a handle is held (iOS ignores touch-action on some elements).
  useEffect(() => {
    if (!drag) return
    const stop = (e: TouchEvent) => e.preventDefault()
    document.addEventListener('touchmove', stop, { passive: false })
    return () => document.removeEventListener('touchmove', stop)
  }, [drag])

  const onDown = (idx: number) => (e: PointerEvent) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return
    e.preventDefault()
    ;(e.currentTarget as HTMLElement).focus({ preventScroll: true })
    ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
    setDrag({ idx, pointerId: e.pointerId, sx: e.clientX, sy: e.clientY, start: value[idx] })
  }
  const onMove = (e: PointerEvent) => {
    if (!drag || e.pointerId !== drag.pointerId || !scale) return
    setCorner(drag.idx, {
      x: drag.start.x + (e.clientX - drag.sx) / scale,
      y: drag.start.y + (e.clientY - drag.sy) / scale,
    })
  }
  const onUp = (e: PointerEvent) => {
    if (drag && e.pointerId === drag.pointerId) setDrag(null)
  }
  const onKey = (idx: number) => (e: KeyboardEvent) => {
    const step = (e.shiftKey ? 10 : 2) / (scale || 1)
    const d: Record<string, [number, number]> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    }
    const m = d[e.key]
    if (!m) return
    e.preventDefault()
    setCorner(idx, { x: value[idx].x + m[0], y: value[idx].y + m[1] })
  }

  const pts = value.map(toScreen)
  const poly = pts.map((p) => `${p.x},${p.y}`).join(' ')
  const convex = isConvex(value)

  // Loupe: placed in the top corner away from the finger.
  let loupe = null
  if (drag && scale) {
    const p = value[drag.idx]
    const sp = pts[drag.idx]
    const r = LOUPE / 2 / (scale * ZOOM) // half-size of the shown region, in original px
    const left = sp.x < box.w / 2 && sp.y < LOUPE + 40 ? box.w - LOUPE - 12 : 12
    loupe = (
      <div
        class="pointer-events-none absolute z-20 overflow-hidden rounded-full border-[3px] border-signal bg-sign shadow-[0_6px_20px_rgb(0_0_0/0.45)]"
        style={{ left: `${left}px`, top: '12px', width: `${LOUPE}px`, height: `${LOUPE}px` }}
        aria-hidden="true"
      >
        <svg width={LOUPE} height={LOUPE} viewBox={`${p.x - r} ${p.y - r} ${2 * r} ${2 * r}`} class="block">
          <image href={src} x={0} y={0} width={width} height={height} />
          <polygon
            points={value.map((q) => `${q.x},${q.y}`).join(' ')}
            class={cn('fill-none [stroke-width:2]', convex ? 'stroke-signal' : 'stroke-destructive')}
            vector-effect="non-scaling-stroke"
          />
          <line x1={p.x - r} y1={p.y} x2={p.x + r} y2={p.y} class="stroke-sign-foreground/80 [stroke-width:1]" vector-effect="non-scaling-stroke" />
          <line x1={p.x} y1={p.y - r} x2={p.x} y2={p.y + r} class="stroke-sign-foreground/80 [stroke-width:1]" vector-effect="non-scaling-stroke" />
        </svg>
      </div>
    )
  }

  return (
    <div ref={boxRef} dir="ltr" class="relative size-full touch-none overflow-hidden select-none [-webkit-touch-callout:none]">
      {scale > 0 && (
        <>
          <img
            src={src}
            alt={alt ?? ''}
            draggable={false}
            class="absolute max-w-none"
            style={{ left: `${ox}px`, top: `${oy}px`, width: `${dw}px`, height: `${dh}px` }}
          />
          <svg class="pointer-events-none absolute inset-0" width={box.w} height={box.h} aria-hidden="true">
            {/* Dim what will be cut away. */}
            <path
              class="fill-sign/70"
              fill-rule="evenodd"
              d={`M${ox},${oy}h${dw}v${dh}h${-dw}z M${pts.map((p) => `${p.x},${p.y}`).join(' L')} z`}
            />
            {/* Dark under-stroke so the outline reads on white paper and on the dark backdrop alike. */}
            <polygon points={poly} class="fill-none stroke-sign/80 [stroke-linejoin:round] [stroke-width:5]" />
            <polygon
              points={poly}
              class={cn(
                'fill-none [stroke-linejoin:round] [stroke-width:2.5]',
                convex ? 'stroke-signal' : 'stroke-destructive [stroke-dasharray:8_5]',
              )}
            />
          </svg>
          {pts.map((p, i) => {
            const active = drag?.idx === i
            return (
              <button
                key={i}
                type="button"
                class="group absolute top-0 left-0 z-10 grid cursor-grab place-items-center rounded-full outline-none active:cursor-grabbing"
                style={{ width: `${HANDLE}px`, height: `${HANDLE}px`, transform: `translate(${p.x - HANDLE / 2}px, ${p.y - HANDLE / 2}px)` }}
                aria-label={t(LABELS[i])}
                aria-describedby="corner-editor-hint"
                onPointerDown={onDown(i)}
                onPointerMove={onMove}
                onPointerUp={onUp}
                onPointerCancel={onUp}
                onLostPointerCapture={onUp}
                onKeyDown={onKey(i)}
              >
                <span
                  aria-hidden="true"
                  class={cn(
                    'block size-7 rounded-full border-[3px] bg-sign/35 shadow-[0_1px_4px_rgb(0_0_0/0.5)] transition-[transform,background-color,box-shadow] duration-150',
                    convex ? 'border-signal' : 'border-destructive',
                    active && 'scale-110 bg-signal/30',
                    // Visible keyboard focus: a halo ring outside the handle.
                    'group-focus-visible:shadow-[0_0_0_4px_var(--sign),0_0_0_7px_var(--signal)]',
                  )}
                />
              </button>
            )
          })}
          {loupe}
        </>
      )}
      <p id="corner-editor-hint" class="sr-only">
        {t('editorHint')}
      </p>
    </div>
  )
}
