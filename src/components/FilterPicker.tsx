// Four filter swatches rendered with previewFilter, as a radio group.
import { useEffect, useState } from 'preact/hooks'
import { previewFilter } from '../lib/imaging'
import type { FilterMode } from '../types'

export const FILTERS: { id: FilterMode; label: string }[] = [
  { id: 'original', label: 'Original' },
  { id: 'enhance', label: 'Enhance' },
  { id: 'grayscale', label: 'Grayscale' },
  { id: 'bw', label: 'B&W' },
]

type Props = { source: Blob | null; value: FilterMode; onChange: (f: FilterMode) => void; disabled?: boolean }

export function FilterPicker({ source, value, onChange, disabled }: Props) {
  const [urls, setUrls] = useState<Partial<Record<FilterMode, string>>>({})

  useEffect(() => {
    setUrls({})
    if (!source) return
    let alive = true
    const made: string[] = []
    // sequential: cheap phones don't like four decodes at once
    ;(async () => {
      for (const f of FILTERS) {
        try {
          const b = await previewFilter(source, f.id, 160)
          if (!alive) return
          const u = URL.createObjectURL(b)
          made.push(u)
          setUrls((m) => ({ ...m, [f.id]: u }))
        } catch (e) {
          console.warn('preview failed', f.id, e)
        }
      }
    })()
    return () => {
      alive = false
      made.forEach((u) => URL.revokeObjectURL(u))
    }
  }, [source])

  const onKey = (e: KeyboardEvent) => {
    const i = FILTERS.findIndex((f) => f.id === value)
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0
    if (!d) return
    e.preventDefault()
    const next = FILTERS[(i + d + FILTERS.length) % FILTERS.length]
    onChange(next.id)
    requestAnimationFrame(() => (document.querySelector(`[data-filter="${next.id}"]`) as HTMLElement | null)?.focus())
  }

  return (
    <div class="filter-picker" role="radiogroup" aria-label="Filter" onKeyDown={onKey}>
      {FILTERS.map((f) => {
        const on = f.id === value
        return (
          <button
            key={f.id}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={on ? 0 : -1}
            data-filter={f.id}
            class={`filter ${on ? 'on' : ''}`}
            disabled={disabled}
            onClick={() => !on && onChange(f.id)}
          >
            <span class="filter-img">{urls[f.id] ? <img src={urls[f.id]} alt="" /> : <span class="shimmer" />}</span>
            <span class="filter-label">{f.label}</span>
          </button>
        )
      })}
    </div>
  )
}
