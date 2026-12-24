/// <reference types="vite-plugin-pwa/client" />
// OWNER: pwa agent. Call registerPwa() once from main.tsx.
import { registerSW } from 'virtual:pwa-register'

export interface PwaHooks {
  /** A new version was installed. With autoUpdate it activates on its own; use this to show a toast if wanted. */
  onNeedRefresh?: () => void
  /** All assets are cached; the app now works offline. */
  onOfflineReady?: () => void
}

/** Registers the service worker (no-op in dev and where unsupported). Returns a function that reloads into the new version. */
export function registerPwa(hooks: PwaHooks = {}): (reload?: boolean) => Promise<void> {
  if (!('serviceWorker' in navigator)) return async () => {}
  return registerSW({
    immediate: true,
    onNeedRefresh: hooks.onNeedRefresh,
    onOfflineReady: hooks.onOfflineReady,
    onRegisterError: (e) => console.warn('[quire] service worker registration failed', e),
  })
}
