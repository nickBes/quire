import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { canShareFiles, download, shareOrDownload } from './share'

const clicks: { href: string; download: string }[] = []

beforeEach(() => {
  clicks.length = 0
  vi.useFakeTimers()
  const body = { appendChild: vi.fn() }
  vi.stubGlobal('document', {
    body,
    createElement: () => {
      const a = {
        href: '',
        download: '',
        rel: '',
        style: {} as Record<string, string>,
        click() {
          clicks.push({ href: a.href, download: a.download })
        },
        remove: vi.fn(),
      }
      return a
    },
  })
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x')
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const pdf = () => new Blob(['%PDF'], { type: 'application/pdf' })

describe('download', () => {
  it('clicks an <a download> and revokes the URL later', () => {
    download(pdf(), 'a.pdf')
    expect(clicks).toEqual([{ href: 'blob:x', download: 'a.pdf' }])
    expect(URL.revokeObjectURL).not.toHaveBeenCalled()
    vi.runAllTimers()
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:x')
  })
})

describe('canShareFiles', () => {
  it('false without Web Share', () => {
    vi.stubGlobal('navigator', {})
    expect(canShareFiles()).toBe(false)
  })
  it('asks canShare with a file', () => {
    const canShare = vi.fn((d: ShareData) => (d.files?.[0] instanceof File))
    vi.stubGlobal('navigator', { share: vi.fn(), canShare })
    expect(canShareFiles()).toBe(true)
    expect(canShare).toHaveBeenCalledOnce()
  })
  it('false when canShare throws', () => {
    vi.stubGlobal('navigator', { share: vi.fn(), canShare: () => { throw new Error() } })
    expect(canShareFiles()).toBe(false)
  })
})

describe('shareOrDownload', () => {
  it('shares a File with the given name', async () => {
    const share = vi.fn(async (_d: ShareData) => {})
    vi.stubGlobal('navigator', { share, canShare: () => true })
    expect(await shareOrDownload(pdf(), 'doc.pdf')).toBe('shared')
    const file = share.mock.calls[0][0].files![0]
    expect(file.name).toBe('doc.pdf')
    expect(file.type).toBe('application/pdf')
    expect(clicks).toHaveLength(0)
  })
  it('returns cancelled on AbortError', async () => {
    vi.stubGlobal('navigator', {
      share: async () => { throw new DOMException('x', 'AbortError') },
      canShare: () => true,
    })
    expect(await shareOrDownload(pdf(), 'doc.pdf')).toBe('cancelled')
    expect(clicks).toHaveLength(0)
  })
  it('falls back to download on other errors', async () => {
    vi.stubGlobal('navigator', {
      share: async () => { throw new DOMException('x', 'NotAllowedError') },
      canShare: () => true,
    })
    expect(await shareOrDownload(pdf(), 'doc.pdf')).toBe('downloaded')
    expect(clicks).toHaveLength(1)
  })
  it('downloads when files cannot be shared', async () => {
    const share = vi.fn()
    vi.stubGlobal('navigator', { share, canShare: () => false })
    expect(await shareOrDownload(pdf(), 'doc.pdf')).toBe('downloaded')
    expect(share).not.toHaveBeenCalled()
    expect(clicks).toHaveLength(1)
  })
  it('downloads without Web Share', async () => {
    vi.stubGlobal('navigator', {})
    expect(await shareOrDownload(pdf(), 'doc.pdf')).toBe('downloaded')
  })
})
