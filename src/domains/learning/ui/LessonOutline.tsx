import { Fragment } from 'react'
import Link from 'next/link'
import { Award, Camera, Check, Flag } from 'lucide-react'
import type { AssignmentItem } from '../domain/page-model'
import { FrameSlots } from './FrameSlots'
import { FriendsLink, type Friends } from './FriendsLink'
import { ListRow } from './ListRow'
import styles from './learn.module.css'

// The tick is a shape plus a word, after the link (never inside it), so link names stay the titles.
const Tick = ({ word }: { word: string }) => (
  <>
    {' · '}
    <Check aria-hidden="true" size={14} strokeWidth={1.75} className={styles.inlineIcon} /> {word}
  </>
)

// `drill` is where Practise goes; the row's title link still opens the lesson.
type Full = {
  variant: 'full'
  upNext?: { href: string; action: 'Start' | 'Continue' | 'Practise'; drill?: { href: string; title: string } } | null
  lessons: { slug: string; href: string; title: string; readingLabel: string; read: boolean; assignments: AssignmentItem[]; drillsDone: number; drillsTotal: number; milestones: AssignmentItem[] }[]
}
type Compact = { variant: 'compact'; lessons: { href: string; title: string; current: boolean; read: boolean }[] }

/** Full: course page lessons with nested assignments. Compact: the lesson page's course outline nav. */
export function LessonOutline(props: Full | Compact) {
  if (props.variant === 'compact') {
    return (
      <nav aria-label="Course outline" className={styles.compact}>
        <ol role="list">
          {props.lessons.map((l) => (
            <li key={l.href}>
              <Link href={l.href} aria-current={l.current ? 'page' : undefined}>
                {l.title}
              </Link>
              {l.read && (
                <>
                  <Check aria-hidden="true" size={14} strokeWidth={1.75} />
                  <span className={styles.srOnly}>Read</span>
                </>
              )}
            </li>
          ))}
        </ol>
      </nav>
    )
  }
  const { upNext } = props
  return (
    <ol aria-labelledby="lessons-heading" role="list" className={styles.lessons}>
      {props.lessons.map((l, i) => {
        const isUpNext = upNext?.href === l.href
        // Unread: number ring. Read with a drill open: half ring, number kept. Read and done (or no drill): tick disc.
        const half = l.read && l.drillsDone < l.drillsTotal
        const done = l.read && !half
        const marker = [styles.marker, half && styles.markerHalf, done && styles.markerDone, isUpNext && !l.read && styles.markerUpNext].filter(Boolean).join(' ')
        return (
          <Fragment key={l.slug}>
            <li>
              <ListRow
                href={l.href}
                title={l.title}
                marker={
                  <span aria-hidden="true" className={marker}>
                    {done ? <Check size={16} strokeWidth={2.25} aria-hidden="true" /> : i + 1}
                  </span>
                }
                meta={
                  <>
                    {isUpNext && <span className={styles.upNextWord}>Up next</span>}
                    {isUpNext && ' · '}
                    {l.readingLabel}
                    {!l.read && <span className={styles.srOnly}> · Not read yet</span>}
                    {l.read && <Tick word="Read" />}
                    {l.read && l.drillsTotal > 0 && ` · ${l.drillsTotal === 1 ? 'Drill' : 'Drills'} ${l.drillsDone} of ${l.drillsTotal} done`}
                  </>
                }
                action={isUpNext ? { label: upNext.action, href: upNext.drill?.href ?? l.href, title: upNext.drill?.title } : undefined}
              />
              {l.assignments.length > 0 && <AssignmentList items={l.assignments} withKind />}
            </li>
            {l.milestones.map((m) => {
              const Icon = KIND_ICON[m.kind]
              return (
                <li key={m.slug}>
                  <ListRow
                    href={m.href}
                    title={m.title}
                    marker={<Icon aria-hidden="true" size={20} strokeWidth={1.75} className={styles.milestoneIcon} />}
                    meta={
                      <>
                        {`${m.kindLabel} · ${m.shotsLabel}`}
                        {m.complete && <Tick word="Complete" />}
                      </>
                    }
                  >
                    <FrameSlots size="small" count={m.shotsRequired} />
                  </ListRow>
                </li>
              )
            })}
          </Fragment>
        )
      })}
    </ol>
  )
}

const KIND_ICON = { drill: Camera, checkpoint: Flag, capstone: Award } as const

/** Assignment rows with small frame slots; `withKind` prefixes the meta with the kind word; `friends` adds the Everyone link under a row. */
export function AssignmentList({ items, withKind, friends }: { items: AssignmentItem[]; withKind?: boolean; friends?: Friends }) {
  return (
    <ul role="list" className={styles.assignments}>
      {items.map((a) => {
        const Icon = KIND_ICON[a.kind]
        return (
          <ListRow
            as="li"
            key={a.slug}
            href={a.href}
            title={a.title}
            marker={<Icon aria-hidden="true" size={20} strokeWidth={1.75} className={styles.kindIcon} />}
            meta={
              <>
                {withKind ? `${a.kindLabel} · ${a.shotsLabel}` : a.shotsLabel}
                {a.complete && <Tick word="Complete" />}
              </>
            }
          >
            <FrameSlots size="small" count={a.shotsRequired} />
            <FriendsLink friends={friends} slug={a.slug} small />
          </ListRow>
        )
      })}
    </ul>
  )
}
