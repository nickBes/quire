// OWNER: filter screen agent. Bottom drawer for one page: large preview, look, rotate, adjust corners,
// move earlier/later, download; delete last and apart. Swipe down, tap outside or Escape to close.
import { useRef } from 'preact/hooks'
import type { ComponentChildren } from 'preact'
import { ArrowLeft, ArrowRight, Crop, Download, RotateCw, Trash2, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Drawer, DrawerClose, DrawerContent, DrawerDescription, DrawerTitle } from '@/components/ui/drawer'
import { Separator } from '@/components/ui/separator'
import { useT } from '@/i18n'
import { cn } from '@/lib/utils'
import type { FilterMode, Page, Rotation } from '../types'
import { FilterPicker, useFilterName, useUnfilteredThumb } from './FilterPicker'
import { useBlobUrl } from './hooks'

type Props = {
  /** The open page; null closes the drawer (the last page stays on screen while it slides away). */
  page: Page | null
  index: number
  total: number
  busy: boolean
  onClose: () => void
  onChange: (filter: FilterMode, rotation: Rotation) => void
  onAdjust: () => void
  onMove: (delta: -1 | 1) => void
  onDownload: () => void
  onDelete: () => void
}

export function PageSheet(p: Props) {
  const last = useRef<{ page: Page; index: number; total: number } | null>(null)
  if (p.page) last.current = { page: p.page, index: p.index, total: p.total }
  const shown = last.current
  return (
    <Drawer open={p.page !== null} onOpenChange={(open) => !open && p.onClose()} showSwipeHandle>
      <DrawerContent className="mx-auto w-full max-w-xl" data-testid="page-sheet">
        {shown && <Body {...p} page={shown.page} index={shown.index} total={shown.total} />}
      </DrawerContent>
    </Drawer>
  )
}

function Body(p: Props & { page: Page }) {
  const t = useT('filter')
  const tc = useT('common')
  const name = useFilterName()
  const { page } = p
  const url = useBlobUrl(page.processed)
  const source = useUnfilteredThumb(page)
  const n = p.index + 1

  return (
    <>
      <div class="flex items-center gap-2 ps-4 pe-2 pt-1">
        <div class="min-w-0 flex-1">
          <DrawerTitle className="tabular text-[17px] font-semibold">{tc('pageOf', { n, total: p.total })}</DrawerTitle>
          <DrawerDescription className="text-[14px]">{name(page.filter)}</DrawerDescription>
        </div>
        <DrawerClose render={<Button variant="ghost" size="icon-touch" aria-label={tc('close')} />}>
          <X aria-hidden="true" />
        </DrawerClose>
      </div>

      <div class="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 pt-2 pb-[max(env(safe-area-inset-bottom),16px)]">
        <div class="relative grid h-[min(34dvh,340px)] place-items-center overflow-hidden rounded-xl bg-muted p-2">
          {url && (
            <img
              src={url}
              alt={t('pagePreview', { n })}
              draggable={false}
              class="max-h-full max-w-full object-contain shadow-[0_2px_8px_rgb(0_0_0/0.18)]"
            />
          )}
          {p.busy && (
            <div class="absolute inset-0 grid place-items-center bg-background/55" role="status">
              <span class="size-8 animate-spin rounded-full border-[3px] border-primary border-t-transparent" aria-hidden="true" />
              <span class="sr-only">{t('updating')}</span>
            </div>
          )}
        </div>

        <FilterPicker
          class="mt-3"
          label={t('filterLabel')}
          source={source}
          value={page.filter}
          onChange={(f) => p.onChange(f, page.rotation)}
          disabled={p.busy}
        />

        <div class="mt-3 grid grid-cols-4 gap-2">
          <Tool icon={<RotateCw aria-hidden="true" />} label={t('rotate')} disabled={p.busy} onClick={() => p.onChange(page.filter, ((page.rotation + 90) % 360) as Rotation)} />
          <Tool icon={<Crop aria-hidden="true" />} label={t('adjustCorners')} disabled={p.busy} onClick={p.onAdjust} />
          <Tool
            icon={<ArrowLeft className="rtl:rotate-180" aria-hidden="true" />}
            label={t('moveEarlier')}
            disabled={p.busy || p.index === 0}
            onClick={() => p.onMove(-1)}
          />
          <Tool
            icon={<ArrowRight className="rtl:rotate-180" aria-hidden="true" />}
            label={t('moveLater')}
            disabled={p.busy || p.index === p.total - 1}
            onClick={() => p.onMove(1)}
          />
        </div>

        <Button variant="secondary" size="touch" className="mt-2 w-full" disabled={p.busy} onClick={p.onDownload}>
          <Download aria-hidden="true" /> {t('downloadImage')}
        </Button>

        <Separator className="my-4" />

        <Button variant="destructive" size="touch" className="w-full" disabled={p.busy} onClick={p.onDelete}>
          <Trash2 aria-hidden="true" /> {t('deletePage')}
        </Button>
      </div>
    </>
  )
}

function Tool(props: { icon: ComponentChildren; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <Button
      variant="secondary"
      className={cn('h-auto min-h-16 flex-col gap-1 rounded-xl px-1 py-2 text-[13px] leading-tight font-medium whitespace-normal [&_svg]:size-5')}
      disabled={props.disabled}
      onClick={props.onClick}
    >
      {props.icon}
      <span class="text-center text-balance">{props.label}</span>
    </Button>
  )
}
