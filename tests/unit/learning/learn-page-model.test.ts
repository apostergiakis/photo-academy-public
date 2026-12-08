import { describe, expect, it } from 'vitest'
import {
  assignmentOptions,
  assignmentPageModel,
  coursePageModel,
  learnHomeModel,
  lessonPageModel,
  resolveGear,
  type Assignment,
  type Catalog,
  type Course,
  type GearTip,
  type Lesson,
} from '@/domains/learning'

type Dev = 'any' | 'camera' | 'phone'
const course = (slug: string, order: number): Course => ({ slug, order, title: `Course ${slug}`, summary: `About ${slug}`, file: `${slug}/course.md` })
// Reading time is computed from the body: `minutes * 200` words (no figures) read as exactly `minutes`.
const words = (n: number) => Array.from({ length: n }, () => 'word').join(' ')
const lesson = (c: string, s: string, order: number, device: Dev, assignments: string[] = [], minutes = 5, body?: string): Lesson => ({
  slug: `${c}/${s}`, course: c, title: `Lesson ${s}`, order, device, assignments, body: body ?? `Body of ${s} ${words(minutes * 200 - 3)}`, file: `${c}/${s}.md`,
})
const assignment = (c: string, s: string, kind: 'drill' | 'checkpoint' | 'capstone', covers: string[], device: Dev, shots: number, hard?: string): Assignment => ({
  slug: `${c}/${s}`, course: c, title: `Assignment ${s}`, kind, covers, device, shots_required: shots,
  objective: `Objective ${s}`, constraint: `Constraint ${s}`, brief: `Brief ${s}`, hard_mode: hard,
  self_check: [`Check 1 ${s}`, `Check 2 ${s}`, `Check 3 ${s}`], body: s === 'drill-a' ? 'Assignment body' : '', file: `${c}/assignments/${s}.md`,
})
const tip = (lessonSlug: string, profile: string): GearTip => ({ lesson: lessonSlug, profile, title: `Tip for ${profile}`, body: `Tip body ${profile}`, file: 't.md' })

// Deliberately unsorted: the models must order by `order` / slug.
const catalog: Catalog = {
  profiles: ['nikon-z30', 'phone'],
  courses: [course('cam-only', 3), course('c1', 2), course('c0', 1)],
  lessons: [
    lesson('c1', 'p', 3, 'phone', ['drill-p']),
    lesson('c1', 'q', 4, 'phone'),
    lesson('c1', 'a', 2, 'any', ['drill-a', 'drill-a-phone'], 7),
    lesson('c1', 'b', 1, 'camera', ['drill-b']),
    lesson('cam-only', 'x', 1, 'camera'),
  ],
  assignments: [
    assignment('c1', 'drill-b', 'drill', ['c1/b'], 'camera', 1),
    assignment('c1', 'drill-a', 'drill', ['c1/a'], 'any', 6, 'Do it with one hand'),
    assignment('c1', 'drill-a-phone', 'drill', ['c1/a'], 'phone', 2),
    assignment('c1', 'drill-p', 'drill', ['c1/p'], 'phone', 3),
    assignment('c1', 'unlisted-drill', 'drill', ['c1/a'], 'any', 2),
    assignment('c1', 'z-check', 'checkpoint', ['c1/a', 'c1/b'], 'any', 4),
    assignment('c1', 'a-check', 'checkpoint', ['c1/a', 'c1/b'], 'any', 1),
    assignment('c1', 'cap', 'capstone', ['c1/a', 'c1/p'], 'phone', 5),
  ],
  tips: [tip('c1/a', 'nikon-z30')],
}
const profiles = [
  { slug: 'nikon-z30', name: 'Nikon Z30', device: 'camera' as const },
  { slug: 'phone', name: 'Phone', device: 'phone' as const },
]
const gear = (slug: string | null) => resolveGear({ status: 'loaded', slug }, profiles)
const z30 = gear('nikon-z30')
const phone = gear('phone')
const none = gear(null)
const err = resolveGear({ status: 'error' }, profiles)
const lessonTitles = (m: { lessons: { title: string }[] } | null) => m?.lessons.map((l) => l.title)

// Read through a cast so the file typechecks before the model's gearLine type gains showAllLink (N1 red-first).
const showAll = (m: { gearLine: object }) => (m.gearLine as { showAllLink?: unknown }).showAllLink

describe('learnHomeModel', () => {
  it('lists courses by order with href, title, summary', () => {
    const m = learnHomeModel(catalog, none)
    expect(m.courses.map((c) => c.slug)).toEqual(['c0', 'c1', 'cam-only'])
    expect(m.courses[1]).toMatchObject({ href: '/learn/c1', title: 'Course c1', summary: 'About c1' })
  })
  it('counts visible lessons for camera gear and shows the gear line with a Change gear link', () => {
    const m = learnHomeModel(catalog, z30)
    expect(m.courses.find((c) => c.slug === 'c1')).toMatchObject({ lessonCount: 2, countLabel: '2 lessons' })
    expect(m.courses.find((c) => c.slug === 'cam-only')).toMatchObject({ lessonCount: 1, countLabel: '1 lesson' })
    expect(m.gearLine).toEqual({
      text: 'Showing lessons for Nikon Z30',
      link: { label: 'Change gear', href: '/me' },
      showAllLink: { label: 'Show all', href: '/me' }, // N1: only the set state offers it
      isError: false,
    })
  })
  it('offers the Show all link to /me for every set gear', () => {
    expect(showAll(learnHomeModel(catalog, z30))).toEqual({ label: 'Show all', href: '/me' })
    expect(showAll(learnHomeModel(catalog, phone))).toEqual({ label: 'Show all', href: '/me' })
  })
  it('offers no Show all link when there is no gear (already showing all) or on a gear error', () => {
    expect(showAll(learnHomeModel(catalog, none))).toBeUndefined()
    expect(showAll(learnHomeModel(catalog, err))).toBeUndefined()
  })
  it('counts differently for phone gear (both profiles filter)', () => {
    const m = learnHomeModel(catalog, phone)
    expect(m.courses.find((c) => c.slug === 'c1')?.lessonCount).toBe(3)
    expect(m.gearLine.text).toBe('Showing lessons for Phone')
  })
  it('counts every lesson and offers Pick your gear on Me when there is no gear', () => {
    const m = learnHomeModel(catalog, none)
    expect(m.courses.find((c) => c.slug === 'c1')).toMatchObject({ lessonCount: 4, countLabel: '4 lessons' })
    expect(m.gearLine).toEqual({ text: 'Showing all lessons.', link: { label: 'Pick your gear on Me', href: '/me' }, isError: false })
  })
  it('counts every lesson and flags the gear error with a Try again link to /learn', () => {
    const m = learnHomeModel(catalog, err)
    expect(m.courses.find((c) => c.slug === 'c1')?.lessonCount).toBe(4)
    expect(m.gearLine).toEqual({
      text: "Couldn't load your gear, so all lessons are shown.",
      link: { label: 'Try again', href: '/learn' },
      isError: true,
    })
  })
  it('says "No lessons for your gear" when a course has lessons but none visible, and keeps the row', () => {
    const c = learnHomeModel(catalog, phone).courses.find((x) => x.slug === 'cam-only')
    expect(c).toMatchObject({ lessonCount: 0, countLabel: 'No lessons for your gear', track: 'camera' })
  })
  it('says "No lessons yet" for a course with no lesson files, whatever the gear', () => {
    for (const g of [none, z30, phone, err]) {
      expect(learnHomeModel(catalog, g).courses.find((c) => c.slug === 'c0')).toMatchObject({ lessonCount: 0, countLabel: 'No lessons yet', track: null })
    }
  })
  it('marks the track only when every lesson is one device kind, independent of gear', () => {
    for (const g of [none, z30, phone]) {
      const m = learnHomeModel(catalog, g)
      expect(m.courses.find((c) => c.slug === 'cam-only')?.track).toBe('camera')
      expect(m.courses.find((c) => c.slug === 'c1')?.track).toBeNull()
    }
    const phoneOnly: Catalog = { ...catalog, courses: [course('ph', 1)], lessons: [lesson('ph', 'a', 1, 'phone'), lesson('ph', 'b', 2, 'phone')] }
    expect(learnHomeModel(phoneOnly, z30).courses[0]?.track).toBe('phone')
    const withAny: Catalog = { ...phoneOnly, lessons: [lesson('ph', 'a', 1, 'phone'), lesson('ph', 'b', 2, 'any')] }
    expect(learnHomeModel(withAny, z30).courses[0]?.track).toBeNull()
  })
  it('returns no courses for an empty catalog but still has the gear line', () => {
    const m = learnHomeModel({ courses: [], lessons: [], assignments: [], tips: [], profiles: [] }, z30)
    expect(m.courses).toEqual([])
    expect(m.gearLine.text).toBe('Showing lessons for Nikon Z30')
  })
})

describe('coursePageModel', () => {
  it('lists visible lessons by order with href, reading label and device-filtered assignments in lesson order', () => {
    const m = coursePageModel(catalog, 'c1', z30)
    expect(m?.title).toBe('Course c1')
    expect(m?.summary).toBe('About c1')
    expect(m?.lessons.map((l) => l.slug)).toEqual(['c1/b', 'c1/a'])
    expect(m?.lessons[1]).toMatchObject({ href: '/learn/c1/a', readingLabel: '7 min read' })
    expect(m?.lessons[0]?.readingLabel).toBe('5 min read')
    // drill-a-phone is for the other device and is filtered out; drill-a stays.
    expect(m?.lessons[1]?.assignments.map((a) => a.slug)).toEqual(['c1/drill-a'])
    expect(m?.lessons[1]?.assignments[0]).toEqual({
      slug: 'c1/drill-a', href: '/learn/c1/assignments/drill-a', title: 'Assignment drill-a',
      kind: 'drill', kindLabel: 'Drill', shotsRequired: 6, shotsLabel: '6 shots', complete: false,
    })
  })
  it('hides camera lessons for phone gear and says "1 camera-only lesson hidden"', () => {
    const m = coursePageModel(catalog, 'c1', phone)
    expect(m?.lessons.map((l) => l.slug)).toEqual(['c1/a', 'c1/p', 'c1/q'])
    expect(m?.hiddenNote).toBe('1 camera-only lesson hidden')
    expect(m?.lessons[0]?.assignments.map((a) => a.slug)).toEqual(['c1/drill-a', 'c1/drill-a-phone'])
  })
  it('hides phone lessons for the Z30 and says "2 phone-only lessons hidden"', () => {
    const m = coursePageModel(catalog, 'c1', z30)
    expect(m?.lessons.some((l) => l.slug === 'c1/p' || l.slug === 'c1/q')).toBe(false)
    expect(m?.hiddenNote).toBe('2 phone-only lessons hidden')
    expect(m?.empty).toBeNull()
  })
  it('shows every lesson and no hidden note with no gear or a gear error', () => {
    for (const g of [none, err]) {
      const m = coursePageModel(catalog, 'c1', g)
      expect(m?.lessons.map((l) => l.slug)).toEqual(['c1/b', 'c1/a', 'c1/p', 'c1/q'])
      expect(m?.hiddenNote).toBeNull()
      expect(m?.empty).toBeNull()
    }
  })
  // U2: a checkpoint or capstone a visible lesson covers is a lesson `milestones` entry instead of a section entry.
  // Both places are read here; where each one lands is pinned in practise-first.test.ts.
  const ofKind = (m: ReturnType<typeof coursePageModel>, kind: 'checkpoint' | 'capstone') =>
    [...(kind === 'checkpoint' ? (m?.checkpoints ?? []) : (m?.capstones ?? [])), ...(m?.lessons.flatMap((l) => l.milestones) ?? [])].filter((a) => a.kind === kind).sort((a, b) => (a.slug < b.slug ? -1 : 1))
  it('lists checkpoints and capstones that no lesson lists (section or milestone row), by slug, device-filtered', () => {
    const m = coursePageModel(catalog, 'c1', phone)
    expect(ofKind(m, 'checkpoint').map((a) => a.slug)).toEqual(['c1/a-check', 'c1/z-check'])
    expect(ofKind(m, 'checkpoint')[0]).toMatchObject({ kind: 'checkpoint', kindLabel: 'Checkpoint', shotsLabel: '1 shot' })
    expect(ofKind(m, 'capstone').map((a) => a.slug)).toEqual(['c1/cap'])
    // Unlisted drills belong to no section; the capstone is for phone, so the Z30 does not see it.
    expect([...ofKind(m, 'checkpoint'), ...ofKind(m, 'capstone')].some((a) => a.slug === 'c1/unlisted-drill')).toBe(false)
    expect(ofKind(coursePageModel(catalog, 'c1', z30), 'capstone')).toEqual([])
    expect(ofKind(coursePageModel(catalog, 'c1', z30), 'checkpoint')).toHaveLength(2)
  })
  it('does not list a checkpoint in the sections when a lesson already lists it', () => {
    const c: Catalog = { ...catalog, lessons: catalog.lessons.map((l) => (l.slug === 'c1/a' ? { ...l, assignments: [...l.assignments, 'a-check'] } : l)) }
    const m = coursePageModel(c, 'c1', none)
    expect(ofKind(m, 'checkpoint').map((a) => a.slug)).toEqual(['c1/z-check'])
  })
  it('breadcrumbs: Learn then the course as the current item (href null)', () => {
    expect(coursePageModel(catalog, 'c1', none)?.breadcrumbs).toEqual([
      { label: 'Learn', href: '/learn' },
      { label: 'Course c1', href: null },
    ])
  })
  it('is empty "no-lessons" for a course without lesson files', () => {
    const m = coursePageModel(catalog, 'c0', z30)
    expect(m?.empty).toBe('no-lessons')
    expect(m?.lessons).toEqual([])
    expect(m?.hiddenNote).toBeNull()
  })
  it('is empty "all-hidden" with the hidden note when gear hides every lesson', () => {
    const m = coursePageModel(catalog, 'cam-only', phone)
    expect(m?.empty).toBe('all-hidden')
    expect(m?.lessons).toEqual([])
    expect(m?.hiddenNote).toBe('1 camera-only lesson hidden')
  })
  it('is null for an unknown course', () => {
    expect(coursePageModel(catalog, 'nope', none)).toBeNull()
  })
  it('is null for malicious or path-like course slugs, never touching the filesystem', () => {
    for (const s of ['../etc', '%2e%2e', '..', 'c1/..', 'c1/a', '', 'C1']) {
      expect(coursePageModel(catalog, s, none)).toBeNull()
    }
  })
  it('is null for any course slug in an empty catalog', () => {
    expect(coursePageModel({ courses: [], lessons: [], assignments: [], tips: [], profiles: [] }, 'c1', none)).toBeNull()
  })
})

describe('lessonPageModel', () => {
  it('builds the lesson page for the Z30 with tip, assignments, breadcrumbs and outline', () => {
    const m = lessonPageModel(catalog, 'c1', 'a', z30)
    expect(m).toMatchObject({
      title: 'Lesson a', readingLabel: '7 min read', body: expect.stringContaining('Body of a'), courseTitle: 'Course c1', courseHref: '/learn/c1', deviceNote: null,
    })
    expect(m?.breadcrumbs).toEqual([
      { label: 'Learn', href: '/learn' },
      { label: 'Course c1', href: '/learn/c1' },
      { label: 'Lesson a', href: null },
    ])
    expect(m?.tip).toEqual({ heading: 'On your Nikon Z30', title: 'Tip for nikon-z30', body: 'Tip body nikon-z30', device: 'camera' })
    expect(m?.assignments.map((a) => a.slug)).toEqual(['c1/drill-a'])
    expect(m?.outline).toEqual([
      { title: 'Lesson b', href: '/learn/c1/b', current: false, read: false },
      { title: 'Lesson a', href: '/learn/c1/a', current: true, read: false },
    ])
  })
  it('has no tip for a phone user (only a Z30 tip file exists), and no tip with no gear or a gear error', () => {
    expect(lessonPageModel(catalog, 'c1', 'a', phone)?.tip).toBeNull()
    expect(lessonPageModel(catalog, 'c1', 'a', none)?.tip).toBeNull()
    expect(lessonPageModel(catalog, 'c1', 'a', err)?.tip).toBeNull()
  })
  it('has no tip for a lesson without a tip file even when the user has gear', () => {
    expect(lessonPageModel(catalog, 'c1', 'b', z30)?.tip).toBeNull()
  })
  it('shows the phone tip heading with the profile name when a phone tip exists', () => {
    const c: Catalog = { ...catalog, tips: [tip('c1/a', 'phone')] }
    expect(lessonPageModel(c, 'c1', 'a', phone)?.tip).toMatchObject({ heading: 'On your Phone', device: 'phone' })
    expect(lessonPageModel(c, 'c1', 'a', z30)?.tip).toBeNull()
  })
  it('lists every assignment and an outline of all lessons with no gear', () => {
    const m = lessonPageModel(catalog, 'c1', 'a', none)
    expect(m?.assignments.map((a) => a.slug)).toEqual(['c1/drill-a', 'c1/drill-a-phone'])
    expect(m?.outline.map((o) => o.title)).toEqual(['Lesson b', 'Lesson a', 'Lesson p', 'Lesson q'])
    expect(m?.deviceNote).toBeNull()
  })
  it('renders a wrong-device lesson in full with the spec note, unfiltered assignments, and out of the outline', () => {
    const m = lessonPageModel(catalog, 'c1', 'p', z30)
    expect(m).not.toBeNull()
    expect(m?.deviceNote).toBe("This lesson is written for a phone. Your gear is Nikon Z30, so it's hidden from the course outline.")
    expect(m?.assignments.map((a) => a.slug)).toEqual(['c1/drill-p'])
    expect(m?.outline.some((o) => o.current)).toBe(false)
    expect(m?.outline.map((o) => o.title)).toEqual(['Lesson b', 'Lesson a'])
    expect(lessonPageModel(catalog, 'c1', 'b', phone)?.deviceNote).toBe(
      "This lesson is written for a camera. Your gear is Phone, so it's hidden from the course outline.",
    )
  })
  it('has no device note for a matching-device or device-any lesson', () => {
    expect(lessonPageModel(catalog, 'c1', 'b', z30)?.deviceNote).toBeNull()
    expect(lessonPageModel(catalog, 'c1', 'a', phone)?.deviceNote).toBeNull()
  })
  it('has an empty assignments list when the lesson lists none', () => {
    expect(lessonPageModel(catalog, 'c1', 'q', phone)?.assignments).toEqual([])
  })
  it('is null for an unknown lesson, unknown course, and a real lesson under the wrong course URL', () => {
    expect(lessonPageModel(catalog, 'c1', 'nope', none)).toBeNull()
    expect(lessonPageModel(catalog, 'nope', 'a', none)).toBeNull()
    expect(lessonPageModel(catalog, 'c0', 'a', none)).toBeNull()
    expect(lessonPageModel(catalog, 'cam-only', 'a', none)).toBeNull()
  })
  it('is null for malicious lesson or course slugs', () => {
    for (const s of ['../etc', '%2e%2e', '..', 'a/../b', '../c1/a', '', 'c1/a']) {
      expect(lessonPageModel(catalog, 'c1', s, none)).toBeNull()
      expect(lessonPageModel(catalog, s, 'a', none)).toBeNull()
    }
  })
})

describe('assignmentPageModel', () => {
  it('shows brief, constraint, hard mode, three self-checks and one empty slot per shots_required', () => {
    const m = assignmentPageModel(catalog, 'c1', 'drill-a', z30)
    expect(m).toMatchObject({
      title: 'Assignment drill-a', kind: 'drill', kindLabel: 'Drill', objective: 'Objective drill-a', brief: 'Brief drill-a',
      constraint: 'Constraint drill-a', hardMode: 'Do it with one hand', shotsRequired: 6, progressLabel: '0 of 6 shots',
      body: 'Assignment body', deviceNote: null,
    })
    expect(m?.selfCheck).toEqual(['Check 1 drill-a', 'Check 2 drill-a', 'Check 3 drill-a'])
    expect(m?.slots).toHaveLength(6)
    expect(m?.slots[0]).toEqual({ label: 'Shot 1', srLabel: 'Shot 1 of 6, empty' })
    expect(m?.slots[5]).toEqual({ label: 'Shot 6', srLabel: 'Shot 6 of 6, empty' })
  })
  it('has no hard mode when hard_mode is absent, uses singular progress, and one slot', () => {
    const m = assignmentPageModel(catalog, 'c1', 'drill-b', z30)
    expect(m?.hardMode).toBeNull()
    expect(m?.progressLabel).toBe('0 of 1 shot')
    expect(m?.slots).toEqual([{ label: 'Shot 1', srLabel: 'Shot 1 of 1, empty' }])
    expect(m?.body).toBe('')
  })
  it('lists the covered lessons as links in covers order', () => {
    expect(assignmentPageModel(catalog, 'c1', 'z-check', none)?.covers).toEqual([
      { title: 'Lesson a', href: '/learn/c1/a' },
      { title: 'Lesson b', href: '/learn/c1/b' },
    ])
    expect(assignmentPageModel(catalog, 'c1', 'cap', none)?.covers.map((c) => c.title)).toEqual(['Lesson a', 'Lesson p'])
  })
  it('breadcrumbs a drill through its covered lesson, ending on the kind label', () => {
    expect(assignmentPageModel(catalog, 'c1', 'drill-a', none)?.breadcrumbs).toEqual([
      { label: 'Learn', href: '/learn' },
      { label: 'Course c1', href: '/learn/c1' },
      { label: 'Lesson a', href: '/learn/c1/a' },
      { label: 'Drill', href: null },
    ])
  })
  it('breadcrumbs a checkpoint and a capstone straight from the course, ending on the kind label', () => {
    expect(assignmentPageModel(catalog, 'c1', 'a-check', none)?.breadcrumbs).toEqual([
      { label: 'Learn', href: '/learn' },
      { label: 'Course c1', href: '/learn/c1' },
      { label: 'Checkpoint', href: null },
    ])
    expect(assignmentPageModel(catalog, 'c1', 'cap', none)?.breadcrumbs.at(-1)).toEqual({ label: 'Capstone', href: null })
  })
  it('renders a wrong-device assignment in full with the spec note (kind lower case)', () => {
    const m = assignmentPageModel(catalog, 'c1', 'drill-p', z30)
    expect(m).not.toBeNull()
    expect(m?.deviceNote).toBe("This drill is written for a phone. Your gear is Nikon Z30, so it's hidden from the course outline.")
    expect(assignmentPageModel(catalog, 'c1', 'drill-b', phone)?.deviceNote).toBe(
      "This drill is written for a camera. Your gear is Phone, so it's hidden from the course outline.",
    )
    expect(assignmentPageModel(catalog, 'c1', 'cap', z30)?.deviceNote).toBe(
      "This capstone is written for a phone. Your gear is Nikon Z30, so it's hidden from the course outline.",
    )
  })
  it('has no device note for a matching or device-any assignment, or with no gear or a gear error', () => {
    expect(assignmentPageModel(catalog, 'c1', 'drill-b', z30)?.deviceNote).toBeNull()
    expect(assignmentPageModel(catalog, 'c1', 'drill-a', phone)?.deviceNote).toBeNull()
    for (const g of [none, err]) expect(assignmentPageModel(catalog, 'c1', 'drill-p', g)?.deviceNote).toBeNull()
  })
  it('is null for an unknown assignment, an unknown course, and a real assignment under the wrong course URL', () => {
    expect(assignmentPageModel(catalog, 'c1', 'nope', none)).toBeNull()
    expect(assignmentPageModel(catalog, 'nope', 'drill-a', none)).toBeNull()
    expect(assignmentPageModel(catalog, 'c0', 'drill-a', none)).toBeNull()
    expect(assignmentPageModel(catalog, 'cam-only', 'drill-a', none)).toBeNull()
  })
  it('is null for malicious assignment or course slugs', () => {
    for (const s of ['../etc', '%2e%2e', '..', 'c1/drill-a', '../c1/drill-a', '']) {
      expect(assignmentPageModel(catalog, 'c1', s, none)).toBeNull()
      expect(assignmentPageModel(catalog, s, 'drill-a', none)).toBeNull()
    }
  })
  it('keeps lessonTitles helper honest: course lessons stay in order', () => {
    expect(lessonTitles(coursePageModel(catalog, 'c1', none))).toEqual(['Lesson b', 'Lesson a', 'Lesson p', 'Lesson q'])
  })
})

describe('reading time label (computed from the body)', () => {
  const only = (l: Lesson): Catalog => ({ ...catalog, courses: [course('c1', 1)], lessons: [l], assignments: [], tips: [] })
  const labels = (body: string) => {
    const c = only(lesson('c1', 'w', 1, 'any', [], 1, body))
    return [lessonPageModel(c, 'c1', 'w', none)?.readingLabel, coursePageModel(c, 'c1', none)?.lessons[0]?.readingLabel]
  }
  it('says "1 min read" for an empty body, on the lesson page and the course page', () => {
    expect(labels('')).toEqual(['1 min read', '1 min read'])
  })
  it('says "1 min read" for a 233-word body and 299 words; 300 words is "2 min read"', () => {
    expect(labels(words(233))).toEqual(['1 min read', '1 min read'])
    expect(labels(words(299))).toEqual(['1 min read', '1 min read'])
    expect(labels(words(300))).toEqual(['2 min read', '2 min read'])
  })
  it('adds time for body images and embeds: 1,000 words, two images and one embed read as "6 min read"', () => {
    const body = `${words(1000)}\n\n![a b](/lessons/c1/a.webp)\n\n![c d](/lessons/c1/b.webp)\n\n\`\`\`embed\nname: x\n\`\`\`\n`
    expect(labels(body)).toEqual(['6 min read', '6 min read'])
  })
})

describe('assignmentOptions (upload sheet destinations, L5)', () => {
  const options = () => assignmentOptions(catalog)
  it('gives each assignment its slug, title, course title and kind', () => {
    expect(options().find((o) => o.slug === 'c1/drill-a')).toMatchObject({
      title: 'Assignment drill-a', courseTitle: 'Course c1', kind: 'drill', covers: [{ slug: 'c1/a', title: 'Lesson a' }],
    })
  })
  it('carries the covered lessons as Technique choices, in the assignment order', () => {
    expect(options().find((o) => o.slug === 'c1/cap')).toMatchObject({
      kind: 'capstone',
      covers: [{ slug: 'c1/a', title: 'Lesson a' }, { slug: 'c1/p', title: 'Lesson p' }],
    })
  })
  it('is empty for a catalog without assignments', () => {
    expect(assignmentOptions({ ...catalog, assignments: [] })).toEqual([])
  })
})
