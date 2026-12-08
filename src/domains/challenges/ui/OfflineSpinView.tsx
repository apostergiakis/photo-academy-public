'use client'

import { useEffect, useId, useState, useSyncExternalStore } from 'react'
import { idbDeckStore, lastOwner, readOwnDecks } from '../client/deck-cache'
import type { SpinDeck } from '../domain/spin-decks'
import { offlineLead } from '../domain/spin-model'
import { SpinView } from './SpinView'
import styles from './spin.module.css'

const noSubscribe = () => () => {}

/**
 * The spinner on the offline page: built-in decks from the page, plus the last signed-in account's own decks from
 * this device. Rendered only after hydration, so a page whose scripts are not cached shows the plain message and no
 * dead buttons.
 */
export function OfflineSpinView({ decks, lessonTitles }: { decks: readonly SpinDeck[]; lessonTitles: Readonly<Record<string, string>> }) {
  const hydrated = useSyncExternalStore(noSubscribe, () => true, () => false)
  const [own, setOwn] = useState<SpinDeck[]>([])
  const headingId = useId()

  useEffect(() => {
    let live = true
    const store = idbDeckStore()
    lastOwner(store)
      .then((owner) => (owner ? readOwnDecks(store, owner) : []))
      .then((found) => live && setOwn(found))
      .catch(() => {}) // IndexedDB unavailable: built-in decks only
    return () => {
      live = false
    }
  }, [])

  if (!hydrated) return null
  return (
    <section aria-labelledby={headingId} className={styles.offline}>
      <h2 id={headingId}>
        Spin a <em>challenge</em>
      </h2>
      <p className={styles.offlineLead}>{offlineLead(own.length)}</p>
      <SpinView owner={null} offline decks={[...decks, ...own]} lessonTitles={lessonTitles} />
    </section>
  )
}
