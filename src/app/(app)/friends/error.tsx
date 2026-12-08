'use client'

import styles from '../page.module.css'

// The strings equal FRIENDS_PAGE_COPY.errorHeading / errorLine / retry. They are written out because a client file
// cannot import the identity barrel (it re-exports server modules) and client.ts is pinned to the zone helpers.
export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <>
      <h1>Couldn&apos;t load your friends</h1>
      <p className={styles.lead}>Something went wrong loading Friends. Try again.</p>
      <div className={styles.errorActions}>
        <button type="button" className={styles.button} onClick={reset}>
          Try again
        </button>
      </div>
    </>
  )
}
