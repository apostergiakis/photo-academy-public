import { describe, expect, it } from 'vitest'
import {
  courseProgress,
  courseProgressLabel,
  isComplete,
  nextUp,
  resolveGear,
  shotsToGoLabel,
  type Assignment,
  type Catalog,
  type Course,
  type Lesson,
} from '@/domains/learning'

// L7 Progress, pure domain (learning/domain/progress.ts). Strings are the exact ones in the design spec (section 9).
// Red first: the exports exist as stubs that throw `not implemented`.

type Dev = 'any' | 'camera' | 'phone'
const course = (slug: string, order: number): Course => ({ slug, order, title: `Course ${slug}`, summary: `About ${slug}`, file: `${slug}/course.md` })
const lesson = (c: string, s: string, order: number, device: Dev, assignments: string[] = []): Lesson => ({
  slug: `${c}/${s}`, course: c, title: `Lesson ${s}`, order, device, assignments, body: `Body of ${s}`, file: `${c}/${s}.md`,
})
const assignment = (c: string, s: string, kind: 'drill' | 'checkpoint' | 'capstone', device: Dev, shots: number): Assignment => ({
  slug: `${c}/${s}`, course: c, title: `Assignment ${s}`, kind, covers: [`${c}/l1`], device, shots_required: shots,
  objective: 'o', constraint: 'c', brief: 'b', self_check: ['1', '2', '3'], body: '', file: `${c}/assignments/${s}.md`,
})

// Deliberately unsorted: courses, lessons and checkpoints must be ordered by `order` / slug.
// c0 lessons: l1 any [d1], l2 camera [d2], l3 phone [d3], l4 any [d1 again: one assignment owned by two lessons].
const catalog: Catalog = {
  profiles: ['nikon-z30', 'phone'],
  courses: [course('c1', 2), course('empty', 4), course('cam-only', 3), course('c0', 1)],
  lessons: [
    lesson('c0', 'l4', 4, 'any', ['d1']),
    lesson('c0', 'l2', 2, 'camera', ['d2']),
    lesson('c0', 'l3', 3, 'phone', ['d3']),
    lesson('c0', 'l1', 1, 'any', ['d1']),
    lesson('c1', 'm1', 1, 'any', ['e1']),
    lesson('cam-only', 'x', 1, 'camera'),
  ],
  assignments: [
    assignment('c0', 'cap', 'capstone', 'any', 5),
    assignment('c0', 'z-chk', 'checkpoint', 'any', 4),
    assignment('c0', 'd3', 'drill', 'phone', 1),
    assignment('c0', 'd1', 'drill', 'any', 3),
    assignment('c0', 'a-chk', 'checkpoint', 'any', 1),
    assignment('c0', 'd2', 'drill', 'camera', 2),
    assignment('c1', 'e1', 'drill', 'any', 1),
  ],
  tips: [],
}
const profiles = [
  { slug: 'nikon-z30', name: 'Nikon Z30', device: 'camera' as const },
  { slug: 'phone', name: 'Phone', device: 'phone' as const },
]
const gear = (slug: string | null) => resolveGear({ status: 'loaded', slug }, profiles)
const camera = gear('nikon-z30')
const phone = gear('phone')
const none = gear(null)
const progress = (read: string[] = [], done: string[] = []) => ({ readLessons: new Set(read), completedAssignments: new Set(done), readOrder: [...read] })
const nothing = progress()

describe('isComplete', () => {
  it.each([
    [2, 3, false],
    [3, 3, true],
    [4, 3, true],
    [0, 1, false],
    [1, 1, true],
    [0, 3, false],
  ])('%i linked shots against %i required is %s', (linked, required, expected) => {
    expect(isComplete(linked, required)).toBe(expected)
  })
})

describe('courseProgress', () => {
  it('counts the visible lessons and assignments of a course, one assignment owned by two lessons counted once', () => {
    // camera: lessons l1 l2 l4; assignments d1 (once), d2, a-chk, z-chk, cap. d3 (phone) hidden.
    expect(courseProgress(catalog, 'c0', camera, nothing)).toEqual({ lessonsRead: 0, lessonsTotal: 3, assignmentsDone: 0, assignmentsTotal: 5 })
    // phone: lessons l1 l3 l4; assignments d1, d3, a-chk, z-chk, cap. d2 (camera) hidden.
    expect(courseProgress(catalog, 'c0', phone, nothing)).toEqual({ lessonsRead: 0, lessonsTotal: 3, assignmentsDone: 0, assignmentsTotal: 5 })
  })

  it('with no Gear profile counts every lesson and assignment', () => {
    expect(courseProgress(catalog, 'c0', none, nothing)).toEqual({ lessonsRead: 0, lessonsTotal: 4, assignmentsDone: 0, assignmentsTotal: 6 })
  })

  it('counts the lessons read and assignments completed', () => {
    const p = progress(['c0/l1', 'c0/l4'], ['c0/d1', 'c0/cap'])
    expect(courseProgress(catalog, 'c0', camera, p)).toEqual({ lessonsRead: 2, lessonsTotal: 3, assignmentsDone: 2, assignmentsTotal: 5 })
  })

  it('does not count a read lesson or a completed assignment hidden for this gear, so read never exceeds total', () => {
    const p = progress(['c0/l3'], ['c0/d3'])
    expect(courseProgress(catalog, 'c0', camera, p)).toMatchObject({ lessonsRead: 0, assignmentsDone: 0 })
    expect(courseProgress(catalog, 'c0', phone, p)).toMatchObject({ lessonsRead: 1, assignmentsDone: 1 })
  })

  it('counts only the lessons and assignments of the asked course', () => {
    const p = progress(['c0/l1', 'c1/m1'], ['c0/d1', 'c1/e1'])
    expect(courseProgress(catalog, 'c1', camera, p)).toEqual({ lessonsRead: 1, lessonsTotal: 1, assignmentsDone: 1, assignmentsTotal: 1 })
  })

  it('ignores slugs that are not in the catalog', () => {
    const p = progress(['c0/nope', 'nope', 'c9/l1', 'c0/l1/extra'], ['c0/nope', 'c0/d1x'])
    expect(courseProgress(catalog, 'c0', camera, p)).toMatchObject({ lessonsRead: 0, assignmentsDone: 0 })
  })

  it('returns null for a course that is not in the catalog', () => {
    expect(courseProgress(catalog, 'c9', camera, nothing)).toBeNull()
    expect(courseProgress(catalog, 'c0/l1', camera, nothing)).toBeNull()
  })

  it('returns zero totals for a course without lessons and for one fully hidden for this gear', () => {
    expect(courseProgress(catalog, 'empty', camera, nothing)).toEqual({ lessonsRead: 0, lessonsTotal: 0, assignmentsDone: 0, assignmentsTotal: 0 })
    expect(courseProgress(catalog, 'cam-only', phone, nothing)).toEqual({ lessonsRead: 0, lessonsTotal: 0, assignmentsDone: 0, assignmentsTotal: 0 })
  })

  it('does not mutate the progress sets', () => {
    const p = progress(['c0/l1'], ['c0/d1'])
    courseProgress(catalog, 'c0', camera, p)
    expect([...p.readLessons]).toEqual(['c0/l1'])
    expect([...p.completedAssignments]).toEqual(['c0/d1'])
  })
})

describe('courseProgressLabel', () => {
  it.each([
    [{ lessonsRead: 0, lessonsTotal: 8, assignmentsDone: 0, assignmentsTotal: 6 }, null],
    [{ lessonsRead: 3, lessonsTotal: 8, assignmentsDone: 2, assignmentsTotal: 6 }, '3 of 8 lessons · 2 of 6 assignments'],
    [{ lessonsRead: 0, lessonsTotal: 8, assignmentsDone: 1, assignmentsTotal: 6 }, '0 of 8 lessons · 1 of 6 assignments'],
    [{ lessonsRead: 1, lessonsTotal: 1, assignmentsDone: 0, assignmentsTotal: 1 }, '1 of 1 lesson · 0 of 1 assignment'],
    [{ lessonsRead: 2, lessonsTotal: 5, assignmentsDone: 0, assignmentsTotal: 0 }, '2 of 5 lessons'],
    [{ lessonsRead: 8, lessonsTotal: 8, assignmentsDone: 6, assignmentsTotal: 6 }, '8 of 8 lessons · 6 of 6 assignments'],
    [{ lessonsRead: 0, lessonsTotal: 0, assignmentsDone: 0, assignmentsTotal: 0 }, null],
  ])('%j reads %j', (p, expected) => {
    expect(courseProgressLabel(p)).toBe(expected)
  })
})

describe('shotsToGoLabel', () => {
  it.each([
    [2, 3, '1 shot to go'],
    [0, 3, '3 shots to go'],
    [1, 3, '2 shots to go'],
    [0, 1, '1 shot to go'],
    [3, 3, '3 of 3 shots'],
    [4, 3, '3 of 3 shots'],
    [1, 1, '1 of 1 shot'],
  ])('%i posted of %i required reads %j', (posted, required, expected) => {
    expect(shotsToGoLabel(posted, required)).toBe(expected)
  })
})

describe('nextUp', () => {
  const slugs = (g: ReturnType<typeof gear>, done: string[]) => nextUp(catalog, g, progress([], done))?.assignment.slug

  it('for a new learner is the first assignment of the first course by order, with its lesson and course title', () => {
    const n = nextUp(catalog, camera, nothing)
    expect(n).toMatchObject({
      assignment: { slug: 'c0/d1', kind: 'drill', kindLabel: 'Drill', title: 'Assignment d1', shotsRequired: 3, href: '/learn/c0/assignments/d1' },
      lesson: { title: 'Lesson l1', href: '/learn/c0/l1' },
      courseTitle: 'Course c0',
    })
  })

  it('walks a camera learner through lesson assignments, then checkpoints by slug, then capstones, then the next course', () => {
    const order = ['c0/d1', 'c0/d2', 'c0/a-chk', 'c0/z-chk', 'c0/cap', 'c1/e1']
    order.forEach((slug, i) => expect(slugs(camera, order.slice(0, i))).toBe(slug))
    expect(slugs(camera, order)).toBeUndefined()
  })

  it('walks a phone learner past the camera-only drill', () => {
    const order = ['c0/d1', 'c0/d3', 'c0/a-chk', 'c0/z-chk', 'c0/cap', 'c1/e1']
    order.forEach((slug, i) => expect(slugs(phone, order.slice(0, i))).toBe(slug))
    expect(slugs(phone, order)).toBeUndefined()
  })

  it('with no Gear profile shows every device in lesson order', () => {
    expect(slugs(none, ['c0/d1'])).toBe('c0/d2')
    expect(slugs(none, ['c0/d1', 'c0/d2'])).toBe('c0/d3')
    expect(slugs(none, ['c0/d1', 'c0/d2', 'c0/d3'])).toBe('c0/a-chk')
  })

  it('names the lesson that lists a lesson assignment, and has no lesson for a checkpoint or a capstone', () => {
    expect(nextUp(catalog, camera, progress([], ['c0/d1']))?.lesson).toEqual({ title: 'Lesson l2', href: '/learn/c0/l2' })
    expect(nextUp(catalog, camera, progress([], ['c0/d1', 'c0/d2']))?.lesson).toBeNull()
    expect(nextUp(catalog, camera, progress([], ['c0/d1', 'c0/d2', 'c0/a-chk', 'c0/z-chk']))).toMatchObject({
      assignment: { slug: 'c0/cap', kindLabel: 'Capstone' },
      lesson: null,
    })
  })

  it('skips whatever is completed, in any order, and returns the first that is not', () => {
    expect(slugs(camera, ['c0/d2'])).toBe('c0/d1')
    expect(slugs(camera, ['c0/d1', 'c0/cap'])).toBe('c0/d2')
    expect(slugs(camera, ['c0/d1', 'c0/d2', 'c0/z-chk'])).toBe('c0/a-chk')
  })

  it('does not treat a read lesson as a completed assignment', () => {
    const p = progress(['c0/l1', 'c0/l2', 'c0/l4', 'c1/m1'], [])
    expect(nextUp(catalog, camera, p)?.assignment.slug).toBe('c0/d1')
  })

  it('never offers an assignment hidden for this gear, even when it is the only one left', () => {
    const everythingVisible = ['c0/d1', 'c0/d2', 'c0/a-chk', 'c0/z-chk', 'c0/cap', 'c1/e1']
    expect(nextUp(catalog, camera, progress([], everythingVisible))).toBeNull() // d3 (phone) stays incomplete
    const phoneDone = ['c0/d1', 'c0/d3', 'c0/a-chk', 'c0/z-chk', 'c0/cap', 'c1/e1']
    expect(nextUp(catalog, phone, progress([], phoneDone))).toBeNull() // d2 (camera) stays incomplete
  })

  it('ignores completed slugs that are not in the catalog', () => {
    expect(slugs(camera, ['c0/nope', 'ghost', 'c0/d1/x'])).toBe('c0/d1')
  })

  it('offers an assignment listed by two lessons once, and lists it under its first lesson by order', () => {
    expect(nextUp(catalog, none, nothing)).toMatchObject({ assignment: { slug: 'c0/d1' }, lesson: { title: 'Lesson l1' } })
    expect(slugs(none, ['c0/d1'])).not.toBe('c0/d1')
  })

  it('returns null when everything visible is complete, and for an empty catalog', () => {
    expect(nextUp({ ...catalog, courses: [], lessons: [], assignments: [] }, camera, nothing)).toBeNull()
  })

  it('does not mutate the catalog', () => {
    const before = JSON.stringify(catalog)
    nextUp(catalog, camera, nothing)
    expect(JSON.stringify(catalog)).toBe(before)
  })
})
