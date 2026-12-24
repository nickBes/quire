// OWNER: library screen agent. The home screen, outside the step flow: the saved documents, and the way into a new scan.
import { useEffect, useState } from 'preact/hooks'
import { ArrowDown, Camera, Download, EllipsisVertical, FileText, Images, Languages, PencilLine, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { useCapture } from '@/components/capture'
import { confirm } from '@/components/confirm'
import { quickDownloadPdf } from '@/components/exporting'
import { errorMessage, useBlobUrl } from '@/components/hooks'
import { navigate, paths, STEPS, type Step } from '@/components/nav'
import { ActionBar, SignBand, useStepName } from '@/components/shell/StepShell'
import { toast } from '@/components/toast'
import { formatNumber, LANGS, setLang, useLang, useT, type Lang } from '@/i18n'
import { cn } from '@/lib/utils'
import { createDoc, deleteDoc, getPage, listDocs, requestPersistence, saveDoc } from '@/lib/store'
import type { ScanDoc } from '@/types'

let persistenceAsked = false

/* "Start a scan" creates an empty document. Back on the Library, any document still without pages was
   abandoned (there's nothing in it to lose), so it's removed instead of showing as a "Not scanned yet" row. */

type Item = { doc: ScanDoc; thumb?: Blob }

const menuItem = 'min-h-11 gap-3 px-3 text-base [&_svg:not([class*=size-])]:size-5'

export function LibraryScreen() {
  const t = useT('library')
  const tc = useT('common')
  const [items, setItems] = useState<Item[] | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [renaming, setRenaming] = useState<ScanDoc | null>(null)
  const [starting, setStarting] = useState(false)

  const load = async () => {
    try {
      const all = await listDocs()
      const abandoned = all.filter((d) => d.pageIds.length === 0)
      await Promise.all(abandoned.map((d) => deleteDoc(d.id).catch(() => undefined)))
      const docs = all.filter((d) => !abandoned.includes(d))
      const withThumbs = await Promise.all(
        docs.map(async (doc) => ({
          doc,
          thumb: doc.pageIds[0] ? (await getPage(doc.pageIds[0]).catch(() => undefined))?.thumb : undefined,
        })),
      )
      setItems(withThumbs)
    } catch (e) {
      console.error(e)
      setItems([])
      toast(t('loadFailed'), 'error')
    }
  }

  useEffect(() => {
    document.title = 'Quire'
    void load()
    if (!persistenceAsked) {
      persistenceAsked = true
      requestPersistence().catch(() => false)
    }
  }, [])

  // Import: pick photos first; the document is only created once a photo was actually added.
  const capture = useCapture({ onDone: ({ doc }) => navigate(paths.scan(doc.id)) })

  const start = async () => {
    setStarting(true)
    try {
      const doc = await createDoc()
      navigate(paths.scan(doc.id))
    } catch (e) {
      console.error(e)
      toast(t('startFailed'), 'error')
      setStarting(false)
    }
  }

  const remove = async (doc: ScanDoc) => {
    const n = doc.pageIds.length
    const ok = await confirm({
      title: t('deleteTitle', { name: doc.name }),
      body: n ? t('deleteBody', { count: n }) : t('deleteBodyEmpty'),
      confirmLabel: tc('delete'),
      danger: true,
    })
    if (!ok) return
    try {
      await deleteDoc(doc.id)
      setItems((list) => list?.filter((i) => i.doc.id !== doc.id) ?? null)
      toast(t('deleted'))
    } catch (e) {
      console.error(e)
      toast(`${t('deleteFailed')} (${errorMessage(e)})`, 'error')
    }
  }

  const downloadPdf = async (doc: ScanDoc) => {
    setBusyId(doc.id)
    try {
      await quickDownloadPdf(doc)
    } catch (e) {
      console.error(e)
      toast(`${t('pdfFailed')} (${errorMessage(e)})`, 'error')
    } finally {
      setBusyId(null)
    }
  }

  const rename = async (doc: ScanDoc, name: string) => {
    const next = { ...doc, name }
    try {
      await saveDoc(next)
      setItems((list) => {
        if (!list) return list
        const rest = list.filter((i) => i.doc.id !== doc.id)
        const it = list.find((i) => i.doc.id === doc.id)
        return it ? [{ ...it, doc: next }, ...rest] : list
      })
    } catch (e) {
      console.error(e)
      toast(`${t('renameFailed')} (${errorMessage(e)})`, 'error')
    }
  }

  return (
    <div class="flex min-h-dvh flex-col">
      <SignBand title={tc('appName')} trailing={<LanguageMenu />}>
        <p class="mx-auto max-w-3xl px-4 pb-3 text-center text-[15px] text-sign-muted">{t('tagline')}</p>
      </SignBand>

      <main class="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 py-5">
        {capture.ui}
        {items === null ? (
          <div role="status" aria-label={tc('loading')}>
            <Skeleton className="mb-3 h-5 w-32" />
            <ul class="flex flex-col gap-2">
              {[0, 1, 2].map((i) => (
                <li key={i} class="flex items-center gap-3 rounded-2xl border bg-card p-3">
                  <Skeleton className="h-[72px] w-[54px] shrink-0 rounded-lg" />
                  <div class="flex flex-1 flex-col gap-2">
                    <Skeleton className="h-4 w-3/5" />
                    <Skeleton className="h-3.5 w-2/5" />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        ) : items.length === 0 ? (
          <EmptyState />
        ) : (
          <section aria-labelledby="library-heading">
            <h2 id="library-heading" class="mb-3 flex items-baseline justify-between text-[15px] font-semibold text-muted-foreground">
              {t('yourScans')}
              <span class="tabular font-normal">{formatNumber(items.length)}</span>
            </h2>
            <ul class="flex flex-col gap-2">
              {items.map((it) => (
                <DocRow
                  key={it.doc.id}
                  item={it}
                  busy={busyId === it.doc.id}
                  onDownload={() => downloadPdf(it.doc)}
                  onRename={() => setRenaming(it.doc)}
                  onDelete={() => remove(it.doc)}
                />
              ))}
            </ul>
          </section>
        )}
      </main>

      <ActionBar>
        <Button
          size="cta"
          variant="secondary"
          className="shrink-0 px-4"
          onClick={capture.openGallery}
          disabled={capture.busy || starting}
          aria-label={t('importPhotos')}
        >
          <Images aria-hidden="true" />
          {t('import')}
        </Button>
        <Button size="cta" className="min-w-0 flex-1" onClick={start} disabled={capture.busy || starting}>
          <Camera aria-hidden="true" />
          <span class="truncate">{t('startScan')}</span>
        </Button>
      </ActionBar>

      <RenameDialog doc={renaming} onClose={() => setRenaming(null)} onSave={rename} />
    </div>
  )
}

function LanguageMenu() {
  const tc = useT('common')
  const lang = useLang()
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            size="icon-touch"
            className="text-sign-foreground hover:bg-white/10 hover:text-sign-foreground aria-expanded:bg-white/10 aria-expanded:text-sign-foreground"
          />
        }
        aria-label={tc('language')}
      >
        <Languages aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        <DropdownMenuRadioGroup value={lang} onValueChange={(v: Lang) => setLang(v)}>
          <DropdownMenuLabel className="px-3 py-2 text-sm">{tc('language')}</DropdownMenuLabel>
          {LANGS.map((l) => (
            <DropdownMenuRadioItem key={l.id} value={l.id} lang={l.id} className={cn(menuItem, 'pe-10')}>
              {l.label}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Relative time ("3 minutes ago", "yesterday"); a plain date after a week. */
function useRelativeDate() {
  const lang = useLang()
  const locale = lang === 'he' ? 'he-IL' : 'en'
  return (ts: number) => {
    const s = (ts - Date.now()) / 1000
    const rtf = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
    const a = Math.abs(s)
    if (a < 60) return rtf.format(0, 'second')
    if (a < 3600) return rtf.format(Math.round(s / 60), 'minute')
    if (a < 86400) return rtf.format(Math.round(s / 3600), 'hour')
    if (a < 7 * 86400) return rtf.format(Math.round(s / 86400), 'day')
    return new Intl.DateTimeFormat(locale, { dateStyle: 'medium' }).format(ts)
  }
}

function DocRow(props: { item: Item; busy: boolean; onDownload: () => void; onRename: () => void; onDelete: () => void }) {
  const t = useT('library')
  const rel = useRelativeDate()
  const url = useBlobUrl(props.item.thumb)
  const { doc } = props.item
  const n = doc.pageIds.length
  const href = n ? paths.filter(doc.id) : paths.scan(doc.id)
  return (
    <li class="flex items-center gap-1 rounded-2xl border bg-card text-card-foreground transition-colors has-[a:hover]:bg-muted/60">
      <a
        href={href}
        onClick={(e) => (e.preventDefault(), navigate(href))}
        class="flex min-w-0 flex-1 items-center gap-3 rounded-2xl py-3 ps-3 outline-offset-[-3px]"
      >
        <span class="grid h-[72px] w-[54px] shrink-0 place-items-center overflow-hidden rounded-lg border bg-muted text-muted-foreground">
          {url ? <img src={url} alt="" class="size-full object-cover" /> : <FileText className="size-6" aria-hidden="true" />}
        </span>
        <span class="flex min-w-0 flex-col gap-0.5">
          <span dir="auto" class="truncate text-[17px] leading-snug font-semibold rtl:text-right">
            {doc.name}
          </span>
          <span class="flex items-center gap-1.5 text-[14px] text-muted-foreground">
            <span
              aria-hidden="true"
              class={cn('size-2.5 shrink-0 rounded-full', n ? 'bg-primary' : 'border-2 border-muted-foreground/60')}
            />
            <span class="truncate">{props.busy ? t('creatingPdf') : n ? t('statusReady', { count: n }) : t('statusEmpty')}</span>
          </span>
          <span class="text-[13px] text-muted-foreground">
            <time dateTime={new Date(doc.updatedAt).toISOString()}>{rel(doc.updatedAt)}</time>
          </span>
        </span>
      </a>
      <div class="pe-1.5">
        {props.busy ? (
          <span class="grid size-11 place-items-center" role="status" aria-label={t('creatingPdf')}>
            <span class="size-5 animate-spin rounded-full border-2 border-primary border-t-transparent" aria-hidden="true" />
          </span>
        ) : (
          <RowMenu doc={doc} onDownload={props.onDownload} onRename={props.onRename} onDelete={props.onDelete} />
        )}
      </div>
    </li>
  )
}

function RowMenu(props: { doc: ScanDoc; onDownload: () => void; onRename: () => void; onDelete: () => void }) {
  const t = useT('library')
  const tc = useT('common')
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="icon-touch" className="text-muted-foreground" />}
        aria-label={t('moreFor', { name: props.doc.name })}
      >
        <EllipsisVertical aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-52">
        <DropdownMenuItem className={menuItem} disabled={!props.doc.pageIds.length} onClick={props.onDownload}>
          <Download aria-hidden="true" />
          {t('downloadPdf')}
        </DropdownMenuItem>
        <DropdownMenuItem className={menuItem} onClick={props.onRename}>
          <PencilLine aria-hidden="true" />
          {t('rename')}
        </DropdownMenuItem>
        <DropdownMenuSeparator className="my-1" />
        <DropdownMenuItem className={menuItem} variant="destructive" onClick={props.onDelete}>
          <Trash2 aria-hidden="true" />
          {tc('delete')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function RenameDialog(props: { doc: ScanDoc | null; onClose: () => void; onSave: (doc: ScanDoc, name: string) => Promise<void> }) {
  const t = useT('library')
  const tc = useT('common')
  // Edits of the open document; null = untouched, so the field starts with the current name on its first render.
  const [edited, setEdited] = useState<string | null>(null)
  const [last, setLast] = useState<ScanDoc | null>(null)
  const shown = props.doc ?? last
  useEffect(() => {
    if (!props.doc) return
    setLast(props.doc)
    setEdited(null)
  }, [props.doc])
  const name = edited ?? shown?.name ?? ''
  const trimmed = name.trim()
  const submit = async (e: Event) => {
    e.preventDefault()
    if (!shown || !trimmed) return
    if (trimmed !== shown.name) await props.onSave(shown, trimmed)
    props.onClose()
  }
  return (
    <Dialog open={!!props.doc} onOpenChange={(o) => !o && props.onClose()}>
      <DialogContent className="gap-5 p-5" showCloseButton={false}>
        <form onSubmit={submit} class="grid gap-5">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold">{t('renameTitle')}</DialogTitle>
          </DialogHeader>
          <label class="grid gap-1.5">
            <span class="text-[15px] font-medium">{t('nameLabel')}</span>
            <Input
              value={name}
              onValueChange={(v) => setEdited(String(v))}
              maxLength={120}
              autoFocus
              onFocus={(e) => (e.currentTarget as HTMLInputElement).select()}
              enterKeyHint="done"
            />
          </label>
          <DialogFooter className="-mx-5 -mb-5 flex-row justify-end gap-3 p-4">
            <DialogClose render={<Button type="button" variant="outline" size="touch" />}>{tc('cancel')}</DialogClose>
            <Button type="submit" size="touch" disabled={!trimmed}>
              {t('save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

/** First run: the four stops of the line, the demo clip, and a pointer to the Start a scan button. */
function EmptyState() {
  const t = useT('library')
  const name = useStepName()
  const how: Record<Step, string> = { scan: t('howScan'), adjust: t('howAdjust'), filter: t('howFilter'), export: t('howExport') }
  return (
    <section aria-labelledby="empty-heading" class="flex flex-1 flex-col">
      <h2 id="empty-heading" class="text-[22px] leading-tight font-semibold text-balance">
        {t('emptyTitle')}
      </h2>
      <p class="mt-1 text-[16px] text-muted-foreground">{t('emptyIntro')}</p>

      <div class="mt-4 flex items-stretch gap-4 rounded-2xl bg-sign p-4 text-sign-foreground">
        <ol class="relative flex min-w-0 flex-1 flex-col justify-between gap-4 py-1">
          <span aria-hidden="true" class="absolute top-3 bottom-3 start-[7px] w-1 rounded-full bg-sign-line" />
          {STEPS.map((s, i) => (
            <li key={s} class="relative flex gap-3">
              <span
                aria-hidden="true"
                class={cn(
                  'relative z-10 mt-1 shrink-0 rounded-full',
                  i === 0 ? 'size-[18px] border-[4px] border-signal bg-sign shadow-[0_0_0_4px_rgb(255_210_63/0.22)]' : 'ms-[1px] size-4 border-[3px] border-sign-line bg-sign',
                )}
              />
              <span class="min-w-0">
                <span class={cn('block text-[16px] leading-tight font-bold', i === 0 && 'text-signal')}>{name(s)}</span>
                <span class="block text-[14px] leading-snug text-sign-muted">{how[s]}</span>
              </span>
            </li>
          ))}
        </ol>
        <DemoVideo class="w-[34%] max-w-40 shrink-0 self-center" />
      </div>

      <p class="mt-auto flex items-center justify-center gap-2 pt-6 text-[16px] font-medium text-primary">
        {t('emptyPointer')}
        <ArrowDown className="size-5 shrink-0" aria-hidden="true" />
      </p>
    </section>
  )
}

/** Looping demo clip for the empty state. Loaded as a blob so it plays from the precache offline
 *  (a plain <video src> makes range requests, which the service worker precache can't answer). */
function DemoVideo(props: { class?: string }) {
  const t = useT('library')
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let url: string | null = null
    let alive = true
    fetch(`${import.meta.env.BASE_URL}demo/demo.mp4`)
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
      .then((b) => {
        if (!alive) return
        url = URL.createObjectURL(b)
        setSrc(url)
      })
      .catch(() => {})
    return () => {
      alive = false
      if (url) URL.revokeObjectURL(url)
    }
  }, [])
  return (
    <video
      class={cn('aspect-[360/780] rounded-xl bg-sign-line/40 object-cover ring-1 ring-white/15', props.class)}
      src={src ?? undefined}
      poster={`${import.meta.env.BASE_URL}demo/demo-poster.jpg`}
      autoplay
      muted
      loop
      playsInline
      aria-label={t('demoLabel')}
    />
  )
}
