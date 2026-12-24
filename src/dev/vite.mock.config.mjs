// DEV ONLY: `npm run dev -- --config src/dev/vite.mock.config.mjs` (or `npx vite --config src/dev/vite.mock.config.mjs`).
// Same app, but src/lib/{store,imaging,pdf,share} are swapped for the in-memory mocks in src/dev/mock.
// Production builds use vite.config.ts and never see these files.
import preact from '@preact/preset-vite'
import tailwindcss from '@tailwindcss/vite'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vite'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const libDir = resolve(root, 'src/lib')
const mockDir = resolve(root, 'src/dev/mock')
const mocked = ['store', 'imaging', 'pdf', 'share']

export default defineConfig({
  root,
  resolve: { alias: { '@': resolve(root, 'src') } },
  plugins: [
    {
      name: 'quire-mock-lib',
      enforce: 'pre',
      resolveId(source, importer) {
        if (!importer || importer.startsWith(mockDir)) return null
        let abs
        if (source.startsWith('@/')) abs = resolve(root, 'src', source.slice(2)).replace(/\.tsx?$/, '')
        else if (source.startsWith('.')) abs = resolve(dirname(importer), source).replace(/\.tsx?$/, '')
        else return null
        for (const m of mocked) if (abs === resolve(libDir, m)) return resolve(mockDir, `${m}.ts`)
        return null
      },
    },
    {
      // virtual:pwa-register isn't available without the PWA plugin; stub it.
      name: 'quire-mock-pwa',
      resolveId: (id) => (id === 'virtual:pwa-register' ? '\0pwa-stub' : null),
      load: (id) => (id === '\0pwa-stub' ? 'export const registerSW = () => async () => {}' : null),
    },
    preact(),
    tailwindcss(),
  ],
})
