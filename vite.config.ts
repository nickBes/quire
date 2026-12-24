// OWNER: pwa agent (plugins/PWA config). Base path comes from BASE_PATH so GitHub Pages (/quire/) and local dev (/) both work.
import preact from '@preact/preset-vite'
import { defineConfig } from 'vite'

export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [preact()],
})
