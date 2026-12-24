// OWNER: export screen agent. Step 4, Export: name the file, pick PDF or JPEGs, then Download or Share.
// The PDF is rebuilt as the options change, so Share can call navigator.share straight from the tap (iOS needs that).
import { useEffect, useRef, useState } from 'preact/hooks'
import { Check, Download, FileText, Images, LibraryBig, RotateCcw, ScanLine, Share2, TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import {
  downloadImages,
  getExportKind,
  getExportSettings,
  makePdf,
  pdfFileName,
  safeCanShare,
  saveExportKind,
  saveExportSettings,
  shareImages,
  type ExportKind,
  type ExportSettings,
  type Quality,
} from '@/components/exporting'
import { useBlobUrl } from '@/components/hooks'
import { navigate, paths } from '@/components/nav'
import { StepShell } from '@/components/shell/StepShell'
import { MissingDoc } from '@/components/shell/MissingDoc'
import { useDocState } from '@/components/shell/useDocState'
import { toast } from '@/components/toast'
import { formatSize, useT } from '@/i18n'
import { download, shareOrDownload } from '@/lib/share'
import { createDoc, saveDoc } from '@/lib/store'
import { cn } from '@/lib/utils'
import type { Page, PdfPageSize } from '@/types'

const SIZES = [
  { id: 'a4', key: 'sizeA4' },
  { id: 'letter', key: 'sizeLetter' },
  { id: 'fit', key: 'sizeFit' },
] as const satisfies readonly { id: PdfPageSize; key: string }[]
const QUALITIES = [
  { id: 'high', key: 'qualityHigh' },
  { id: 'medium', key: 'qualityMedium' },
  { id: 'small', key: 'qualitySmall' },
] as const satisfies readonly { id: Quality; key: string }[]

type Done = { kind: ExportKind; how: 'saved' | 'shared'; file: string; name: string; count: number }

export function ExportScreen({ docId }: { docId: string }) {
  const t = useT('export')
  const tc = useT('common')
  const { state, setState, reachable, pageCount } = useDocState(docId)
  const doc = state.status === 'ready' ? state.doc : null
  const pages = state.status === 'ready' ? state.pages : []

  const [settings, setSettings] = useState<ExportSettings>(getExportSettings)
  const [kind, setKind] = useState<ExportKind>(getExportKind)
  const [pdf, setPdf] = useState<{ blob: Blob; key: string } | null>(null)
  const [pdfError, setPdfError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState<Done | null>(null)
  const canShare = safeCanShare()
  const buildSeq = useRef(0)
  const key = JSON.stringify(settings)

  useEffect(() => {
    if (doc) setName(doc.name)
  }, [doc?.id])

  // Nothing to export: back to the start of the line.
  useEffect(() => {
    if (state.status === 'ready' && state.pages.length === 0) navigate(paths.scan(docId), { replace: true })
  }, [state.status, pages.length])

  // Build the PDF up front so Share runs straight from the tap (iOS needs a fresh user gesture).
  useEffect(() => {
    if (!doc || !pages.length) return
    const seq = ++buildSeq.current
    setPdfError(false)
    makePdf(doc, pages, settings)
      .then((blob) => seq === buildSeq.current && setPdf({ blob, key }))
      .catch((e) => {
        if (seq !== buildSeq.current) return
        console.warn('PDF build failed', e)
        setPdfError(true)
        toast(t('buildFailed'), 'error')
      })
  }, [doc?.id, doc?.name, pages, key, attempt])

  if (state.status === 'missing') return <MissingDoc />

  const update = (s: ExportSettings) => {
    setSettings(s)
    saveExportSettings(s)
    setDone(null)
  }
  const chooseKind = (k: ExportKind) => {
    setKind(k)
    saveExportKind(k)
    setDone(null)
  }

  const rename = async () => {
    if (!doc || state.status !== 'ready') return
    const n = name.trim()
    if (!n || n === doc.name) return setName(doc.name)
    const next = { ...doc, name: n }
    setState({ status: 'ready', doc: next, pages: state.pages })
    setName(n)
    try {
      await saveDoc(next)
    } catch (e) {
      console.warn(e)
      toast(t('renameFailed'), 'error')
    }
  }

  const ready = pdf && pdf.key === key ? pdf.blob : null
  const building = kind === 'pdf' && !ready && !pdfError
  const docName = name.trim() || doc?.name || ''
  const named = doc ? { ...doc, name: docName } : null
  const pdfFile = named ? pdfFileName(named) : ''
  const imagesBytes = pages.reduce((s, p) => s + p.processed.size, 0)
  const sizeText = kind === 'pdf' ? (ready ? formatSize(ready.size) : null) : formatSize(imagesBytes)

  const finish = (how: 'saved' | 'shared') => {
    if (!named) return
    const d: Done = { kind, how, file: pdfFile, name: named.name, count: pages.length }
    setDone(d)
    toast(doneText(d), 'success')
  }
  const doneText = (d: Done) =>
    d.kind === 'pdf'
      ? t(d.how === 'shared' ? 'sharedPdf' : 'savedPdf', { file: d.file })
      : t(d.how === 'shared' ? 'sharedImages' : 'savedImages', { count: d.count, name: d.name })

  const onDownload = async () => {
    if (!named) return
    try {
      if (kind === 'pdf') {
        if (!ready) return
        download(ready, pdfFile)
        finish('saved')
      } else {
        setBusy(true)
        await downloadImages(named, pages)
        finish('saved')
      }
    } catch (e) {
      console.warn(e)
      toast(t('downloadFailed'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const onShare = async () => {
    if (!named) return
    try {
      // No await before the share call: it must run inside the tap.
      const r = kind === 'pdf' ? (ready ? await shareOrDownload(ready, pdfFile) : null) : await withBusy(() => shareImages(named, pages))
      if (r === 'shared') finish('shared')
      else if (r === 'downloaded') finish('saved')
    } catch (e) {
      console.warn(e)
      toast(t('shareFailed'), 'error')
    }
  }
  const withBusy = async <T,>(fn: () => Promise<T>) => {
    setBusy(true)
    try {
      return await fn()
    } finally {
      setBusy(false)
    }
  }

  const instruction = done
    ? t('instructionDone')
    : kind === 'pdf'
      ? t(canShare ? 'instruction' : 'instructionNoShare')
      : t(canShare ? 'instructionImages' : 'instructionImagesNoShare')
  const meta = pageCount ? [tc('pages', { count: pageCount }), sizeText].filter(Boolean).join(' · ') : undefined
  const primaryBusy = building || busy
  const disabled = state.status !== 'ready' || (kind === 'pdf' && !ready)

  const actions = (
    <>
      {canShare && (
        <Button
          size="cta"
          variant="outline"
          className="shrink-0"
          onClick={onShare}
          disabled={disabled || busy}
          aria-label={t('shareLabel')}
        >
          <Share2 aria-hidden="true" />
          {t('share')}
        </Button>
      )}
      <Button
        size="cta"
        variant={done ? 'outline' : 'default'}
        className="min-w-0 flex-1"
        onClick={onDownload}
        disabled={disabled || busy}
        aria-busy={primaryBusy || undefined}
      >
        {primaryBusy ? (
          <span class="size-4 animate-spin rounded-full border-2 border-current border-t-transparent motion-reduce:animate-none" aria-hidden="true" />
        ) : (
          <Download aria-hidden="true" />
        )}
        <span class="truncate">{kind === 'pdf' ? t('downloadPdf') : t('downloadImages')}</span>
      </Button>
    </>
  )

  return (
    <StepShell
      complete={!!done}
      step="export"
      docId={docId}
      docName={doc?.name ?? ''}
      instruction={instruction}
      meta={meta}
      reachable={reachable}
      actions={actions}
    >
      <div class="flex flex-1 flex-col gap-6 px-4 py-5">
        {state.status === 'loading' || !doc || !pages.length ? (
          <>
            <Skeleton className="h-40 rounded-2xl" />
            <Skeleton className="h-12 rounded-xl" />
            <Skeleton className="h-28 rounded-xl" />
          </>
        ) : done ? (
          <Success
            text={doneText(done)}
            onExportAgain={() => setDone(null)}
            onScanAnother={async () => {
              try {
                const d = await createDoc()
                navigate(paths.scan(d.id))
              } catch (e) {
                console.warn(e)
                toast(tc('errorGeneric'), 'error')
              }
            }}
          />
        ) : (
          <>
            <section class="flex gap-4 rounded-2xl border border-border bg-card p-4 text-card-foreground">
              <Preview page={pages[0]} kind={kind} pageSize={settings.pageSize} count={pages.length} label={t('preview')} />
              <div class="flex min-w-0 flex-1 flex-col gap-1.5">
                <label for="export-name" class="text-[15px] font-medium">
                  {t('fileName')}
                </label>
                <Input
                  id="export-name"
                  value={name}
                  maxLength={120}
                  autoComplete="off"
                  enterKeyHint="done"
                  aria-describedby="export-name-hint"
                  className="h-11 text-[16px]"
                  onInput={(e: { currentTarget: HTMLInputElement }) => setName(e.currentTarget.value)}
                  onBlur={rename}
                  onKeyDown={(e: KeyboardEvent) => e.key === 'Enter' && (e.currentTarget as HTMLInputElement).blur()}
                />
                <p id="export-name-hint" class="text-[13px] text-muted-foreground">
                  {t('fileNameHint')}
                </p>
                <div class="mt-auto pt-2" aria-live="polite">
                  <p class="tabular truncate text-[14px] font-medium" dir="auto">
                    {kind === 'pdf' ? pdfFile : t('imagesLine', { count: pages.length })}
                  </p>
                  {kind === 'pdf' && pdfError ? (
                    <p class="mt-1 flex items-start gap-1.5 text-[14px] text-destructive">
                      <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
                      <span>{t('buildFailed')}</span>
                    </p>
                  ) : sizeText ? (
                    <p class="tabular text-[15px] text-muted-foreground">{t('estimated', { size: sizeText })}</p>
                  ) : (
                    <div class="flex h-[22px] items-center text-[15px] text-muted-foreground">
                      <Skeleton className="h-4 w-20 rounded" />
                      <span class="sr-only">{t('building')}</span>
                    </div>
                  )}
                  {kind === 'pdf' && pdfError && (
                    <Button variant="outline" size="touch" className="mt-2" onClick={() => setAttempt((a) => a + 1)}>
                      <RotateCcw aria-hidden="true" />
                      {t('retry')}
                    </Button>
                  )}
                </div>
              </div>
            </section>

            <Tabs value={kind} onValueChange={(v: ExportKind) => chooseKind(v)} className="gap-4">
              <div class="flex flex-col gap-2">
                <p id="export-kind" class="text-[15px] font-medium text-muted-foreground">
                  {t('whatToExport')}
                </p>
                <TabsList aria-labelledby="export-kind" className="w-full group-data-horizontal/tabs:h-12 rounded-xl p-1">
                  <TabsTrigger value="pdf" className="h-full rounded-lg text-[15px]">
                    <FileText aria-hidden="true" />
                    {t('kindPdf')}
                  </TabsTrigger>
                  <TabsTrigger value="images" className="h-full rounded-lg text-[15px]">
                    <Images aria-hidden="true" />
                    {t('kindImages')}
                  </TabsTrigger>
                </TabsList>
              </div>
              <TabsContent value="pdf" className="flex flex-col gap-5">
                <Choice
                  id="export-size"
                  label={t('pageSize')}
                  value={settings.pageSize}
                  options={SIZES.map((o) => ({ id: o.id, label: t(o.key) }))}
                  onChange={(pageSize) => update({ ...settings, pageSize })}
                  hint={settings.pageSize === 'fit' ? t('sizeFitHint') : undefined}
                />
                <Choice
                  id="export-quality"
                  label={t('quality')}
                  value={settings.quality}
                  options={QUALITIES.map((o) => ({ id: o.id, label: t(o.key) }))}
                  onChange={(quality) => update({ ...settings, quality })}
                />
              </TabsContent>
              <TabsContent value="images">
                <p class="text-[15px] text-muted-foreground">{t('imagesHint')}</p>
              </TabsContent>
            </Tabs>

            <p class="mt-auto text-center text-[14px] text-muted-foreground">{t('onDevice')}</p>
          </>
        )}
      </div>
    </StepShell>
  )
}

function Choice<T extends string>(props: {
  id: string
  label: string
  value: T
  options: { id: T; label: string }[]
  onChange: (v: T) => void
  hint?: string
}) {
  return (
    <div class="flex flex-col gap-2">
      <p id={props.id} class="text-[15px] font-medium text-muted-foreground">
        {props.label}
      </p>
      <ToggleGroup
        variant="outline"
        spacing={0}
        value={[props.value]}
        onValueChange={(v: string[]) => v[0] && props.onChange(v[0] as T)}
        aria-labelledby={props.id}
        className="w-full"
      >
        {props.options.map((o) => (
          <ToggleGroupItem
            key={o.id}
            value={o.id}
            className={cn(
              'h-11 min-w-0 flex-1 bg-card text-[15px]',
              'aria-pressed:border-primary aria-pressed:bg-primary aria-pressed:font-semibold aria-pressed:text-primary-foreground',
              'aria-pressed:hover:bg-primary/90 aria-pressed:hover:text-primary-foreground',
            )}
          >
            {o.label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {props.hint && <p class="text-[13px] text-muted-foreground">{props.hint}</p>}
    </div>
  )
}

/** The first page as it will come out: on A4/Letter paper, or the scan's own shape for Fit and JPEGs. */
function Preview(props: { page: Page; kind: ExportKind; pageSize: PdfPageSize; count: number; label: string }) {
  const url = useBlobUrl(props.page.thumb)
  const { width: w, height: h } = props.page
  const landscape = w > h
  const paper = props.kind === 'pdf' && props.pageSize !== 'fit'
  const [pw, ph] = props.pageSize === 'letter' ? [8.5, 11] : [210, 297]
  const ratio = paper ? (landscape ? ph / pw : pw / ph) : w / h
  const stacked = props.count > 1
  return (
    <div class="relative flex h-36 w-28 shrink-0 items-center justify-center">
      <div
        class={cn(
          'relative max-h-full max-w-full transition-[aspect-ratio] duration-200 motion-reduce:transition-none',
          landscape ? 'w-full' : 'h-full',
        )}
        style={{ aspectRatio: String(ratio) }}
      >
        {stacked && (
          <span
            aria-hidden="true"
            class="absolute inset-0 translate-x-1.5 -translate-y-1.5 rounded-[3px] border border-border bg-muted rtl:-translate-x-1.5"
          />
        )}
        <div class="relative size-full overflow-hidden rounded-[3px] bg-white shadow-[0_2px_8px_rgb(0_0_0/0.16)] ring-1 ring-black/10">
          {url ? (
            <img src={url} alt={props.label} class={cn('size-full', paper ? 'object-contain' : 'object-cover')} />
          ) : (
            <Skeleton className="size-full rounded-none" />
          )}
        </div>
      </div>
    </div>
  )
}

function Success(props: { text: string; onScanAnother: () => void; onExportAgain: () => void }) {
  const t = useT('export')
  return (
    <section
      class="flex flex-1 flex-col items-center justify-center gap-6 py-6 text-center animate-in fade-in zoom-in-95 duration-200 ease-out"
      aria-live="polite"
    >
      <span class="grid size-20 place-items-center rounded-full bg-primary text-primary-foreground shadow-[0_0_0_8px_var(--accent)]">
        <Check className="size-10" strokeWidth={2.5} aria-hidden="true" />
      </span>
      <div class="max-w-sm">
        <h3 class="text-[22px] leading-snug font-semibold text-balance break-words">{props.text}</h3>
        <p class="mt-2 text-[15px] text-muted-foreground">{t('savedWhere')}</p>
      </div>
      <div class="flex w-full max-w-sm flex-col gap-3">
        <Button size="cta" className="w-full" onClick={() => navigate(paths.library())}>
          <LibraryBig aria-hidden="true" />
          {t('backToLibrary')}
        </Button>
        <Button size="cta" variant="outline" className="w-full" onClick={props.onScanAnother}>
          <ScanLine aria-hidden="true" />
          {t('scanAnother')}
        </Button>
        <Button variant="ghost" size="touch" className="w-full text-[15px] text-muted-foreground" onClick={props.onExportAgain}>
          {t('exportAgain')}
        </Button>
      </div>
    </section>
  )
}
