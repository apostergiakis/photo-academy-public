import styles from './shell.module.css'

/** An 8 px dot plus a visually hidden ", unread" for the link's name. Nothing unless unread is true (a failed read, null, hides it). */
export function UnreadDot({ unread }: { unread: boolean | null }) {
  if (unread !== true) return null
  return (
    <>
      <span className={styles.dot} aria-hidden="true" />
      <span className={styles.visuallyHidden}>, unread</span>
    </>
  )
}
