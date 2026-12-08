'use client'

import { BOARD_COPY } from '@/domains/challenges/client'
import styles from '../../../page.module.css'

export default function Error({ reset }: { error: Error; reset: () => void }) {
  const c = BOARD_COPY.join.errorPage
  return (
    <>
      <h1>{c.heading}</h1>
      <p className={styles.lead}>{c.lead}</p>
      <button type="button" className={styles.button} onClick={reset} style={{ marginTop: 24 }}>
        {c.tryAgain}
      </button>
    </>
  )
}
