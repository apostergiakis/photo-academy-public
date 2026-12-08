import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { coursePageModel, learnHomeModel, lessonPageModel, type ResumeLesson } from '@/domains/learning'
import { CourseCard } from '@/domains/learning/ui/CourseCard'
import { AssignmentList, LessonOutline } from '@/domains/learning/ui/LessonOutline'
import { CourseView, LearnHomeView, LessonView } from '@/domains/learning/ui/views'
import { camera, catalog, links, progress, rowsOf } from './nav-fixtures'

// U1 tappable rows (design spec U1 §9 "Testable assertions"). Fixture: camera catalog, course c0, lessons a b d;
// drill-a under a, drill-b and drill-bd under b, drill-bd under d; checkpoint chk; capstone cap.
// Class names come from the CSS module, so they are matched by their key (as the N2 tests do for srOnly).
const READ = ['c0/a', 'c0/d']
const DONE = ['c0/drill-bd', 'c0/chk']
const model = (p = progress(READ, DONE)) => {
  const m = coursePageModel(catalog, 'c0', camera, p)
  if (!m) throw new Error('model')
  return m
}
const hrefB = '/learn/c0/b'
const resumeB: ResumeLesson = { title: 'Lesson b', href: hrefB, courseTitle: 'Course c0' }

// `resume` is spread so this file typechecks before and after CourseView gains the prop (spec §7); the value is typed.
const courseHtml = (p = progress(READ, DONE), resume?: ResumeLesson | null) =>
  renderToStaticMarkup(createElement(CourseView, { model: model(p), gearName: 'Nikon Z30', ...(resume === undefined ? {} : { resume }) }))

const count = (html: string, needle: string | RegExp) => (html.match(typeof needle === 'string' ? new RegExp(needle, 'g') : needle) ?? []).length
const svgTags = (html: string) => html.match(/<svg[^>]*>/g) ?? []
// The Breadcrumbs separator is also a ChevronRight (spec assertion 2's 9 omits it), so row chevrons are counted outside it.
const noCrumbs = (html: string) => html.replace(/<nav aria-label="Breadcrumb".*?<\/nav>/gs, '')
const chevrons = (html: string) => count(noCrumbs(html), 'lucide-chevron-right')
/** Content of every link that carries the row link class. */
const rowLinks = (html: string) => [...html.matchAll(/<a\b[^>]*class="[^"]*rowLink[^"]*"[^>]*>(.*?)<\/a>/gs)].map((m) => m[1] ?? '')
/** The list item that holds the link titled `title` (nearest <li> before it to the next </li>). */
const liOf = (html: string, title: string) =>
  [...html.matchAll(new RegExp(`>${title}</a>`, 'g'))].map((m) => html.slice(html.lastIndexOf('<li', m.index ?? 0), html.indexOf('</li>', m.index ?? 0) + 5))
const withoutLinks = (html: string) => html.replace(/<a\b[^>]*>.*?<\/a>/gs, '')
const untagged = (s: string) => s.replace(/<[^>]*>/g, '')
const names = (html: string) => links(html).map((l) => l.name)
const markerClass = (s: string, name: string) => new RegExp(`(?<![A-Za-z])${name}(?![A-Za-z])`).test(s)
/** The lesson number markers in DOM order: [number, attributes]. Only a span with digits only counts. */
const lessonMarkers = (html: string) => [...html.matchAll(/<span\b([^>]*)>(\d+)<\/span>/g)].filter((m) => markerClass(m[1] ?? '', 'marker')).map((m) => [Number(m[2]), m[1] ?? ''] as const)

describe('course page rows (spec U1 assertions 1-6)', () => {
  const html = courseHtml()

  it('every lesson, assignment, checkpoint and capstone row has a link with the row link class whose content is exactly its title', () => {
    // 3 lessons + 4 drill entries (drill-bd under b and d) + 1 checkpoint + 1 capstone. Red today: no row link class.
    // U2 moves the checkpoint and capstone (which cover lesson a) into the list after it; where is pinned in
    // practise-course-ui.test.ts, so the rows are compared as a set here.
    expect([...rowLinks(html)].sort()).toEqual(['Lesson a', 'Assignment drill-a', 'Lesson b', 'Assignment drill-b', 'Assignment drill-bd', 'Lesson d', 'Assignment drill-bd', 'Assignment chk', 'Assignment cap'].sort())
  })

  it('no link holds an icon or a marker: the title is the whole accessible name', () => {
    expect(html).toContain('>Lesson a</a>')
    expect(html).toContain('>Assignment drill-a</a>')
    expect(html).toContain('>Assignment chk</a>')
    expect(html).not.toMatch(/<a\b[^>]*>[^<]*<svg/) // guard: passes today, fails if an icon moves inside a link
    for (const l of links(html)) expect(l.name).not.toMatch(/\d+Lesson|Read|Complete|min read|shot/)
  })

  it('has one aria-hidden ChevronRight per row (9 here), and every svg in the page is aria-hidden', () => {
    expect(chevrons(html)).toBe(9) // 3 + 4 + 1 + 1. Red today: no chevrons.
    for (const s of svgTags(html)) expect(s).toContain('aria-hidden="true"')
    // Negative: a course with no checkpoints or capstones lists fewer chevrons, so the count follows the rows.
    const m = model()
    // U2: placed milestones live in the lessons, so they are dropped there too.
    const fewer = renderToStaticMarkup(createElement(CourseView, { model: { ...m, checkpoints: [], capstones: [], lessons: m.lessons.map((l) => ({ ...l, milestones: [] })) }, gearName: 'Nikon Z30' }))
    expect(chevrons(fewer)).toBe(7)
  })

  it('keeps every chevron outside the links', () => {
    expect(chevrons(html)).toBeGreaterThan(0) // red today
    expect(html).not.toMatch(/<a [^>]*>[^<]*<svg/)
    expect(chevrons(withoutLinks(html))).toBe(chevrons(html))
    // A link's content never contains a chevron, even with nested markup.
    for (const c of rowLinks(html)) expect(c).not.toContain('lucide')
  })

  // CHANGED by U2 (spec U2 §9, reverses U1 open question 4): a read lesson with every drill complete shows a tick
  // disc and no number, so lesson d (read, drill-bd done) has no digit marker; lesson a (read, drill-a open) is a
  // half ring that keeps its number; lesson b is unread.
  it('numbers the unread and read-with-open-drill lessons in aria-hidden markers; a read and complete lesson shows a tick disc, not its number', () => {
    const markers = lessonMarkers(html)
    expect(markers.map(([n]) => n)).toEqual([1, 2])
    for (const [, attrs] of markers) expect(attrs).toContain('aria-hidden="true"')
    expect(markers.map(([, attrs]) => markerClass(attrs, 'markerHalf'))).toEqual([true, false])
    const d = liOf(html, 'Lesson d')[0] ?? ''
    expect(d).toMatch(/<span\b[^>]*aria-hidden="true"[^>]*>(?:(?!<\/span>).)*lucide-check/s)
    // Negative: nothing read means no half ring and no disc, and every number stays.
    const fresh = lessonMarkers(courseHtml(progress()))
    expect(fresh.map(([n]) => n)).toEqual([1, 2, 3])
    expect(fresh.some(([, attrs]) => markerClass(attrs, 'markerHalf') || markerClass(attrs, 'markerDone'))).toBe(false)
  })

  it('shows Camera for drills, Flag for the checkpoint and Award for the capstone, and no other kind icon in those rows', () => {
    const kinds = (title: string) => liOf(html, title).map((li) => (['camera', 'flag', 'award'] as const).filter((k) => li.includes(`lucide-${k}`)))
    expect(kinds('Assignment drill-a')).toEqual([['camera']])
    expect(kinds('Assignment drill-b')).toEqual([['camera']])
    expect(kinds('Assignment drill-bd')).toEqual([['camera'], ['camera']])
    expect(kinds('Assignment chk')).toEqual([['flag']])
    expect(kinds('Assignment cap')).toEqual([['award']])
  })

  it('keeps the N2 ticks as text outside the link, and the tick count is 6 more svgs than a new learner (U2: the tick disc on lesson d adds one Check)', () => {
    expect(rowLinks(html).length).toBe(9) // red today: ties this test to the row shape
    expect(rowsOf(html, 'Lesson a')[0]).toContain('Read')
    expect(rowsOf(html, 'Lesson a')[0]).toContain('1 min read')
    expect(rowsOf(html, 'Assignment chk')[0]).toContain('Complete')
    expect(rowsOf(html, 'Assignment chk')[0]).toContain('2 shots')
    expect(rowsOf(html, 'Lesson b')[0]).not.toMatch(/\bRead\b/)
    expect(rowsOf(html, 'Assignment cap')[0]).not.toMatch(/\bComplete\b/)
    expect(svgTags(html).length - svgTags(courseHtml(progress())).length).toBe(6)
  })

  it('keeps assignment meta as the kind label then shots, with frame slots hidden from assistive tech', () => {
    expect(rowsOf(html, 'Assignment drill-a')[0]).toContain('Drill · 2 shots')
    expect(rowsOf(html, 'Assignment chk')[0]).toContain('2 shots') // U2 adds the kind word to placed milestone rows ("Checkpoint · 2 shots")
    expect(count(html, 'data-slot=') + count(html, 'slotSmall')).toBeGreaterThan(0)
    expect(html).toMatch(/aria-hidden="true"[^>]*class="[^"]*slotStrip/)
    expect(chevrons(html)).toBe(9) // red today; keeps the row shape tied to this test
  })
})

describe('Up next on the course page (spec U1 assertions 7-10)', () => {
  const actionNames = (html: string) => names(html).filter((n) => /^(Start|Continue): /.test(n))

  it('mid-course: marks the resume lesson once, with a Continue link named "Continue: Lesson b" to the same href', () => {
    const html = courseHtml(progress(['c0/a']), resumeB)
    expect(count(html, 'Up next')).toBe(1)
    expect(rowsOf(html, 'Lesson b')[0]).toContain('Up next')
    expect(rowsOf(html, 'Lesson a')[0]).not.toContain('Up next')
    expect(rowsOf(html, 'Lesson d')[0]).not.toContain('Up next')
    expect(actionNames(html)).toEqual(['Continue: Lesson b'])
    const hrefs = links(html).filter((l) => l.name === 'Continue: Lesson b' || l.name === 'Lesson b').map((l) => l.href)
    expect(hrefs).toEqual([hrefB, hrefB])
    expect(names(html).filter((n) => n.startsWith('Start:'))).toEqual([])
  })

  it('mid-course: only the resume lesson gets the up next marker class', () => {
    const html = courseHtml(progress(['c0/a']), resumeB)
    const flags = lessonMarkers(html).map(([, attrs]) => markerClass(attrs, 'markerUpNext'))
    expect(flags).toEqual([false, true, false])
  })

  it('fresh course: says Start, not Continue ("Start: Lesson b")', () => {
    const html = courseHtml(progress(), resumeB)
    expect(actionNames(html)).toEqual(['Start: Lesson b'])
    expect(count(html, 'Up next')).toBe(1)
    expect(names(html).filter((n) => n.startsWith('Continue:'))).toEqual([])
  })

  it('counts only this course: lessons read elsewhere keep Start, a read lesson after the resume lesson makes it Continue', () => {
    expect(actionNames(courseHtml(progress(['c4/x']), resumeB))).toEqual(['Start: Lesson b'])
    expect(actionNames(courseHtml(progress(['c0/d']), resumeB))).toEqual(['Continue: Lesson b'])
  })

  it('resume on the first or last visible lesson marks that lesson and no other', () => {
    for (const [title, i] of [['Lesson a', 0], ['Lesson d', 2]] as const) {
      const html = courseHtml(progress(), { title, href: model().lessons[i]?.href ?? '', courseTitle: 'Course c0' })
      expect(actionNames(html)).toEqual([`Start: ${title}`])
      expect(rowsOf(html, title)[0]).toContain('Up next')
      expect(count(html, 'Up next')).toBe(1)
    }
  })

  it('marks nothing for resume null, resume absent, a resume in another course, or a lesson this course does not list', () => {
    const cases: [string, ResumeLesson | null | undefined][] = [
      ['null', null],
      ['absent', undefined],
      ['other course', { title: 'x', href: '/learn/c1/x', courseTitle: 'Course c1' }],
      ['other course, same lesson slug', { title: 'Lesson b', href: '/learn/c4/b', courseTitle: 'Course c4' }],
      ['hidden by gear (camera hides c)', { title: 'Lesson c', href: '/learn/c0/c', courseTitle: 'Course c0' }],
    ]
    for (const [label, resume] of cases) {
      const html = courseHtml(progress(['c0/a']), resume)
      expect(count(html, 'Up next'), label).toBe(0)
      expect(actionNames(html), label).toEqual([])
      expect(lessonMarkers(html).some(([, attrs]) => markerClass(attrs, 'markerUpNext')), label).toBe(false)
    }
  })

  it('marks nothing when every lesson is read (resume is null then)', () => {
    const html = courseHtml(progress(['c0/a', 'c0/b', 'c0/d']), null)
    expect(count(html, 'Up next')).toBe(0)
    expect(actionNames(html)).toEqual([])
    expect(rowsOf(html, 'Lesson b')[0]).toMatch(/\bRead\b/) // read rows keep the word
  })

  it('keeps the action name apart from the bare title, and keeps Read, Complete and Up next out of every link name', () => {
    const html = courseHtml(progress(['c0/a'], DONE), resumeB)
    const toB = links(html).filter((l) => l.href === hrefB)
    expect(toB.map((l) => l.name)).toEqual(['Lesson b', 'Continue: Lesson b']) // red today: no action link
    expect(links(html).filter((l) => /Read|Complete|Up next/.test(l.name))).toEqual([])
    // The action is a sibling of the title link, never nested in it.
    expect(html).not.toMatch(/<a\b[^>]*>(?:(?!<\/a>).)*<a\b/s)
    // The visible word comes first (WCAG 2.5.3 label in name), the title is the visually hidden suffix.
    expect(html).toMatch(/>Continue<[^>]*srOnly[^>]*>: Lesson b<\/span>|>Continue<span[^>]*>: Lesson b<\/span>/)
  })
})

describe('AssignmentList rows, lesson page rail (spec U1 assertion 11)', () => {
  const m = lessonPageModel(catalog, 'c0', 'b', camera, progress(READ, DONE))
  const html = renderToStaticMarkup(createElement(AssignmentList, { items: m?.assignments ?? [], withKind: true }))

  it('gives each item one aria-hidden chevron, a Camera kind icon, and keeps "Drill · 2 shots"', () => {
    for (const title of ['Assignment drill-b', 'Assignment drill-bd']) {
      const [li] = liOf(html, title)
      expect(li, title).toBeDefined()
      expect(count(li ?? '', 'lucide-chevron-right'), title).toBe(1)
      expect(count(li ?? '', 'lucide-camera'), title).toBe(1)
      expect(li, title).not.toMatch(/lucide-(flag|award)/)
      for (const s of svgTags(li ?? '')) expect(s).toContain('aria-hidden="true"')
      expect(rowsOf(html, title)[0], title).toContain('Drill · 2 shots')
    }
    expect(rowsOf(html, 'Assignment drill-b')[0]).not.toMatch(/\bComplete\b/)
    expect(rowsOf(html, 'Assignment drill-bd')[0]).toMatch(/\bComplete\b/)
  })

  it('has role="list" and row link classes whose content is the title only', () => {
    expect(html).toMatch(/<ul\b[^>]*role="list"/)
    expect(rowLinks(html)).toEqual(['Assignment drill-b', 'Assignment drill-bd'])
  })

  it('Checkpoint and Capstone items get Flag and Award, never Camera, and no kind word', () => {
    const mm = model()
    // U2: placed milestones are in the lessons' `milestones`; AssignmentList still renders the unplaced ones.
    const cp = renderToStaticMarkup(createElement(AssignmentList, { items: [...mm.checkpoints, ...mm.lessons.flatMap((l) => l.milestones)].filter((a) => a.kind === 'checkpoint') }))
    const cap = renderToStaticMarkup(createElement(AssignmentList, { items: [...mm.capstones, ...mm.lessons.flatMap((l) => l.milestones)].filter((a) => a.kind === 'capstone') }))
    expect(cp).toContain('lucide-flag')
    expect(cp).not.toMatch(/lucide-(camera|award)/)
    expect(cap).toContain('lucide-award')
    expect(cap).not.toMatch(/lucide-(camera|flag)/)
    expect(chevrons(cp)).toBe(1)
    expect(chevrons(cap)).toBe(1)
    expect(rowsOf(cp, 'Assignment chk')[0]).not.toContain('Checkpoint')
  })
})

describe('CourseCard (spec U1 assertion 12)', () => {
  const course = { href: '/learn/composition', title: 'Composition', summary: 'Frame it', countLabel: '8 lessons', track: null } as const
  const render = (c: Parameters<typeof CourseCard>[0]['course']) => renderToStaticMarkup(createElement(CourseCard, { course: c }))

  it('adds one aria-hidden chevron outside the link; the link content is exactly the course title; the count stays', () => {
    const html = render(course)
    expect(html).toContain('>8 lessons<')
    expect(html).toMatch(/<h3[^>]*><a\b[^>]*>Composition<\/a><\/h3>/) // title stays in the heading
    expect(chevrons(html)).toBe(1) // red today
    expect(svgTags(html)).toHaveLength(1) // no track, so the chevron is the only icon
    expect(svgTags(html)[0]).toContain('aria-hidden="true"')
    expect(chevrons(withoutLinks(html))).toBe(1)
  })

  it('with a progress label, shows it in place of the count and still has one chevron; with a track, the track icon stays too', () => {
    const labelled = render({ ...course, progressLabel: '3 of 8 lessons · 2 of 6 assignments' })
    expect(labelled).toContain('3 of 8 lessons · 2 of 6 assignments')
    expect(labelled).not.toContain('>8 lessons<')
    expect(chevrons(labelled)).toBe(1)
    const tracked = render({ ...course, track: 'camera' })
    expect(tracked).toContain('lucide-camera')
    expect(tracked).toContain('Camera track')
    expect(chevrons(tracked)).toBe(1)
    expect(svgTags(tracked)).toHaveLength(2)
    for (const s of svgTags(tracked)) expect(s).toContain('aria-hidden="true"')
  })
})

describe('Learn home courses list (spec U1 assertions 12 and 14)', () => {
  const html = renderToStaticMarkup(createElement(LearnHomeView, { model: learnHomeModel(catalog, camera) }))

  it('renders one chevron per course row, none in the links, and keeps the Courses list labelled', () => {
    expect(html).toContain('aria-labelledby="courses-heading"')
    expect(chevrons(html)).toBe(catalog.courses.length) // red today
    expect(chevrons(withoutLinks(html))).toBe(chevrons(html))
    expect(names(html)).toEqual(expect.arrayContaining(['Course c0', 'Course c4']))
  })

  it('gives the Courses list role="list"', () => {
    expect(html).toMatch(/<ol\b[^>]*aria-labelledby="courses-heading"[^>]*role="list"|<ol\b[^>]*role="list"[^>]*aria-labelledby="courses-heading"/)
  })
})

describe('compact outline, lesson page (spec U1 assertions 13 and 14)', () => {
  const lessons = [
    { href: '/learn/c0/a', title: 'Lesson a', current: true, read: true },
    { href: '/learn/c0/b', title: 'Lesson b', current: false, read: false },
  ]
  const compact = renderToStaticMarkup(createElement(LessonOutline, { variant: 'compact', lessons }))
  const lessonHtml = () => {
    const lm = lessonPageModel(catalog, 'c0', 'b', camera, progress(READ, DONE))
    if (!lm) throw new Error('model')
    return renderToStaticMarkup(createElement(LessonView, { model: lm }))
  }

  it('has role="list" and no chevron, no number, no kind icon (Decision 7)', () => {
    expect(compact).toMatch(/<ol\b[^>]*role="list"/) // red today
    expect(chevrons(compact)).toBe(0)
    expect(compact).not.toMatch(/lucide-(camera|flag|award)/)
    expect(lessonMarkers(compact)).toEqual([])
  })

  it('keeps the N2 tick: hidden "Read" outside the link, one aria-hidden svg on the read row, none on the unread row, aria-current on the current one', () => {
    const [first, second] = compact.split('</li>')
    expect(first).toMatch(/<\/a>.*<svg[^>]*aria-hidden="true"/s)
    expect(first).toMatch(/srOnly[^>]*>Read<\/span>/)
    expect(first).not.toMatch(/<a [^>]*>[^<]*Read/)
    expect(first).toContain('aria-current="page"')
    expect(second).not.toContain('<svg')
    expect(second).not.toContain('Read')
    expect(second).not.toContain('aria-current')
    expect(untagged(second ?? '').trim()).toBe('Lesson b')
  })

  it('on the lesson page, no chevron in either course outline nav (drawer and column), while the rail has them', () => {
    const html = lessonHtml()
    const navs = [...html.matchAll(/<nav aria-label="Course outline".*?<\/nav>/gs)].map((m) => m[0])
    expect(navs).toHaveLength(2)
    for (const nav of navs) {
      expect(chevrons(nav)).toBe(0)
      expect(nav).toMatch(/<ol\b[^>]*role="list"/) // red today
    }
    // Scoped to the rail: the pager's "Next lesson" link has its own chevron.
    const rail = html.match(/<section aria-labelledby="assignments-heading".*?<\/section>/s)?.[0] ?? ''
    expect(chevrons(rail)).toBe(2) // drill-b and drill-bd. Red today.
  })
})
