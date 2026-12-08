import type { ReactNode } from 'react'
import { ChevronLeft } from 'lucide-react'
import Link from 'next/link'
import { PAIRS_COPY, pairsModel, pickEmptyView, pickLead, type ShotPair } from '../domain/pairs'
import { archiveCountLabel, archiveFilterHref, type ArchiveFilters } from '../domain/archive'
import { SHARING_COPY } from '../domain/sharing'
import { createPairAction } from '../server/pairs-actions'
import { KIND_LABEL, type Destination } from '../domain/upload-sheet-model'
import styles from './archive.module.css'
import { EscapeTo } from './EscapeTo'
import { PairPickGrid } from './PairPickGrid'
import { PairsSection } from './PairsSection'
import shotsUi from './shots-ui.module.css'
import { ThumbGrid, type WallItem } from './ThumbGrid'
import { YearAgoSection, type YearAgoItem } from './YearAgoSection'

export type ArchiveViewProps = {
  items: WallItem[]
  /** All the viewer's Shots, not just the filtered ones. */
  total: number
  /** False when the count query failed and `total` is only the filtered length. */
  totalKnown: boolean
  filters: ArchiveFilters
  courses: { slug: string; title: string }[]
  destinations: Destination[]
  /** Pick mode (P3): the source shot and its date label. */
  pairWith?: { id: string; date: string } | null
  pairs?: ShotPair[]
  pairsFailed?: boolean
  /** P4: the "A year ago" card items; never shown in pick mode. */
  yearAgo?: YearAgoItem[]
  /** P5: the rhythm line, composed by the route; shown under the count, never in pick mode or on the empty archive. */
  rhythm?: ReactNode
  /** B6: the viewer's Boards for the Board filter, open first then closed; none or absent = no select. */
  boards?: { id: string; name: string; closed: boolean }[]
}

const COPY = {
  none: 'No shots match these filters.',
  empty: 'No shots yet. Post your first shot for a drill and it shows here.',
  post: 'Post your first shot',
  clear: 'Clear filters',
}

/** `/shots`: count line, the rhythm line, the A year ago card, the Pairs block, GET filter form (Apply, no auto-submit; the URL is the state) and the grid, or the empty and no-match blocks; with `pairWith` it is the pick mode of "Pair with…". */
export function ArchiveView({ items, total, totalKnown, filters, courses, destinations, pairWith = null, pairs, pairsFailed = false, yearAgo = [], rhythm, boards = [] }: ArchiveViewProps) {
  const shared = filters.shared ?? false
  const filtered = filters.course !== null || filters.assignment !== null || filters.device !== null || !!filters.board || shared
  const onlyShared = shared && filters.course === null && filters.assignment === null && filters.device === null && !filters.board
  if (total === 0) {
    return (
      <>
        <h1>My shots</h1>
        <p className={`${styles.none} ${styles.top}`}>{COPY.empty}</p>
        <Link href="?post" scroll={false} className={`${styles.link} ${styles.start}`}>
          {COPY.post}
        </Link>
      </>
    )
  }
  const groups = [...new Set(destinations.map((d) => d.courseTitle))]
  // Pick mode: the source shot is never a choice, so it leaves both the grid and the count.
  const choices = pairWith ? items.filter((s) => s.id !== pairWith.id) : items
  const view = pickEmptyView({ totalKnown: pairWith !== null && totalKnown, total, choices: choices.length })
  if (pairWith && view === 'need-one-more') {
    return (
      <>
        <PickHead id={pairWith.id} date={pairWith.date} />
        <p className={styles.none}>{PAIRS_COPY.nothingToPair}</p>
        <Link href="?post" scroll={false} className={`${styles.link} ${styles.start}`}>
          {PAIRS_COPY.post}
        </Link>
      </>
    )
  }
  const clearHref = archiveFilterHref({ pairWith: pairWith?.id })
  return (
    <>
      {pairWith ? <PickHead id={pairWith.id} date={pairWith.date} /> : <h1>My shots</h1>}
      <p className={styles.count}>{archiveCountLabel(choices.length, pairWith ? total - 1 : total, filtered)}</p>
      {!pairWith && rhythm}
      {!pairWith && <YearAgoSection items={yearAgo} />}
      {!pairWith && (pairs !== undefined || pairsFailed) && <PairsSection pairs={pairs ?? []} total={total} failed={pairsFailed} />}
      {/* So the filter form is never read as part of the card or the Pairs list. */}
      {!pairWith && (yearAgo.length > 0 || (pairs !== undefined && pairsModel(pairs, total, pairsFailed).kind === 'pairs')) && <h2 className={shotsUi.h2}>{PAIRS_COPY.allShots}</h2>}
      <form aria-label="Filter shots" method="get" action="/shots" className={styles.form}>
        {pairWith && <input type="hidden" name="pairWith" value={pairWith.id} />}
        <div className={styles.field}>
          <label htmlFor="archive-course" className={styles.label}>Course</label>
          <select id="archive-course" name="course" defaultValue={filters.course ?? ''} className={styles.select}>
            <option value="">All courses</option>
            {courses.map((c) => (
              <option key={c.slug} value={c.slug}>{c.title}</option>
            ))}
          </select>
        </div>
        <div className={styles.field}>
          <label htmlFor="archive-assignment" className={styles.label}>Assignment</label>
          <select id="archive-assignment" name="assignment" defaultValue={filters.assignment ?? ''} className={styles.select}>
            <option value="">All assignments</option>
            {groups.map((course) => (
              <optgroup key={course} label={course}>
                {destinations.filter((d) => d.courseTitle === course).map((d) => (
                  <option key={d.slug} value={d.slug}>{d.title} · {KIND_LABEL[d.kind]}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </div>
        {boards.length > 0 && (
          <div className={styles.field}>
            <label htmlFor="archive-board" className={styles.label}>Board</label>
            <select id="archive-board" name="board" defaultValue={filters.board ?? ''} className={styles.select}>
              <option value="">All boards</option>
              {boards.map((b) => (
                <option key={b.id} value={b.id}>{b.closed ? `${b.name} · Closed` : b.name}</option>
              ))}
            </select>
          </div>
        )}
        <div className={styles.field}>
          <label htmlFor="archive-device" className={styles.label}>Device</label>
          <select id="archive-device" name="device" defaultValue={filters.device ?? ''} className={styles.select}>
            <option value="">All devices</option>
            <option value="camera">Camera</option>
            <option value="phone">Phone</option>
          </select>
        </div>
        <div className={styles.checkField}>
          <input id="archive-shared" type="checkbox" name="shared" value="1" defaultChecked={shared} className={styles.check} />
          <label htmlFor="archive-shared" className={styles.checkLabel}>{SHARING_COPY.filterLabel}</label>
        </div>
        <div className={styles.actions}>
          <button type="submit" className={styles.apply}>Apply filters</button>
          {filtered && <Link href={clearHref} className={styles.link}>{COPY.clear}</Link>}
        </div>
      </form>
      {view === 'no-match' ? (
        <>
          <p className={styles.none}>{onlyShared ? SHARING_COPY.noneShared : COPY.none}</p>
          <Link href={clearHref} className={`${styles.link} ${styles.start}`}>{COPY.clear}</Link>
        </>
      ) : pairWith ? (
        <PairPickGrid items={choices} sourceId={pairWith.id} action={createPairAction} />
      ) : (
        <ThumbGrid items={items} wallHref="/shots" columns={4} label="Your shots" shareContext="other" />
      )}
    </>
  )
}

/** Pick mode head: Cancel pairing (also Escape), the h1 and the lead line. */
function PickHead({ id, date }: { id: string; date: string }) {
  const back = `/shots/${id}#pairs`
  return (
    <>
      <EscapeTo href={back} />
      <Link href={back} className={shotsUi.back}>
        <ChevronLeft aria-hidden="true" size={20} strokeWidth={1.75} />
        {PAIRS_COPY.cancel}
      </Link>
      <h1>{PAIRS_COPY.pairWith}</h1>
      <p className={styles.lead}>{pickLead(date)}</p>
    </>
  )
}
