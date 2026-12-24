// OWNER: filter screen agent. The four looks (Original, Enhance, Grayscale, B&W) as a ToggleGroup with
// small previews rendered by previewFilter. Used for one page (PageSheet) and for "Apply to all pages".
import { useEffect, useState } from 'preact/hooks'
import { Check } from 'lucide-react'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useT } from '@/i18n'
import { cn } from '@/lib/utils'
import { previewFilter, renderPage } from '../lib/imaging'
import type { FilterMode, Page } from '../types'

export const FILTERS: readonly FilterMode[] = ['original', 'enhance', 'grayscale', 'bw']

const LABEL_KEY = { original: 'filterOriginal', enhance: 'filterEnhance', grayscale: 'filterGrayscale', bw: 'filterBw' } as const

/** Localized filter name. */
export function useFilterName() {
  const t = useT('filter')
  return (f: FilterMode) => t(LABEL_KEY[f])
}

/**
 * Cropped and rotated but unfiltered thumbnail of a page: the source for the filter previews
 * (previewing "Original" from a B&W thumb would be wrong).
 */
export function useUnfilteredThumb(page: Page | null | undefined): Blob | null {
  const [source, setSource] = useState<Blob | null>(null)
  const cornersKey = page ? JSON.stringify(page.corners) : ''
  const isOriginal = page?.filter === 'original'
  useEffect(() => {
    if (!page) return setSource(null)
    if (isOriginal) return setSource(page.thumb)
    let alive = true
    renderPage(page.original, page.corners, 'original', page.rotation)
      .then((r) => alive && setSource(r.thumb))
      .catch(() => alive && setSource(page.thumb))
    return () => void (alive = false)
    // Re-render only when the geometry changes, not when the filter does.
  }, [page?.id, cornersKey, page?.rotation, isOriginal ? page?.thumb : null])
  return source
}

/** Object URLs for the four previews, made one after another (cheap phones dislike four decodes at once). */
function usePreviews(source: Blob | null, maxSize: number) {
  const [urls, setUrls] = useState<Partial<Record<FilterMode, string>>>({})
  useEffect(() => {
    setUrls({})
    if (!source) return
    let alive = true
    const made: string[] = []
    ;(async () => {
      for (const f of FILTERS) {
        try {
          const b = await previewFilter(source, f, maxSize)
          if (!alive) return
          const u = URL.createObjectURL(b)
          made.push(u)
          setUrls((m) => ({ ...m, [f]: u }))
        } catch (e) {
          console.warn('preview failed', f, e)
        }
      }
    })()
    return () => {
      alive = false
      made.forEach((u) => URL.revokeObjectURL(u))
    }
  }, [source, maxSize])
  return urls
}

type Props = {
  source: Blob | null
  /** null = none selected (e.g. pages with mixed looks). */
  value: FilterMode | null
  onChange: (f: FilterMode) => void
  disabled?: boolean
  /** Accessible name of the group. */
  label: string
  /** compact: the "Apply to all" row; large: the page sheet. */
  size?: 'compact' | 'large'
  class?: string
}

export function FilterPicker({ source, value, onChange, disabled, label, size = 'large', class: cls }: Props) {
  const name = useFilterName()
  const urls = usePreviews(source, size === 'large' ? 200 : 120)
  return (
    <ToggleGroup
      aria-label={label}
      value={value ? [value] : []}
      onValueChange={(v: string[]) => {
        // Pressing the selected look again would unpress it; a page always has a look.
        const f = v[0] as FilterMode | undefined
        if (f && f !== value) onChange(f)
      }}
      disabled={disabled}
      spacing={size === 'large' ? 3 : 2}
      className={cn('grid w-full grid-cols-4', cls)}
    >
      {FILTERS.map((f) => {
        const on = f === value
        return (
          <ToggleGroupItem
            key={f}
            value={f}
            data-filter={f}
            className={cn(
              'group/filter h-auto min-w-0 flex-col items-stretch gap-1.5 rounded-xl p-1 pb-1.5 text-foreground hover:bg-muted aria-pressed:bg-accent',
              'aria-pressed:text-accent-foreground',
            )}
          >
            <span
              class={cn(
                'relative block overflow-hidden rounded-lg border-2 bg-muted transition-[border-color] duration-150',
                size === 'large' ? 'aspect-[3/4]' : 'aspect-square',
                on ? 'border-primary' : 'border-transparent',
              )}
            >
              {urls[f] ? (
                <img src={urls[f]} alt="" draggable={false} class="size-full object-cover" />
              ) : (
                <span class="block size-full animate-pulse bg-muted" />
              )}
              {on && (
                <span class="absolute end-1 top-1 grid size-5 place-items-center rounded-full bg-primary text-primary-foreground shadow-[0_1px_3px_rgb(0_0_0/0.3)]">
                  <Check className="size-3.5" aria-hidden="true" />
                </span>
              )}
            </span>
            <span class={cn('truncate text-center leading-tight', size === 'large' ? 'text-[14px]' : 'text-[13px]', on && 'font-semibold')}>
              {name(f)}
            </span>
          </ToggleGroupItem>
        )
      })}
    </ToggleGroup>
  )
}
