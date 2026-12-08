import Link from 'next/link'
import type { BookmarkItem } from '../domain/bookmarks'
import styles from './learn.module.css'

/** Learn home Bookmarks section, newest first; renders nothing when the learner has none. */
export function BookmarkList({ items }: { items: BookmarkItem[] }) {
  if (items.length === 0) return null
  return (
    <section aria-labelledby="bookmarks-heading" className={styles.bookmarks}>
      <h2 id="bookmarks-heading" className={styles.h2}>
        Bookmarks
      </h2>
      <ul aria-labelledby="bookmarks-heading">
        {items.map((b) => (
          <li key={b.slug} className={styles.bookmarkRow}>
            <Link href={b.href}>{b.title}</Link>
            <span className={styles.bookmarkCourse}>{b.courseTitle}</span>
          </li>
        ))}
      </ul>
    </section>
  )
}
