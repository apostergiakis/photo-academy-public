import { ImageOff } from 'lucide-react'
import Link from 'next/link'
import { RECENT_COPY, type RecentItem } from '../domain/everyone'
import styles from './shots-ui.module.css'

/** Learn home: a sideways strip of friends' newest shared Shots, each captioned with its drill; nothing at all when empty (spec E7). */
export function RecentlyShared({ items }: { items: RecentItem[] }) {
  if (items.length === 0) return null
  return (
    <section aria-labelledby="recent-heading">
      <h2 id="recent-heading" className={styles.stripHeading}>
        {RECENT_COPY.heading}
      </h2>
      {/* role="list" keeps list semantics in Safari with list-style: none. */}
      <ul role="list" aria-labelledby="recent-heading" className={styles.strip}>
        {items.map((s) => (
          <li key={s.id} className={styles.stripItem}>
            <figure className={styles.wallFigure}>
              <Link href={s.href} className={styles.thumb}>
                {s.thumbUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element -- signed R2 URL, never proxied through next/image
                  <img src={s.thumbUrl} alt={s.name} loading="lazy" decoding="async" />
                ) : (
                  <span className={styles.missing}>
                    <ImageOff aria-hidden="true" size={20} strokeWidth={1.75} />
                    <span aria-hidden="true">Image unavailable</span>
                    <span className={styles.srOnly}>{s.name}, image unavailable</span>
                  </span>
                )}
              </Link>
              <figcaption className={styles.caption}>{s.caption}</figcaption>
            </figure>
          </li>
        ))}
      </ul>
    </section>
  )
}
