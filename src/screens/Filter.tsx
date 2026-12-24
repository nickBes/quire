// OWNER: filter screen agent. Step 3, Filter: make the pages look right and put them in the right order.
// Work area: document name (rename inline), "Apply to all pages", the page grid (drag to reorder).
// Tapping a page opens PageSheet (look, rotate, adjust corners, move, download, delete).
import { useEffect, useRef, useState } from 'preact/hooks'
import { Check, Pencil, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
import { confirm } from '@/components/confirm'
import { imageFileName } from '@/components/exporting'
import { FilterPicker, useFilterName, useUnfilteredThumb } from '@/components/FilterPicker'
import { navigate, paths } from '@/components/nav'
import { PageGrid, PageGridSkeleton } from '@/components/PageGrid'
import { PageSheet } from '@/components/PageSheet'
import { MissingDoc } from '@/components/shell/MissingDoc'
import { NextButton, StepShell } from '@/components/shell/StepShell'
import { useDocState } from '@/components/shell/useDocState'
import { toast } from '@/components/toast'
import { useT } from '@/i18n'
import { renderPage } from '@/lib/imaging'
import { download } from '@/lib/share'
import { deletePage, saveDoc, savePage } from '@/lib/store'
import type { FilterMode, Page, Rotation, ScanDoc } from '@/types'

export function FilterScreen({ docId }: { docId: string }) {
  const t = useT('filter')
  const tc = useT('common')
  const name = useFilterName()
  const { state, setState, reachable, pageCount, size } = useDocState(docId)
  const [openId, setOpenId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [applying, setApplying] = useState<{ filter: FilterMode; done: number; total: number } | null>(null)

  const doc = state.status === 'ready' ? state.doc : null
  const pages = state.status === 'ready' ? state.pages : null

  /** Update doc and/or pages in place (functional, so async work never writes stale state). */
  const patch = (fn: (doc: ScanDoc, pages: Page[]) => { doc?: ScanDoc; pages?: Page[] }) =>
    setState((s) => {
      if (s.status !== 'ready') return s
      const r = fn(s.doc, s.pages)
      return { status: 'ready', doc: r.doc ?? s.doc, pages: r.pages ?? s.pages }
    })

  // Drop ids whose pages went missing, so order ops stay consistent; no pages at all → back to Scan.
  useEffect(() => {
    if (!doc || !pages) return
    if (pages.length === 0) return navigate(paths.scan(docId), { replace: true })
    if (pages.length !== doc.pageIds.length) {
      const clean = { ...doc, pageIds: pages.map((p) => p.id) }
      patch(() => ({ doc: clean }))
      saveDoc(clean).catch(() => {})
    }
  }, [doc, pages])

  if (state.status === 'missing') return <MissingDoc />

  const persistOrder = async (next: Page[]) => {
    if (!doc) return
    const nextDoc = { ...doc, pageIds: next.map((p) => p.id) }
    patch(() => ({ doc: nextDoc, pages: next }))
    try {
      await saveDoc(nextDoc)
    } catch (e) {
      console.warn(e)
      toast(t('saveFailed'), 'error')
    }
  }

  const reorder = (from: number, to: number) => {
    if (!pages || from === to || to < 0 || to >= pages.length) return
    const next = [...pages]
    const [m] = next.splice(from, 1)
    next.splice(to, 0, m)
    void persistOrder(next)
  }

  const rerender = async (page: Page, filter: FilterMode, rotation: Rotation) => {
    const r = await renderPage(page.original, page.corners, filter, rotation)
    const next = { ...page, filter, rotation, ...r }
    await savePage(next)
    patch((_, ps) => ({ pages: ps.map((p) => (p.id === page.id ? next : p)) }))
  }

  const bumpDoc = () => {
    if (doc) saveDoc(doc).catch(() => {}) // bump updatedAt
  }

  const changePage = async (page: Page, filter: FilterMode, rotation: Rotation) => {
    setBusyId(page.id)
    try {
      await rerender(page, filter, rotation)
      bumpDoc()
    } catch (e) {
      console.warn(e)
      toast(t('updateFailed'), 'error')
    } finally {
      setBusyId(null)
    }
  }

  const applyAll = async (filter: FilterMode) => {
    if (!pages || applying) return
    const todo = pages.filter((p) => p.filter !== filter)
    if (!todo.length) return
    setApplying({ filter, done: 0, total: todo.length })
    let failed = false
    for (let i = 0; i < todo.length; i++) {
      try {
        await rerender(todo[i], filter, todo[i].rotation)
      } catch (e) {
        console.warn(e)
        failed = true
      }
      setApplying({ filter, done: i + 1, total: todo.length })
    }
    setApplying(null)
    bumpDoc()
    if (failed) toast(t('updateFailed'), 'error')
    else toast(t('appliedAll', { filter: name(filter) }), 'success')
  }

  const removePage = async (page: Page, index: number) => {
    if (!pages) return
    // `message` is confirm()'s current field; `body` the planned one. A variable skips the excess-property check.
    const text = t('deleteBody')
    const opts = { title: t('deleteTitle', { n: index + 1 }), message: text, body: text, confirmLabel: tc('delete'), danger: true }
    // Close the drawer first so the dialog never stacks under (or inside) the drawer's focus trap; reopen on cancel.
    setOpenId(null)
    if (!(await confirm(opts))) return setOpenId(page.id)
    await persistOrder(pages.filter((p) => p.id !== page.id))
    try {
      await deletePage(page.id)
    } catch (e) {
      console.warn(e)
    }
  }

  const rename = async (n: string) => {
    if (!doc) return
    const next = { ...doc, name: n }
    patch(() => ({ doc: next }))
    try {
      await saveDoc(next)
    } catch (e) {
      console.warn(e)
      toast(t('renameFailed'), 'error')
    }
  }

  const openIndex = pages?.findIndex((p) => p.id === openId) ?? -1
  const openPage = openIndex >= 0 && pages ? pages[openIndex] : null
  const common = pages && pages.length && pages.every((p) => p.filter === pages[0].filter) ? pages[0].filter : null

  return (
    <StepShell
      step="filter"
      docId={docId}
      docName={doc?.name ?? ''}
      instruction={t('instruction')}
      meta={pages?.length ? `${tc('pages', { count: pageCount })} · ${size}` : undefined}
      reachable={reachable}
      actions={
        <>
          <Button variant="secondary" size="cta" className="shrink-0 px-4" onClick={() => navigate(paths.scan(docId))} disabled={!!applying}>
            <Plus aria-hidden="true" /> {t('addPages')}
          </Button>
          <NextButton to="export" disabled={!pages?.length || !!applying} onClick={() => navigate(paths.export(docId))} />
        </>
      }
    >
      <div class="flex flex-1 flex-col gap-5 px-4 py-5">
        {!doc || !pages ? (
          <>
            <Skeleton className="h-11 w-3/5 rounded-lg" />
            <Skeleton className="h-36 rounded-2xl" />
            <PageGridSkeleton />
          </>
        ) : (
          <>
            <DocName name={doc.name} onRename={rename} />
            <ApplyAll pages={pages} value={common} applying={applying} onApply={applyAll} />
            <PageGrid pages={pages} onOpen={(i) => setOpenId(pages[i].id)} onReorder={reorder} disabled={!!applying} />
          </>
        )}
      </div>

      <PageSheet
        page={openPage}
        index={openIndex}
        total={pages?.length ?? 0}
        busy={!!openPage && busyId === openPage.id}
        onClose={() => setOpenId(null)}
        onChange={(f, r) => openPage && changePage(openPage, f, r)}
        onAdjust={() => openPage && navigate(paths.adjust(docId, openPage.id))}
        onMove={(d) => reorder(openIndex, openIndex + d)}
        onDownload={() => openPage && doc && download(openPage.processed, imageFileName(doc, openIndex))}
        onDelete={() => openPage && removePage(openPage, openIndex)}
      />
    </StepShell>
  )
}

/** The document name, edited in place: tap the name or the pencil, Enter saves, Escape cancels. */
function DocName({ name, onRename }: { name: string; onRename: (n: string) => void }) {
  const t = useT('filter')
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(name)
  const inputRef = useRef<HTMLInputElement>(null)
  const editRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (editing) requestAnimationFrame(() => inputRef.current?.select())
  }, [editing])

  const finish = (save: boolean) => {
    if (!editing) return
    setEditing(false)
    const n = value.trim()
    if (save && n && n !== name) onRename(n)
    else setValue(name)
    requestAnimationFrame(() => editRef.current?.focus())
  }

  if (editing)
    return (
      <form
        class="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          finish(true)
        }}
      >
        <Input
          ref={inputRef}
          value={value}
          maxLength={120}
          enterKeyHint="done"
          aria-label={t('docName')}
          className="h-12 flex-1 bg-card text-lg font-semibold dark:bg-card"
          onChange={(e: Event) => setValue((e.currentTarget as HTMLInputElement).value)}
          onBlur={() => finish(true)}
          onKeyDown={(e: KeyboardEvent) => {
            if (e.key === 'Escape') {
              e.preventDefault()
              setValue(name)
              setEditing(false)
              requestAnimationFrame(() => editRef.current?.focus())
            }
          }}
        />
        <Button type="submit" size="icon-touch" className="size-12" aria-label={t('renameSave')} onPointerDown={(e: PointerEvent) => e.preventDefault()}>
          <Check aria-hidden="true" />
        </Button>
      </form>
    )

  return (
    <button
      ref={editRef}
      type="button"
      onClick={() => {
        setValue(name)
        setEditing(true)
      }}
      aria-label={`${t('rename')}: ${name}`}
      class="group -mx-2 flex min-h-12 items-center gap-2 rounded-lg px-2 text-start hover:bg-muted"
    >
      <span class="min-w-0 truncate text-[22px] leading-tight font-semibold">{name}</span>
      <span class="grid size-9 shrink-0 place-items-center rounded-lg text-muted-foreground group-hover:text-foreground">
        <Pencil className="size-5" aria-hidden="true" />
      </span>
    </button>
  )
}

/** "Apply to all pages": the four looks with previews from the first page; re-renders every page with progress. */
function ApplyAll(props: {
  pages: Page[]
  value: FilterMode | null
  applying: { filter: FilterMode; done: number; total: number } | null
  onApply: (f: FilterMode) => void
}) {
  const t = useT('filter')
  const name = useFilterName()
  const source = useUnfilteredThumb(props.pages[0])
  const a = props.applying
  return (
    <section class="rounded-2xl border bg-card p-3 text-card-foreground" aria-labelledby="apply-all-label">
      <div class="mb-2 flex items-baseline justify-between gap-3 px-1">
        <h3 id="apply-all-label" class="text-[16px] font-semibold">
          {t('applyAll')}
        </h3>
        {!a && props.value === null && <p class="text-end text-[13px] text-muted-foreground">{t('applyAllMixed')}</p>}
      </div>
      <FilterPicker
        size="compact"
        label={t('applyAll')}
        source={source}
        value={a ? a.filter : props.value}
        onChange={props.onApply}
        disabled={!!a}
      />
      {a && (
        <div class="mt-2 px-1" role="status">
          <Progress value={(a.done / a.total) * 100} aria-label={t('applyAll')} />
          <p class="tabular mt-1.5 text-[14px] text-muted-foreground">
            {t('applying', { filter: name(a.filter), n: Math.min(a.done + 1, a.total), total: a.total })}
          </p>
        </div>
      )}
    </section>
  )
}
