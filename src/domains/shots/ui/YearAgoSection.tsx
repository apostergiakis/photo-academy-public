import { Repeat } from 'lucide-react'
import Link from 'next/link'
import { useId } from 'react'
import { YEAR_AGO_COPY as COPY, reshootHref } from '../domain/year-ago'
import { lessonThumbName, shotDate, shotHref } from '../domain/walls'
import archive from './archive.module.css'
import { PairThumb } from './PairThumb'
import styles from './shots-ui.module.css'

/** One card shot: `title` is its assignment title or "Your shot". */
export type YearAgoItem = { id: string; takenAt: string | null; createdAt: string; thumbUrl: string | null; title: string }

/** The My shots "A year ago" card: up to 3 shots, each with Reshoot; nothing when empty. */
export function YearAgoSection({ items }: { items: YearAgoItem[] }) {
  const titleId = useId()
  if (items.length === 0) return null
  return (
    <section aria-labelledby={titleId}>
      <h2 id={titleId} className={styles.h2}>
        {COPY.heading}
      </h2>
      <p className={archive.none}>{COPY.lead}</p>
      <ul aria-label={COPY.listLabel} className={archive.yearAgo}>
        {items.map((s) => {
          const name = lessonThumbName(s.title, shotDate(s))
          return (
            <li key={s.id}>
              <Link href={shotHref(s.id, '/shots')} aria-label={name} className={styles.thumb}>
                <PairThumb alt={name} thumbUrl={s.thumbUrl} words />
              </Link>
              <span aria-hidden="true" className={archive.yearAgoCaption}>
                {s.title}
              </span>
              <Link href={reshootHref(s.id)} scroll={false} aria-label={COPY.reshootName(name)} className={styles.delete}>
                <Repeat aria-hidden="true" size={18} strokeWidth={1.75} />
                {COPY.reshoot}
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
