# Quire

A small, ad-free document scanner that runs entirely in your browser. Take a photo of a page, crop it,
clean it up, and export a PDF you can share or save. No account, no logos and no tracking.

## Privacy

Everything stays on your device. Photos and documents are processed and stored locally in your
browser (IndexedDB). There is no server; nothing is uploaded anywhere.

## Install it like an app

Open the site once, then:

- **Android (Chrome):** tap the ⋮ menu → **Install app** (or **Add to Home screen**).
- **iPhone / iPad (Safari):** tap **Share** → **Add to Home Screen**.

After the first visit Quire works offline.

## Development

Needs Node 22 or newer.

```sh
npm install
npm run dev       # local dev server
npm run build     # type-check + production build into dist/
npm run preview   # serve the build
```

To try the build exactly as GitHub Pages serves it: `BASE_PATH=/quire/ npm run build && npx vite preview --base /quire/`.

## Deploy (GitHub Pages, free)

1. Create a GitHub repository (for example `quire`) and push this code to `main`.
2. In the repository go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.
3. Each push to `main` runs `.github/workflows/deploy.yml` and publishes to
   `https://<your-user>.github.io/<repo-name>/`. The base path is taken from the repository name automatically.
