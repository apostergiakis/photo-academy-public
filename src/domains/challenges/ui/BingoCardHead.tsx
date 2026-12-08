'use client'

import { useState } from 'react'
import { announcement, type BingoCard } from '../domain/bingo-grid-model'
import styles from './boards.module.css'

/**
 * The card's headline, summary, help line and live region (design spec B7 §4). It is the one client part of the card: after a
 * refresh it compares the previous marks with the new ones, announces a new mark once, and fades a new headline in.
 */
export function BingoCardHead({ card, marksFailed }: { card: BingoCard; marksFailed: boolean }) {
  // A failed read has no marks to compare with, so the next good one must not announce them all.
  const shown = marksFailed ? null : card
  const [seen, setSeen] = useState(shown)
  const [message, setMessage] = useState('')
  const [fresh, setFresh] = useState(false)
  if (seen !== shown) {
    // Adjusting state while rendering: the card prop is new after each refresh, and nothing here needs an effect.
    setSeen(shown)
    setMessage(shown ? (announcement(seen, shown) ?? '') : '')
    setFresh(shown !== null && seen !== null && shown.headline !== null && shown.headline !== seen.headline)
  }
  return (
    <>
      {!marksFailed && card.headline && (
        <p key={card.headline} className={`${styles.bingoHeadline} ${fresh ? styles.fresh : ''}`}>
          {card.headline}
        </p>
      )}
      {!marksFailed && <p className={styles.bingoSummary}>{card.summary}</p>}
      {card.help && <p className={styles.bingoHelp}>{card.help}</p>}
      <p role="status" aria-atomic="true" className={styles.srOnly}>
        {message}
      </p>
    </>
  )
}
