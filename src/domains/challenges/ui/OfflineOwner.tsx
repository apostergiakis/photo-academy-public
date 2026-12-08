'use client'

import { useEffect } from 'react'
import { cacheOwnDecks, forgetOthers, idbDeckStore, rememberOwner } from '../client/deck-cache'
import type { SpinDeck } from '../domain/spin-decks'

/**
 * Mounted in the signed-in layout, where the user is verified server-side: remembers who is signed in on this device
 * (so the offline page can save spins for them) and drops any other account's cached decks. Renders nothing.
 */
export function OfflineOwner({ userId }: { userId: string }) {
  useEffect(() => {
    const store = idbDeckStore()
    void rememberOwner(store, userId).then(() => forgetOthers(store, userId)).catch(() => {}) // best effort: offline spins still work for the signed-in page
  }, [userId])
  return null
}

/** Keeps this owner's own decks on the device for the offline spinner. Renders nothing. */
export function OwnDeckCache({ owner, decks }: { owner: string; decks: readonly SpinDeck[] }) {
  useEffect(() => {
    void cacheOwnDecks(idbDeckStore(), owner, decks).catch(() => {})
  }, [owner, decks])
  return null
}
