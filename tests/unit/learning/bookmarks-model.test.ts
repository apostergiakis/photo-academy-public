import { describe, expect, it } from 'vitest'
import { bookmarksModel, type Catalog, type Course, type Lesson } from '@/domains/learning'

const course = (slug: string, order: number): Course => ({ slug, order, title: `Course ${slug}`, summary: `About ${slug}`, file: `${slug}/course.md` })
const lesson = (c: string, s: string, device: 'any' | 'camera' | 'phone' = 'any'): Lesson => ({
  slug: `${c}/${s}`, course: c, title: `Lesson ${s}`, order: 1, device, assignments: [], body: 'b', file: `${c}/${s}.md`,
})
const catalog: Catalog = {
  profiles: [],
  courses: [course('c1', 1), course('c2', 2)],
  assignments: [],
  tips: [],
  lessons: [lesson('c1', 'a'), lesson('c1', 'b'), lesson('c2', 'x'), lesson('c2', 'cam', 'camera')],
}
const row = (lesson_slug: string, created_at: string) => ({ lesson_slug, created_at })

describe('bookmarksModel', () => {
  it('returns no items for no bookmarks', () => {
    expect(bookmarksModel(catalog, [])).toEqual([])
  })

  it('maps each Bookmark to slug, lesson title, course title and the lesson href', () => {
    expect(bookmarksModel(catalog, [row('c2/x', '2026-10-16T10:00:00Z')])).toEqual([
      { slug: 'c2/x', title: 'Lesson x', courseTitle: 'Course c2', href: '/learn/c2/x' },
    ])
  })

  it('orders newest first by created_at, whatever order the rows arrive in', () => {
    const rows = [row('c1/a', '2026-10-14T10:00:00Z'), row('c2/x', '2026-10-16T10:00:00Z'), row('c1/b', '2026-10-15T10:00:00Z')]
    expect(bookmarksModel(catalog, rows).map((i) => i.slug)).toEqual(['c2/x', 'c1/b', 'c1/a'])
  })

  it('compares created_at as instants, not strings (a +02:00 timestamp can be older than a later-looking Z one)', () => {
    const rows = [row('c1/a', '2026-10-16T09:00:00Z'), row('c1/b', '2026-10-16T10:00:00+02:00')] // b is 08:00Z, older
    expect(bookmarksModel(catalog, rows).map((i) => i.slug)).toEqual(['c1/a', 'c1/b'])
  })

  it('drops orphaned rows whose slug is not exactly a lesson in the catalog and keeps the rest in order', () => {
    const rows = [row('c1/gone', '2026-10-17T10:00:00Z'), row('c1/a', '2026-10-16T10:00:00Z'), row('c1', '2026-10-15T10:00:00Z'), row('C1/b', '2026-10-14T10:00:00Z')]
    expect(bookmarksModel(catalog, rows).map((i) => i.slug)).toEqual(['c1/a'])
  })

  it('returns no items when every row is orphaned', () => {
    expect(bookmarksModel(catalog, [row('old/lesson', '2026-10-16T10:00:00Z')])).toEqual([])
  })

  it('still includes a lesson written for the other device (the model takes no gear; the learner chose it)', () => {
    expect(bookmarksModel(catalog, [row('c2/cam', '2026-10-16T10:00:00Z')]).map((i) => i.href)).toEqual(['/learn/c2/cam'])
  })

  it('does not mutate the rows it is given', () => {
    const rows = [row('c1/a', '2026-10-14T10:00:00Z'), row('c1/b', '2026-10-15T10:00:00Z')]
    const copy = structuredClone(rows)
    bookmarksModel(catalog, rows)
    expect(rows).toEqual(copy)
  })
})
