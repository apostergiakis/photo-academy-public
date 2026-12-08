import Link from 'next/link'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { PagerLink } from '../domain/page-model'
import styles from './learn.module.css'

// While a drill is open the next link reads "Skip to ..." (nudge, not a gate); Back to Learn leaves the sequence, so it keeps its word.
const SKIP = { 'Next lesson': 'Skip to next lesson', 'Next course': 'Skip to next course' } as const

function Item({ link, side, quiet }: { link: PagerLink; side: 'prev' | 'next'; quiet?: boolean }) {
  const icon = { 'aria-hidden': true, size: 16, strokeWidth: 1.75 } as const
  return (
    <li className={side === 'next' ? (quiet ? `${styles.pagerNext} ${styles.pagerQuiet}` : styles.pagerNext) : undefined}>
      <Link href={link.href} className={styles.pagerItem}>
        {side === 'prev' && <ChevronLeft {...icon} />}
        <span className={styles.pagerText}>
          {link.title === null ? (
            <span className={styles.pagerTitle}>{link.label}</span>
          ) : (
            <>
              <span className={styles.pagerDir}>{quiet && (link.label === 'Next lesson' || link.label === 'Next course') ? SKIP[link.label] : link.label}</span>
              <span className={styles.srOnly}>: </span>
              <span className={styles.pagerTitle}>{link.title}</span>
            </>
          )}
        </span>
        {side === 'next' && <ChevronRight {...icon} />}
      </Link>
    </li>
  )
}

/** Previous and next navigation at the end of a lesson or drill page; renders nothing when both are null. */
export function LessonPager({ prev, next, quietNext }: { prev: PagerLink | null; next: PagerLink | null; quietNext?: boolean }) {
  if (!prev && !next) return null
  return (
    <nav aria-label="Previous and next" className={styles.pager}>
      <ul>
        {prev && <Item link={prev} side="prev" />}
        {next && <Item link={next} side="next" quiet={quietNext} />}
      </ul>
    </nav>
  )
}
