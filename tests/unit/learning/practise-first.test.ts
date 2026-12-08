import { describe, expect, it } from 'vitest'
import { courseProgress, coursePageModel, lessonPageModel, nextUp, practiseFirst } from '@/domains/learning'
import { camera, catalog, gearError, none, phone, progress } from './practise-fixtures'

// U2 Practice first, domain (design spec U2 §2, §5; Blueprint 261017b contract). Fixture: see practise-fixtures.ts.
//
// Rules pinned here (the implementer follows them):
//  - practiseFirst anchors like resumeLesson: the first `readOrder` slug (latest first) that is in the visible
//    sequence; slugs outside it (orphaned, other device) are skipped. Only that lesson's drills count, never a
//    checkpoint or capstone, never an earlier read lesson's drill.
//  - The result is a NextUp with practise: true and lesson = the read lesson ({ title, href }); nextUp sets
//    practise: false on every other result.
//  - coursePageModel(...).lessons[i].milestones is [...checkpoints by slug, ...capstones by slug] placed after the
//    LAST (by lesson order) visible covered lesson of this course. Placed ones leave `checkpoints` / `capstones`;
//    unplaced ones stay there. drillsTotal counts visible drills; drillsDone counts the complete ones.
//  - lessonPageModel: practiseOpen = some visible drill of this lesson incomplete; drillShots = sum of their
//    shots_required. A lesson hidden for the gear has neither (false, 0).

const slug = (n: { assignment: { slug: string } } | null) => n?.assignment.slug ?? null

describe('practiseFirst', () => {
  it('is the first incomplete drill of the most recently read lesson, as a practise NextUp naming that lesson and its course', () => {
    expect(practiseFirst(catalog, camera, progress(['p0/a']))).toMatchObject({
      assignment: { slug: 'p0/d-a', title: 'Assignment d-a', kind: 'drill', shotsRequired: 3, href: '/learn/p0/assignments/d-a' },
      lesson: { title: 'Lesson a', href: '/learn/p0/a' },
      courseTitle: 'Course p0',
      practise: true,
    })
  })

  it('skips complete drills of that lesson and returns the next open one', () => {
    expect(slug(practiseFirst(catalog, camera, progress(['p0/b'])))).toBe('p0/d-b1')
    expect(slug(practiseFirst(catalog, camera, progress(['p0/b'], ['p0/d-b1'])))).toBe('p0/d-b2')
    expect(slug(practiseFirst(catalog, camera, progress(['p0/b'], ['p0/d-b2'])))).toBe('p0/d-b1')
  })

  it('looks only at the most recently read lesson: an earlier read lesson with an open drill is ignored', () => {
    // readOrder is latest first: b was read after a. a's drill is open but b is the lesson that counts.
    expect(slug(practiseFirst(catalog, camera, progress(['p0/b', 'p0/a'])))).toBe('p0/d-b1')
    expect(practiseFirst(catalog, camera, progress(['p0/b', 'p0/a'], ['p0/d-b1', 'p0/d-b2']))).toBeNull()
  })

  it('is null when every drill of the latest read lesson is complete', () => {
    expect(practiseFirst(catalog, camera, progress(['p0/a'], ['p0/d-a']))).toBeNull()
  })

  it('is null when the latest read lesson has no drill, even if an earlier read lesson has an open one', () => {
    expect(practiseFirst(catalog, camera, progress(['p0/c']))).toBeNull()
    expect(practiseFirst(catalog, camera, progress(['p0/c', 'p0/a']))).toBeNull()
  })

  it('is null when nothing is read, and for an empty catalog', () => {
    expect(practiseFirst(catalog, camera, progress())).toBeNull()
    expect(practiseFirst({ ...catalog, courses: [], lessons: [], assignments: [] }, camera, progress(['p0/a']))).toBeNull()
  })

  it('never offers a checkpoint or a capstone, only drills of the read lesson', () => {
    // d is read, its drill is done, the checkpoint and capstone that cover it are open.
    expect(practiseFirst(catalog, camera, progress(['p0/d'], ['p0/d-cam']))).toBeNull()
  })

  it('is null when the read lesson\'s only drill is hidden for the gear, and appears for the gear that shows it', () => {
    expect(practiseFirst(catalog, camera, progress(['p0/e']))).toBeNull() // d-e-ph is phone-only
    expect(slug(practiseFirst(catalog, phone, progress(['p0/e'])))).toBe('p0/d-e-ph')
    expect(slug(practiseFirst(catalog, none, progress(['p0/e'])))).toBe('p0/d-e-ph')
    expect(slug(practiseFirst(catalog, gearError, progress(['p0/e'])))).toBe('p0/d-e-ph')
  })

  it('offers only the visible drills of a lesson that mixes devices', () => {
    // g lists d-g1 (any) and d-g-ph (phone). Camera: d-g1 only. Phone, d-g1 done: the phone-only one is next.
    expect(slug(practiseFirst(catalog, camera, progress(['p0/g'])))).toBe('p0/d-g1')
    expect(practiseFirst(catalog, camera, progress(['p0/g'], ['p0/d-g1']))).toBeNull()
    expect(slug(practiseFirst(catalog, phone, progress(['p0/g'], ['p0/d-g1'])))).toBe('p0/d-g-ph')
  })

  it('anchors on the first readOrder slug that is in the visible sequence (same rule as resumeLesson)', () => {
    // d is camera-only, so for a phone it is outside the sequence; the anchor falls to the next read slug, a.
    expect(slug(practiseFirst(catalog, phone, progress(['p0/d', 'p0/a'])))).toBe('p0/d-a')
    // The same read order for a camera anchors on d.
    expect(slug(practiseFirst(catalog, camera, progress(['p0/d', 'p0/a'])))).toBe('p0/d-cam')
    // Orphaned slugs first are skipped too.
    expect(slug(practiseFirst(catalog, camera, progress(['gone/x', 'p0/ghost', 'p0/a'])))).toBe('p0/d-a')
  })

  it('is null when every read slug is outside the visible sequence', () => {
    expect(practiseFirst(catalog, phone, progress(['p0/d']))).toBeNull()
    expect(practiseFirst(catalog, camera, progress(['gone/x']))).toBeNull()
  })

  it('works in the second course and names that course', () => {
    expect(practiseFirst(catalog, camera, progress(['p1/x']))).toMatchObject({ assignment: { slug: 'p1/d-x' }, lesson: { title: 'Lesson x', href: '/learn/p1/x' }, courseTitle: 'Course p1', practise: true })
  })

  it('does not mutate the catalog or the progress sets', () => {
    const p = progress(['p0/b', 'p0/a'], ['p0/d-b1'])
    const before = JSON.stringify(catalog)
    practiseFirst(catalog, camera, p)
    expect(JSON.stringify(catalog)).toBe(before)
    expect([...p.readLessons]).toEqual(['p0/b', 'p0/a'])
    expect([...p.completedAssignments]).toEqual(['p0/d-b1'])
  })
})

describe('nextUp with practise first', () => {
  it('prefers the open drill of the latest read lesson over an earlier open drill', () => {
    // Without reads the first open drill is d-a (lesson a); with b read, b\'s drill wins.
    expect(slug(nextUp(catalog, camera, progress()))).toBe('p0/d-a')
    expect(nextUp(catalog, camera, progress(['p0/b']))).toMatchObject({ assignment: { slug: 'p0/d-b1' }, lesson: { title: 'Lesson b' }, courseTitle: 'Course p0', practise: true })
  })

  it('sets practise: false when nothing is read, and the result is today\'s', () => {
    expect(nextUp(catalog, camera, progress())).toMatchObject({ assignment: { slug: 'p0/d-a' }, lesson: { title: 'Lesson a' }, practise: false })
  })

  it('falls back to today\'s result, with practise: false, once the read lesson has no open drill', () => {
    const done = progress(['p0/b'], ['p0/d-b1', 'p0/d-b2'])
    expect(nextUp(catalog, camera, done)).toMatchObject({ assignment: { slug: 'p0/d-a' }, practise: false })
    // A read lesson without drills falls back the same way.
    expect(nextUp(catalog, camera, progress(['p0/c']))).toMatchObject({ assignment: { slug: 'p0/d-a' }, practise: false })
  })

  it('falls back to a checkpoint or capstone with practise: false and no lesson', () => {
    const allDrills = ['p0/d-a', 'p0/d-b1', 'p0/d-b2', 'p0/d-cam', 'p0/d-f1', 'p0/d-f2', 'p0/d-f3', 'p0/d-g1', 'p1/d-x']
    const n = nextUp(catalog, camera, progress(['p0/b'], allDrills))
    expect(n).toMatchObject({ assignment: { slug: 'p0/chk' }, lesson: null, practise: false })
  })

  it('returns null when everything is complete', () => {
    const everything = catalog.assignments.map((a) => a.slug)
    expect(nextUp(catalog, none, progress(['p0/b'], everything))).toBeNull()
  })
})

describe('coursePageModel drill counts', () => {
  const lessons = (g = camera, p = progress()) => coursePageModel(catalog, 'p0', g, p)?.lessons ?? []
  const counts = (g = camera, p = progress()) => lessons(g, p).map((l) => [l.slug.slice(3), l.drillsDone, l.drillsTotal])

  it('counts visible drills per lesson as drillsTotal and complete ones as drillsDone', () => {
    expect(counts(camera, progress([], ['p0/d-b1']))).toEqual([['a', 0, 1], ['b', 1, 2], ['c', 0, 0], ['d', 0, 1], ['e', 0, 0], ['f', 0, 3], ['g', 0, 1]])
    expect(counts(camera, progress([], ['p0/d-b1', 'p0/d-b2', 'p0/d-a']))).toEqual([['a', 1, 1], ['b', 2, 2], ['c', 0, 0], ['d', 0, 1], ['e', 0, 0], ['f', 0, 3], ['g', 0, 1]])
  })

  it('counts drillsTotal without progress, with drillsDone 0', () => {
    expect(lessons(camera, undefined).map((l) => [l.drillsDone, l.drillsTotal])).toEqual([[0, 1], [0, 2], [0, 0], [0, 1], [0, 0], [0, 3], [0, 1]])
  })

  it('leaves out drills hidden for the gear, and counts them for the gear that shows them', () => {
    expect(counts(phone, progress([], ['p0/d-e-ph', 'p0/d-g1']))).toEqual([['a', 0, 1], ['b', 0, 2], ['c', 0, 0], ['e', 1, 1], ['f', 0, 3], ['g', 1, 2]])
  })

  it('ignores completed slugs that are not drills of the lesson, and a lesson slug in the assignment set', () => {
    expect(counts(camera, progress([], ['p0/a', 'p0/ghost', 'p0/chk', 'p0/d-a/extra'])).map(([, done]) => done)).toEqual([0, 0, 0, 0, 0, 0, 0])
  })
})

describe('coursePageModel milestones', () => {
  const model = (g = camera, p = progress()) => {
    const m = coursePageModel(catalog, 'p0', g, p)
    if (!m) throw new Error('model')
    return m
  }
  const placed = (g = camera, p = progress()) => model(g, p).lessons.map((l) => [l.slug.slice(3), l.milestones.map((a) => a.slug.slice(3))] as const).filter(([, m]) => m.length > 0)

  it('places each checkpoint and capstone after the last visible lesson it covers, by lesson order not by covers order', () => {
    // chk covers [b, a] -> b; chk-d and cap cover d (cap also c) -> d; checkpoints before capstones.
    expect(placed(camera)).toEqual([['b', ['chk']], ['d', ['chk-d', 'cap']]])
  })

  it('skips covered lessons hidden for the gear: a phone sees cap after c, and the phone-only checkpoint after a', () => {
    expect(placed(phone)).toEqual([['a', ['chk-ph']], ['b', ['chk']], ['c', ['cap']]])
  })

  it('leaves milestones with no visible covered lesson in checkpoints / capstones, and keeps them out of milestones', () => {
    // camera: chk-far covers another course's lesson only. phone: chk-d covers d (hidden) only.
    expect(model(camera).checkpoints.map((a) => a.slug)).toEqual(['p0/chk-far'])
    expect(model(camera).capstones).toEqual([])
    expect(model(phone).checkpoints.map((a) => a.slug)).toEqual(['p0/chk-d', 'p0/chk-far'])
    expect(model(phone).capstones).toEqual([])
  })

  it('never lists a milestone twice, and never drops a visible one', () => {
    for (const g of [camera, phone, none, gearError]) {
      const m = model(g)
      const all = [...m.lessons.flatMap((l) => l.milestones), ...m.checkpoints, ...m.capstones].map((a) => a.slug)
      expect(new Set(all).size, 'no duplicates').toBe(all.length)
      const visible = catalog.assignments
        .filter((a) => a.kind !== 'drill' && a.course === 'p0' && (g.status !== 'set' || a.device === 'any' || a.device === g.device))
        .map((a) => a.slug)
      expect([...all].sort()).toEqual([...visible].sort())
    }
  })

  it('carries kind, shots and complete on each milestone item', () => {
    const [chk] = model(camera, progress([], ['p0/chk'])).lessons.find((l) => l.slug === 'p0/b')?.milestones ?? []
    expect(chk).toMatchObject({ slug: 'p0/chk', kind: 'checkpoint', kindLabel: 'Checkpoint', shotsRequired: 4, shotsLabel: '4 shots', complete: true, href: '/learn/p0/assignments/chk' })
    const cap = model(camera).lessons.find((l) => l.slug === 'p0/d')?.milestones.find((a) => a.slug === 'p0/cap')
    expect(cap).toMatchObject({ kind: 'capstone', kindLabel: 'Capstone', shotsRequired: 8, complete: false })
  })

  it('gives lessons without milestones an empty array', () => {
    expect(model(camera).lessons.find((l) => l.slug === 'p0/a')?.milestones).toEqual([])
  })

  it('still counts placed milestones in courseProgress (they left the checkpoints list but are still assignments)', () => {
    // Visible assignments for camera: 8 drills in p0 (a b1 b2 cam f1-3 g1) + chk chk-d chk-far cap = 12.
    expect(courseProgress(catalog, 'p0', camera, progress([], ['p0/chk', 'p0/cap']))).toMatchObject({ assignmentsDone: 2, assignmentsTotal: 12 })
  })

  it('still offers a placed checkpoint from nextUp once the drills are done', () => {
    const drills = ['p0/d-a', 'p0/d-b1', 'p0/d-b2', 'p0/d-cam', 'p0/d-f1', 'p0/d-f2', 'p0/d-f3', 'p0/d-g1']
    expect(slug(nextUp(catalog, camera, progress([], drills)))).toBe('p0/chk') // placed after b, but not lost
  })
})

describe('lessonPageModel practiseOpen and drillShots', () => {
  const pm = (lesson: string, g = camera, p = progress()) => {
    const m = lessonPageModel(catalog, 'p0', lesson, g, p)
    if (!m) throw new Error('model')
    return [m.practiseOpen, m.drillShots] as const
  }

  it('is open with the shots the drill asks for while the drill is incomplete', () => {
    expect(pm('a')).toEqual([true, 3])
  })

  it('is not open once the drill is complete, but drillShots keeps the total', () => {
    expect(pm('a', camera, progress([], ['p0/d-a']))).toEqual([false, 3])
  })

  it('sums shots over several drills and stays open until every one is complete', () => {
    expect(pm('b')).toEqual([true, 6])
    expect(pm('b', camera, progress([], ['p0/d-b1']))).toEqual([true, 6])
    expect(pm('b', camera, progress([], ['p0/d-b1', 'p0/d-b2']))).toEqual([false, 6])
  })

  it('is closed with 0 shots for a lesson without drills', () => {
    expect(pm('c')).toEqual([false, 0])
  })

  it('counts only drills visible for the gear', () => {
    expect(pm('e', camera)).toEqual([false, 0]) // phone-only drill
    expect(pm('e', phone)).toEqual([true, 2])
    expect(pm('g', camera)).toEqual([true, 2])
    expect(pm('g', phone)).toEqual([true, 7])
    expect(pm('g', phone, progress([], ['p0/d-g1']))).toEqual([true, 7])
    expect(pm('g', camera, progress([], ['p0/d-g1']))).toEqual([false, 2])
  })

  it('does not depend on the lesson being read', () => {
    expect(pm('a', camera, progress(['p0/a']))).toEqual([true, 3])
    expect(pm('a', camera, progress(['p0/b']))).toEqual([true, 3])
  })

  it('is closed with 0 shots for a lesson hidden by the gear (no step on that page)', () => {
    expect(pm('d', phone)).toEqual([false, 0])
    expect(pm('d', camera)).toEqual([true, 1])
  })

  it('is open without progress (nothing completed yet)', () => {
    expect(lessonPageModel(catalog, 'p0', 'a', camera)).toMatchObject({ practiseOpen: true, drillShots: 3 })
  })
})
