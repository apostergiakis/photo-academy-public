import Link from 'next/link'
import type { NextUp } from '../domain/progress'
import { shotsToGoLabel } from '../domain/progress'
import { ThumbStrip, type Thumb } from './ThumbStrip'
import styles from './progress.module.css'

/** Learn home card for the next assignment: title, meta, frame slots, Open and Read lesson links. */
export function ContinueCard({ next, slots, posted }: { next: NextUp; slots: Thumb[]; posted: number }) {
  const { assignment, lesson, courseTitle } = next
  return (
    <section aria-label="Continue" className={styles.continue}>
      <h2>{assignment.title}</h2>
      <p className={styles.continueMeta}>
        {next.practise && 'Practise before moving on · '}
        {courseTitle} · {assignment.kindLabel} · {shotsToGoLabel(posted, assignment.shotsRequired)}
      </p>
      <ThumbStrip slots={slots} />
      <div className={styles.actions}>
        <Link href={assignment.href} className={`${styles.btn} ${styles.btnPrimary}`}>
          Open {assignment.kindLabel.toLowerCase()}
        </Link>
        {lesson && (
          <Link href={lesson.href} className={styles.btn}>
            Read lesson
          </Link>
        )}
      </div>
    </section>
  )
}
