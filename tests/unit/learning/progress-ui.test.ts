import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { assignmentPageModel, type Assignment, type Catalog, type NextUp } from '@/domains/learning'
import { AssignmentBrief } from '@/domains/learning/ui/AssignmentBrief'
import { ContinueCard } from '@/domains/learning/ui/ContinueCard'
import { CourseCard } from '@/domains/learning/ui/CourseCard'
import { UpNextCard } from '@/domains/learning/ui/UpNextCard'

// Rework C: progress UI, rendered to static HTML (precedent: tests/unit/shots/wall-ui.test.ts). Characterisation of
// existing code: these pass today. Each fails if the line named in its comment is reverted.
const text = (html: string) => html.replace(/&#x27;/g, "'").replace(/&amp;/g, '&')
const next = (over: Partial<NextUp> = {}, shotsRequired = 3): NextUp => ({
  assignment: { slug: 'composition/follow-me', href: '/learn/composition/assignments/follow-me', title: 'Follow me', kind: 'drill', kindLabel: 'Drill', shotsRequired, shotsLabel: 'shots', complete: false },
  lesson: { title: 'Leading lines', href: '/learn/composition/leading-lines' },
  courseTitle: 'Composition',
  practise: false,
  ...over,
})
const slots = (n: number, filled = 0) => Array.from({ length: n }, (_, i) => (i < filled ? { src: `https://r2.test/${i}` } : null))
const count = (html: string, needle: string) => html.split(needle).length - 1

describe('ContinueCard', () => {
  it('is a Continue region with the assignment title as h2, the meta line and one slot per required shot', () => {
    const html = text(renderToStaticMarkup(createElement(ContinueCard, { next: next(), slots: slots(3, 1), posted: 1 })))
    expect(html).toContain('<section aria-label="Continue"')
    expect(html).toMatch(/<h2[^>]*>Follow me<\/h2>/)
    expect(html).toContain('Composition · Drill · 2 shots to go')
    expect(count(html, 'data-slot=')).toBe(3) // fails if slots are capped or dropped
    expect(html).toMatch(/aria-hidden="true"[^>]*class="[^"]*thumbs/)
  })

  it('links Open drill to the assignment and Read lesson to the lesson when there is one', () => {
    const html = renderToStaticMarkup(createElement(ContinueCard, { next: next(), slots: slots(3), posted: 0 }))
    expect(html).toMatch(/<a[^>]*href="\/learn\/composition\/assignments\/follow-me"[^>]*>Open drill<\/a>/)
    expect(html).toMatch(/<a[^>]*href="\/learn\/composition\/leading-lines"[^>]*>Read lesson<\/a>/) // fails if `lesson &&` is removed
  })

  it('omits Read lesson for a checkpoint or capstone (lesson null) and names the kind in lower case', () => {
    const n = next({ lesson: null })
    n.assignment = { ...n.assignment, kind: 'checkpoint', kindLabel: 'Checkpoint' }
    const html = renderToStaticMarkup(createElement(ContinueCard, { next: n, slots: slots(3), posted: 0 }))
    expect(html).not.toContain('Read lesson')
    expect(html).toContain('Open checkpoint')
  })

  it('says "3 of 3 shots" once the posted count reaches the requirement', () => {
    const html = renderToStaticMarkup(createElement(ContinueCard, { next: next(), slots: slots(3, 3), posted: 4 }))
    expect(html).toContain('Composition · Drill · 3 of 3 shots')
  })
})

describe('UpNextCard', () => {
  it('is an Up next region with one title link, no heading, and the compact meta line', () => {
    const html = renderToStaticMarkup(createElement(UpNextCard, { next: next(), slots: slots(3), posted: 2 }))
    expect(html).toContain('<section aria-label="Up next"')
    expect(html).toMatch(/<a[^>]*href="\/learn\/composition\/assignments\/follow-me"[^>]*>Follow me<\/a>/)
    expect(html).toContain('Drill · 1 shot to go')
    expect(html).not.toMatch(/<h[1-6]/)
    expect(count(html, '<a ')).toBe(1)
  })

  it('shows at most 6 slots (filled first) and keeps the real count in the meta line when shots_required is 10', () => {
    const html = renderToStaticMarkup(createElement(UpNextCard, { next: next({}, 10), slots: slots(10, 2), posted: 2 }))
    expect(count(html, 'data-slot=')).toBe(6) // fails if max={6} is removed
    expect(count(html, 'data-slot="filled"')).toBe(2)
    expect(html).toContain('Drill · 8 shots to go')
  })
})

describe('CourseCard progress', () => {
  const course = { href: '/learn/composition', title: 'Composition', summary: 'Frame it', countLabel: '8 lessons', track: null } as const
  it('shows the progress label in place of the lesson count when there is one', () => {
    const html = renderToStaticMarkup(createElement(CourseCard, { course: { ...course, progressLabel: '3 of 8 lessons · 2 of 6 assignments' } }))
    expect(html).toContain('3 of 8 lessons · 2 of 6 assignments')
    expect(html).not.toContain('>8 lessons<')
  })
  it('falls back to the lesson count when the label is null or absent', () => {
    expect(renderToStaticMarkup(createElement(CourseCard, { course: { ...course, progressLabel: null } }))).toContain('>8 lessons<') // fails if `?? countLabel` is dropped
    expect(renderToStaticMarkup(createElement(CourseCard, { course }))).toContain('>8 lessons<')
  })
})

describe('AssignmentBrief completed suffix', () => {
  const a: Assignment = {
    slug: 'composition/follow-me', course: 'composition', title: 'Follow me', kind: 'drill', covers: [], device: 'any', shots_required: 3,
    objective: 'Obj', constraint: 'Con', brief: 'Brief', self_check: ['1', '2', '3'], body: '', file: 'f.md',
  }
  const catalog: Catalog = {
    profiles: [], assignments: [a], tips: [], lessons: [],
    courses: [{ slug: 'composition', order: 1, title: 'Composition', summary: 's', file: 'c.md' }],
  }
  const model = assignmentPageModel(catalog, 'composition', 'follow-me', { status: 'none' } as never)
  const wall = (completed?: boolean) => ({ slots: [], progressLabel: '3 of 3 shots', completed, extras: null })
  const meta = (completed?: boolean) => {
    if (!model) throw new Error('model')
    return text(renderToStaticMarkup(createElement(AssignmentBrief, { model, wall: wall(completed) })))
  }

  it('appends " · Completed" with a decorative check when the assignment is completed', () => {
    const html = meta(true)
    expect(html).toMatch(/3 of 3 shots · <svg[^>]*aria-hidden="true"[^>]*>.*<\/svg>Completed/)
  })
  it('shows the plain count, no Completed, when it is not (false or absent)', () => {
    expect(meta(false)).not.toContain('Completed')
    expect(meta(undefined)).not.toContain('Completed')
    expect(meta(false)).toContain('3 of 3 shots')
  })
})
