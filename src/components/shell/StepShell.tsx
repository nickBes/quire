// OWNER: shell (lead). The Campus-signs shell every step screen uses:
//   SignBand   dark enamel band at the top (back to Library, document name, optional menu)
//   StepLine   the line map of the four stops with the yellow "you are here"
//   StepShell  SignBand + StepLine + "You are here: <step>" + instruction + meta, work area, ActionBar
//   ActionBar  sticky bottom bar: one primary "Next" action, at most one secondary on the start side
import type { ComponentChildren } from 'preact'
import { useEffect, useLayoutEffect, useState } from 'preact/hooks'
import { ArrowRight, ChevronLeft } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useT } from '@/i18n'
import { navigate, paths, STEPS, type Step } from '../nav'

const STEP_KEY = { scan: 'stepScan', adjust: 'stepAdjust', filter: 'stepFilter', export: 'stepExport' } as const

export function useStepName() {
  const t = useT('common')
  return (s: Step) => t(STEP_KEY[s])
}

/** The enamel band: a back link to the Library, the title, and an optional trailing slot (menu). */
export function SignBand(props: {
  title: ComponentChildren
  /** Omit on the Library itself. */
  onBack?: () => void
  trailing?: ComponentChildren
  children?: ComponentChildren
  class?: string
}) {
  const t = useT('common')
  return (
    <header
      class={cn(
        'sticky top-0 z-30 bg-sign text-sign-foreground pt-[env(safe-area-inset-top)] shadow-[0_2px_12px_rgb(0_0_0/0.18)]',
        props.class,
      )}
    >
      <div class="mx-auto flex h-14 max-w-3xl items-center gap-1 px-2">
        {props.onBack ? (
          <Button
            variant="ghost"
            size="touch"
            className="gap-1 px-2 text-sign-foreground hover:bg-white/10 hover:text-sign-foreground"
            onClick={props.onBack}
            aria-label={t('backToLibrary')}
          >
            <ChevronLeft className="rtl:rotate-180" aria-hidden="true" />
            <span class="text-[15px] font-medium">{t('library')}</span>
          </Button>
        ) : (
          <span class="w-2" />
        )}
        <h1 class="min-w-0 flex-1 truncate px-1 text-center text-[17px] font-semibold">{props.title}</h1>
        <div class="flex min-w-11 justify-end">{props.trailing}</div>
      </div>
      {props.children}
    </header>
  )
}

// The travelled line animates from the previous step's stop to this one (the shell's one motion moment).
let lastIndex = -1

/** The line map. `reachable(step)` says which stops can be tapped (e.g. nothing past Scan without pages). */
export function StepLine(props: { current: Step; docId: string; reachable: (s: Step) => boolean; complete?: boolean }) {
  const t = useT('common')
  const name = useStepName()
  const idx = STEPS.indexOf(props.current)
  const [shown, setShown] = useState(lastIndex >= 0 ? lastIndex : idx)
  useLayoutEffect(() => {
    const id = requestAnimationFrame(() => setShown(idx))
    lastIndex = idx
    return () => cancelAnimationFrame(id)
  }, [idx])
  // Stops sit at the centre of four equal columns: the line runs from 12.5% to 87.5%.
  const travelled = (shown / (STEPS.length - 1)) * 75

  return (
    <nav aria-label={t('stepsLabel')} class="mx-auto max-w-3xl px-2">
      <ol class="relative grid grid-cols-4">
        <span aria-hidden="true" class="absolute top-[21px] h-1.5 rounded-full bg-sign-line" style={{ insetInlineStart: '12.5%', insetInlineEnd: '12.5%' }} />
        <span
          aria-hidden="true"
          class="absolute top-[21px] h-1.5 rounded-full bg-signal transition-[width] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)]"
          style={{ insetInlineStart: '12.5%', width: `${travelled}%` }}
        />
        {STEPS.map((s, i) => {
          const state = i < idx || (props.complete && i === idx) ? 'done' : i === idx ? 'current' : 'todo'
          const can = state !== 'current' && props.reachable(s)
          // The stop the bar's "Next" button leads to reads brighter, so band and button point at the same place.
          const isNext = !props.complete && i === idx + 1
          const label =
            state === 'current' ? t('stepCurrent', { step: name(s) }) : state === 'done' ? t('stepDone', { step: name(s) }) : can ? t('goToStep', { step: name(s) }) : t('stepLocked', { step: name(s) })
          return (
            <li key={s} class="relative flex justify-center">
              <button
                type="button"
                aria-current={i === idx ? 'step' : undefined}
                aria-label={label}
                aria-disabled={!can && state !== 'current' ? true : undefined}
                onClick={() => can && navigate(paths.step(s, props.docId))}
                class={cn(
                  'group flex min-h-[72px] w-full flex-col items-center gap-1 rounded-lg pt-2 pb-1 outline-offset-0',
                  can ? 'cursor-pointer' : 'cursor-default',
                )}
              >
                {/* Fixed 32px row so every disc centres on the line (line top 21px + 3px = 24px = pt-2 + 16px). */}
                <span aria-hidden="true" class="grid h-8 place-items-center">
                  <span
                    class={cn(
                      'relative z-10 block rounded-full transition-[transform,background-color,border-color,box-shadow] duration-200',
                      state === 'current' && 'size-8 border-[6px] border-signal bg-sign shadow-[0_0_0_6px_rgb(255_210_63/0.22)]',
                      state === 'done' && 'size-5 bg-signal group-hover:scale-125',
                      state === 'todo' && 'size-5 border-[3px] bg-sign',
                      state === 'todo' && (isNext ? 'border-sign-muted' : 'border-sign-line'),
                      state === 'todo' && can && 'group-hover:border-sign-foreground',
                    )}
                  />
                </span>
                <span
                  class={cn(
                    'text-base leading-tight',
                    state === 'current'
                      ? 'font-bold text-signal'
                      : state === 'done'
                        ? 'font-medium text-sign-foreground'
                        : isNext
                          ? 'font-semibold text-sign-foreground'
                          : 'text-sign-muted',
                    can && 'group-hover:underline underline-offset-4',
                  )}
                >
                  {name(s)}
                </span>
              </button>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

/** Sticky bottom bar. One primary action (the next step), at most one secondary on the start side. */
export function ActionBar(props: { children: ComponentChildren; class?: string }) {
  return (
    <div
      class={cn(
        'sticky bottom-0 z-20 border-t border-border bg-background/95 backdrop-blur-sm',
        'px-4 pt-3 pb-[max(env(safe-area-inset-bottom),16px)]',
        props.class,
      )}
    >
      <div class="mx-auto flex max-w-3xl items-center gap-3">{props.children}</div>
    </div>
  )
}

/** The "Next: <step> →" primary button; label can be overridden (e.g. "Next page"). */
export function NextButton(props: {
  to?: Step
  label?: string
  onClick: () => void
  disabled?: boolean
  busy?: boolean
  class?: string
}) {
  const t = useT('common')
  const name = useStepName()
  return (
    <Button size="cta" className={cn('min-w-0 flex-1', props.class)} onClick={props.onClick} disabled={props.disabled || props.busy}>
      {props.busy && <span class="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" aria-hidden="true" />}
      <span class="truncate">{props.label ?? (props.to ? t('next', { step: name(props.to) }) : '')}</span>
      {!props.busy && <ArrowRight className="rtl:rotate-180" aria-hidden="true" />}
    </Button>
  )
}

export function StepShell(props: {
  step: Step
  docId: string
  docName: string
  /** One line: what to do on this step. */
  instruction: ComponentChildren
  /** e.g. "Page 1 of 3 · 0.4 MB"; end-aligned under the instruction. */
  meta?: ComponentChildren
  reachable: (s: Step) => boolean
  trailing?: ComponentChildren
  actions: ComponentChildren
  children: ComponentChildren
  /** Work area classes (e.g. a dark backdrop for the photo on Adjust). */
  mainClass?: string
  /** The flow is finished (e.g. after the export downloaded): the current stop is drawn as done. */
  complete?: boolean
}) {
  const t = useT('common')
  const name = useStepName()
  const n = STEPS.indexOf(props.step) + 1
  useEffect(() => {
    document.title = `${name(props.step)} · ${props.docName} · Quire`
  }, [props.step, props.docName])
  return (
    <div class="flex min-h-dvh flex-col">
      <SignBand title={props.docName} onBack={() => navigate(paths.library())} trailing={props.trailing}>
        <StepLine current={props.step} docId={props.docId} reachable={props.reachable} complete={props.complete} />
      </SignBand>
      {/* Scrolls away with the content; the pinned line map above keeps the current stop visible. */}
      <div class="bg-sign text-sign-foreground shadow-[0_2px_12px_rgb(0_0_0/0.18)]">
        <div class="mx-auto max-w-3xl px-4 pt-1 pb-4">
          <p class="sr-only">{t('stepOf', { n, total: STEPS.length })}</p>
          <h2 class="text-[26px] leading-tight font-bold text-balance">{t('youAreHere', { step: name(props.step) })}</h2>
          <div class="mt-1 flex items-baseline justify-between gap-3 text-[15px] text-sign-muted">
            <p class="min-w-0">{props.instruction}</p>
            {props.meta && <p class="tabular shrink-0 text-end text-[14px]">{props.meta}</p>}
          </div>
        </div>
      </div>
      <main class={cn('mx-auto flex w-full max-w-3xl min-h-0 flex-1 flex-col', props.mainClass)}>{props.children}</main>
      <ActionBar>{props.actions}</ActionBar>
    </div>
  )
}
