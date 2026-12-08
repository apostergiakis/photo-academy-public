import { createStore, del, get, set, values } from 'idb-keyval'
import { exifSchema, type Exif } from '../domain/exif'
import type { ShotLink } from '../domain/upload-sheet-model'

/**
 * One processed Shot waiting to post. Holds only the resized blobs and the whitelisted EXIF, never the original File.
 * `id` is local; the Shot id (`shotId`) exists only after signing. Signed URLs may sit here until `expiresAt`.
 */
export type QueueItem = {
  id: string
  owner: string
  createdAt: number
  full: Blob
  thumb: Blob
  exif: Exif
  links: ShotLink[]
  /** The sheet's "Share to Everyone" choice; absent on items queued before E1, which post private. */
  isShared?: boolean
  /** The older shot a reshoot pairs with (P4); absent on every other item and on items queued before P4. */
  pairWith?: string
  state: 'processed' | 'signed' | 'put' | 'failed'
  shotId?: string
  fullUrl?: string
  thumbUrl?: string
  expiresAt?: number
  attempts: number
  nextAttemptAt?: number
  /** A status or reason code, never a URL. */
  error?: string
  /** PUTs refused so far for this item (the third fails it) and whether confirm already found a bad object once. */
  putRefused?: number
  invalidObject?: boolean
  /** Confirm answers 503 spin_pending so far (the third fails the item); absent on items queued before S7. */
  spinPending?: number
}
/** The storage seam: IndexedDB in the browser, a Map in tests. */
export type QueueStore = {
  get(id: string): Promise<QueueItem | undefined>
  set(id: string, item: QueueItem): Promise<void>
  del(id: string): Promise<void>
  values(): Promise<QueueItem[]>
}
export type EnqueueInput = { owner: string; full: Blob; thumb: Blob; exif: unknown; links: QueueItem['links']; isShared?: boolean; pairWith?: string }

/** Fired on `window` after every write to the IndexedDB queue, so the sheet and the badge can re-read it. */
export const QUEUE_EVENT = 'pa-queue-change'

/** The queue in IndexedDB (database `photo-academy-uploads`). Browser only: call it from an effect or handler. */
export function idbStore(): QueueStore {
  const db = createStore('photo-academy-uploads', 'queue')
  const changed = () => void window.dispatchEvent(new Event(QUEUE_EVENT))
  return {
    get: (id) => get<QueueItem>(id, db),
    set: async (id, item) => (await set(id, item, db), changed()),
    del: async (id) => (await del(id, db), changed()),
    values: () => values<QueueItem>(db),
  }
}

/** Adds a processed Shot. The EXIF is parsed against the whitelist first: a location key throws and nothing is stored. */
export async function enqueue(store: QueueStore, input: EnqueueInput, now: number): Promise<QueueItem> {
  const item: QueueItem = {
    id: crypto.randomUUID(),
    owner: input.owner,
    createdAt: now,
    full: input.full,
    thumb: input.thumb,
    exif: exifSchema.parse(input.exif),
    links: input.links,
    ...(input.isShared ? { isShared: true } : {}), // absent means private, so a private item stays the pre-E1 shape
    ...(input.pairWith ? { pairWith: input.pairWith } : {}),
    state: 'processed',
    attempts: 0,
  }
  await store.set(item.id, item)
  return item
}

/**
 * Enqueues inputs in order and stops at the first failed write (or invalid EXIF). Returns the indices of the inputs
 * that were saved, so the caller can keep the rest; an input is never written twice.
 */
export async function enqueueAll(store: QueueStore, inputs: EnqueueInput[], now: number): Promise<{ saved: number[]; failed: boolean }> {
  const saved: number[] = []
  for (const [i, input] of inputs.entries()) {
    try {
      await enqueue(store, input, now)
    } catch {
      return { saved, failed: true }
    }
    saved.push(i)
  }
  return { saved, failed: false }
}

/** This owner's items, oldest first, failed ones included (so the sheet can offer Retry and Discard). */
export async function pending(store: QueueStore, owner: string): Promise<QueueItem[]> {
  return (await store.values()).filter((i) => i.owner === owner).sort((a, b) => a.createdAt - b.createdAt)
}

/** Puts a failed item back to `processed` with fresh signing state; any other item is left alone. */
export async function retry(store: QueueStore, id: string): Promise<void> {
  const item = await store.get(id)
  if (item?.state !== 'failed') return
  const { owner, createdAt, full, thumb, exif, links, isShared, pairWith } = item
  await store.set(id, { id, owner, createdAt, full, thumb, exif, links, isShared, ...(pairWith ? { pairWith } : {}), state: 'processed', attempts: 0 })
}

/** Removes an item. The original photo stays on the device. */
export async function discard(store: QueueStore, id: string): Promise<void> {
  await store.del(id)
}
