// Runs imaging ops in a Web Worker when the browser supports OffscreenCanvas there, otherwise
// (older iOS Safari, worker crash, CSP...) on the main thread. The core module is lazy-loaded
// on the main thread so the app's initial bundle doesn't carry scanic.
import type { WorkerOp, WorkerRequest, WorkerResponse } from './protocol'

export type ImagingMode = 'auto' | 'worker' | 'main'

let mode: ImagingMode = 'auto'
let workerPromise: Promise<Worker | null> | null = null
let nextId = 1
const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void }>()

/** For tests/diagnostics: force where the pipeline runs. */
export function setImagingMode(m: ImagingMode): void {
  mode = m
}

function loadCore() {
  return import('./core')
}

function failAll(err: Error) {
  for (const p of pending.values()) p.reject(err)
  pending.clear()
}

function startWorker(): Promise<Worker | null> {
  if (typeof Worker === 'undefined') return Promise.resolve(null)
  return new Promise((resolve) => {
    let w: Worker
    try {
      w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module', name: 'quire-imaging' })
    } catch {
      resolve(null)
      return
    }
    let settled = false
    const done = (ok: boolean) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      if (!ok) w.terminate()
      resolve(ok ? w : null)
    }
    // Module workers that fail to load (old Safari) never answer: fall back after a timeout.
    const timer = setTimeout(() => done(false), 8000)
    w.onmessage = (ev: MessageEvent<WorkerResponse>) => {
      const msg = ev.data
      if (msg.id === 0) {
        done(msg.ok && msg.result === true)
        return
      }
      const p = pending.get(msg.id)
      if (!p) return
      pending.delete(msg.id)
      if (msg.ok) p.resolve(msg.result)
      else p.reject(new Error(msg.error))
    }
    w.onerror = (ev) => {
      ev.preventDefault?.()
      if (!settled) done(false)
      else {
        // The worker died mid-job: reject everything and stop using it.
        failAll(new Error('Imaging worker crashed'))
        workerPromise = Promise.resolve(null)
        w.terminate()
      }
    }
    w.postMessage({ id: 0, op: 'ping', args: [] } satisfies WorkerRequest)
  })
}

function getWorker(): Promise<Worker | null> {
  if (mode === 'main') return Promise.resolve(null)
  if (!workerPromise) workerPromise = startWorker()
  return workerPromise
}

async function callWorker<T>(w: Worker, op: WorkerOp, args: unknown[]): Promise<T> {
  const id = nextId++
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve: resolve as (v: unknown) => void, reject })
    w.postMessage({ id, op, args } as WorkerRequest)
  })
}

/**
 * Run `op` in the worker if possible; on a worker failure retry on the main thread, which has
 * extra decoders (<img>, e.g. for HEIC on Safari) and the HTMLCanvas fallback.
 */
export async function run<T>(op: Exclude<WorkerOp, 'ping'>, args: unknown[], onMain: (core: Awaited<ReturnType<typeof loadCore>>) => Promise<T>): Promise<T> {
  const w = await getWorker()
  if (!w && mode === 'worker') throw new Error('Imaging worker unavailable')
  if (w) {
    try {
      return await callWorker<T>(w, op, args)
    } catch (e) {
      if (mode === 'worker') throw e
    }
  }
  return onMain(await loadCore())
}
