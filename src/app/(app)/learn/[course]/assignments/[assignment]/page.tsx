import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { Suspense } from 'react'
import { currentGearProfile, loadGearProfiles } from '@/domains/identity'
import { assignmentPageModel, AssignmentView, loadCatalog, loadProgress, resolveGear } from '@/domains/learning'
import {
  assignmentWall,
  everyoneCount,
  everyoneWall,
  EveryoneError,
  EveryoneWall,
  extraName,
  FocusFromHash,
  fillSlots,
  ownReactedShotIds,
  parseWallView,
  ShareBadge,
  shareOf,
  shotDate,
  shotHref,
  slotName,
  ThumbGrid,
  WALL_HELP_ID,
  WallEmpty,
  WallSection,
  WallSkeleton,
  wallSection,
  wallViewHref,
  type WallDevice,
} from '@/domains/shots'

type Props = { params: Promise<{ course: string; assignment: string }>; searchParams: Promise<{ view?: string | string[]; device?: string | string[] }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { course, assignment } = await params
  const model = assignmentPageModel(await loadCatalog(), course, assignment, { status: 'none' })
  return model ? { title: `${model.title} · Photo Academy` } : {}
}

/** The Everyone grid, streamed behind a skeleton; a failed query shows an error in place of the grid only. */
async function EveryoneGrid({ slug, wallHref, device, count }: { slug: string; wallHref: string; device: WallDevice; count: number | null }) {
  const href = wallViewHref('everyone', device)
  const shots = await everyoneWall(slug, device).catch(() => null)
  if (!shots) return <EveryoneError retryHref={href} />
  const { empty } = wallSection({ view: 'everyone', device, everyoneCount: count, mineCount: 0, shown: shots.length })
  return <EveryoneWall shots={shots} fromHref={`${wallHref}${href.split('#')[0]}`} empty={empty} helpId={WALL_HELP_ID} />
}

export default async function Page({ params, searchParams }: Props) {
  const [{ course, assignment }, query] = await Promise.all([params, searchParams])
  const { view, device } = parseWallView(query)
  const [catalog, current, profiles, progress] = await Promise.all([loadCatalog(), currentGearProfile(), loadGearProfiles(), loadProgress()])
  const model = assignmentPageModel(catalog, course, assignment, resolveGear(current, profiles))
  if (!model) notFound()
  const slug = `${course}/${assignment}`
  const [shots, count] = await Promise.all([assignmentWall(slug), everyoneCount(slug).catch(() => null)])
  const wallHref = `/learn/${course}/assignments/${assignment}`
  const required = model.shotsRequired
  // Only the My shots tab shows the marker; a failed read means no markers.
  const reacted = view === 'mine' ? await ownReactedShotIds(shots.map((s) => s.id)).catch(() => new Set<string>()) : new Set<string>()
  const { slots, progressLabel } = fillSlots(shots, required)
  // `shown` is real on My shots; on Everyone the grid decides its own empty state once it loads.
  const section = wallSection({ view, device, everyoneCount: count, mineCount: shots.length, shown: view === 'mine' ? shots.length : 1 })
  const wall = {
    slots: model.slots.map((empty, i) => {
      const s = slots[i]
      return s
        ? { href: shotHref(s.id, wallHref), id: `shot-${s.id}`, src: s.thumbUrl, name: slotName(i + 1, required, shotDate(s)), badge: <ShareBadge shotId={s.id} {...shareOf(s)} context="assignment" /> }
        : empty
    }),
    progressLabel,
    completed: progress.completedAssignments.has(`${course}/${assignment}`),
    extras: (
      <WallSection section={section}>
        {view === 'mine' ? (
          section.empty ? (
            <WallEmpty empty={section.empty} />
          ) : (
            <ThumbGrid
              items={shots.map((s, i) => ({ id: s.id, thumbUrl: s.thumbUrl, name: extraName(i + 1, shotDate(s)), share: shareOf(s), duplicate: true, ...(reacted.has(s.id) && { feedback: true as const }) }))}
              wallHref={wallHref}
              columns={4}
              shareContext="assignment"
            />
          )
        ) : (
          <Suspense key={device} fallback={<WallSkeleton />}>
            <EveryoneGrid slug={slug} wallHref={wallHref} device={device} count={count} />
          </Suspense>
        )}
      </WallSection>
    ),
  }
  return (
    <>
      <AssignmentView model={model} wall={wall} postHref="?post" />
      <FocusFromHash />
    </>
  )
}
