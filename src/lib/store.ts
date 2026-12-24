// OWNER: data agent. IndexedDB persistence (idb-keyval). All data stays on the device.
import type { Page, ScanDoc } from '../types'

export async function listDocs(): Promise<ScanDoc[]> { throw new Error('TODO') } // newest updatedAt first
export async function getDoc(_id: string): Promise<ScanDoc | undefined> { throw new Error('TODO') }
export async function createDoc(_name?: string): Promise<ScanDoc> { throw new Error('TODO') } // default name "Scan 2026-12-24 19:30"
export async function saveDoc(_doc: ScanDoc): Promise<void> { throw new Error('TODO') } // bumps updatedAt
export async function deleteDoc(_id: string): Promise<void> { throw new Error('TODO') } // also deletes its pages
export async function getPage(_id: string): Promise<Page | undefined> { throw new Error('TODO') }
export async function getPages(_ids: string[]): Promise<Page[]> { throw new Error('TODO') } // preserves order, skips missing
export async function savePage(_page: Page): Promise<void> { throw new Error('TODO') }
export async function deletePage(_id: string): Promise<void> { throw new Error('TODO') } // does NOT touch doc.pageIds
export function newId(): string { throw new Error('TODO') }
/** Ask the browser not to evict our storage (important on iOS/Android). */
export async function requestPersistence(): Promise<boolean> { throw new Error('TODO') }
