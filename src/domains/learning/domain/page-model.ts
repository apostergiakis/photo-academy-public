import { readingMinutes } from './reading-time'
import type { Assignment, Catalog, GearTip, Lesson } from './catalog'
import type { Progress } from './progress'

type Device = 'camera' | 'phone'
type Kind = Assignment['kind']

export type GearProfileLike = { slug: string; name: string; device: Device }
export type CurrentGearLike = { status: 'loaded'; slug: string | null } | { status: 'error' }
export type Gear =
  | { status: 'set'; slug: string; name: string; device: Device }
  | { status: 'none' }
  | { status: 'error' }
export type Crumb = { label: string; href: string | null }
export type AssignmentItem = {
  slug: string
  href: string
  title: string
  kind: Kind
  kindLabel: 'Drill' | 'Checkpoint' | 'Capstone'
  shotsRequired: number
  shotsLabel: string
  complete: boolean
}
/** One previous/next item; `title` is null only for 'Back to Learn'. */
export type PagerLink = {
  label: 'Previous lesson' | 'Next lesson' | 'Next course' | 'Back to lesson' | 'Back to Learn'
  title: string | null
  href: string
}

const KIND_LABEL = { drill: 'Drill', checkpoint: 'Checkpoint', capstone: 'Capstone' } as const
const LEARN: Crumb = { label: 'Learn', href: '/learn' }

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`
const byOrder = (a: { order: number }, b: { order: number }) => a.order - b.order
const bySlug = (a: { slug: string }, b: { slug: string }) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0)
const deviceOf = (gear: Gear): Device | null => (gear.status === 'set' ? gear.device : null)
const shows = (item: { device: 'any' | Device }, device: Device | null) => device === null || item.device === 'any' || item.device === device
const stemOf = (slug: string) => slug.slice(slug.indexOf('/') + 1)
const lessonHref = (l: Lesson) => `/learn/${l.slug}`

// Slugs are matched by exact lookup only: never decoded, normalised or used as paths.
const findCourse = (c: Catalog, slug: string) => c.courses.find((x) => x.slug === slug)

function assignmentItem(a: Assignment, progress?: Progress): AssignmentItem {
  return {
    slug: a.slug,
    href: `/learn/${a.course}/assignments/${stemOf(a.slug)}`,
    title: a.title,
    kind: a.kind,
    kindLabel: KIND_LABEL[a.kind],
    shotsRequired: a.shots_required,
    shotsLabel: plural(a.shots_required, 'shot', 'shots'),
    complete: progress?.completedAssignments.has(a.slug) ?? false,
  }
}

function lessonAssignments(catalog: Catalog, lesson: Lesson, device: Device | null, progress?: Progress): AssignmentItem[] {
  return lesson.assignments.flatMap((stem) => {
    const a = catalog.assignments.find((x) => x.slug === `${lesson.course}/${stem}`)
    return a && shows(a, device) ? [assignmentItem(a, progress)] : []
  })
}

/** Every lesson visible for the device: courses by order, then lessons by order. Drives previous, next and resume. */
export function visibleSequence(catalog: Catalog, device: Device | null): Lesson[] {
  return [...catalog.courses].sort(byOrder).flatMap((c) => catalog.lessons.filter((l) => l.course === c.slug && shows(l, device)).sort(byOrder))
}

const lessonLink = (label: PagerLink['label'], l: Lesson): PagerLink => ({ label, title: l.title, href: lessonHref(l) })

// Previous stays in the course; Next crosses into the next course with a visible lesson, then ends at Learn. A lesson
// hidden for the gear has no neighbours.
function lessonNav(catalog: Catalog, lesson: Lesson, device: Device | null): { prev: PagerLink | null; next: PagerLink | null } {
  if (!shows(lesson, device)) return { prev: null, next: null }
  const seq = visibleSequence(catalog, device)
  const i = seq.findIndex((l) => l.slug === lesson.slug)
  const before = seq[i - 1]
  const after = seq[i + 1]
  const nextCourse = after && after.course !== lesson.course ? catalog.courses.find((c) => c.slug === after.course) : undefined
  return {
    prev: before && before.course === lesson.course ? lessonLink('Previous lesson', before) : null,
    next: !after
      ? { label: 'Back to Learn', title: null, href: '/learn' }
      : nextCourse
        ? { label: 'Next course', title: nextCourse.title, href: lessonHref(after) }
        : lessonLink('Next lesson', after),
  }
}

const deviceNoteFor = (what: string, item: { device: 'any' | Device }, gear: Gear): string | null =>
  gear.status === 'set' && !shows(item, gear.device)
    ? `This ${what} is written for a ${item.device === 'camera' ? 'camera' : 'phone'}. Your gear is ${gear.name}, so it's hidden from the course outline.`
    : null

/** Turns identity's gear read into the learning gear input; a slug missing from the profiles is `none`. */
export function resolveGear(current: CurrentGearLike, profiles: GearProfileLike[]): Gear {
  if (current.status === 'error') return { status: 'error' }
  const p = profiles.find((x) => x.slug === current.slug)
  return p ? { status: 'set', slug: p.slug, name: p.name, device: p.device } : { status: 'none' }
}

/** "1 camera-only lesson hidden" and its plural forms; null when nothing is hidden or gear is not set. */
export function hiddenNote(hiddenCount: number, gear: Gear): string | null {
  if (gear.status !== 'set' || hiddenCount <= 0) return null
  return `${hiddenCount} ${gear.device === 'camera' ? 'phone' : 'camera'}-only ${hiddenCount === 1 ? 'lesson' : 'lessons'} hidden`
}

/** The tip for exactly (lesson, profile), or null; a null profile never matches. */
export function gearTipFor(catalog: Catalog, lessonSlug: string, profileSlug: string | null): GearTip | null {
  if (profileSlug === null) return null
  return catalog.tips.find((t) => t.lesson === lessonSlug && t.profile === profileSlug) ?? null
}

/** Learn home: courses by order with visible lesson counts, plus the gear line. */
export function learnHomeModel(catalog: Catalog, gear: Gear) {
  const device = deviceOf(gear)
  const gearLine =
    gear.status === 'set'
      ? {
          text: `Showing lessons for ${gear.name}`,
          link: { label: 'Change gear', href: '/me' },
          showAllLink: { label: 'Show all', href: '/me' },
          isError: false,
        }
      : gear.status === 'none'
        ? { text: 'Showing all lessons.', link: { label: 'Pick your gear on Me', href: '/me' }, isError: false }
        : {
            text: "Couldn't load your gear, so all lessons are shown.",
            link: { label: 'Try again', href: '/learn' },
            isError: true,
          }
  const courses = [...catalog.courses].sort(byOrder).map((c) => {
    const all = catalog.lessons.filter((l) => l.course === c.slug)
    const lessonCount = all.filter((l) => shows(l, device)).length
    const first = all[0]?.device
    const track = first && first !== 'any' && all.every((l) => l.device === first) ? first : null
    const countLabel =
      all.length === 0 ? 'No lessons yet' : lessonCount === 0 ? 'No lessons for your gear' : plural(lessonCount, 'lesson', 'lessons')
    return { slug: c.slug, href: `/learn/${c.slug}`, title: c.title, summary: c.summary, lessonCount, countLabel, track }
  })
  return { gearLine, courses }
}

/** Course page model; null (not found) when the course slug is not in the catalog. */
export function coursePageModel(catalog: Catalog, courseSlug: string, gear: Gear, progress?: Progress) {
  const course = findCourse(catalog, courseSlug)
  if (!course) return null
  const device = deviceOf(gear)
  const all = catalog.lessons.filter((l) => l.course === course.slug)
  const visible = all.filter((l) => shows(l, device)).sort(byOrder)
  const listed = new Set(all.flatMap((l) => l.assignments.map((s) => `${course.slug}/${s}`)))
  const milestones = (['checkpoint', 'capstone'] as const).flatMap((kind) =>
    catalog.assignments.filter((a) => a.course === course.slug && a.kind === kind && !listed.has(a.slug) && shows(a, device)).sort(bySlug),
  )
  // A milestone follows the last visible lesson it covers (by lesson order, not covers order); none visible leaves it unplaced.
  const placedAfter = (a: Assignment) => visible.reduce((at, l, i) => (a.covers.includes(l.slug) ? i : at), -1)
  const unplaced = (kind: Kind) => milestones.filter((a) => a.kind === kind && placedAfter(a) < 0).map((a) => assignmentItem(a, progress))
  return {
    title: course.title,
    summary: course.summary,
    breadcrumbs: [LEARN, { label: course.title, href: null }] satisfies Crumb[],
    lessons: visible.map((l, i) => {
      const assignments = lessonAssignments(catalog, l, device, progress)
      const drills = assignments.filter((a) => a.kind === 'drill')
      return {
        slug: l.slug,
        href: lessonHref(l),
        title: l.title,
        readingLabel: `${readingMinutes(l.body)} min read`,
        read: progress?.readLessons.has(l.slug) ?? false,
        assignments,
        drillsDone: drills.filter((a) => a.complete).length,
        drillsTotal: drills.length,
        milestones: milestones.filter((a) => placedAfter(a) === i).map((a) => assignmentItem(a, progress)),
      }
    }),
    checkpoints: unplaced('checkpoint'),
    capstones: unplaced('capstone'),
    hiddenNote: hiddenNote(all.length - visible.length, gear),
    empty: all.length === 0 ? ('no-lessons' as const) : visible.length === 0 ? ('all-hidden' as const) : null,
  }
}

/** Lesson page model; null when the lesson is not in that course. A wrong-device lesson still renders, with a note. */
export function lessonPageModel(catalog: Catalog, courseSlug: string, lessonSlug: string, gear: Gear, progress?: Progress) {
  const course = findCourse(catalog, courseSlug)
  const lesson = course && catalog.lessons.find((l) => l.slug === `${course.slug}/${lessonSlug}`)
  if (!course || !lesson) return null
  const device = deviceOf(gear)
  const deviceNote = deviceNoteFor('lesson', lesson, gear)
  const tip = gear.status === 'set' ? gearTipFor(catalog, lesson.slug, gear.slug) : null
  const assignments = lessonAssignments(catalog, lesson, deviceNote ? null : device, progress)
  // A lesson hidden for the gear shows no practise step, so it has no open drill.
  const drills = deviceNote ? [] : assignments.filter((a) => a.kind === 'drill')
  return {
    title: lesson.title,
    readingLabel: `${readingMinutes(lesson.body)} min read`,
    body: lesson.body,
    figures: lesson.figures ?? [],
    courseTitle: course.title,
    courseHref: `/learn/${course.slug}`,
    breadcrumbs: [LEARN, { label: course.title, href: `/learn/${course.slug}` }, { label: lesson.title, href: null }] satisfies Crumb[],
    deviceNote,
    tip: tip && gear.status === 'set' ? { heading: `On your ${gear.name}`, title: tip.title, body: tip.body, device: gear.device } : null,
    assignments,
    practiseOpen: drills.some((a) => !a.complete),
    drillShots: drills.reduce((n, a) => n + a.shotsRequired, 0),
    outline: catalog.lessons
      .filter((l) => l.course === course.slug && shows(l, device))
      .sort(byOrder)
      .map((l) => ({ title: l.title, href: lessonHref(l), current: l.slug === lesson.slug, read: progress?.readLessons.has(l.slug) ?? false })),
    ...lessonNav(catalog, lesson, device),
  }
}

/** Assignment page model; null when the assignment is not in that course. A wrong-device one still renders, with a note. */
export function assignmentPageModel(catalog: Catalog, courseSlug: string, assignmentStem: string, gear: Gear) {
  const course = findCourse(catalog, courseSlug)
  const a = course && catalog.assignments.find((x) => x.slug === `${course.slug}/${assignmentStem}`)
  if (!course || !a) return null
  const covers = a.covers.flatMap((s) => {
    const l = catalog.lessons.find((x) => x.slug === s)
    return l ? [{ title: l.title, href: lessonHref(l) }] : []
  })
  const kindLabel = KIND_LABEL[a.kind]
  // First owner by order, preferring a visible one (same rule as nextUp); checkpoints and capstones have none.
  const owners = a.kind === 'drill' ? catalog.lessons.filter((l) => l.course === course.slug && l.assignments.includes(assignmentStem)).sort(byOrder) : []
  const owner = owners.find((l) => shows(l, deviceOf(gear))) ?? owners[0]
  const via = a.kind === 'drill' && covers[0] ? [{ label: covers[0].title, href: covers[0].href }] : []
  return {
    title: a.title,
    kind: a.kind,
    kindLabel,
    objective: a.objective,
    brief: a.brief,
    constraint: a.constraint,
    hardMode: a.hard_mode ?? null,
    selfCheck: a.self_check,
    shotsRequired: a.shots_required,
    progressLabel: `0 of ${plural(a.shots_required, 'shot', 'shots')}`,
    slots: Array.from({ length: a.shots_required }, (_, i) => ({
      label: `Shot ${i + 1}`,
      srLabel: `Shot ${i + 1} of ${a.shots_required}, empty`,
    })),
    breadcrumbs: [LEARN, { label: course.title, href: `/learn/${course.slug}` }, ...via, { label: kindLabel, href: null }] satisfies Crumb[],
    covers,
    deviceNote: deviceNoteFor(a.kind, a, gear),
    body: a.body,
    prev: owner ? lessonLink('Back to lesson', owner) : null,
    next: owner ? lessonNav(catalog, owner, deviceOf(gear)).next : null,
  }
}

/** Upload sheet destinations: every assignment, grouped by course order, with the lessons it covers as Technique choices. */
export function assignmentOptions(catalog: Catalog) {
  return [...catalog.courses].sort(byOrder).flatMap((c) =>
    catalog.assignments
      .filter((a) => a.course === c.slug)
      .map((a) => ({
        slug: a.slug,
        title: a.title,
        courseTitle: c.title,
        kind: a.kind,
        covers: a.covers.flatMap((s) => {
          const l = catalog.lessons.find((x) => x.slug === s)
          return l ? [{ slug: l.slug, title: l.title }] : []
        }),
      })),
  )
}

export type ShotWall = { href: string; title: string; selfCheck: string[] | null }

/** Walls a shot appears on: its assignment pages, every lesson owning each assignment, and the lessons of its techniques; unknown slugs are dropped. */
export function shotWalls(catalog: Catalog, links: { assignmentSlug: string; techniques: string[] }[]): ShotWall[] {
  const walls = new Map<string, ShotWall>()
  for (const link of links) {
    const a = catalog.assignments.find((x) => x.slug === link.assignmentSlug)
    if (a) {
      const item = assignmentItem(a)
      walls.set(item.href, { href: item.href, title: a.title, selfCheck: a.self_check })
      // Same owner relation as lessonAssignments: every lesson in the course whose list names this stem.
      for (const owner of catalog.lessons.filter((l) => l.course === a.course && l.assignments.includes(stemOf(a.slug)))) {
        walls.set(lessonHref(owner), { href: lessonHref(owner), title: owner.title, selfCheck: null })
      }
    }
    for (const t of link.techniques) {
      const l = catalog.lessons.find((x) => x.slug === t)
      if (l) walls.set(lessonHref(l), { href: lessonHref(l), title: l.title, selfCheck: null })
    }
  }
  return [...walls.values()]
}
