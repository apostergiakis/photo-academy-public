import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { currentGearProfile, loadGearProfiles } from '@/domains/identity'
import { BookmarkButton, lessonPageModel, LessonView, loadBookmarks, loadCatalog, loadProgress, markLessonRead, MarkReadBoundary, MarkReadButton, resolveGear, toggleBookmark } from '@/domains/learning'
import { everyoneCount, FocusFromHash, fillSlots, lessonThumbName, lessonWall, ownReactedShotIds, shareOf, shotDate, Wall, wallShotTitle } from '@/domains/shots'

type Props = { params: Promise<{ course: string; lesson: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { course, lesson } = await params
  const model = lessonPageModel(await loadCatalog(), course, lesson, { status: 'none' })
  return model ? { title: `${model.title} · Photo Academy` } : {}
}

export default async function Page({ params }: Props) {
  const [{ course, lesson }, catalog, current, profiles, progress, bookmarkRows] = await Promise.all([
    params,
    loadCatalog(),
    currentGearProfile(),
    loadGearProfiles(),
    loadProgress(),
    loadBookmarks().catch(() => null), // unreadable: the toggle is left off rather than showing a state that might be wrong
  ])
  const model = lessonPageModel(catalog, course, lesson, resolveGear(current, profiles), progress)
  if (!model) notFound()
  const shots = await lessonWall(
    `${course}/${lesson}`,
    model.assignments.map((a) => a.slug),
  )
  const reacted = await ownReactedShotIds(shots.map((s) => s.id)).catch(() => new Set<string>()) // a failed read means no markers
  // A thumb is named for the first drill it is linked to; a capstone-only shot falls back to the lesson title.
  const titleBySlug = new Map(model.assignments.map((a) => [a.slug, a.title]))
  // Per drill: the shots linked to it, in posting order, as frame-slot thumbs (no new query).
  const drillSlots = Object.fromEntries(
    model.assignments
      .filter((a) => a.kind === 'drill')
      .map((a) => [a.slug, fillSlots(shots.filter((s) => s.assignmentSlugs.includes(a.slug)), a.shotsRequired).slots.map((s) => (s ? { src: s.thumbUrl } : null))]),
  )
  // "See what friends shot (N)": only counts of 1 or more, and a failed count just drops its link.
  const friends = Object.fromEntries(
    (
      await Promise.all(
        model.assignments.map(async (a) => {
          const count = await everyoneCount(a.slug).catch(() => 0)
          return Number.isInteger(count) && count >= 1 ? [[a.slug, { href: `${a.href}?view=everyone#wall`, count }] as const] : []
        }),
      )
    ).flat(),
  )
  const wall = (
    <Wall
      title="Your shots"
      wallHref={`/learn/${course}/${lesson}`}
      emptyText="No shots yet. Shots you post for this lesson's drills show here."
      items={shots.map((s) => ({ id: s.id, thumbUrl: s.thumbUrl, name: lessonThumbName(wallShotTitle(s.assignmentSlugs, titleBySlug, model.title), shotDate(s)), share: shareOf(s), ...(reacted.has(s.id) && { feedback: true as const }) }))}
    />
  )
  return (
    <>
      <LessonView
        model={model}
        wall={wall}
        drillSlots={drillSlots}
        friends={friends}
        bookmark={bookmarkRows && <BookmarkButton lesson={`${course}/${lesson}`} initiallyBookmarked={bookmarkRows.some((r) => r.lesson_slug === `${course}/${lesson}`)} action={toggleBookmark} />}
        endOfLesson={
          <MarkReadBoundary>
            <MarkReadButton lesson={`${course}/${lesson}`} initiallyRead={progress.readLessons.has(`${course}/${lesson}`)} action={markLessonRead} />
          </MarkReadBoundary>
        }
      />
      <FocusFromHash />
    </>
  )
}
