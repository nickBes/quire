import { defineConfig, devices } from '@playwright/test'

const PORT = 5179

export default defineConfig({
  testDir: 'e2e',
  // Keep artifacts out of the repo (.gitignore is not ours to edit).
  outputDir: 'node_modules/.cache/playwright-results',
  use: { baseURL: `http://localhost:${PORT}/` },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `npx vite --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}/`,
    reuseExistingServer: !process.env.CI,
    env: { BASE_PATH: '/' },
  },
})
