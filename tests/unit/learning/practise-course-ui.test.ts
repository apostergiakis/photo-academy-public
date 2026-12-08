import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { coursePageModel, type Gear, type NextUp, type Progress, type ResumeLesson } from '@/domains/learning'
import { CourseView } from '@/domains/learning/ui/views'
import { camera, catalog, phone, practiseNext, progress } from './practise-fixtures'
import { links, rowsOf, words } from './nav-fixtures'

// U2 course page (design spec U2 §2 Course page, §3 States, §5 Copy, §9 Test hooks). Rendered with renderToStaticMarkup.
//
// Prop shapes the implementer follows (spec §7):
//  - CourseView gains `practise?: NextUp | null` (a result with practise: true). Practise wins over `resume` for Up
//    next, but only when `practise.lesson.href` is one of this course's visible lessons.
//  - Lesson marker: a `<span aria-hidden="true">` with class key `marker`, plus `markerHalf` (read, a visible drill
//    open: shows the number) or `markerDone` (read and every visible drill complete, or no drill: a Lucide Check,
//    no number). Unread keeps the number and neither class. Words live in the meta, outside the link.
//  - Milestone rows are `<li>` items of the same `<ol aria-labelledby="lessons-heading">`, siblings of the lesson
//    `<li>` they follow (after its drill sub-rows), with a Flag or Award svg and no number marker.

const resumeB: ResumeLesson = { title: 'Lesson b', href: '/learn/p0/b', courseTitle: 'Course p0' }
const hasClass = (attrs: string, name: string) => new RegExp(`(?<![A-Za-z])${name}(?![A-Za-z])`).test(attrs)

function render(opts: { gear?: Gear; p?: Progress; resume?: ResumeLesson | null; practise?: NextUp | null } = {}) {
  const m = coursePageModel(catalog, 'p0', opts.gear ?? camera, opts.p ?? progress())
  if (!m) throw new Error('model')
  const extra = { ...(opts.resume === undefined ? {} : { resume: opts.resume }), ...(opts.practise === undefined ? {} : { practise: opts.practise }) }
  return renderToStaticMarkup(createElement(CourseView, { model: m, gearName: 'Nikon Z30', ...extra }))
}

/** Top-level <li> items of the lessons <ol> (lesson rows and milestone rows), nested drill rows kept inside their lesson. */
function topItems(html: string): string[] {
  const start = html.search(/<ol\b[^>]*aria-labelledby="lessons-heading"/)
  const ol = html.slice(start, html.indexOf('</ol>', start))
  const items: string[] = []
  let depth = 0
  let from = 0
  for (const m of ol.matchAll(/<li\b|<\/li>/g)) {
    if (m[0] === '</li>') {
      depth--
      if (depth === 0) items.push(ol.slice(from, (m.index ?? 0) + 5))
    } else {
      if (depth === 0) from = m.index ?? 0
      depth++
    }
  }
  return items
}
const titleOf = (item: string) => /<a\b[^>]*rowLink[^>]*>(.*?)<\/a>/s.exec(item)?.[1] ?? ''
const order = (html: string) => topItems(html).map(titleOf)
const item = (html: string, title: string) => topItems(html).find((i) => titleOf(i) === title) ?? ''
/** The row text of an item's own row (up to the end of its first row div), words only. */
const meta = (html: string, title: string) => rowsOf(html, title)[0] ?? ''
/** The first aria-hidden marker span of an item: its attributes and text. */
const marker = (it: string) => {
  const m = [...it.matchAll(/<span\b([^>]*aria-hidden="true"[^>]*)>(.*?)<\/span>/gs)].find((x) => /marker/.test(x[1] ?? ''))
  return { attrs: m?.[1] ?? '', inner: m?.[2] ?? '', text: (m?.[2] ?? '').replace(/<[^>]*>/g, '') }
}
const READ = ['p0/a', 'p0/b', 'p0/c', 'p0/f']
const DONE = ['p0/d-b1', 'p0/d-b2', 'p0/d-f1']

describe('lesson marker states (spec U2 §2 Lesson marker)', () => {
  const html = render({ p: progress(READ, DONE) })

  it('unread: the number ring with a visually hidden "Not read yet" in the meta, no half or done class', () => {
    const d = item(html, 'Lesson d')
    const mk = marker(d)
    expect(mk.text).toBe('4')
    expect(mk.attrs).toContain('aria-hidden="true"')
    expect(hasClass(mk.attrs, 'markerHalf') || hasClass(mk.attrs, 'markerDone')).toBe(false)
    expect(d).toMatch(/<span[^>]*srOnly[^>]*>[^<]*Not read yet<\/span>/)
    expect(meta(html, 'Lesson d')).toMatch(/min read · Not read yet/)
  })

  it('read with a drill open: the half ring keeps the number; meta says "Read · Drill 0 of 1 done"', () => {
    const mk = marker(item(html, 'Lesson a'))
    expect(hasClass(mk.attrs, 'markerHalf')).toBe(true)
    expect(hasClass(mk.attrs, 'markerDone')).toBe(false)
    expect(mk.text).toBe('1')
    expect(mk.inner).not.toContain('<svg')
    expect(meta(html, 'Lesson a')).toMatch(/min read · Read · Drill 0 of 1 done/)
    expect(item(html, 'Lesson a')).not.toMatch(/Not read yet/)
  })

  it('read, several drills, some open: plural "Drills 1 of 3 done"', () => {
    expect(hasClass(marker(item(html, 'Lesson f')).attrs, 'markerHalf')).toBe(true)
    expect(meta(html, 'Lesson f')).toMatch(/Read · Drills 1 of 3 done/)
  })

  it('read and every drill complete: the tick disc with a Check and no number; meta "Read · Drills 2 of 2 done"', () => {
    const mk = marker(item(html, 'Lesson b'))
    expect(hasClass(mk.attrs, 'markerDone')).toBe(true)
    expect(hasClass(mk.attrs, 'markerHalf')).toBe(false)
    expect(mk.text).toBe('')
    expect(mk.inner).toContain('lucide-check')
    expect(mk.inner).toMatch(/<svg[^>]*aria-hidden="true"/)
    expect(meta(html, 'Lesson b')).toMatch(/Read · Drills 2 of 2 done/)
  })

  it('read with no visible drill: the tick disc and plain "Read", no drill count', () => {
    const mk = marker(item(html, 'Lesson c'))
    expect(hasClass(mk.attrs, 'markerDone')).toBe(true)
    expect(mk.text).toBe('')
    expect(meta(html, 'Lesson c')).toMatch(/min read · Read$/)
    expect(meta(html, 'Lesson c')).not.toMatch(/Drill/)
  })

  it('a read lesson whose only drill is hidden for the gear is a tick disc with no drill count', () => {
    const h = render({ p: progress(['p0/e']) })
    expect(hasClass(marker(item(h, 'Lesson e')).attrs, 'markerDone')).toBe(true)
    expect(meta(h, 'Lesson e')).not.toMatch(/Drill/)
    // The gear that shows the drill sees a half ring.
    const ph = render({ gear: phone, p: progress(['p0/e']) })
    expect(hasClass(marker(item(ph, 'Lesson e')).attrs, 'markerHalf')).toBe(true)
    expect(meta(ph, 'Lesson e')).toMatch(/Read · Drill 0 of 1 done/)
  })

  it('unread keeps its number even when its drill is complete, and shows no drill count', () => {
    const h = render({ p: progress([], ['p0/d-a']) })
    const a = item(h, 'Lesson a')
    expect(marker(a).text).toBe('1')
    expect(hasClass(marker(a).attrs, 'markerDone') || hasClass(marker(a).attrs, 'markerHalf')).toBe(false)
    expect(meta(h, 'Lesson a')).not.toMatch(/Drills? \d/)
    expect(meta(h, 'Lesson a')).toMatch(/Not read yet/)
  })

  it('a new learner sees numbers and "Not read yet" on every lesson, and no tick disc, half ring or drill count', () => {
    const fresh = render()
    for (const t of ['a', 'b', 'c', 'd', 'e', 'f', 'g']) {
      const it = item(fresh, `Lesson ${t}`)
      expect(marker(it).text).toMatch(/^\d$/)
      expect(hasClass(marker(it).attrs, 'markerHalf') || hasClass(marker(it).attrs, 'markerDone')).toBe(false)
      expect(meta(fresh, `Lesson ${t}`)).toMatch(/Not read yet/)
    }
    expect(fresh).not.toMatch(/Drills? \d+ of \d+ done/)
  })

  it('keeps the words out of every link name, every svg aria-hidden, and the lesson link name the bare title', () => {
    for (const l of links(html)) expect(l.name).not.toMatch(/Not read yet|Read\b|Drills? \d|Complete/)
    for (const s of html.match(/<svg[^>]*>/g) ?? []) expect(s).toContain('aria-hidden="true"')
    expect(links(html).map((l) => l.name)).toEqual(expect.arrayContaining(['Lesson a', 'Lesson b', 'Lesson c']))
  })

  it('numbers count lessons only: 1 to 7 on a camera, with milestone rows between and carrying no number', () => {
    const fresh = render()
    const lessonItems = topItems(fresh).filter((i) => /^Lesson /.test(titleOf(i)))
    expect(lessonItems.map((i) => marker(i).text)).toEqual(['1', '2', '3', '4', '5', '6', '7'])
    const phoneItems = topItems(render({ gear: phone })).filter((i) => /^Lesson /.test(titleOf(i)))
    expect(phoneItems.map((i) => marker(i).text)).toEqual(['1', '2', '3', '4', '5', '6']) // d is hidden: a b c e f g
  })
})

describe('Up next with a practise result (spec U2 §2 Up next action)', () => {
  const p = progress(['p0/a'])
  const practise = practiseNext('p0', 'a', 'd-a')
  const actions = (html: string) => links(html).map((l) => l.name).filter((n) => /^(Start|Continue|Practise): /.test(n))

  it('puts Up next on the practise lesson with a "Practise: <drill>" action linking to the drill, and no Start or Continue link', () => {
    const html = render({ p, resume: resumeB, practise })
    expect(actions(html)).toEqual(['Practise: Assignment d-a'])
    expect(links(html).find((l) => l.name === 'Practise: Assignment d-a')?.href).toBe('/learn/p0/assignments/d-a')
    expect(links(html).find((l) => l.name === 'Lesson a')?.href).toBe('/learn/p0/a') // the title still opens the lesson
    expect(html.match(/Up next/g)?.length).toBe(1)
    expect(meta(html, 'Lesson a')).toContain('Up next')
    expect(meta(html, 'Lesson b')).not.toContain('Up next')
  })

  it('shows the visible word first and the drill title as the hidden suffix; the action is not nested in the title link', () => {
    const html = render({ p, practise })
    expect(html).toMatch(/>Practise<span[^>]*srOnly[^>]*>: Assignment d-a<\/span>/)
    expect(html).not.toMatch(/<a\b[^>]*>(?:(?!<\/a>).)*<a\b/s)
  })

  it('keeps the truthful half ring on that row and reads "Up next · … · Read · Drill 0 of 1 done"', () => {
    const html = render({ p, practise })
    expect(hasClass(marker(item(html, 'Lesson a')).attrs, 'markerHalf')).toBe(true)
    expect(meta(html, 'Lesson a')).toMatch(/Up next · \d+ min read · Read · Drill 0 of 1 done/)
  })

  it('wins even when resume is null or absent', () => {
    for (const resume of [null, undefined]) expect(actions(render({ p, practise, ...(resume === undefined ? {} : { resume }) }))).toEqual(['Practise: Assignment d-a'])
  })

  it('falls back to the Start / Continue rule when the practise lesson is in another course', () => {
    const elsewhere = practiseNext('p1', 'x', 'd-x')
    expect(actions(render({ p: progress(['p1/x']), resume: resumeB, practise: elsewhere }))).toEqual(['Start: Lesson b'])
    expect(actions(render({ p, resume: resumeB, practise: elsewhere }))).toEqual(['Continue: Lesson b'])
  })

  it('falls back to the Start / Continue rule for practise null or absent, and marks nothing without either', () => {
    expect(actions(render({ p, resume: resumeB, practise: null }))).toEqual(['Continue: Lesson b'])
    expect(actions(render({ p, resume: resumeB }))).toEqual(['Continue: Lesson b'])
    const none = render({ p, resume: null, practise: null })
    expect(actions(none)).toEqual([])
    expect(none).not.toContain('Up next')
  })
})

describe('milestone rows in the lesson list (spec U2 §2 Milestone rows)', () => {
  const html = render({ p: progress([], ['p0/chk']) })

  it('places each checkpoint and capstone as its own row after the last covered visible lesson, after that lesson\'s drill rows', () => {
    expect(order(html)).toEqual(['Lesson a', 'Lesson b', 'Assignment chk', 'Lesson c', 'Lesson d', 'Assignment chk-d', 'Assignment cap', 'Lesson e', 'Lesson f', 'Lesson g'])
    // Siblings of the lesson items, not nested in them: the lesson's own item holds its drills only.
    expect(item(html, 'Lesson b')).toContain('Assignment d-b2')
    expect(item(html, 'Lesson b')).not.toContain('Assignment chk')
    expect(item(html, 'Lesson d')).not.toContain('Assignment cap')
  })

  it('follows the gear: a phone sees cap after c, the phone-only checkpoint after a, and no hidden lesson row', () => {
    expect(order(render({ gear: phone }))).toEqual(['Lesson a', 'Assignment chk-ph', 'Lesson b', 'Assignment chk', 'Lesson c', 'Assignment cap', 'Lesson e', 'Lesson f', 'Lesson g'])
  })

  it('renders each placed milestone once, inside the Lessons list, and not again in a bottom section', () => {
    for (const t of ['Assignment chk', 'Assignment chk-d', 'Assignment cap']) expect(links(html).filter((l) => l.name === t)).toHaveLength(1)
    const afterList = html.slice(html.indexOf('</ol>', html.search(/<ol\b[^>]*aria-labelledby="lessons-heading"/)))
    expect(afterList).not.toContain('Assignment chk<') // placed ones are only in the list
    expect(afterList).not.toContain('Assignment cap<')
  })

  it('keeps unplaced milestones in the bottom sections, and renders a heading only when its list is not empty', () => {
    const afterList = (h: string) => h.slice(h.indexOf('</ol>', h.search(/<ol\b[^>]*aria-labelledby="lessons-heading"/)))
    // camera: chk-far covers only another course's lesson -> Checkpoints section; nothing left for Capstone.
    const cam = afterList(html)
    expect(cam).toMatch(/<h2\b[^>]*>Checkpoints<\/h2>/)
    expect(cam).not.toMatch(/<h2\b[^>]*>Capstone<\/h2>/)
    expect(links(cam).map((l) => l.name)).toEqual(['Assignment chk-far'])
    // phone: chk-d covers a hidden lesson only, so it joins chk-far at the bottom, by slug.
    const ph = afterList(render({ gear: phone }))
    expect(links(ph).map((l) => l.name)).toEqual(['Assignment chk-d', 'Assignment chk-far'])
    expect(ph).not.toMatch(/<h2\b[^>]*>Capstone<\/h2>/)
    expect(order(render({ gear: phone }))).not.toContain('Assignment chk-d')
  })

  it('shows a Flag for a checkpoint and an Award for a capstone, as aria-hidden svgs, with no number and no Camera', () => {
    const chk = item(html, 'Assignment chk')
    const cap = item(html, 'Assignment cap')
    expect(chk).toContain('lucide-flag')
    expect(chk).not.toMatch(/lucide-(award|camera)/)
    expect(cap).toContain('lucide-award')
    expect(cap).not.toMatch(/lucide-(flag|camera)/)
    for (const it of [chk, cap]) {
      expect(marker(it).text).toBe('')
      expect(it).not.toMatch(/<span\b[^>]*>\d+<\/span>/)
      for (const s of it.match(/<svg[^>]*>/g) ?? []) expect(s).toContain('aria-hidden="true"')
    }
  })

  it('says "Checkpoint · 4 shots" and "Capstone · 8 shots", adds Complete only when complete, with one small slot per shot', () => {
    expect(meta(html, 'Assignment chk')).toContain('Checkpoint · 4 shots · Complete') // chk is done in this render
    expect(meta(html, 'Assignment chk-d')).toMatch(/Checkpoint · 2 shots$/)
    expect(meta(html, 'Assignment cap')).toMatch(/Capstone · 8 shots$/)
    expect(item(html, 'Assignment cap').match(/slotSmall/g)?.length).toBe(8)
    expect(item(html, 'Assignment chk-d').match(/slotSmall/g)?.length).toBe(2)
    expect(item(html, 'Assignment cap')).toMatch(/aria-hidden="true"[^>]*class="[^"]*slotStrip/)
  })

  it('keeps ticks and words out of the milestone link name, and the chevron outside the link', () => {
    const chk = item(html, 'Assignment chk')
    expect(links(chk).map((l) => l.name)).toEqual(['Assignment chk'])
    expect(chk).toContain('lucide-chevron-right')
    expect(chk).not.toMatch(/<a\b[^>]*>[^<]*<svg/)
  })

  it('is a list item of the Lessons list, so it is reachable as an item of that list', () => {
    expect(html).toMatch(/<ol\b[^>]*aria-labelledby="lessons-heading"[^>]*role="list"|<ol\b[^>]*role="list"[^>]*aria-labelledby="lessons-heading"/)
    expect(words(item(html, 'Assignment chk'))).toContain('Assignment chk')
  })
})
