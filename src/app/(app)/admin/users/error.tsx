'use client'

import Link from 'next/link'
import styles from '../../page.module.css'

// Strings inline, as the other error boundaries: a client file here cannot import the identity index (it holds server-only modules).
export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <>
      <h1>Couldn&apos;t load accounts</h1>
      <p className={styles.lead}>Something went wrong loading the accounts. Try again, or go back to Me.</p>
      <button type="button" className={styles.button} onClick={reset} style={{ marginTop: 24 }}>
        Try again
      </button>
      <br />
      <Link href="/me" className={styles.link}>
        Back to Me
      </Link>
    </>
  )
}
