import type { Metadata } from 'next'
import { currentGearProfile, loadGearProfiles } from '@/domains/identity'
import { BookmarkList, bookmarksModel, courseProgress, courseProgressLabel, learnHomeModel, LearnHomeView, loadBookmarks, loadCatalog, loadProgress, practiseFirst, resolveGear, resumeLesson, shotWalls } from '@/domains/learning'
import { RecentlyShared, recentlyShared, recentStrip } from '@/domains/shots'
import { ContinueCard, RhythmLine } from '../_components/up-next'

export const metadata: Metadata = { title: 'Learn · Photo Academy' }

export default async function Page() {
  const [catalog, current, profiles, progress, bookmarkRows, recent] = await Promise.all([
    loadCatalog(),
    currentGearProfile(),
    loadGearProfiles(),
    loadProgress(),
    loadBookmarks().catch(() => []), // a failed read hides the Bookmarks section only (already logged by loadBookmarks)
    recentlyShared().catch(() => []), // a failed read hides the strip only (already logged by recentlyShared)
  ])
  const gear = resolveGear(current, profiles)
  const model = learnHomeModel(catalog, gear)
  const courses = model.courses.map((c) => {
    const p = courseProgress(catalog, c.slug, gear, progress)
    return { ...c, progressLabel: p && courseProgressLabel(p) }
  })
  // A Shot's first wall is its assignment page (shotWalls puts it first), so the strip can name and open the drill.
  const strip = recentStrip(recent, (slug) => shotWalls(catalog, [{ assignmentSlug: slug, techniques: [] }])[0] ?? null)
  return (
    <LearnHomeView
      model={{ ...model, courses }}
      continueCard={<ContinueCard />}
      rhythm={<RhythmLine href="/shots" />}
      resume={resumeLesson(catalog, gear, progress)}
      practise={practiseFirst(catalog, gear, progress)}
      bookmarks={<BookmarkList items={bookmarksModel(catalog, bookmarkRows)} />}
      recent={<RecentlyShared items={strip} />}
    />
  )
}
