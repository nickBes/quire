// Toasts via shadcn's Sonner. `toast(text)` / `toast(text, 'error')` keeps the old call sites working.
import { toast as sonner } from 'sonner'
import { Toaster } from '@/components/ui/sonner'
import { useLang } from '@/i18n'

export function toast(text: string, kind: 'info' | 'error' | 'success' = 'info') {
  if (kind === 'error') sonner.error(text, { duration: 5000 })
  else if (kind === 'success') sonner.success(text)
  else sonner(text)
}

export function Toasts() {
  const lang = useLang()
  return (
    // Bottom, just above the ActionBar: toasts never cover the sign band.
    <Toaster
      position="bottom-center"
      dir={lang === 'he' ? 'rtl' : 'ltr'}
      offset={{ bottom: 'calc(env(safe-area-inset-bottom) + 96px)' }}
      mobileOffset={{ bottom: 'calc(env(safe-area-inset-bottom) + 96px)' }}
    />
  )
}
