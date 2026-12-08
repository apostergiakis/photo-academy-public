import { createStore, del, get, keys, set } from 'idb-keyval'
import { z } from 'zod'
import type { SpinDeck } from '../domain/spin-decks'

/** The storage seam: IndexedDB in the browser, a Map in tests. */
export type DeckCacheStore = {
  get(key: string): Promise<unknown>
  set(key: string, value: unknown): Promise<void>
  del(key: string): Promise<void>
  keys(): Promise<string[]>
}

// One entry per owner, keyed `owner:<id>`, so a different account's decks are never read back. `last-owner` shares the
// database but is not a deck entry.
const LAST_OWNER = 'last-owner'
const ownerKey = (owner: string) => `owner:${owner}`

/** The deck cache in IndexedDB (database `photo-academy-decks`). Browser only. */
export function idbDeckStore(): DeckCacheStore {
  const db = createStore('photo-academy-decks', 'decks')
  return {
    get: (key) => get(key, db),
    set: (key, value) => set(key, value, db),
    del: (key) => del(key, db),
    keys: async () => (await keys(db)).filter((k): k is string => typeof k === 'string'),
  }
}

/** Replaces this owner's cached own decks. */
export const cacheOwnDecks = (store: DeckCacheStore, owner: string, decks: readonly SpinDeck[]) =>
  store.set(ownerKey(owner), { owner, decks, savedAt: Date.now() })

const entrySchema = z.object({
  owner: z.string(),
  decks: z.array(z.object({
    slug: z.string(),
    title: z.string(),
    summary: z.string(),
    kind: z.enum(['prompt', 'modifier']),
    prompts: z.array(z.object({ key: z.string(), text: z.string(), lessonSlug: z.string().optional() })),
  })),
})

/** This owner's cached decks; another owner's entry, or a malformed one, reads as none. */
export async function readOwnDecks(store: DeckCacheStore, owner: string): Promise<SpinDeck[]> {
  const entry = entrySchema.safeParse(await store.get(ownerKey(owner)))
  return entry.success && entry.data.owner === owner ? entry.data.decks : []
}

const deckKeys = async (store: DeckCacheStore) => (await store.keys()).filter((k) => k.startsWith('owner:'))

/** Removes every owner's cached decks (the last owner stays: see `forgetOwner`). */
export async function clearDecks(store: DeckCacheStore): Promise<void> {
  await Promise.all((await deckKeys(store)).map((k) => store.del(k)))
}

/** Removes every owner's cached decks except this one's. */
export async function forgetOthers(store: DeckCacheStore, owner: string): Promise<void> {
  await Promise.all((await deckKeys(store)).filter((k) => k !== ownerKey(owner)).map((k) => store.del(k)))
}

/** Remembers who last signed in here, so the offline page can save spins for them. Call it only from a page that verified the user. */
export const rememberOwner = (store: DeckCacheStore, owner: string) => store.set(LAST_OWNER, owner)
export const forgetOwner = (store: DeckCacheStore) => store.del(LAST_OWNER)

export async function lastOwner(store: DeckCacheStore): Promise<string | null> {
  const v = await store.get(LAST_OWNER)
  return typeof v === 'string' ? v : null
}

/**
 * Clears the cached decks and the last owner when logging out. Never rejects and never waits longer than `timeoutMs`,
 * so the Log out form always submits.
 */
export async function clearOnSignOut(deps: {
  clearDecks: () => Promise<unknown>
  forgetOwner: () => Promise<unknown>
  timeoutMs?: number
}): Promise<void> {
  const run = (f: () => Promise<unknown>) => Promise.resolve().then(f).catch(() => {})
  await Promise.race([
    Promise.all([run(deps.clearDecks), run(deps.forgetOwner)]),
    new Promise((resolve) => setTimeout(resolve, deps.timeoutMs ?? 1000)),
  ])
}
