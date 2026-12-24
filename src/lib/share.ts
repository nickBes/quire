// OWNER: data agent. Web Share API with download fallback.

/** Share via native share sheet when supported (files), otherwise trigger a download. Returns how it was delivered. */
export async function shareOrDownload(blob: Blob, filename: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const file = toFile(blob, filename)
  if (file && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    let ok = false
    try {
      ok = !navigator.canShare || navigator.canShare({ files: [file] })
    } catch {
      ok = false
    }
    if (ok) {
      try {
        await navigator.share({ files: [file], title: filename })
        return 'shared'
      } catch (err) {
        if (isAbort(err)) return 'cancelled'
        // NotAllowedError (no user activation), TypeError, DataError, …: fall back to a download.
      }
    }
  }
  download(blob, filename)
  return 'downloaded'
}

export function download(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.rel = 'noopener'
  a.style.display = 'none'
  document.body.appendChild(a)
  a.click()
  a.remove()
  // Revoke later: some browsers (notably iOS Safari) start reading the URL asynchronously.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

export function canShareFiles(): boolean {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function' || typeof navigator.canShare !== 'function') {
    return false
  }
  try {
    const test = toFile(new Blob(['%PDF-1.4'], { type: 'application/pdf' }), 'test.pdf')
    return !!test && navigator.canShare({ files: [test] })
  } catch {
    return false
  }
}

function toFile(blob: Blob, filename: string): File | null {
  if (typeof File === 'undefined') return null
  if (blob instanceof File && blob.name === filename) return blob
  try {
    return new File([blob], filename, { type: blob.type || guessType(filename), lastModified: Date.now() })
  } catch {
    return null
  }
}

function guessType(filename: string): string {
  const ext = filename.toLowerCase().split('.').pop()
  if (ext === 'pdf') return 'application/pdf'
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg'
  if (ext === 'png') return 'image/png'
  return 'application/octet-stream'
}

function isAbort(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { name?: string }).name === 'AbortError'
}
