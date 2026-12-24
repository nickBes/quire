import type { FilterMode, Quad, Rotation } from '../../types'

export type WorkerRequest =
  | { id: number; op: 'ping'; args: [] }
  | { id: number; op: 'normalize'; args: [Blob] }
  | { id: number; op: 'detect'; args: [Blob] }
  | { id: number; op: 'render'; args: [Blob, Quad | null, FilterMode, Rotation] }
  | { id: number; op: 'preview'; args: [Blob, FilterMode, number | undefined] }

export type WorkerOp = WorkerRequest['op']

export type WorkerResponse = { id: number; ok: true; result: unknown } | { id: number; ok: false; error: string }
