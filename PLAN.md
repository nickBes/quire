# Quire — plan

A document scanner that runs entirely in the browser: no ads, no logos, no account and no backend.
You can install it on a phone's home screen as an app (PWA). Scans never leave the device.

*Name:* a **quire** is a gathering of paper sheets bound together, which is what a scanned
document is. It's short, easy to say, and free of scanner-app clichés.

## Decisions

| Topic | Choice | Why |
|---|---|---|
| Hosting | **GitHub Pages** via GitHub Actions | Free, no extra account (Vercel also works, since the output is static) |
| Framework | Vite + Preact + TypeScript | Tiny bundle (~5 kB runtime), fast on cheap phones |
| Edge detection | `scanic` (JS + Wasm) | Detects corners and does the perspective warp, no OpenCV.js (8 MB) |
| Filters | Canvas 2D / OffscreenCanvas | Works everywhere; WebGPU isn't needed for a few photos |
| Storage | Image files in **OPFS** (Origin Private File System), metadata in IndexedDB (`idb-keyval`), plus `navigator.storage.persist()`. If OPFS is unavailable, images go in IndexedDB | Scans survive closing and reopening the app; files stay private to the device |
| PDF | `pdf-lib` | Pure JS, embeds the JPEGs directly |
| Sharing | Web Share API (files), with a download as the fallback | "Send to WhatsApp/Drive/Email" on phones |
| App install | `vite-plugin-pwa` (manifest + Workbox service worker) | Install on Android and iOS, works offline |
| Camera | `<input type="file" accept="image/*" capture="environment">` | The native camera app gives the best photos and focus on every phone; also allows importing from the gallery |

## User flow

1. **Library**: list of scanned documents (thumbnail, name, page count). Big "Scan" button.
2. **Capture**: open the camera or pick from the gallery (several at once). Each photo is normalized and its corners auto-detected.
3. **Crop**: drag the four corner handles over the photo, with a magnifier loupe. There's a "Use full image" option.
4. **Document**: grid of pages. Tap a page to re-crop it, change its filter (Original / Enhance / Grayscale / B&W) or rotate it. Drag to reorder, delete, add more pages.
5. **Export**: **Download** and Share side by side (Share hidden when unsupported). Quick PDF download from the document header, single-image download per page. PDF (A4 / Letter / Fit, quality slider showing the size) or single JPEGs, then share or download. You can rename the document.

## Architecture

```
src/
  types.ts          shared contracts (frozen; change only with agreement)
  lib/imaging.ts    normalizeImage, detectCorners, renderPage, previewFilter      [imaging agent]
  lib/store.ts      IndexedDB CRUD for ScanDoc + Page                            [data agent]
  lib/pdf.ts        buildPdf                                                     [data agent]
  lib/share.ts      shareOrDownload, download, canShareFiles                     [data agent]
  app.tsx           hash router (#/, #/doc/:id, #/doc/:id/crop/:pageId, #/doc/:id/export)  [ui agent]
  screens/          Library, Crop, Document, Export                              [ui agent]
  components/       CornerEditor, PageGrid, FilterPicker, …                      [ui agent]
  index.css         design system                                               [ui agent]
vite.config.ts, public/, index.html <head>, .github/workflows, README.md        [pwa agent]
```

## Parallel work (one git worktree and one branch per agent)

| Agent | Branch | Owns | Done when |
|---|---|---|---|
| imaging | `feat/imaging` | `src/lib/imaging.ts` (+ `src/lib/imaging/*`, a worker if useful) | Real photos give correct corners; render < 1.5 s on a phone; filters look clean (B&W = adaptive threshold, not a global cut-off) |
| data | `feat/data` | `src/lib/store.ts`, `pdf.ts`, `share.ts` | CRUD covered by tests (fake-indexeddb + vitest); the PDF opens in viewers; share works on Android/iOS with a download fallback |
| ui | `feat/ui` | `src/app.tsx`, `src/screens/**`, `src/components/**`, `src/index.css` | The whole flow works on a 360 px wide phone, with touch-friendly corner dragging; builds against the lib stubs' signatures |
| pwa | `feat/pwa` | `vite.config.ts`, `public/**`, `index.html`, `.github/**`, `README.md` | Lighthouse marks it installable; works offline; the Pages workflow deploys with `BASE_PATH=/quire/` |

Rules: stay inside the files you own; do not change `src/types.ts` or the exported signatures in `src/lib/*`
(note a needed change in your final report instead). Each agent commits on its branch; merge order is pwa, data, imaging, ui.

## After the merge

- An end-to-end Playwright check with a mobile viewport: import a sample photo, then crop, filter, export the PDF.
- Create the GitHub repo `quire`, push, enable Pages (Actions source).
- Later ideas: OCR (tesseract.js, lazy-loaded), a live in-browser edge overlay with `getUserMedia`, signatures.
