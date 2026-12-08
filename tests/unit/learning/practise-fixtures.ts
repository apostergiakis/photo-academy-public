// Shared fixtures for the U2 "Practice first" tests (not a test file).
import { resolveGear, type Assignment, type Catalog, type Course, type Lesson, type NextUp, type Progress } from '@/domains/learning'

type Dev = 'any' | 'camera' | 'phone'
const course = (slug: string, order: number): Course => ({ slug, order, title: `Course ${slug}`, summary: `About ${slug}`, file: `${slug}/course.md` })
const lesson = (c: string, s: string, order: number, device: Dev, assignments: string[] = []): Lesson => ({
  slug: `${c}/${s}`, course: c, title: `Lesson ${s}`, order, device, assignments, body: `Body of ${s}`, file: `${c}/${s}.md`,
})
const assignment = (c: string, s: string, kind: 'drill' | 'checkpoint' | 'capstone', covers: string[], device: Dev, shots: number): Assignment => ({
  slug: `${c}/${s}`, course: c, title: `Assignment ${s}`, kind, covers, device, shots_required: shots,
  objective: 'o', constraint: 'c', brief: 'b', self_check: ['1', '2', '3'], body: '', file: `${c}/assignments/${s}.md`,
})

// Course p0 lessons, by order (D = device):          drills (shots)
//   a  any                                            d-a (3)
//   b  any                                            d-b1 (2), d-b2 (4)
//   c  any                                            none
//   d  camera                                         d-cam (1)
//   e  any                                            d-e-ph (2, phone-only drill: hidden for a camera)
//   f  any                                            d-f1 (1), d-f2 (1), d-f3 (1)
//   g  any                                            d-g1 (2, any), d-g-ph (5, phone-only)
// Course p1: x any, d-x (3).
// Milestones (all in p0):
//   chk      checkpoint, 4 shots, covers [b, a] (array order is not lesson order)  -> after b
//   chk-d    checkpoint, 2 shots, covers [d]                                       -> after d on camera; unplaced on phone (d hidden)
//   chk-ph   checkpoint, 1 shot, phone-only, covers [a]                            -> after a on phone; not visible on camera
//   cap      capstone, 8 shots, covers [c, d]                                      -> after d on camera, after c on phone
//   chk-far  checkpoint, 1 shot, covers [p1/x] (another course's lesson)           -> no covered lesson in p0: unplaced
// Visible sequence: camera p0: a b c d e f g | p1: x.   phone p0: a b c e f g | p1: x.
export const catalog: Catalog = {
  profiles: ['nikon-z30', 'phone'],
  courses: [course('p1', 2), course('p0', 1)],
  lessons: [
    lesson('p0', 'g', 7, 'any', ['d-g1', 'd-g-ph']),
    lesson('p0', 'a', 1, 'any', ['d-a']),
    lesson('p1', 'x', 1, 'any', ['d-x']),
    lesson('p0', 'd', 4, 'camera', ['d-cam']),
    lesson('p0', 'b', 2, 'any', ['d-b1', 'd-b2']),
    lesson('p0', 'f', 6, 'any', ['d-f1', 'd-f2', 'd-f3']),
    lesson('p0', 'c', 3, 'any'),
    lesson('p0', 'e', 5, 'any', ['d-e-ph']),
  ],
  assignments: [
    assignment('p0', 'cap', 'capstone', ['p0/c', 'p0/d'], 'any', 8),
    assignment('p0', 'd-a', 'drill', ['p0/a'], 'any', 3),
    assignment('p0', 'chk-far', 'checkpoint', ['p1/x'], 'any', 1),
    assignment('p0', 'd-b1', 'drill', ['p0/b'], 'any', 2),
    assignment('p0', 'd-b2', 'drill', ['p0/b'], 'any', 4),
    assignment('p0', 'd-cam', 'drill', ['p0/d'], 'camera', 1),
    assignment('p0', 'd-e-ph', 'drill', ['p0/e'], 'phone', 2),
    assignment('p0', 'd-f1', 'drill', ['p0/f'], 'any', 1),
    assignment('p0', 'd-f2', 'drill', ['p0/f'], 'any', 1),
    assignment('p0', 'd-f3', 'drill', ['p0/f'], 'any', 1),
    assignment('p0', 'd-g1', 'drill', ['p0/g'], 'any', 2),
    assignment('p0', 'd-g-ph', 'drill', ['p0/g'], 'phone', 5),
    assignment('p0', 'chk', 'checkpoint', ['p0/b', 'p0/a'], 'any', 4),
    assignment('p0', 'chk-d', 'checkpoint', ['p0/d'], 'any', 2),
    assignment('p0', 'chk-ph', 'checkpoint', ['p0/a'], 'phone', 1),
    assignment('p1', 'd-x', 'drill', ['p1/x'], 'any', 3),
  ],
  tips: [],
}

const profiles = [
  { slug: 'nikon-z30', name: 'Nikon Z30', device: 'camera' as const },
  { slug: 'phone', name: 'Phone', device: 'phone' as const },
]
export const camera = resolveGear({ status: 'loaded', slug: 'nikon-z30' }, profiles)
export const phone = resolveGear({ status: 'loaded', slug: 'phone' }, profiles)
export const none = resolveGear({ status: 'loaded', slug: null }, profiles)
export const gearError = resolveGear({ status: 'error' }, profiles)

/** `read` is the read order, latest first (and the read set); `done` are completed assignments. */
export const progress = (read: string[] = [], done: string[] = []): Progress => ({
  readLessons: new Set(read),
  completedAssignments: new Set(done),
  readOrder: [...read],
})

/** The `NextUp` the app would pass for a practise result: the drill `stem` of lesson `lessonSlug` in course `courseSlug`. */
export function practiseNext(courseSlug: string, lessonSlug: string, stem: string): NextUp {
  const a = catalog.assignments.find((x) => x.slug === `${courseSlug}/${stem}`)
  const l = catalog.lessons.find((x) => x.slug === `${courseSlug}/${lessonSlug}`)
  if (!a || !l) throw new Error('fixture')
  return {
    assignment: {
      slug: a.slug, href: `/learn/${courseSlug}/assignments/${stem}`, title: a.title, kind: 'drill', kindLabel: 'Drill',
      shotsRequired: a.shots_required, shotsLabel: `${a.shots_required} shots`, complete: false,
    },
    lesson: { title: l.title, href: `/learn/${l.slug}` },
    courseTitle: `Course ${courseSlug}`,
    practise: true,
  }
}
