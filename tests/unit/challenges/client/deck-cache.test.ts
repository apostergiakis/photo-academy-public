import { beforeEach, describe, expect, it } from 'vitest'
import {
  cacheOwnDecks, clearDecks, forgetOthers, forgetOwner, lastOwner, readOwnDecks, rememberOwner,
} from '@/domains/challenges/client/deck-cache'
import type { SpinDeck } from '@/domains/challenges/domain/spin-decks'
import { ANN, BOB, memoryDeckStore } from './support'

// Red first: src/domains/challenges/client/deck-cache.ts does not exist yet (S7); fails at import resolution.
// Assumed seam: DeckCacheStore { get(key), set(key, value), del(key), keys() } over IndexedDB `photo-academy-decks`;
// every function takes the store first, like the shots queue.
const deck = (slug: string): SpinDeck => ({ slug, title: slug, summary: '', kind: 'prompt', prompts: [{ key: 'a', text: 'A' }] })
let store = memoryDeckStore()
beforeEach(() => { store = memoryDeckStore() })

describe('own deck cache', () => {
  it("reads back the owner's decks after caching them", async () => {
    await cacheOwnDecks(store, ANN, [deck('mine'), deck('also-mine')])
    expect((await readOwnDecks(store, ANN)).map((d) => d.slug)).toEqual(['mine', 'also-mine'])
  })

  it("returns [] for another owner: a different account's decks are never read back", async () => {
    await cacheOwnDecks(store, ANN, [deck('mine')])
    expect(await readOwnDecks(store, BOB)).toEqual([])
  })

  it('returns [] when nothing was cached', async () => expect(await readOwnDecks(store, ANN)).toEqual([]))

  it('keeps one entry per owner: caching again replaces, and owners do not overwrite each other', async () => {
    await cacheOwnDecks(store, ANN, [deck('one')])
    await cacheOwnDecks(store, BOB, [deck('bobs')])
    await cacheOwnDecks(store, ANN, [deck('two')])
    expect((await readOwnDecks(store, ANN)).map((d) => d.slug)).toEqual(['two'])
    expect((await readOwnDecks(store, BOB)).map((d) => d.slug)).toEqual(['bobs'])
  })

  it('forgetOthers(owner) removes every other owner and keeps that owner', async () => {
    await cacheOwnDecks(store, ANN, [deck('mine')])
    await cacheOwnDecks(store, BOB, [deck('bobs')])
    await forgetOthers(store, ANN)
    expect((await readOwnDecks(store, ANN)).map((d) => d.slug)).toEqual(['mine'])
    expect(await readOwnDecks(store, BOB)).toEqual([])
  })

  it('forgetOthers leaves the remembered last owner alone', async () => {
    await rememberOwner(store, ANN)
    await cacheOwnDecks(store, BOB, [deck('bobs')])
    await forgetOthers(store, ANN)
    expect(await lastOwner(store)).toBe(ANN)
  })

  it('clearDecks empties every owner', async () => {
    await cacheOwnDecks(store, ANN, [deck('mine')])
    await cacheOwnDecks(store, BOB, [deck('bobs')])
    await clearDecks(store)
    expect(await readOwnDecks(store, ANN)).toEqual([])
    expect(await readOwnDecks(store, BOB)).toEqual([])
  })
})

describe('last known owner', () => {
  it('is null until remembered', async () => expect(await lastOwner(store)).toBeNull())

  it('remembers the owner, and a newer owner replaces it', async () => {
    await rememberOwner(store, ANN)
    expect(await lastOwner(store)).toBe(ANN)
    await rememberOwner(store, BOB)
    expect(await lastOwner(store)).toBe(BOB)
  })

  it('forgetOwner clears it', async () => {
    await rememberOwner(store, ANN)
    await forgetOwner(store)
    expect(await lastOwner(store)).toBeNull()
  })

  it('is not a deck entry: remembering an owner gives that owner no decks', async () => {
    await rememberOwner(store, ANN)
    expect(await readOwnDecks(store, ANN)).toEqual([])
  })
})
