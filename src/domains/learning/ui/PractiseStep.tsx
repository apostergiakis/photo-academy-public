import type { ReactNode } from 'react'
import Link from 'next/link'
import { Check } from 'lucide-react'
import type { AssignmentItem } from '../domain/page-model'
import { FriendsLink, type Friends } from './FriendsLink'
import { ThumbStrip, type Thumb } from './ThumbStrip'
import styles from './learn.module.css'

/** The lesson's closing step: one drill card (the first open drill), links to the others, then Mark as read. Nudges, never gates. */
export function PractiseStep({ drills, slots, markRead, friends }: { drills: AssignmentItem[]; slots: Record<string, Thumb[]>; markRead?: ReactNode; friends?: Friends }) {
  const card = drills.find((d) => !d.complete) ?? drills[0]
  if (!card) return null
  const more = drills.filter((d) => d !== card)
  // A missing entry is 0 posted: every required slot renders empty.
  const strip = Array.from({ length: card.shotsRequired }, (_, i): Thumb => slots[card.slug]?.[i] ?? null)
  const posted = strip.filter((t) => t !== null).length
  return (
    <section id="practise" aria-labelledby="practise-heading" className={styles.practise}>
      <h2 id="practise-heading" className={styles.h2}>
        Now practise it
      </h2>
      <div className={styles.drillCard}>
        <h3 className={styles.drillTitle}>{card.title}</h3>
        <p className={styles.meta}>
          Drill · {posted} of {card.shotsRequired} {card.shotsRequired === 1 ? 'shot' : 'shots'}
          {card.complete && (
            <>
              {' · '}
              <Check aria-hidden="true" size={14} strokeWidth={1.75} className={styles.inlineIcon} /> Complete
            </>
          )}
        </p>
        <ThumbStrip slots={strip} />
        <div className={styles.drillActions}>
          <Link href={card.href} className={card.complete ? styles.practiseBtn : `${styles.practiseBtn} ${styles.practiseBtnPrimary}`}>
            Open drill
            <span className={styles.srOnly}>{`: ${card.title}`}</span>
          </Link>
        </div>
        <FriendsLink friends={friends} slug={card.slug} />
      </div>
      {more.length > 0 && (
        <p className={`${styles.meta} ${styles.moreLine}`}>
          And {more.length} more:{' '}
          {more.map((d, i) => (
            <span key={d.slug}>
              {i > 0 && ', '}
              <Link href={d.href}>{d.title}</Link>
              {d.complete && ' (Complete)'}
            </span>
          ))}
        </p>
      )}
      {markRead && <div className={styles.practiseMark}>{markRead}</div>}
    </section>
  )
}
