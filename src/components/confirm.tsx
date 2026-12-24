// Promise-based confirm dialog: `if (await confirm({...})) ...`. <ConfirmHost/> is mounted once in App.
import { useEffect, useRef, useState } from 'preact/hooks'

type Req = {
  title: string
  message?: string
  confirmLabel?: string
  danger?: boolean
  resolve: (ok: boolean) => void
}
let setReq: ((r: Req | null) => void) | null = null

export function confirm(opts: Omit<Req, 'resolve'>): Promise<boolean> {
  return new Promise((resolve) => {
    if (!setReq) return resolve(window.confirm(opts.title))
    setReq({ ...opts, resolve })
  })
}

export function ConfirmHost() {
  const [req, set] = useState<Req | null>(null)
  const okRef = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    setReq = set
    return () => void (setReq = null)
  }, [])
  useEffect(() => {
    if (!req) return
    const prev = document.activeElement as HTMLElement | null
    okRef.current?.focus()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close(false)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      prev?.focus?.()
    }
  }, [req])
  if (!req) return null
  const close = (ok: boolean) => {
    req.resolve(ok)
    set(null)
  }
  return (
    <div class="modal-backdrop" onClick={(e) => e.target === e.currentTarget && close(false)}>
      <div class="modal" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title" aria-describedby="confirm-msg">
        <h2 id="confirm-title">{req.title}</h2>
        {req.message && <p id="confirm-msg">{req.message}</p>}
        <div class="modal-actions">
          <button class="btn btn-ghost" onClick={() => close(false)}>
            Cancel
          </button>
          <button ref={okRef} class={`btn ${req.danger ? 'btn-danger' : 'btn-primary'}`} onClick={() => close(true)}>
            {req.confirmLabel ?? 'OK'}
          </button>
        </div>
      </div>
    </div>
  )
}
