import type { Catalog, Lesson } from './catalog'
import { coursePageModel, visibleSequence, type AssignmentItem, type Gear } from './page-model'

export type MarkReadState = { status: 'idle' | 'read' | 'error' }
export type Progress = { readLessons: ReadonlySet<string>; completedAssignments: ReadonlySet<string>; readOrder: readonly string[] }
export type ResumeLesson = { title: string; href: string; courseTitle: string }
export type CourseProgress = { lessonsRead: number; lessonsTotal: number; assignmentsDone: number; assignmentsTotal: number }
export type NextUp = { assignment: AssignmentItem; lesson: { title: string; href: string } | null; courseTitle: string; practise: boolean }

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many)

/** An assignment is complete once the learner's linked shots reach `shots_required`. */
export function isComplete(linked: number, required: number): boolean {
  return linked >= required
}

/** Visible lessons read and visible assignments done for one course; null when the course is not in the catalog. */
export function courseProgress(catalog: Catalog, courseSlug: string, gear: Gear, progress: Progress): CourseProgress | null {
  const model = coursePageModel(catalog, courseSlug, gear)
  if (!model) return null
  // A Set: one assignment can be listed by two lessons and must count once. Hidden items are never in the model.
  const assignments = new Set([...model.lessons.flatMap((l) => [...l.assignments, ...l.milestones]), ...model.checkpoints, ...model.capstones].map((a) => a.slug))
  return {
    lessonsRead: model.lessons.filter((l) => progress.readLessons.has(l.slug)).length,
    lessonsTotal: model.lessons.length,
    assignmentsDone: [...assignments].filter((s) => progress.completedAssignments.has(s)).length,
    assignmentsTotal: assignments.size,
  }
}

/** "3 of 8 lessons · 2 of 6 assignments"; null when nothing is read or done, so the row keeps its plain lesson count. */
export function courseProgressLabel(p: CourseProgress): string | null {
  if (p.lessonsTotal === 0 || (p.lessonsRead === 0 && p.assignmentsDone === 0)) return null
  const lessons = `${p.lessonsRead} of ${p.lessonsTotal} ${plural(p.lessonsTotal, 'lesson', 'lessons')}`
  if (p.assignmentsTotal === 0) return lessons
  return `${lessons} · ${p.assignmentsDone} of ${p.assignmentsTotal} ${plural(p.assignmentsTotal, 'assignment', 'assignments')}`
}

/** "2 shots to go", or "3 of 3 shots" once the count is reached (capped at the requirement). */
export function shotsToGoLabel(posted: number, required: number): string {
  const noun = plural(required, 'shot', 'shots')
  if (posted >= required) return `${required} of ${required} ${noun}`
  const left = required - posted
  return `${left} ${plural(left, 'shot', 'shots')} to go`
}

/** The first visible assignment not yet completed: courses by order, then each lesson's drills, checkpoints, capstones. */
export function nextUp(catalog: Catalog, gear: Gear, progress: Progress): NextUp | null {
  const practise = practiseFirst(catalog, gear, progress)
  if (practise) return practise
  for (const course of [...catalog.courses].sort((a, b) => a.order - b.order)) {
    const model = coursePageModel(catalog, course.slug, gear)
    if (!model) continue
    const candidates = [
      ...model.lessons.flatMap((l) => l.assignments.map((assignment) => ({ assignment, lesson: { title: l.title, href: l.href } }))),
      ...[...model.lessons.flatMap((l) => l.milestones), ...model.checkpoints, ...model.capstones].map((assignment) => ({ assignment, lesson: null })),
    ]
    // find() keeps the first owner, so a drill listed by two lessons is offered once, under the earlier lesson.
    const next = candidates.find((c) => !progress.completedAssignments.has(c.assignment.slug))
    if (next) return { ...next, courseTitle: course.title, practise: false }
  }
  return null
}

/** The first unread lesson after the most recently read one in the visible sequence, wrapping to the start; null when all are read. */
export function resumeLesson(catalog: Catalog, gear: Gear, progress: Progress): ResumeLesson | null {
  const seq = visibleSequence(catalog, gear.status === 'set' ? gear.device : null)
  // readOrder is latest first; slugs outside the sequence (orphaned, other device) are skipped.
  const anchor = progress.readOrder.map((s) => seq.findIndex((l) => l.slug === s)).find((i) => i >= 0) ?? -1
  const unread = (l: Lesson) => !progress.readLessons.has(l.slug)
  const next = seq.slice(anchor + 1).find(unread) ?? seq.find(unread)
  if (!next) return null
  return { title: next.title, href: `/learn/${next.slug}`, courseTitle: catalog.courses.find((c) => c.slug === next.course)?.title ?? '' }
}

/** The first incomplete visible drill of the most recently read visible lesson, so a read lesson is not left half done; null when there is none. */
export function practiseFirst(catalog: Catalog, gear: Gear, progress: Progress): NextUp | null {
  const seq = visibleSequence(catalog, gear.status === 'set' ? gear.device : null)
  // Same anchor rule as resumeLesson: readOrder is latest first; slugs outside the sequence are skipped.
  const lesson = progress.readOrder.map((s) => seq.find((l) => l.slug === s)).find((l) => l !== undefined)
  const model = lesson && coursePageModel(catalog, lesson.course, gear)
  const row = model && model.lessons.find((l) => l.slug === lesson.slug)
  const drill = row?.assignments.find((a) => a.kind === 'drill' && !progress.completedAssignments.has(a.slug))
  return model && row && drill ? { assignment: drill, lesson: { title: row.title, href: row.href }, courseTitle: model.title, practise: true } : null
}
