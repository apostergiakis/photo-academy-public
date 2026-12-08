import type { Catalog } from './catalog'

export type BookmarkState = { status: 'idle' | 'saved' | 'removed' | 'error' }
export type BookmarkRow = { lesson_slug: string; created_at: string }
export type BookmarkItem = { slug: string; title: string; courseTitle: string; href: string }

/**
 * The learner's Bookmarks as Learn home rows: newest first, orphans (slugs no longer in the catalog) dropped.
 * Deliberately not gear-filtered: the learner chose the lesson, and its page explains any device mismatch.
 */
export function bookmarksModel(catalog: Catalog, rows: BookmarkRow[]): BookmarkItem[] {
  const items: BookmarkItem[] = []
  for (const row of [...rows].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at))) {
    const lesson = catalog.lessons.find((l) => l.slug === row.lesson_slug)
    if (!lesson) continue
    const course = catalog.courses.find((c) => c.slug === lesson.course)
    items.push({ slug: lesson.slug, title: lesson.title, courseTitle: course?.title ?? lesson.course, href: `/learn/${lesson.slug}` })
  }
  return items
}
