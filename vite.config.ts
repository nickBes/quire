// OWNER: pwa agent (plugins/PWA config). Base path comes from BASE_PATH so GitHub Pages (/quire/) and local dev (/) both work.
import path from 'node:path'
import preact from '@preact/preset-vite'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'vite'
import { VitePWA } from 'vite-plugin-pwa'

const base = process.env.BASE_PATH ?? '/'

export default defineConfig({
  base,
  resolve: { alias: { '@': path.resolve(import.meta.dirname, './src') } },
  plugins: [
    preact(),
    tailwindcss(),
    VitePWA({
      registerType: 'autoUpdate',
      // src/pwa.ts registers the service worker via virtual:pwa-register.
      injectRegister: false,
      // globPatterns below already precaches everything in public/.
      includeManifestIcons: false,
      manifest: {
        id: base,
        name: 'Quire',
        short_name: 'Quire',
        description: 'Scan documents to PDF. No ads, works offline.',
        lang: 'en',
        display: 'standalone',
        orientation: 'portrait',
        theme_color: '#2f5d62',
        background_color: '#f6f4ef',
        start_url: '.',
        scope: '.',
        categories: ['productivity', 'education'],
        icons: [
          { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png' },
          { src: 'maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'icon.svg', sizes: 'any', type: 'image/svg+xml' },
        ],
      },
      workbox: {
        // manifest.webmanifest is added by the plugin. scanic inlines its Wasm as base64 JS chunks; include .wasm too in case a dep ships a real file.
        globPatterns: ['**/*.{js,mjs,css,html,svg,png,jpg,mp4,ico,wasm,json,woff2}'],
        maximumFileSizeToCacheInBytes: 15 * 1024 * 1024,
        navigateFallback: 'index.html',
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
      },
      devOptions: { enabled: false },
    }),
  ],
})
