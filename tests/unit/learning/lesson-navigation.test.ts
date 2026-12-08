import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { assignmentPageModel, lessonPageModel, type PagerLink } from '@/domains/learning'
import { LessonPager } from '@/domains/learning/ui/LessonPager'
import { AssignmentView, LessonView } from '@/domains/learning/ui/views'
import { camera, catalog, gearError, links, none, names, phone, progress } from './nav-fixtures'

// N2 previous / next (design spec N2 §2, §3, §9). Visible sequence per Gear is documented in nav-fixtures.ts.
const lessonLink = (label: PagerLink['label'], c: string, s: string): PagerLink => ({ label, title: `Lesson ${s}`, href: `/learn/${c}/${s}` })
const nextCourse = (c: string, first: string): PagerLink => ({ label: 'Next course', title: `Course ${c}`, href: `/learn/${c}/${first}` })
const BACK_TO_LEARN: PagerLink = { label: 'Back to Learn', title: null, href: '/learn' }
const nav = (g: typeof camera, c: string, l: string) => {
  const m = lessonPageModel(catalog, c, l, g)
  return { prev: m?.prev, next: m?.next }
}

describe('lessonPageModel prev and next', () => {
  it('gives a lesson in the middle of a course its neighbours in the device-filtered outline', () => {
    expect(nav(camera, 'c0', 'b')).toEqual({ prev: lessonLink('Previous lesson', 'c0', 'a'), next: lessonLink('Next lesson', 'c0', 'd') })
  })

  it('skips lessons hidden for the Gear (phone-only c, then camera-only b)', () => {
    expect(nav(camera, 'c0', 'a').next).toEqual(lessonLink('Next lesson', 'c0', 'b'))
    expect(nav(camera, 'c0', 'd').prev).toEqual(lessonLink('Previous lesson', 'c0', 'b'))
    expect(nav(phone, 'c0', 'a').next).toEqual(lessonLink('Next lesson', 'c0', 'c'))
    expect(nav(phone, 'c0', 'd').prev).toEqual(lessonLink('Previous lesson', 'c0', 'c'))
  })

  it('includes every lesson with no Gear or a Gear error', () => {
    for (const g of [none, gearError]) {
      expect(nav(g, 'c0', 'b')).toEqual({ prev: lessonLink('Previous lesson', 'c0', 'a'), next: lessonLink('Next lesson', 'c0', 'c') })
    }
  })

  it('gives the first visible lesson of a course no Previous, even when an earlier course exists', () => {
    expect(nav(camera, 'c0', 'a').prev).toBeNull()
    expect(nav(camera, 'c4', 'x').prev).toBeNull()
    expect(nav(phone, 'ph-only', 'p1').prev).toBeNull()
    // Previous never crosses into the earlier course.
    expect(nav(camera, 'tail', 'z').prev).toBeNull()
  })

  it('makes the first visible lesson the first, not the first by file: phone-only first lesson of a camera course', () => {
    const c = { ...catalog, lessons: catalog.lessons.map((l) => (l.slug === 'c0/a' ? { ...l, device: 'phone' as const } : l)) }
    expect(lessonPageModel(c, 'c0', 'b', camera)?.prev).toBeNull()
  })

  it('links Next course from the last visible lesson of a course to the first visible lesson of the next course', () => {
    expect(nav(camera, 'c4', 'y').next).toEqual(nextCourse('tail', 'z'))
    expect(nav(phone, 'ph-only', 'p1').next).toEqual(nextCourse('c4', 'x'))
    expect(nav(none, 'c0', 'd').next).toEqual(nextCourse('ph-only', 'p1'))
  })

  it('skips courses with no visible lessons: empty course, and a course hidden by the Gear', () => {
    // camera: ph-only (phone lessons only) and empty (no lessons) sit between c0 and c4.
    expect(nav(camera, 'c0', 'd').next).toEqual(nextCourse('c4', 'x'))
    // phone: empty is skipped; ph-only is shown.
    expect(nav(phone, 'c0', 'd').next).toEqual(nextCourse('ph-only', 'p1'))
  })

  it('names the next course by its own first visible lesson, not by a hidden first lesson', () => {
    const c = { ...catalog, lessons: catalog.lessons.map((l) => (l.slug === 'c4/x' ? { ...l, device: 'phone' as const } : l)) }
    expect(lessonPageModel(c, 'c0', 'd', camera)?.next).toEqual(nextCourse('c4', 'y'))
  })

  it('links back to Learn from the very last visible lesson, with no title', () => {
    expect(nav(camera, 'tail', 'z').next).toEqual(BACK_TO_LEARN)
    expect(nav(phone, 'c4', 'x').next).toEqual(BACK_TO_LEARN) // tail has no phone lesson
    expect(nav(none, 'tail', 'z').next).toEqual(BACK_TO_LEARN)
  })

  it('gives the only visible lesson in the whole catalog Back to Learn and no Previous', () => {
    const one = { ...catalog, courses: catalog.courses.filter((c) => c.slug === 'tail'), lessons: catalog.lessons.filter((l) => l.slug === 'tail/z'), assignments: [] }
    expect(lessonPageModel(one, 'tail', 'z', camera)).toMatchObject({ prev: null, next: BACK_TO_LEARN })
  })

  it('gives a lesson for the other device no neighbours at all', () => {
    expect(nav(camera, 'c0', 'c')).toEqual({ prev: null, next: null }) // phone-only lesson, camera Gear
    expect(nav(phone, 'c0', 'b')).toEqual({ prev: null, next: null }) // camera-only lesson, phone Gear
    expect(nav(phone, 'tail', 'z')).toEqual({ prev: null, next: null }) // the course is hidden entirely
  })

  it('orders courses by `order`, not by catalog position', () => {
    expect(catalog.courses.map((c) => c.slug)).not.toEqual(['c0', 'ph-only', 'empty', 'c4', 'tail'])
    expect(nav(camera, 'c0', 'd').next?.href).toBe('/learn/c4/x')
  })

  it('does not change the lesson page model outside prev and next', () => {
    expect(lessonPageModel(catalog, 'c0', 'b', camera)?.outline.map((o) => o.title)).toEqual(['Lesson a', 'Lesson b', 'Lesson d'])
  })
})

describe('assignmentPageModel prev and next', () => {
  const nav2 = (g: typeof camera, c: string, a: string) => {
    const m = assignmentPageModel(catalog, c, a, g)
    return { prev: m?.prev, next: m?.next }
  }

  it('sends a drill back to its owning lesson and on to that lesson\'s Next item', () => {
    expect(nav2(camera, 'c0', 'drill-a')).toEqual({ prev: lessonLink('Back to lesson', 'c0', 'a'), next: lessonLink('Next lesson', 'c0', 'b') })
    expect(nav2(camera, 'c0', 'drill-b')).toEqual({ prev: lessonLink('Back to lesson', 'c0', 'b'), next: lessonLink('Next lesson', 'c0', 'd') })
  })

  it('uses the owning lesson\'s Next course and Back to Learn items', () => {
    expect(nav2(camera, 'c4', 'drill-x')).toEqual({ prev: lessonLink('Back to lesson', 'c4', 'x'), next: lessonLink('Next lesson', 'c4', 'y') })
    expect(nav2(phone, 'c4', 'drill-x')).toEqual({ prev: lessonLink('Back to lesson', 'c4', 'x'), next: BACK_TO_LEARN })
    expect(nav2(camera, 'c0', 'drill-bd').next).toEqual(lessonPageModel(catalog, 'c0', 'b', camera)?.next)
  })

  it('has next equal to the owning lesson\'s next, whatever the Gear', () => {
    for (const g of [camera, phone, none, gearError]) {
      const owner = assignmentPageModel(catalog, 'c0', 'drill-a', g)
      expect(owner?.next).toEqual(lessonPageModel(catalog, 'c0', 'a', g)?.next)
    }
  })

  it('picks the first owner by order when two lessons list the drill, preferring a visible one', () => {
    expect(nav2(camera, 'c0', 'drill-bd').prev).toEqual(lessonLink('Back to lesson', 'c0', 'b')) // b (order 2) before d (order 4)
    expect(nav2(none, 'c0', 'drill-bd').prev).toEqual(lessonLink('Back to lesson', 'c0', 'b'))
    // phone: b is camera-only and hidden, so the visible owner d wins and its Next course follows.
    expect(nav2(phone, 'c0', 'drill-bd')).toEqual({ prev: lessonLink('Back to lesson', 'c0', 'd'), next: nextCourse('ph-only', 'p1') })
  })

  it('offers only Back to lesson, no next, when the owning lesson is for the other device', () => {
    expect(nav2(phone, 'c0', 'drill-b')).toEqual({ prev: lessonLink('Back to lesson', 'c0', 'b'), next: null })
    expect(nav2(camera, 'c0', 'drill-c')).toEqual({ prev: lessonLink('Back to lesson', 'c0', 'c'), next: null })
  })

  it('gives checkpoints and capstones no pager, for every Gear', () => {
    for (const g of [camera, phone, none, gearError]) {
      expect(nav2(g, 'c0', 'chk')).toEqual({ prev: null, next: null })
      expect(nav2(g, 'c0', 'cap')).toEqual({ prev: null, next: null })
    }
  })

  it('gives a drill that no lesson lists no pager', () => {
    expect(nav2(none, 'c0', 'unowned')).toEqual({ prev: null, next: null })
  })

  it('stays null for an assignment that is not in the course', () => {
    expect(assignmentPageModel(catalog, 'c4', 'drill-a', none)).toBeNull()
  })
})

describe('LessonPager', () => {
  const html = (prev: PagerLink | null, next: PagerLink | null) => renderToStaticMarkup(createElement(LessonPager, { prev, next }))

  it('is a Previous and next navigation with a Previous link then a Next link, named by direction and title', () => {
    const out = html(lessonLink('Previous lesson', 'c0', 'a'), lessonLink('Next lesson', 'c0', 'd'))
    expect(out).toContain('<nav aria-label="Previous and next"')
    expect(links(out)).toEqual([
      { href: '/learn/c0/a', name: 'Previous lesson: Lesson a' },
      { href: '/learn/c0/d', name: 'Next lesson: Lesson d' },
    ])
    expect(out.split('<li').length - 1).toBe(2)
  })

  it('names Next course and Back to lesson items from their own label and title', () => {
    expect(links(html(null, nextCourse('c4', 'x')))).toEqual([{ href: '/learn/c4/x', name: 'Next course: Course c4' }])
    expect(links(html(lessonLink('Back to lesson', 'c0', 'a'), null))).toEqual([{ href: '/learn/c0/a', name: 'Back to lesson: Lesson a' }])
  })

  it('names Back to Learn with one line and no separator', () => {
    const out = html(lessonLink('Previous lesson', 'c0', 'a'), BACK_TO_LEARN)
    expect(links(out)[1]).toEqual({ href: '/learn', name: 'Back to Learn' })
    expect(names(out)).not.toContain('Back to Learn:')
  })

  it('renders one item when only one side exists, and no Previous link when prev is null', () => {
    const out = html(null, lessonLink('Next lesson', 'c0', 'b'))
    expect(links(out).map((l) => l.name)).toEqual(['Next lesson: Lesson b'])
    expect(out.split('<li').length - 1).toBe(1)
    expect(out).not.toContain('Previous lesson')
  })

  it('renders nothing, not an empty navigation, when both are null', () => {
    expect(html(null, null)).toBe('')
  })

  it('hides every chevron from assistive technology and puts no emoji or image in the links', () => {
    const out = html(lessonLink('Previous lesson', 'c0', 'a'), lessonLink('Next lesson', 'c0', 'd'))
    const svgs = out.match(/<svg[^>]*>/g) ?? []
    expect(svgs).toHaveLength(2)
    for (const s of svgs) expect(s).toContain('aria-hidden="true"')
    expect(out).not.toContain('<img')
  })
})

describe('lesson and assignment views carry the pager', () => {
  // U2: while a drill of the lesson is open the Next item reads "Skip to next ..."; `done` completes drills so these
  // N2 assertions keep checking the normal Next item (the quiet one is pinned in practise-lesson-ui.test.ts).
  const lessonHtml = (g: typeof camera, c: string, l: string, done: string[] = []) => {
    const model = lessonPageModel(catalog, c, l, g, progress([], done))
    if (!model) throw new Error('model')
    return renderToStaticMarkup(createElement(LessonView, { model, endOfLesson: createElement('p', null, 'MARK-AS-READ') }))
  }
  const assignmentHtml = (g: typeof camera, c: string, a: string) => {
    const model = assignmentPageModel(catalog, c, a, g)
    if (!model) throw new Error('model')
    return renderToStaticMarkup(createElement(AssignmentView, { model }))
  }

  it('lesson page: the pager sits inside the article, after Mark as read and before the Assignments section', () => {
    const out = lessonHtml(camera, 'c0', 'b', ['c0/drill-b', 'c0/drill-bd'])
    const pager = out.indexOf('aria-label="Previous and next"')
    expect(pager).toBeGreaterThan(out.indexOf('MARK-AS-READ'))
    expect(pager).toBeLessThan(out.indexOf('</article>'))
    expect(pager).toBeLessThan(out.indexOf('id="assignments-heading"'))
    expect(links(out.slice(pager)).slice(0, 2).map((l) => l.name)).toEqual(['Previous lesson: Lesson a', 'Next lesson: Lesson d'])
  })

  it('lesson page: Next course at the end of a course and Back to Learn at the very end', () => {
    expect(links(lessonHtml(camera, 'c0', 'd', ['c0/drill-bd'])).map((l) => l.name)).toContain('Next course: Course c4')
    expect(links(lessonHtml(phone, 'c4', 'x')).find((l) => l.name === 'Back to Learn')?.href).toBe('/learn')
  })

  it('lesson page: no pager on a lesson for the other device, and Mark as read stays', () => {
    const out = lessonHtml(camera, 'c0', 'c')
    expect(out).not.toContain('aria-label="Previous and next"')
    expect(out).toContain('MARK-AS-READ')
  })

  it('assignment page: the pager follows the brief with Back to lesson and the lesson\'s Next item', () => {
    const out = assignmentHtml(camera, 'c0', 'drill-a')
    const pager = out.indexOf('aria-label="Previous and next"')
    expect(pager).toBeGreaterThan(out.indexOf('Self-check'))
    expect(links(out.slice(pager)).map((l) => l.name)).toEqual(['Back to lesson: Lesson a', 'Next lesson: Lesson b'])
  })

  it('assignment page: no pager for a checkpoint or a capstone', () => {
    expect(assignmentHtml(camera, 'c0', 'chk')).not.toContain('aria-label="Previous and next"')
    expect(assignmentHtml(camera, 'c0', 'cap')).not.toContain('aria-label="Previous and next"')
  })

  it('assignment page: only Back to lesson when the owning lesson is for the other device', () => {
    const out = assignmentHtml(phone, 'c0', 'drill-b')
    expect(links(out.slice(out.indexOf('aria-label="Previous and next"'))).map((l) => l.name)).toEqual(['Back to lesson: Lesson b'])
  })
})
