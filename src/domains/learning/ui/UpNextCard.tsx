import Link from 'next/link'
import type { NextUp } from '../domain/progress'
import { shotsToGoLabel } from '../domain/progress'
import { ThumbStrip, type Thumb } from './ThumbStrip'
import styles from './progress.module.css'

/** Compact sidebar card for the next assignment; the title link covers the whole card. */
export function UpNextCard({ next, slots, posted }: { next: NextUp; slots: Thumb[]; posted: number }) {
  const { assignment } = next
  return (
    <section aria-label="Up next" className={styles.upNext}>
      <Link href={assignment.href}>{assignment.title}</Link>
      <p className={styles.upNextMeta}>
        {next.practise ? 'Practise before moving on' : assignment.kindLabel} · {shotsToGoLabel(posted, assignment.shotsRequired)}
      </p>
      <ThumbStrip slots={slots} small max={6} />
    </section>
  )
}
