// Test-only: a tiny in-memory Origin Private File System, implementing just the parts of
// FileSystemDirectoryHandle / FileSystemFileHandle that store.ts uses.

function err(name: string, message = name): DOMException {
  return new DOMException(message, name)
}

export class MemFile {
  kind = 'file' as const
  data = new Uint8Array()
  name: string
  private opts: MemOptions
  constructor(name: string, opts: MemOptions) {
    this.name = name
    this.opts = opts
  }
  async getFile(): Promise<File> {
    return new File([this.data.slice()], this.name)
  }
  get createWritable() {
    if (!this.opts.writable) return undefined
    return async () => {
      const chunks: Uint8Array[] = []
      let aborted = false
      return {
        write: async (d: Blob | ArrayBuffer | ArrayBufferView) => {
          if (this.opts.failWrites) throw err('QuotaExceededError')
          if (d instanceof Blob) chunks.push(new Uint8Array(await d.arrayBuffer()))
          else if (d instanceof ArrayBuffer) chunks.push(new Uint8Array(d.slice(0)))
          else chunks.push(new Uint8Array(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength)))
        },
        // Like the real thing: content is committed atomically on close.
        close: async () => {
          if (aborted) return
          const total = chunks.reduce((s, c) => s + c.length, 0)
          const out = new Uint8Array(total)
          let o = 0
          for (const c of chunks) (out.set(c, o), (o += c.length))
          this.data = out
        },
        abort: async () => {
          aborted = true
        },
      }
    }
  }
}

export interface MemOptions {
  /** expose createWritable (false = Safari < 17 main thread) */
  writable: boolean
  failWrites?: boolean
}

export class MemDir {
  kind = 'directory' as const
  entries = new Map<string, MemDir | MemFile>()
  name: string
  opts: MemOptions
  constructor(name: string, opts: MemOptions) {
    this.name = name
    this.opts = opts
  }

  async getDirectoryHandle(name: string, o?: { create?: boolean }): Promise<MemDir> {
    const e = this.entries.get(name)
    if (e instanceof MemDir) return e
    if (e) throw err('TypeMismatchError')
    if (!o?.create) throw err('NotFoundError')
    const d = new MemDir(name, this.opts)
    this.entries.set(name, d)
    return d
  }
  async getFileHandle(name: string, o?: { create?: boolean }): Promise<MemFile> {
    const e = this.entries.get(name)
    if (e instanceof MemFile) return e
    if (e) throw err('TypeMismatchError')
    if (!o?.create) throw err('NotFoundError')
    const f = new MemFile(name, this.opts)
    this.entries.set(name, f)
    return f
  }
  async removeEntry(name: string, o?: { recursive?: boolean }): Promise<void> {
    const e = this.entries.get(name)
    if (!e) throw err('NotFoundError')
    if (e instanceof MemDir && e.entries.size > 0 && !o?.recursive) throw err('InvalidModificationError')
    this.entries.delete(name)
  }

  /** Test helper: resolve a path like "pages/<id>/thumb.jpg". */
  at(path: string): MemDir | MemFile | undefined {
    let cur: MemDir | MemFile | undefined = this
    for (const part of path.split('/')) {
      if (!(cur instanceof MemDir)) return undefined
      cur = cur.entries.get(part)
    }
    return cur
  }
}
