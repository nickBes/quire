// OWNER: shell (lead). Step 1, Scan: take photos or import them; shows what's captured so far.
// Reference for the other step screens: StepShell + useDocState + one primary NextButton.
import { Camera, Images, Lightbulb } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { useCapture } from '@/components/capture'
import { useBlobUrl } from '@/components/hooks'
import { navigate, paths } from '@/components/nav'
import { NextButton, StepShell } from '@/components/shell/StepShell'
import { MissingDoc } from '@/components/shell/MissingDoc'
import { useDocState } from '@/components/shell/useDocState'
import { useT } from '@/i18n'
import type { Page } from '@/types'

export function ScanScreen({ docId }: { docId: string }) {
  const t = useT('scan')
  const tc = useT('common')
  const { state, reload, reachable, pageCount, size } = useDocState(docId)
  const capture = useCapture({
    docId,
    onDone: ({ pageIds, source }) => {
      // One camera shot: straight to Adjust for that page. Several: stay here to keep scanning.
      if (source === 'camera' && pageIds.length === 1) navigate(paths.adjust(docId, pageIds[0]))
      else void reload()
    },
  })

  if (state.status === 'missing') return <MissingDoc />
  const doc = state.status === 'ready' ? state.doc : null
  const pages = state.status === 'ready' ? state.pages : []
  const has = pages.length > 0

  return (
    <StepShell
      step="scan"
      docId={docId}
      docName={doc?.name ?? ''}
      instruction={has ? t('instructionMore') : t('instruction')}
      meta={has ? `${tc('pages', { count: pageCount })} · ${size}` : undefined}
      reachable={reachable}
      actions={<NextButton to="adjust" disabled={!has} onClick={() => navigate(paths.adjust(docId))} />}
    >
      {capture.ui}
      <div class="flex flex-1 flex-col gap-4 px-4 py-5">
        {state.status === 'loading' ? (
          <Skeleton className="h-40 rounded-2xl" />
        ) : has ? (
          <>
            <section aria-label={t('captured', { count: pages.length })}>
              <p class="mb-2 text-[15px] font-medium text-muted-foreground">{t('captured', { count: pages.length })}</p>
              <ol class="flex gap-3 overflow-x-auto pb-2 [scrollbar-width:none]">
                {pages.map((p, i) => (
                  <li key={p.id} class="shrink-0">
                    <Thumb page={p} label={t('pageThumb', { n: i + 1 })} />
                  </li>
                ))}
              </ol>
            </section>
            <div class="grid grid-cols-2 gap-3">
              <Button size="touch" variant="secondary" className="h-14" onClick={capture.openCamera} disabled={capture.busy}>
                <Camera aria-hidden="true" /> {t('takeAnother')}
              </Button>
              <Button size="touch" variant="secondary" className="h-14" onClick={capture.openGallery} disabled={capture.busy}>
                <Images aria-hidden="true" /> {t('importMore')}
              </Button>
            </div>
          </>
        ) : (
          <>
            <BigChoice
              icon={<Camera className="size-8" aria-hidden="true" />}
              title={t('takePhoto')}
              hint={t('takePhotoHint')}
              primary
              onClick={capture.openCamera}
              disabled={capture.busy}
            />
            <BigChoice
              icon={<Images className="size-8" aria-hidden="true" />}
              title={t('importPhotos')}
              hint={t('importPhotosHint')}
              onClick={capture.openGallery}
              disabled={capture.busy}
            />
            <p class="mt-auto flex gap-2 rounded-xl bg-muted px-4 py-3 text-[15px] text-muted-foreground">
              <Lightbulb className="mt-0.5 size-5 shrink-0" aria-hidden="true" />
              {t('tips')}
            </p>
          </>
        )}
      </div>
    </StepShell>
  )
}

function BigChoice(props: {
  icon: preact.ComponentChildren
  title: string
  hint: string
  primary?: boolean
  onClick: () => void
  disabled?: boolean
}) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      disabled={props.disabled}
      class={
        'flex min-h-28 items-center gap-4 rounded-2xl border px-5 text-start transition-[transform,background-color] active:scale-[0.99] disabled:opacity-50 ' +
        (props.primary
          ? 'border-transparent bg-primary text-primary-foreground hover:bg-primary/90'
          : 'border-border bg-card text-card-foreground hover:bg-muted')
      }
    >
      <span class={'grid size-14 shrink-0 place-items-center rounded-full ' + (props.primary ? 'bg-white/15' : 'bg-accent text-accent-foreground')}>
        {props.icon}
      </span>
      <span class="min-w-0">
        <span class="block text-xl font-semibold">{props.title}</span>
        <span class={'block text-[15px] ' + (props.primary ? 'text-primary-foreground/85' : 'text-muted-foreground')}>{props.hint}</span>
      </span>
    </button>
  )
}

function Thumb({ page, label }: { page: Page; label: string }) {
  const url = useBlobUrl(page.thumb)
  return (
    <figure class="w-24">
      <div class="aspect-[3/4] overflow-hidden rounded-lg border bg-muted">
        {url && <img src={url} alt={label} class="size-full object-cover" />}
      </div>
      <figcaption class="tabular mt-1 text-center text-[13px] text-muted-foreground">{label}</figcaption>
    </figure>
  )
}
