'use client'

import Link from 'next/link'
import { DECK_COPY } from '@/domains/challenges/client'
import styles from '../../../page.module.css'

export default function DeckError({ reset }: { error: Error; reset: () => void }) {
  return (
    <>
      <h1>{DECK_COPY.errorTitle}</h1>
      <p className={styles.lead}>{DECK_COPY.errorLead}</p>
      <div className={styles.errorActions}>
        <button type="button" className={styles.button} onClick={reset}>
          {DECK_COPY.tryAgain}
        </button>
        <Link href="/spin/decks" className={styles.link}>
          {DECK_COPY.backToDecks}
        </Link>
      </div>
    </>
  )
}
