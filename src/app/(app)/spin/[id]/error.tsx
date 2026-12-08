'use client'

import Link from 'next/link'
import styles from '../../page.module.css'

// Client component: the copy is inline because the challenges barrel pulls server-only modules.
export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <>
      <h1>Couldn&apos;t load this spin</h1>
      <p className={styles.lead}>Something went wrong loading this spin. Try again, or go back to Spin.</p>
      <button type="button" className={styles.button} onClick={reset} style={{ marginTop: 24 }}>
        Try again
      </button>
      <br />
      <Link href="/spin" className={styles.link}>
        Back to Spin
      </Link>
    </>
  )
}
