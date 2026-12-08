// Shared fixtures for the N2 tests (not a test file): a catalog with courses that are hidden for one device, empty,
// or the last visible one, so every previous / next / resume branch has a lesson that reaches it.
import { resolveGear, type Assignment, type Catalog, type Course, type Lesson, type Progress } from '@/domains/learning'

type Dev = 'any' | 'camera' | 'phone'
const course = (slug: string, order: number): Course => ({ slug, order, title: `Course ${slug}`, summary: `About ${slug}`, file: `${slug}/course.md` })
const lesson = (c: string, s: string, order: number, device: Dev, assignments: string[] = []): Lesson => ({
  slug: `${c}/${s}`, course: c, title: `Lesson ${s}`, order, device, assignments, body: `Body of ${s}`, file: `${c}/${s}.md`,
})
const assignment = (c: string, s: string, kind: 'drill' | 'checkpoint' | 'capstone', device: Dev, shots = 2): Assignment => ({
  slug: `${c}/${s}`, course: c, title: `Assignment ${s}`, kind, covers: [`${c}/a`], device, shots_required: shots,
  objective: 'o', constraint: 'c', brief: 'b', self_check: ['1', '2', '3'], body: '', file: `${c}/assignments/${s}.md`,
})

// Visible sequence per Gear (courses by order, then lessons by order):
//   camera: c0/a c0/b c0/d | c4/x c4/y | tail/z        (ph-only and empty contribute nothing)
//   phone:  c0/a c0/c c0/d | ph-only/p1 | c4/x         (tail has no phone lesson)
//   none and error: c0/a b c d | ph-only/p1 | c4/x y | tail/z
// Deliberately unsorted: everything must be ordered by `order`.
export const catalog: Catalog = {
  profiles: ['nikon-z30', 'phone'],
  courses: [course('tail', 5), course('c4', 4), course('empty', 3), course('c0', 1), course('ph-only', 2)],
  lessons: [
    lesson('tail', 'z', 1, 'camera'),
    lesson('c4', 'y', 2, 'camera'),
    lesson('c0', 'd', 4, 'any', ['drill-bd']),
    lesson('c0', 'b', 2, 'camera', ['drill-b', 'drill-bd']),
    lesson('ph-only', 'p1', 1, 'phone'),
    lesson('c0', 'c', 3, 'phone', ['drill-c']),
    lesson('c4', 'x', 1, 'any', ['drill-x']),
    lesson('c0', 'a', 1, 'any', ['drill-a']),
  ],
  assignments: [
    assignment('c0', 'cap', 'capstone', 'any'),
    assignment('c0', 'drill-bd', 'drill', 'any'),
    assignment('c0', 'drill-c', 'drill', 'phone'),
    assignment('c0', 'chk', 'checkpoint', 'any'),
    assignment('c0', 'unowned', 'drill', 'any'),
    assignment('c0', 'drill-a', 'drill', 'any'),
    assignment('c0', 'drill-b', 'drill', 'camera'),
    assignment('c4', 'drill-x', 'drill', 'any'),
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

/** Progress where `read` is the read order, latest first (and the read set); `done` are completed assignments. */
export const progress = (read: string[] = [], done: string[] = []): Progress => ({
  readLessons: new Set(read),
  completedAssignments: new Set(done),
  readOrder: [...read],
})

/** Plain text of rendered HTML with entities decoded; tags removed with no separator, so a hidden ": " joins the lines. */
export const names = (html: string) => html.replace(/<[^>]*>/g, '').replace(/&#x27;/g, "'").replace(/&amp;/g, '&')
/** Plain text with tags replaced by a space, for "does this row say Read" checks. */
export const words = (html: string) => names(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()
/** Every link in the HTML: its accessible name (content text) and href. */
export const links = (html: string) =>
  [...html.matchAll(/<a [^>]*?href="([^"]*)"[^>]*>(.*?)<\/a>/gs)].map((m) => ({ href: m[1] ?? '', name: names(m[2] ?? '') }))
/** The text of each row that holds a link named `title`: from the link to the end of its line (`</div>`) or list item. */
export const rowsOf = (html: string, title: string) => {
  const rows: string[] = []
  for (const m of html.matchAll(new RegExp(`>${title}</a>`, 'g'))) {
    const rest = html.slice((m.index ?? 0) + m[0].length)
    const end = Math.min(...['</div>', '</li>'].map((t) => (rest.indexOf(t) < 0 ? Infinity : rest.indexOf(t))))
    rows.push(words(m[0] + rest.slice(0, end)))
  }
  return rows
}
