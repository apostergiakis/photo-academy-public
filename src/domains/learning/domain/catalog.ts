import { bodyEmbedProblems, lessonEmbedProblems } from './embeds'
import { bodyImageProblems, lessonFigureProblems } from './figures'
import type { AssignmentFrontmatter, CourseFrontmatter, GearTipFrontmatter, LessonFrontmatter } from './content'

/** Every entry carries its path-derived slug and its file path relative to the content root. */
type Located = { file: string; body: string }
export type Course = CourseFrontmatter & { file: string; slug: string }
export type Lesson = LessonFrontmatter & Located & { slug: string; course: string }
export type Assignment = AssignmentFrontmatter & Located & { slug: string; course: string }
export type GearTip = GearTipFrontmatter & Located & { profile: string; lesson: string }
export type Catalog = {
  courses: Course[]
  lessons: Lesson[]
  assignments: Assignment[]
  tips: GearTip[]
  /** Gear profile slugs. */
  profiles: string[]
}

const COVERS_ARITY = { drill: [1, 1], checkpoint: [2, 4], capstone: [1, Infinity] } as const

function duplicates(kind: string, items: { slug: string; file: string }[], out: string[]) {
  const seen = new Set<string>()
  for (const { slug, file } of items) {
    if (seen.has(slug)) out.push(`${file}: duplicate ${kind} slug "${slug}"`)
    seen.add(slug)
  }
}

/** Checks cross-file rules; returns every problem found, each naming the file and the offending slug. */
export function validateCatalog(catalog: Catalog): string[] {
  const out: string[] = []
  duplicates('course', catalog.courses, out)
  duplicates('lesson', catalog.lessons, out)
  duplicates('assignment', catalog.assignments, out)

  const lessonSlugs = new Set(catalog.lessons.map((l) => l.slug))
  const assignmentSlugs = new Set(catalog.assignments.map((a) => a.slug))

  for (const lesson of catalog.lessons) {
    out.push(...lessonFigureProblems(lesson), ...lessonEmbedProblems(lesson))
    for (const name of lesson.assignments) {
      if (!assignmentSlugs.has(`${lesson.course}/${name}`)) {
        out.push(`${lesson.file}: assignment "${name}" does not exist in course "${lesson.course}"`)
      }
    }
  }

  for (const a of catalog.assignments) {
    out.push(...bodyImageProblems(a.file, a.body), ...bodyEmbedProblems(a.file, a.body))
    const unresolved = a.covers.filter((slug) => !lessonSlugs.has(slug))
    for (const slug of unresolved) out.push(`${a.file}: covers "${slug}", which is not a lesson`)
    const [min, max] = COVERS_ARITY[a.kind]
    if (a.covers.length < min || a.covers.length > max) {
      out.push(`${a.file}: a ${a.kind} must cover ${max === Infinity ? `at least ${min}` : min === max ? min : `${min} to ${max}`} lesson(s), found ${a.covers.length}`)
    }
    if (a.kind === 'capstone') {
      for (const slug of a.covers.filter((s) => lessonSlugs.has(s) && !s.startsWith(`${a.course}/`))) {
        out.push(`${a.file}: capstone covers "${slug}" from another course`)
      }
    }
  }

  for (const tip of catalog.tips) {
    out.push(...bodyImageProblems(tip.file, tip.body), ...bodyEmbedProblems(tip.file, tip.body))
    if (!catalog.profiles.includes(tip.profile)) out.push(`${tip.file}: unknown gear profile "${tip.profile}"`)
    if (!lessonSlugs.has(tip.lesson)) out.push(`${tip.file}: tip for unknown lesson "${tip.lesson}"`)
  }
  return out
}

/** Hides lessons for the other device kind; `null` (no Gear profile) shows all. Order is kept, input untouched. */
export function visibleLessons(
  lessons: readonly Lesson[],
  device: 'camera' | 'phone' | null,
): { lessons: Lesson[]; hiddenCount: number } {
  const shown = lessons.filter((l) => device === null || l.device === 'any' || l.device === device)
  return { lessons: shown, hiddenCount: lessons.length - shown.length }
}
