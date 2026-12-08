import { ChevronRight } from 'lucide-react'
import Link from 'next/link'
import { RHYTHM_COPY, rhythmLabel, type RhythmWeeks } from '../domain/rhythm'
import styles from './rhythm.module.css'

export type RhythmProps = {
  weeks: RhythmWeeks
  count: 0 | 1 | 2 | 3 | 4
  /** Learn home passes `/shots`; with count 1 to 4 the whole line links there. */
  href?: string
  /** The zero-state link, composed by the route from the Up next loader. */
  next?: { href: string; title: string } | null
}

/** One line: four weekly dots (oldest first) and "N of the last 4 weeks"; the dots are decoration, the text is read once. */
export function Rhythm({ weeks, count, href, next }: RhythmProps) {
  const dots = (
    <span aria-hidden="true" className={styles.dots}>
      {weeks.map((filled, i) => (
        <span key={i} data-filled={filled} className={styles.dot} />
      ))}
    </span>
  )
  const label = rhythmLabel(count)
  if (href && count >= 1) {
    return (
      <p className={styles.line}>
        <Link href={href} className={styles.link}>
          {dots}
          <span className={styles.text}>{label}</span>
          <span className={styles.srOnly}>{RHYTHM_COPY.hiddenSuffix}</span>
          <ChevronRight aria-hidden="true" size={16} strokeWidth={1.75} />
        </Link>
      </p>
    )
  }
  return (
    <p className={styles.line}>
      {dots}
      <span>{label}</span>
      {count === 0 && next && (
        <>
          <span aria-hidden="true">·</span>
          <Link href={next.href} className={styles.next}>
            {RHYTHM_COPY.upNext}
            {next.title}
          </Link>
        </>
      )}
    </p>
  )
}
