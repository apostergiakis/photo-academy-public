import { RhythmLine } from '../_components/up-next'
import { myBoards } from '@/domains/challenges'
import { assignmentOptions, loadCatalog } from '@/domains/learning'
import { ArchiveView, myPairs, myShots, myYearAgo, ownReactedShotIds, pairSource, parseArchiveFilters, shareOf, shotCount, shotDate, lessonThumbName, wallShotTitle } from '@/domains/shots'

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> }

export default async function Page({ searchParams }: Props) {
  // The viewer's Boards feed the Board filter; a failed read just hides it.
  const [params, catalog, boards] = await Promise.all([searchParams, loadCatalog(), myBoards().catch(() => [])])
  const destinations = assignmentOptions(catalog)
  const courses = [...catalog.courses].sort((a, b) => a.order - b.order).map((c) => ({ slug: c.slug, title: c.title }))
  // The URL is untrusted: only catalog slugs and camera/phone survive.
  const parsed = parseArchiveFilters(params, { courses: courses.map((c) => c.slug), assignments: destinations.map((d) => d.slug), boards: boards.map((b) => b.id) })
  // Pick mode is real only for an own shot (read with the owner filter); any other pairWith is dropped, as an unknown filter is.
  const source = parsed.pairWith ? await pairSource(parsed.pairWith) : null
  const filters = source ? parsed : { ...parsed, pairWith: null }
  // A failed pairs read (null) must not take the archive down with it.
  // The A year ago card is optional: not in pick mode, and a failed read shows nothing (myYearAgo returns [] itself; the catch is belt and braces).
  const [shots, total, pairs, yearAgo] = await Promise.all([myShots(filters), shotCount(), source ? null : myPairs().catch(() => null), source ? [] : myYearAgo().catch(() => [])])
  const reacted = await ownReactedShotIds(shots.map((s) => s.id)).catch(() => new Set<string>()) // a failed read means no markers
  const titles = new Map(destinations.map((d) => [d.slug, d.title]))
  const items = shots.map((s) => ({
    id: s.id,
    thumbUrl: s.thumbUrl,
    name: lessonThumbName(wallShotTitle(s.assignmentSlugs, titles, 'Your shot'), shotDate(s)),
    share: shareOf(s),
    ...(reacted.has(s.id) && { feedback: true as const }),
  }))
  const yearAgoItems = yearAgo.map((s) => ({ id: s.id, takenAt: s.takenAt, createdAt: s.createdAt, thumbUrl: s.thumbUrl, title: wallShotTitle(s.assignmentSlugs, titles, 'Your shot') }))
  // A failed count falls back to what was loaded, so the archive still renders.
  return (
    <>
      {/* React 19 hoists this into <head>; it replaces the static metadata title so pick mode can name itself. */}
      <title>{source ? 'Pair with… · Photo Academy' : 'My shots · Photo Academy'}</title>
      <ArchiveView
        items={items}
        total={total ?? shots.length}
        totalKnown={total !== null}
        filters={filters}
        courses={courses}
        boards={boards.map((b) => ({ id: b.id, name: b.name, closed: b.closed }))}
        destinations={destinations}
        pairWith={source ? { id: source.id, date: shotDate(source) } : null}
        pairs={pairs ?? undefined}
        pairsFailed={!source && pairs === null}
        rhythm={source ? undefined : <RhythmLine />}
        yearAgo={yearAgoItems}
      />
    </>
  )
}
