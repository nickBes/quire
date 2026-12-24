import { useEffect, useState } from 'preact/hooks'

type Toast = { id: number; text: string; kind: 'info' | 'error' }
let toasts: Toast[] = []
let seq = 0
const subs = new Set<(t: Toast[]) => void>()
const emit = () => subs.forEach((s) => s(toasts))

export function toast(text: string, kind: Toast['kind'] = 'info') {
  const t = { id: ++seq, text, kind }
  toasts = [...toasts, t]
  emit()
  setTimeout(() => {
    toasts = toasts.filter((x) => x.id !== t.id)
    emit()
  }, kind === 'error' ? 5000 : 2800)
}

export function Toasts() {
  const [list, setList] = useState(toasts)
  useEffect(() => {
    subs.add(setList)
    return () => void subs.delete(setList)
  }, [])
  return (
    <div class="toasts" role="status" aria-live="polite">
      {list.map((t) => (
        <div key={t.id} class={`toast ${t.kind === 'error' ? 'toast-error' : ''}`}>
          {t.text}
        </div>
      ))}
    </div>
  )
}
