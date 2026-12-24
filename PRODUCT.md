# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
University students scanning on their own phone, usually in a hurry: a handout, lecture notes, a signed form or a finished assignment
that has to be sent or uploaded to a course site as a PDF. They have been put off by scanner apps full of ads, logos and upsells.
They are not designers or power users; they want to finish the scan and move on.

## Product Purpose
Turn phone photos of paper into a clean, cropped, readable PDF (or JPEGs) that can be downloaded or shared, without an account.
Success is a student going from "I need to scan this" to a saved PDF in well under a minute, never wondering what step they are on
or what to tap next.

## Positioning
Runs entirely in the browser and keeps every scan on the device: no backend, no upload, no account, no ads, no watermark.
Free to host (GitHub Pages) and installable to the home screen as a PWA that works offline.

## Operating Context
- One-handed phone use, often standing in a classroom or at a desk with poor light; screens from 360px wide.
- Installed PWA (standalone, safe-area insets) or a mobile browser tab; Android Chrome and iOS Safari both matter.
- Output goes to course portals, email, WhatsApp or Drive via Download or the system share sheet.

## Capabilities and Constraints
- Flow: Scan (camera or gallery import, several at once) → Adjust corners (auto-detected, draggable) → Filter per page
  (Original, Enhance, Grayscale, B&W), rotate, reorder, delete, add pages → Export (PDF in A4 / Letter / Fit, quality, or JPEGs)
  with Download and Share side by side.
- Library of saved documents: images in OPFS, metadata in IndexedDB, persisted across reopen.
- The UI must always make clear which step the user is on and what they can do there.
- Languages: English and Hebrew; Hebrew is right-to-left, so layout, icons with direction and step order must mirror.
- Stack: Vite + TypeScript, shadcn/ui components with Tailwind; framework is Preact via preact/compat only if shadcn works at
  React parity, otherwise React 19. Image, storage, PDF and share code in `src/lib` is framework-independent.
- Static hosting only (GitHub Pages at /quire/), offline via service worker.

## Brand Commitments
- Name: Quire. No other branding in the app, no logos of third parties.
- Icon: teal square with a cream folded page (`public/icon.svg`); manifest theme #2f5d62, background #f6f4ef.
- Voice: plain, calm and brief; says what will happen, never markets.

## Evidence on Hand
- Demo clip of the real flow: `docs/demo.gif`, `public/demo/demo.mp4` (re-record with `scripts/demo/record.mjs`).
- No testimonials, usage numbers or reviews exist; do not invent any.

## Product Principles
1. One obvious next action on every screen; the current step is always visible.
2. Nothing leaves the device unless the user downloads or shares it.
3. Fast and forgiving: every automatic choice (corners, filter) is visible and can be undone.
4. Works for a first-time user with no explanation, in English or Hebrew.

## Accessibility & Inclusion
- Touch targets at least 44px, usable one-handed; full keyboard support for corner handles and page reordering.
- Light and dark mode; respects reduced motion.
- Correct `dir="rtl"` behaviour for Hebrew.
