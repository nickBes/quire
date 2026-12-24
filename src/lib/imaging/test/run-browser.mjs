// Browser checks for the imaging pipeline (Playwright + Chromium + a Vite server).
//   node src/lib/imaging/test/run-browser.mjs [--prod] [--throttle=4] [--out=DIR]
// --prod      build the harness with `vite build` (real worker bundling) and serve it with vite preview
// --throttle  CPU slowdown factor via CDP (4 ~ a mid-range phone) for the timing section
// --out       write the produced JPEGs there for visual inspection
import { mkdirSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { chromium } from 'playwright'
import { build, createServer, preview } from 'vite'

const root = resolve(fileURLToPath(new URL('../../../..', import.meta.url)))
const args = Object.fromEntries(
  process.argv.slice(2).map((a) => {
    const [k, v] = a.replace(/^--/, '').split('=')
    return [k, v ?? true]
  }),
)
const throttle = Number(args.throttle ?? 4)
const outDir = args.out ? resolve(String(args.out)) : null

let failures = 0
const check = (ok, msg) => {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${msg}`)
  if (!ok) failures++
}

let server
let url
if (args.prod) {
  const dist = join(root, 'node_modules/.tmp/imaging-harness')
  await build({
    root,
    logLevel: 'warn',
    build: { outDir: dist, emptyOutDir: true, rollupOptions: { input: join(root, 'src/lib/imaging/test/harness.html') } },
  })
  server = await preview({ root, build: { outDir: dist }, preview: { port: 0, host: '127.0.0.1' }, logLevel: 'warn' })
  url = `${server.resolvedUrls.local[0]}src/lib/imaging/test/harness.html`
} else {
  server = await createServer({ root, server: { port: 0, host: '127.0.0.1' }, logLevel: 'warn' })
  await server.listen()
  url = `${server.resolvedUrls.local[0]}src/lib/imaging/test/harness.html`
}

const browser = await chromium.launch()
const page = await browser.newPage()
page.on('pageerror', (e) => console.log('pageerror:', e.message))
page.on('console', (m) => (m.type() === 'error' || m.text().startsWith('FILTER')) && console.log('console:', m.text()))
await page.goto(url)
await page.waitForFunction(() => !!window.imagingHarness)
const H = (fn, ...a) => page.evaluate(([fn, a]) => window.imagingHarness[fn](...a), [fn, a])

try {
  console.log(`\n== Correctness (${args.prod ? 'production build' : 'dev server'}) ==`)
  for (const name of ['rotated', 'perspective', 'frontal']) {
    const r = await H('detectCase', name)
    check(r.normalized.width === 3000 && r.normalized.height === 2250 && r.normalized.type === 'image/jpeg', `${name}: normalized 4032x3024 -> ${r.normalized.width}x${r.normalized.height} ${r.normalized.type}`)
    check(r.maxErrPct !== null && r.maxErrPct < 2, `${name}: corners found, max corner error ${r.maxErrPct?.toFixed(2)}% of diagonal (detect ${r.detectMs} ms)`)
    if (r.maxErrPct === null || r.maxErrPct >= 2) console.log('   truth', JSON.stringify(r.truth), '\n   got  ', JSON.stringify(r.corners))
  }
  const empty = await H('detectCase', 'empty')
  check(empty.corners === null, `empty table: detectCorners -> ${JSON.stringify(empty.corners)}`)
  check((await H('garbageDetect')) === null, 'garbage bytes: detectCorners -> null, no throw')

  const ex = await H('exif')
  const red = (p) => p[0] > 200 && p[1] < 60 && p[2] < 60
  check(ex.width === 300 && ex.height === 400 && red(ex.topRight) && !red(ex.topLeft), `EXIF orientation 6 baked in: ${ex.width}x${ex.height}, marker top-right`)

  const heic = await H('heic')
  check(heic.threw && /HEIC/.test(heic.message), `undecodable HEIC throws a clear error: "${heic.message}"`)

  for (const rot of [0, 90, 180, 270]) {
    const r = await H('render', 'rotated', 'enhance', rot)
    const portrait = rot % 180 === 0
    check(
      r.processed.width === r.width && r.processed.height === r.height && (portrait ? r.height > r.width : r.width > r.height) && Math.max(r.thumb.width, r.thumb.height) === 320,
      `render enhance rot ${rot}: ${r.width}x${r.height}, thumb ${r.thumb.width}x${r.thumb.height}`,
    )
  }
  const full = await H('render', 'rotated', 'original', 0, false)
  check(full.width === 2400 && full.height === 1800, `render without corners (full image) capped at 2400: ${full.width}x${full.height}`)
  for (const f of ['original', 'enhance', 'grayscale', 'bw']) {
    const r = await H('preview', 'rotated', f)
    check(Math.max(r.width, r.height) === 256 && r.type === 'image/jpeg', `previewFilter ${f}: ${r.width}x${r.height} in ${r.ms} ms`)
  }

  // Old-Safari path: no OffscreenCanvas anywhere on the page -> main thread + HTMLCanvasElement + toBlob.
  {
    const legacy = await browser.newPage()
    await legacy.addInitScript(() => {
      delete window.OffscreenCanvas
    })
    legacy.on('pageerror', (e) => console.log('pageerror:', e.message))
    await legacy.goto(url)
    await legacy.waitForFunction(() => !!window.imagingHarness)
    const L = (fn, ...a) => legacy.evaluate(([fn, a]) => window.imagingHarness[fn](...a), [fn, a])
    await L('setMode', 'main')
    const d = await L('detectCase', 'rotated')
    check(d.maxErrPct !== null && d.maxErrPct < 2, `no-OffscreenCanvas fallback: detect error ${d.maxErrPct?.toFixed(2)}%`)
    const r = await L('render', 'rotated', 'bw', 90)
    check(r.width > r.height && r.processed.type === 'image/jpeg', `no-OffscreenCanvas fallback: render bw ${r.width}x${r.height} in ${r.ms} ms`)
    const ex = await L('exif')
    check(ex.width === 300 && ex.height === 400, `no-OffscreenCanvas fallback: EXIF baked (${ex.width}x${ex.height})`)
    await legacy.close()
  }

  // CDP CPU throttling only slows the page's main thread, not workers, so the phone estimate is
  // the main-thread pipeline at `throttle`x; the worker runs are reported unthrottled.
  const cdp = await page.context().newCDPSession(page)
  const median = (xs) => [...xs].sort((a, b) => a - b)[xs.length >> 1]
  const timeMode = async (mode, rate) => {
    console.log(`\n== Timing: ${mode} thread, CPU ${rate === 1 ? 'unthrottled' : `throttled ${rate}x (~mid-range phone)`}, 3000x2250 photo ==`)
    await H('setMode', mode)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate })
    const d = await H('detectCase', 'perspective')
    console.log(`  normalizeImage (4032x3024 -> 3000x2250) ${d.normalizeMs} ms, detectCorners ${d.detectMs} ms`)
    const res = {}
    for (const f of ['original', 'enhance', 'grayscale', 'bw']) {
      const runs = []
      let r
      for (let i = 0; i < 4; i++) {
        r = await H('render', 'perspective', f, 90)
        if (i > 0) runs.push(r.ms) // first run = warm-up
      }
      res[f] = median(runs)
      console.log(`  renderPage ${f.padEnd(9)} -> ${r.width}x${r.height}: median ${res[f]} ms [${runs.join(', ')}]  (${(r.processed.bytes / 1024).toFixed(0)} KB, thumb ${(r.thumb.bytes / 1024).toFixed(0)} KB)`)
    }
    const p = await H('preview', 'perspective', 'enhance')
    console.log(`  previewFilter enhance 256px (from the 4032px photo): ${p.ms} ms`)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 })
    return res
  }
  await timeMode('worker', 1)
  await timeMode('main', 1)
  const phone = await timeMode('main', throttle)
  for (const f of ['enhance', 'grayscale', 'bw']) check(phone[f] < 1500, `renderPage ${f} < 1500 ms at ${throttle}x CPU throttle (median ${phone[f]} ms)`)

  if (outDir) {
    mkdirSync(outDir, { recursive: true })
    await H('setMode', 'auto')
    for (const f of ['original', 'enhance', 'grayscale', 'bw']) await H('render', 'perspective', f, 0)
    for (const key of await H('keys')) {
      const b64 = await H('output', key)
      if (b64) writeFileSync(join(outDir, `${key}.jpg`), Buffer.from(b64, 'base64'))
    }
    console.log(`\nWrote outputs to ${outDir}`)
  }
} finally {
  await browser.close()
  await (server.close?.() ?? server.httpServer?.close())
}
console.log(failures ? `\n${failures} check(s) FAILED` : '\nAll browser checks passed')
process.exit(failures ? 1 : 0)
