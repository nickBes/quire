// Promise-based confirm dialog on shadcn's AlertDialog: `if (await confirm({...})) ...`.
// <ConfirmHost/> is mounted once in App.
import { useEffect, useRef, useState } from 'preact/hooks'
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { useT } from '@/i18n'

export type ConfirmOptions = {
  title: string
  body?: string
  /** @deprecated use body */
  message?: string
  confirmLabel: string
  /** Destructive styling for the confirm button (delete, discard). */
  danger?: boolean
}

type Req = ConfirmOptions & { resolve: (ok: boolean) => void }
let setReq: ((r: Req) => void) | null = null

export function confirm(opts: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => {
    if (!setReq) return resolve(window.confirm(opts.title))
    setReq({ ...opts, resolve })
  })
}

export function ConfirmHost() {
  const t = useT('common')
  // Keep the last request rendered while the dialog animates out.
  const [req, setCurrent] = useState<Req | null>(null)
  const [open, setOpen] = useState(false)
  const pending = useRef<Req | null>(null)
  useEffect(() => {
    setReq = (r) => {
      pending.current?.resolve(false)
      pending.current = r
      setCurrent(r)
      setOpen(true)
    }
    return () => void (setReq = null)
  }, [])
  const close = (ok: boolean) => {
    pending.current?.resolve(ok)
    pending.current = null
    setOpen(false)
  }
  const body = req?.body ?? req?.message
  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && close(false)}>
      <AlertDialogContent className="max-w-[calc(100%-2rem)] gap-5 p-5 sm:max-w-sm">
        <AlertDialogHeader className="place-items-start text-start">
          <AlertDialogTitle className="text-lg leading-snug font-semibold">{req?.title}</AlertDialogTitle>
          {body && <AlertDialogDescription className="text-[15px] text-pretty">{body}</AlertDialogDescription>}
        </AlertDialogHeader>
        <AlertDialogFooter className="-mx-5 -mb-5 flex-row justify-end gap-3 p-4">
          <AlertDialogCancel variant="outline" size="touch">
            {t('cancel')}
          </AlertDialogCancel>
          <Button
            size="touch"
            variant={req?.danger ? 'destructive' : 'default'}
            className={req?.danger ? 'bg-destructive text-primary-foreground hover:bg-destructive/90 dark:bg-destructive dark:hover:bg-destructive/90' : undefined}
            onClick={() => close(true)}
          >
            {req?.confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
