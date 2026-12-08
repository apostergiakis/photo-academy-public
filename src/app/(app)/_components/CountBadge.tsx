import styles from './shell.module.css'

/** A small count pill with a visually hidden ", n noun" for the link's name. Nothing at zero, null or a bad count. */
export function CountBadge({ count, one, other }: { count: number | null; one: string; other: string }) {
  if (count === null || !Number.isInteger(count) || count < 1) return null
  return (
    <span className={styles.badge}>
      <span aria-hidden="true">{count}</span>
      <span className={styles.visuallyHidden}>
        , {count} {count === 1 ? one : other}
      </span>
    </span>
  )
}
