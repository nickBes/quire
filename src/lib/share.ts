// OWNER: data agent. Web Share API with download fallback.
/** Share via native share sheet when supported (files), otherwise trigger a download. Returns how it was delivered. */
export async function shareOrDownload(_blob: Blob, _filename: string): Promise<'shared' | 'downloaded' | 'cancelled'> {
  throw new Error('TODO')
}
export function download(_blob: Blob, _filename: string): void { throw new Error('TODO') }
export function canShareFiles(): boolean { throw new Error('TODO') }
