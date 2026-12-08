import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { lessonPageModel, type Gear, type PagerLink, type Progress } from '@/domains/learning'
import { LessonPager } from '@/domains/learning/ui/LessonPager'
import type { Thumb } from '@/domains/learning/ui/ThumbStrip'
import { LessonView } from '@/domains/learning/ui/views'
import { camera, catalog, phone, progress } from './practise-fixtures'
import { links, names, words } from './nav-fixtures'

// U2 lesson page (design spec U2 §2 Lesson page and Pager, §5 Copy, §9 Test hooks). Rendered with renderToStaticMarkup.
//
// Prop shapes the implementer follows (spec §7, Blueprint contract):
//  - LessonView gains `drillSlots?: Record<string, Thumb[]>`, keyed by the assignment slug (`p0/d-a`), one entry per
//    required shot: a thumb object for a posted shot, null for an empty slot. Posted count = non-null entries.
//    A missing key counts as 0 posted with `shotsRequired` empty slots.
//  - LessonView renders the drill line and the practise step when the model has a visible drill AND the lesson is
//    not hidden for the gear (`deviceNote === null`); `endOfLesson` goes inside the step then, else where it is today.
//  - LessonPager gains `quietNext?: boolean`; LessonView passes `model.practiseOpen`.
//  - Class names are the spec's (`pagerQuiet`, `railWide`, `practiseBtnPrimary`); matched by key, as the U1 tests do.

const MARK = createElement('form', { id: 'mark-slot' }, createElement('button', { type: 'button' }, 'Mark as read'))
const thumb = (n: number): Thumb => ({ src: `https://r2.test/${n}` })
const hasClass = (attrs: string, name: string) => new RegExp(`(?<![A-Za-z])${name}(?![A-Za-z])`).test(attrs)

function view(path: string, opts: { gear?: Gear; p?: Progress; slots?: Record<string, Thumb[]>; mark?: boolean } = {}) {
  const [c, l] = path.split('/') as [string, string]
  const m = lessonPageModel(catalog, c, l, opts.gear ?? camera, opts.p ?? progress())
  if (!m) throw new Error('model')
  // drillSlots is spread so the call typechecks whether or not the prop exists yet; the value is typed above.
  return { m, html: renderToStaticMarkup(createElement(LessonView, { model: m, endOfLesson: opts.mark === false ? undefined : MARK, ...(opts.slots ? { drillSlots: opts.slots } : {}) })) }
}
const stepOf = (html: string) => /<section\b[^>]*\bid="practise"[^>]*>.*?<\/section>/s.exec(html)?.[0] ?? ''
const pagerOf = (html: string) => /<nav aria-label="Previous and next".*?<\/nav>/s.exec(html)?.[0] ?? ''
/** The pager's list items: [attrs, content]. */
const pagerItems = (html: string) => [...pagerOf(html).matchAll(/<li\b([^>]*)>(.*?)<\/li>/gs)].map((m) => [m[1] ?? '', m[2] ?? ''] as const)
const nextItem = (html: string) => pagerItems(html).find(([attrs]) => hasClass(attrs, 'pagerNext'))
const count = (s: string, needle: string) => s.split(needle).length - 1
const stepText = (html: string) => words(stepOf(html))

describe('practise step (spec U2 §2)', () => {
  it('is a region named "Now practise it" with id practise, headed by an h2', () => {
    const { html } = view('p0/a')
    const step = stepOf(html)
    expect(step).not.toBe('')
    expect(step).toMatch(/<section\b(?=[^>]*aria-labelledby="practise-heading")/)
    expect(step).toMatch(/<h2\b[^>]*\bid="practise-heading"[^>]*>Now practise it<\/h2>/)
  })

  it('sits after the body and before the pager, inside the article, with Mark as read inside it', () => {
    const { html } = view('p0/a')
    const at = (s: string) => html.indexOf(s)
    expect(at('Body of a')).toBeGreaterThan(-1)
    expect(at('Body of a')).toBeLessThan(at('id="practise"'))
    expect(at('id="practise"')).toBeLessThan(at('aria-label="Previous and next"'))
    expect(at('<article')).toBeLessThan(at('id="practise"'))
    expect(at('id="practise"')).toBeLessThan(at('</article>'))
    expect(stepOf(html)).toContain('id="mark-slot"')
    expect(stepOf(html)).toContain('Mark as read')
    // The slot renders once, not also after the step.
    expect(count(html, 'id="mark-slot"')).toBe(1)
  })

  it('shows the drill as an h3 card (title is not a link), with "Drill · 0 of 3 shots" and one empty slot per required shot', () => {
    const step = stepOf(view('p0/a').html)
    expect(step).toMatch(/<h3\b[^>]*>Assignment d-a<\/h3>/)
    expect(step).not.toMatch(/<h3\b[^>]*><a\b/)
    expect(stepText(view('p0/a').html)).toContain('Drill · 0 of 3 shots')
    expect(count(step, 'data-slot="empty"')).toBe(3)
    expect(count(step, 'data-slot="filled"')).toBe(0)
    expect(step).toMatch(/aria-hidden="true"[^>]*class="[^"]*thumbs/) // the strip is decorative, the meta carries the count
  })

  it('has a primary link named "Open drill: <title>" to the drill page', () => {
    const { html } = view('p0/a')
    const open = links(stepOf(html)).filter((l) => /^Open drill/.test(l.name))
    expect(open).toEqual([{ name: 'Open drill: Assignment d-a', href: '/learn/p0/assignments/d-a' }])
    const tag = /<a\b[^>]*>Open drill<span[^>]*>: Assignment d-a<\/span><\/a>/.exec(stepOf(html))?.[0] ?? ''
    expect(tag).not.toBe('') // visible "Open drill", hidden ": title" suffix
    expect(tag).toMatch(/primary/i)
    expect(names(stepOf(html))).toContain('Open drill: Assignment d-a') // the hidden ": " joins them
  })

  it('fills the slots with the learner\'s thumbs first and counts them: "Drill · 1 of 3 shots"', () => {
    const { html } = view('p0/a', { slots: { 'p0/d-a': [thumb(1), null, null] } })
    const step = stepOf(html)
    expect(stepText(html)).toContain('Drill · 1 of 3 shots')
    expect(count(step, 'data-slot="filled"')).toBe(1)
    expect(count(step, 'data-slot="empty"')).toBe(2)
    expect(step).toContain('src="https://r2.test/1"')
    expect(step).not.toContain('Complete')
  })

  it('renders 0 posted with every slot empty when drillSlots has no entry for the drill, and still renders the step', () => {
    for (const slots of [undefined, {}, { 'p0/other': [thumb(1)] }] as (Record<string, Thumb[]> | undefined)[]) {
      const { html } = view('p0/a', { slots })
      expect(stepText(html)).toContain('Drill · 0 of 3 shots')
      expect(count(stepOf(html), 'data-slot="empty"')).toBe(3)
    }
  })

  it('shows an unavailable tile for a shot whose thumb could not be signed, and counts it as posted', () => {
    const { html } = view('p0/a', { slots: { 'p0/d-a': [{ src: null }, null, null] } })
    expect(stepOf(html)).toContain('lucide-image-off')
    expect(stepText(html)).toContain('Drill · 1 of 3 shots')
  })

  it('posted at the requirement but not recorded: "3 of 3 shots", no Complete, still the primary Open drill and a quiet pager', () => {
    const { html } = view('p0/a', { slots: { 'p0/d-a': [thumb(1), thumb(2), thumb(3)] } })
    expect(stepText(html)).toContain('Drill · 3 of 3 shots')
    expect(stepText(html)).not.toContain('Complete')
    expect(stepOf(html)).toMatch(/primary[^>]*>Open drill/i)
    expect(nextItem(html)?.[0]).toMatch(/pagerQuiet/)
  })

  it('complete: "Drill · 3 of 3 shots · Complete" with a tick, a secondary Open drill, outside any link name', () => {
    const { html } = view('p0/a', { p: progress([], ['p0/d-a']), slots: { 'p0/d-a': [thumb(1), thumb(2), thumb(3)] } })
    const step = stepOf(html)
    expect(stepText(html)).toContain('Drill · 3 of 3 shots · Complete')
    expect(step).toMatch(/<svg[^>]*lucide-check[^>]*aria-hidden="true"/)
    const open = /<a\b[^>]*>Open drill<span/.exec(step)?.[0] ?? ''
    expect(open).not.toBe('')
    expect(open).not.toMatch(/primary/i)
    for (const l of links(step)) expect(l.name).not.toMatch(/Complete/)
  })

  it('keeps the heading "Now practise it" when the drill is complete', () => {
    expect(stepOf(view('p0/a', { p: progress([], ['p0/d-a']) }).html)).toContain('>Now practise it</h2>')
  })

  it('has no nested card: one h3 only for a lesson with one drill', () => {
    expect(count(stepOf(view('p0/a').html), '<h3')).toBe(1)
  })
})

describe('practise step with several drills (spec U2 decision 1)', () => {
  it('shows one card for the first open drill and "And 1 more:" with the other drill as a link', () => {
    const { html } = view('p0/b')
    const step = stepOf(html)
    expect(count(step, '<h3')).toBe(1)
    expect(step).toMatch(/<h3\b[^>]*>Assignment d-b1<\/h3>/)
    expect(stepText(html)).toContain('And 1 more: Assignment d-b2')
    expect(links(step).map((l) => l.name)).toEqual(expect.arrayContaining(['Open drill: Assignment d-b1', 'Assignment d-b2']))
    expect(links(step).find((l) => l.name === 'Assignment d-b2')?.href).toBe('/learn/p0/assignments/d-b2')
    expect(stepText(html)).toContain('Drill · 0 of 2 shots')
  })

  it('gives the card to the first INCOMPLETE drill and marks the complete one "(Complete)" outside its link', () => {
    const { html } = view('p0/b', { p: progress([], ['p0/d-b1']) })
    const step = stepOf(html)
    expect(step).toMatch(/<h3\b[^>]*>Assignment d-b2<\/h3>/)
    expect(stepText(html)).toContain('Drill · 0 of 4 shots')
    expect(stepText(html)).toContain('And 1 more: Assignment d-b1 (Complete)')
    expect(links(step).find((l) => l.name === 'Open drill: Assignment d-b2')).toBeTruthy()
    for (const l of links(step)) expect(l.name).not.toMatch(/Complete/)
    expect(nextItem(html)?.[0]).toMatch(/pagerQuiet/) // one drill is still open
  })

  it('all complete: the card is the first drill with a secondary Open drill, "(Complete)" after the other, normal pager', () => {
    const { html } = view('p0/b', { p: progress([], ['p0/d-b1', 'p0/d-b2']) })
    const step = stepOf(html)
    expect(step).toMatch(/<h3\b[^>]*>Assignment d-b1<\/h3>/)
    expect(/<a\b[^>]*>Open drill<span/.exec(step)?.[0]).not.toMatch(/primary/i)
    expect(stepText(html)).toContain('And 1 more: Assignment d-b2 (Complete)')
    expect(links(html).some((l) => l.name === 'Next lesson: Lesson c')).toBe(true)
    expect(nextItem(html)?.[0]).not.toMatch(/pagerQuiet/)
  })

  it('says "And 2 more:" and lists the other drills in lesson order, comma separated', () => {
    const { html } = view('p0/f')
    expect(stepText(html).replace(/ ,/g, ',')).toContain('And 2 more: Assignment d-f2, Assignment d-f3') // words() spaces out tags; the comma sits after the link
    expect(links(stepOf(html)).map((l) => l.name).filter((n) => n.startsWith('Assignment'))).toEqual(['Assignment d-f2', 'Assignment d-f3'])
    expect(count(stepOf(html), '<h3')).toBe(1)
  })

  it('lists only drills visible for the gear: a camera sees one card and no "And" line, a phone sees the second drill', () => {
    const cam = view('p0/g').html
    expect(stepText(cam)).not.toContain('And ')
    expect(stepText(cam)).toContain('Drill · 0 of 2 shots')
    const ph = view('p0/g', { gear: phone }).html
    expect(stepText(ph)).toContain('And 1 more: Assignment d-g-ph')
  })
})

describe('drill line under the lesson title (spec U2 §2 Drill line)', () => {
  const drillLine = (html: string) => /<a\b[^>]*href="#practise"[^>]*>.*?<\/a>/s.exec(html)?.[0] ?? ''

  it('links to #practise with the total shots: "Ends with a drill: 3 shots"', () => {
    const { html } = view('p0/a')
    expect(links(html).filter((l) => l.href === '#practise')).toEqual([{ href: '#practise', name: 'Ends with a drill: 3 shots' }])
    expect(drillLine(html)).toMatch(/<svg[^>]*lucide-arrow-down[^>]*aria-hidden="true"|<svg[^>]*aria-hidden="true"[^>]*lucide-arrow-down/)
  })

  it('says "1 shot" for one shot, and "2 drills" with the total across drills', () => {
    expect(names(drillLine(view('p0/d').html))).toBe('Ends with a drill: 1 shot')
    expect(names(drillLine(view('p0/b').html))).toBe('Ends with 2 drills: 6 shots')
    expect(names(drillLine(view('p0/f').html))).toBe('Ends with 3 drills: 3 shots')
  })

  it('counts only visible drills', () => {
    expect(names(drillLine(view('p0/g').html))).toBe('Ends with a drill: 2 shots')
    expect(names(drillLine(view('p0/g', { gear: phone }).html))).toBe('Ends with 2 drills: 7 shots')
  })

  it('is in the header after the title and reading time, before the course outline, and stays once the drill is complete', () => {
    for (const p of [progress(), progress([], ['p0/d-a'])]) {
      const { html, m } = view('p0/a', { p })
      const at = (s: string) => html.indexOf(s)
      expect(at('<h1')).toBeLessThan(at(m.readingLabel))
      expect(at(m.readingLabel)).toBeLessThan(at('href="#practise"'))
      expect(at('href="#practise"')).toBeLessThan(at('</header>'))
      expect(count(html, 'href="#practise"')).toBe(1)
    }
  })

  it('is absent, with no practise step, for a lesson without a drill', () => {
    const { html } = view('p0/c')
    expect(html).not.toContain('#practise')
    expect(html).not.toContain('id="practise"')
    expect(html).not.toContain('Ends with')
    expect(html).not.toContain('Now practise it')
  })

  it('is absent for a lesson whose only drill is hidden for the gear', () => {
    expect(view('p0/e').html).not.toContain('Ends with')
    expect(view('p0/e').html).not.toContain('id="practise"')
    expect(names(drillLine(view('p0/e', { gear: phone }).html))).toBe('Ends with a drill: 2 shots')
  })
})

describe('Mark as read placement', () => {
  it('stays where L7 put it (after the body, before the pager, in no practise step) for a lesson without drills', () => {
    const { html } = view('p0/c')
    expect(count(html, 'Mark as read')).toBe(1)
    expect(html.indexOf('Body of c')).toBeLessThan(html.indexOf('id="mark-slot"'))
    expect(html.indexOf('id="mark-slot"')).toBeLessThan(html.indexOf('aria-label="Previous and next"'))
  })

  it('moves into the step only when the lesson has a visible drill (the phone-only drill does not count on a camera)', () => {
    expect(stepOf(view('p0/e').html)).toBe('')
    expect(view('p0/e').html).toContain('id="mark-slot"')
    expect(stepOf(view('p0/e', { gear: phone }).html)).toContain('id="mark-slot"')
  })

  it('renders nothing extra when there is no end-of-lesson slot, with or without drills', () => {
    expect(view('p0/a', { mark: false }).html).not.toContain('Mark as read')
    expect(view('p0/a', { mark: false }).html).toContain('id="practise"')
    expect(view('p0/c', { mark: false }).html).not.toContain('Mark as read')
  })

  it('stays, with no step, no drill line and no pager, on a lesson hidden by the gear', () => {
    const { html } = view('p0/d', { gear: phone })
    expect(html).toContain('id="mark-slot"')
    expect(html).not.toContain('id="practise"')
    expect(html).not.toContain('Ends with')
    expect(html).not.toContain('aria-label="Previous and next"')
  })
})

describe('pager while a drill is open (spec U2 Pager)', () => {
  it('says "Skip to next lesson: <title>" while the drill is open, and the old "Next lesson" name is gone', () => {
    const { html } = view('p0/a')
    expect(links(pagerOf(html)).map((l) => l.name)).toEqual(['Skip to next lesson: Lesson b'])
    expect(links(pagerOf(html))[0]?.href).toBe('/learn/p0/b')
    expect(nextItem(html)?.[0]).toMatch(/pagerQuiet/)
  })

  it('says "Next lesson: <title>" once every drill of the lesson is complete, with no quiet class', () => {
    const { html } = view('p0/a', { p: progress([], ['p0/d-a']) })
    expect(links(pagerOf(html)).map((l) => l.name)).toEqual(['Next lesson: Lesson b'])
    expect(nextItem(html)?.[0]).not.toMatch(/pagerQuiet/)
  })

  it('says "Next lesson" for a lesson with no drill', () => {
    const { html } = view('p0/c')
    expect(links(pagerOf(html)).map((l) => l.name)).toEqual(['Previous lesson: Lesson b', 'Next lesson: Lesson d'])
    expect(html).not.toContain('Skip to')
    expect(pagerItems(html).some(([attrs]) => hasClass(attrs, 'pagerQuiet'))).toBe(false)
  })

  it('never makes Previous quiet, and keeps its name', () => {
    const { html } = view('p0/b')
    expect(links(pagerOf(html)).map((l) => l.name)).toEqual(['Previous lesson: Lesson a', 'Skip to next lesson: Lesson c'])
    const prev = pagerItems(html).find(([, content]) => content.includes('Previous lesson'))
    expect(prev?.[0]).not.toMatch(/pagerQuiet/)
  })

  it('says "Skip to next course: <course title>" at the end of a course', () => {
    const { html } = view('p0/g')
    expect(links(pagerOf(html)).map((l) => l.name)).toContain('Skip to next course: Course p1')
    expect(links(pagerOf(html)).find((l) => l.name.startsWith('Skip'))?.href).toBe('/learn/p1/x')
  })

  it('keeps the label "Back to Learn" at the very end but makes it quiet, with no "Skip" word', () => {
    const open = view('p1/x').html
    expect(links(pagerOf(open)).map((l) => l.name)).toEqual(['Back to Learn'])
    expect(open).not.toContain('Skip to')
    expect(nextItem(open)?.[0]).toMatch(/pagerQuiet/)
    const done = view('p1/x', { p: progress([], ['p1/d-x']) }).html
    expect(links(pagerOf(done)).map((l) => l.name)).toEqual(['Back to Learn'])
    expect(nextItem(done)?.[0]).not.toMatch(/pagerQuiet/)
  })

  it('has no filled button in the pager in either state, and never disables or hides the next link', () => {
    for (const p of [progress(), progress([], ['p0/d-a'])]) {
      const pager = pagerOf(view('p0/a', { p }).html)
      expect(pager).not.toMatch(/primary|disabled/i)
      expect(pager).toContain('href="/learn/p0/b"')
    }
  })
})

describe('LessonPager quietNext (spec U2 §7)', () => {
  const next = (label: PagerLink['label'], title: string | null, href: string): PagerLink => ({ label, title, href })
  const prev: PagerLink = { label: 'Previous lesson', title: 'Before', href: '/learn/c/before' }
  const render = (n: PagerLink, quietNext?: boolean) => renderToStaticMarkup(createElement(LessonPager, { prev, next: n, ...(quietNext === undefined ? {} : { quietNext }) }))
  const nameOf = (html: string) => links(pagerOf(html)).map((l) => l.name)

  it('maps Next lesson to Skip to next lesson, and Next course to Skip to next course, only when quiet', () => {
    expect(nameOf(render(next('Next lesson', 'After', '/learn/c/after'), true))).toEqual(['Previous lesson: Before', 'Skip to next lesson: After'])
    expect(nameOf(render(next('Next course', 'Course 2', '/learn/c2/x'), true))).toEqual(['Previous lesson: Before', 'Skip to next course: Course 2'])
    for (const quiet of [false, undefined]) {
      expect(nameOf(render(next('Next lesson', 'After', '/learn/c/after'), quiet))).toEqual(['Previous lesson: Before', 'Next lesson: After'])
      expect(nameOf(render(next('Next course', 'Course 2', '/learn/c2/x'), quiet))).toEqual(['Previous lesson: Before', 'Next course: Course 2'])
    }
  })

  it('shows the quiet direction word visibly and the title after a hidden ": "', () => {
    const html = render(next('Next lesson', 'After', '/learn/c/after'), true)
    expect(html).toMatch(/>Skip to next lesson<\/span><span[^>]*>: <\/span>/)
  })

  it('leaves Back to Learn as is and adds the quiet class to the next item only', () => {
    const html = render(next('Back to Learn', null, '/learn'), true)
    expect(nameOf(html)).toEqual(['Previous lesson: Before', 'Back to Learn'])
    expect(pagerItems(html).map(([attrs]) => hasClass(attrs, 'pagerQuiet'))).toEqual([false, true])
    expect(pagerItems(render(next('Back to Learn', null, '/learn'))).map(([attrs]) => hasClass(attrs, 'pagerQuiet'))).toEqual([false, false])
  })

  it('still renders nothing when both links are null', () => {
    expect(renderToStaticMarkup(createElement(LessonPager, { prev: null, next: null, quietNext: true }))).toBe('')
  })
})

describe('Assignments rail with the practise step (spec U2 decision 3)', () => {
  const railAttrs = (html: string) => /<section\b([^>]*aria-labelledby="assignments-heading"[^>]*)>/.exec(html)?.[1] ?? ''

  it('is marked railWide (hidden below 1280 px) when the practise step renders, and still rendered', () => {
    const { html } = view('p0/a')
    expect(railAttrs(html)).not.toBe('')
    expect(hasClass(railAttrs(html), 'railWide')).toBe(true)
  })

  it('is not marked when the step does not render (lesson hidden for the gear still lists its assignments)', () => {
    const { html } = view('p0/d', { gear: phone })
    expect(html).not.toContain('id="practise"')
    expect(railAttrs(html)).not.toBe('')
    expect(hasClass(railAttrs(html), 'railWide')).toBe(false)
  })
})
