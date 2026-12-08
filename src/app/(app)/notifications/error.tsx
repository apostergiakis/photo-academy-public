'use client'

import styles from '../page.module.css'

// The strings equal NOTIFICATION_LIST_COPY.errorHeading / errorLine / retry; written out because a client file cannot import the
// identity barrel (it re-exports server modules).
export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <>
      <h1>Couldn&apos;t load your notifications</h1>
      <p className={styles.lead}>Check your connection, then try again.</p>
      <div className={styles.errorActions}>
        <button type="button" className={styles.button} onClick={reset}>
          Try again
        </button>
      </div>
    </>
  )
}
