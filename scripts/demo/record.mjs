// Records the demo clip used in the README and on the empty Library screen.
// Usage: npm run build && node scripts/demo/record.mjs   (needs ffmpeg on PATH)
// Output: public/demo/demo.mp4, public/demo/demo-poster.jpg, docs/demo.gif
import { spawn, execFileSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readdirSync, renameSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { chromium } from 'playwright'

const root = resolve(import.meta.dirname, '../..')
const work = mkdtempSync(join(tmpdir(), 'quire-demo-'))
const PORT = 4179
const W = 390, H = 844

// 1. A "phone photo" of a lecture handout lying on a desk, at an angle.
async function makePhoto(browser) {
  const page = await browser.newPage({ viewport: { width: 1000, height: 1333 }, deviceScaleFactor: 2.25 })
  await page.setContent(`<!doctype html><html><body style="margin:0;width:1000px;height:1333px;overflow:hidden;
    background:radial-gradient(ellipse at 30% 20%,#8a6a4a,#4a3423 70%),#4a3423;">
    <div style="position:absolute;inset:0;opacity:.18;background:repeating-linear-gradient(97deg,#000 0 2px,transparent 2px 9px)"></div>
    <div style="position:absolute;left:150px;top:170px;width:700px;height:990px;background:#f4f1e8;
      transform:perspective(1400px) rotateX(9deg) rotateZ(-6deg);box-shadow:0 30px 60px rgba(0,0,0,.55);
      font:22px/1.5 Georgia,serif;color:#222;padding:60px 64px;box-sizing:border-box;
      background-image:linear-gradient(115deg,rgba(0,0,0,.0) 55%,rgba(0,0,0,.13) 75%,rgba(0,0,0,.2))">
      <div style="font:bold 34px Georgia,serif;margin-bottom:6px">Thermodynamics — Lecture 7</div>
      <div style="color:#666;margin-bottom:28px">Entropy and the second law</div>
      <p>The entropy change of a closed system in a reversible process is defined as</p>
      <p style="text-align:center;font-size:30px;margin:18px 0">dS = δQ<sub>rev</sub> / T</p>
      <p>For an isolated system, ΔS ≥ 0, with equality only for reversible processes.
      Heat flows spontaneously from hot to cold bodies.</p>
      <svg width="560" height="250" style="margin-top:12px"><g stroke="#222" fill="none" stroke-width="2.5">
        <path d="M40 220 L40 20 M40 220 L540 220"/><path d="M80 60 C 200 70, 260 180, 500 200" stroke="#a33"/>
        <path d="M80 60 C 220 40, 380 120, 500 200" stroke="#33a"/></g>
        <text x="10" y="30" font-size="20">T</text><text x="520" y="245" font-size="20">S</text></svg>
      <p>Example: 1 kg of ice melts at 273 K, L = 334 kJ/kg, so ΔS = 334 / 273 ≈ 1.22 kJ/K.</p>
    </div></body></html>`)
  const path = join(work, 'handout.jpg')
  await page.screenshot({ path, type: 'jpeg', quality: 90 })
  await page.close()
  return path
}

// Visible tap marker so viewers can follow the clicks.
const TAP_SCRIPT = `
  addEventListener('pointerdown', e => {
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;z-index:99999;pointer-events:none;width:44px;height:44px;border-radius:50%;' +
      'background:rgba(47,93,98,.35);border:2px solid rgba(255,255,255,.9);left:'+(e.clientX-22)+'px;top:'+(e.clientY-22)+'px;' +
      'transition:transform .45s,opacity .45s';
    document.documentElement.appendChild(d);
    requestAnimationFrame(() => { d.style.transform = 'scale(1.6)'; d.style.opacity = '0' });
    setTimeout(() => d.remove(), 600);
  }, true);
  document.addEventListener('DOMContentLoaded', () => {
    const s = document.createElement('style'); s.textContent = 'video{visibility:hidden!important}';
    document.head.appendChild(s);
  });`

async function tap(page, locator, pause = 900) {
  const box = await locator.boundingBox()
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
  await page.mouse.down(); await page.mouse.up()
  await page.waitForTimeout(pause)
}

const server = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { cwd: root, stdio: 'ignore' })
try {
  for (let i = 0; i < 50; i++) { try { await fetch(`http://localhost:${PORT}/`); break } catch { await new Promise(r => setTimeout(r, 200)) } }
  const browser = await chromium.launch()
  const photo = await makePhoto(browser)

  const ctx = await browser.newContext({
    viewport: { width: W, height: H }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
    colorScheme: 'light', acceptDownloads: true, serviceWorkers: 'block',
    recordVideo: { dir: work, size: { width: W, height: H } },
  })
  await ctx.addInitScript(TAP_SCRIPT)
  const page = await ctx.newPage()
  await page.goto(`http://localhost:${PORT}/`)
  await page.waitForTimeout(1500)

  // Library: Start a scan opens step 1.
  await tap(page, page.getByRole('button', { name: /Start a scan/ }), 1500)

  // Scan: Take photo, then hand the photo to the camera input (one shot goes straight to Adjust).
  const chooser = page.waitForEvent('filechooser').catch(() => null)
  await tap(page, page.getByRole('button', { name: /Take photo/ }), 300)
  const fc = await Promise.race([chooser, new Promise(r => setTimeout(() => r(null), 1500))])
  if (fc) await fc.setFiles(photo); else await page.getByTestId('camera-input').setInputFiles(photo)

  // Adjust: corners are auto-detected; nudge one to show the handles work.
  const handles = page.getByRole('button', { name: /corner$/ })
  await handles.first().waitFor({ timeout: 20000 })
  await page.waitForTimeout(1600)
  const h = await handles.nth(2).boundingBox()
  const cx = h.x + h.width / 2, cy = h.y + h.height / 2
  await page.mouse.move(cx, cy); await page.mouse.down()
  for (let i = 1; i <= 12; i++) { await page.mouse.move(cx + i, cy + i * 1.5); await page.waitForTimeout(40) }
  for (let i = 12; i >= 0; i--) { await page.mouse.move(cx + i, cy + i * 1.5); await page.waitForTimeout(40) }
  await page.mouse.up(); await page.waitForTimeout(700)
  await tap(page, page.getByRole('button', { name: /Next: Filter/ }), 2200)

  // Filter: open the page and switch looks.
  await tap(page, page.getByRole('button', { name: /Open page options/ }).first(), 1800)
  const dlg = page.getByRole('dialog')
  await tap(page, dlg.getByRole('radio', { name: /B&W/ }).or(dlg.getByRole('button', { name: /B&W/ })).first(), 2200)
  await tap(page, dlg.getByRole('radio', { name: /Enhance/ }).or(dlg.getByRole('button', { name: /Enhance/ })).first(), 2000)
  await tap(page, dlg.getByRole('button', { name: 'Close' }), 1000)

  // Export: download the PDF; the line completes.
  await tap(page, page.getByRole('button', { name: /Next: Export/ }), 1800)
  const dl = page.waitForEvent('download')
  await tap(page, page.getByRole('button', { name: /Download PDF/ }), 300)
  const file = await dl
  await page.waitForTimeout(2600)
  console.log('PDF downloaded:', file.suggestedFilename())

  await page.close(); await ctx.close(); await browser.close()

  const webm = readdirSync(work).find(f => f.endsWith('.webm'))
  mkdirSync(join(root, 'public/demo'), { recursive: true })
  mkdirSync(join(root, 'docs'), { recursive: true })
  const src = join(work, webm)
  const ff = (...a) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a])
  // App clip: small H.264, plays inline on iOS/Android. Trim the blank first second.
  ff('-ss', '1', '-i', src, '-vf', 'scale=360:-2,fps=24', '-c:v', 'libx264', '-crf', '30', '-preset', 'slow',
     '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an', join(root, 'public/demo/demo.mp4'))
  ff('-ss', '3', '-i', src, '-frames:v', '1', '-vf', 'scale=360:-2', '-q:v', '5', join(root, 'public/demo/demo-poster.jpg'))
  // README clip: GIF (GitHub renders it inline from the repo).
  ff('-ss', '1', '-i', src, '-vf', 'fps=10,scale=300:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96[p];[b][p]paletteuse=dither=bayer:bayer_scale=4',
     join(root, 'docs/demo.gif'))
  renameSync(src, join(work, 'raw.webm'))
  console.log('raw:', join(work, 'raw.webm'))
} finally {
  server.kill()
}
