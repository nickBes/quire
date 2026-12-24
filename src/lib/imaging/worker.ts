// Imaging Web Worker: runs the pipeline off the UI thread using OffscreenCanvas.
import { canUseOffscreen } from './canvas'
import { detectCornersCore, normalizeImageCore, previewFilterCore, renderPageCore } from './core'
import type { WorkerRequest, WorkerResponse } from './protocol'

const ctx = self as unknown as {
  onmessage: ((ev: MessageEvent<WorkerRequest>) => void) | null
  postMessage(message: WorkerResponse): void
}

ctx.onmessage = async (ev) => {
  const req = ev.data
  const reply = (r: WorkerResponse) => ctx.postMessage(r)
  try {
    let result: unknown
    switch (req.op) {
      case 'ping':
        result = canUseOffscreen()
        break
      case 'normalize':
        result = await normalizeImageCore(req.args[0])
        break
      case 'detect':
        result = await detectCornersCore(req.args[0])
        break
      case 'render':
        result = await renderPageCore(req.args[0], req.args[1], req.args[2], req.args[3])
        break
      case 'preview':
        result = await previewFilterCore(req.args[0], req.args[1], req.args[2])
        break
    }
    reply({ id: req.id, ok: true, result })
  } catch (e) {
    reply({ id: req.id, ok: false, error: e instanceof Error ? e.message : String(e) })
  }
}
