'use client'

import Link from 'next/link'
import styles from '../page.module.css'

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <>
      <h1>Couldn&apos;t load your shots</h1>
      <p className={styles.lead}>Something went wrong loading My shots. Try again, or go to Learn.</p>
      <button type="button" className={styles.button} onClick={reset} style={{ marginTop: 24 }}>
        Try again
      </button>
      <br />
      <Link href="/learn" className={styles.link}>
        Go to Learn
      </Link>
    </>
  )
}
