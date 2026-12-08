import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { learnHomeModel, type NextUp, type ResumeLesson } from '@/domains/learning'
import { ContinueCard } from '@/domains/learning/ui/ContinueCard'
import { ResumeLine } from '@/domains/learning/ui/ResumeLine'
import type { Thumb } from '@/domains/learning/ui/ThumbStrip'
import { UpNextCard } from '@/domains/learning/ui/UpNextCard'
import { LearnHomeView } from '@/domains/learning/ui/views'
import { camera, catalog, practiseNext } from './practise-fixtures'
import { links, names, words } from './nav-fixtures'

// U2 Learn home and sidebar (design spec U2 §2 Learn home and sidebar, §5 Copy, §9 Test hooks).
//
// Prop shapes the implementer follows (spec §7):
//  - ResumeLine and LearnHomeView gain `practise?: NextUp | null` (a result with practise: true). When it is set it
//    replaces the "Next unread lesson" link, even when `resume` is null (a finished course with an open drill still
//    has something to practise), so LearnHomeView must render the line for `resume || practise`.
//  - ContinueCard and UpNextCard read `next.practise` (no new prop).

const resumeB: ResumeLesson = { title: 'Lesson b', href: '/learn/p0/b', courseTitle: 'Course p0' }
const practise = practiseNext('p0', 'a', 'd-a')
const flat = (s: string) => s.replace(/\s+/g, ' ').trim()
const slots = (n: number, filled = 0): Thumb[] => Array.from({ length: n }, (_, i) => (i < filled ? { src: `https://r2.test/${i}` } : null))

describe('ResumeLine with a practise result', () => {
  const html = (props: { resume: ResumeLesson; practise?: NextUp | null }) => renderToStaticMarkup(createElement(ResumeLine, props))

  it('says "Practise <drill> before moving on" as one link to the drill, then the course title outside the link', () => {
    const h = html({ resume: resumeB, practise })
    expect(links(h).map((l) => ({ ...l, name: flat(l.name) }))).toEqual([{ href: '/learn/p0/assignments/d-a', name: 'Practise Assignment d-a before moving on' }])
    expect(flat(words(h))).toContain('Practise Assignment d-a before moving on · Course p0')
    expect(h).not.toContain('Next unread lesson')
    expect(flat(names(h))).not.toMatch(/Lesson b/)
  })

  it('keeps one decorative arrow, aria-hidden, inside the link', () => {
    const h = html({ resume: resumeB, practise })
    expect(h).toMatch(/<a\b[^>]*>.*<svg[^>]*aria-hidden="true"[^>]*>.*<\/svg><\/a>/s)
    for (const s of h.match(/<svg[^>]*>/g) ?? []) expect(s).toContain('aria-hidden="true"')
  })

  it('is exactly the N2 line for practise null or absent', () => {
    for (const p of [null, undefined]) {
      const h = html({ resume: resumeB, ...(p === undefined ? {} : { practise: p }) })
      expect(links(h)).toEqual([{ href: '/learn/p0/b', name: 'Next unread lesson: Lesson b' }])
      expect(h).not.toContain('before moving on')
    }
  })

  it('uses the practise lesson\'s course, not the resume lesson\'s', () => {
    const h = html({ resume: { ...resumeB, courseTitle: 'Somewhere else' }, practise })
    expect(flat(words(h))).toContain('· Course p0')
    expect(h).not.toContain('Somewhere else')
  })
})

describe('Learn home with a practise result', () => {
  const model = learnHomeModel(catalog, camera)
  const home = (props: { resume?: ResumeLesson | null; practise?: NextUp | null }) => renderToStaticMarkup(createElement(LearnHomeView, { model, ...props }))

  it('shows the practise link in place of the Next unread lesson link', () => {
    const h = home({ resume: resumeB, practise })
    expect(links(h).map((l) => flat(l.name))).toContain('Practise Assignment d-a before moving on')
    expect(h).not.toContain('Next unread lesson')
  })

  it('still shows it when every lesson is read (resume null) but a drill is open', () => {
    const h = home({ resume: null, practise })
    expect(links(h).map((l) => flat(l.name))).toContain('Practise Assignment d-a before moving on')
    expect(links(h).find((l) => /^Practise/.test(l.name))?.href).toBe('/learn/p0/assignments/d-a')
  })

  it('is the unchanged N2 home without a practise result: Next unread lesson, or nothing', () => {
    expect(links(home({ resume: resumeB, practise: null })).map((l) => l.name)).toContain('Next unread lesson: Lesson b')
    expect(home({ resume: resumeB })).not.toContain('before moving on')
    const bare = home({ resume: null, practise: null })
    expect(bare).not.toContain('Next unread lesson')
    expect(bare).not.toContain('before moving on')
  })
})

describe('ContinueCard with a practise result', () => {
  const render = (next: NextUp, posted = 0) => renderToStaticMarkup(createElement(ContinueCard, { next, slots: slots(3, posted), posted }))
  const metaOf = (h: string) => flat(words(/<p\b[^>]*>.*?<\/p>/s.exec(h)?.[0] ?? ''))

  it('keeps the drill title as the h2 and puts "Practise before moving on" first in the meta line', () => {
    const h = render(practise)
    expect(h).toContain('<section aria-label="Continue"')
    expect(h).toMatch(/<h2[^>]*>Assignment d-a<\/h2>/)
    expect(metaOf(h)).toBe('Practise before moving on · Course p0 · Drill · 3 shots to go')
    expect(metaOf(render(practise, 1))).toBe('Practise before moving on · Course p0 · Drill · 2 shots to go')
  })

  it('keeps the actions: Open drill to the drill, Read lesson to the lesson it follows', () => {
    const h = render(practise)
    expect(links(h)).toEqual([
      { href: '/learn/p0/assignments/d-a', name: 'Open drill' },
      { href: '/learn/p0/a', name: 'Read lesson' },
    ])
  })

  it('is exactly the L7 meta without the practise flag', () => {
    const h = render({ ...practise, practise: false })
    expect(metaOf(h)).toBe('Course p0 · Drill · 3 shots to go')
    expect(h).not.toContain('Practise before moving on')
  })
})

describe('UpNextCard (sidebar) with a practise result', () => {
  const render = (next: NextUp, posted = 0) => renderToStaticMarkup(createElement(UpNextCard, { next, slots: slots(3, posted), posted }))
  const metaOf = (h: string) => flat(words(/<p\b[^>]*>.*?<\/p>/s.exec(h)?.[0] ?? ''))

  it('keeps the drill title link and says "Practise before moving on · 3 shots to go"', () => {
    const h = render(practise)
    expect(h).toContain('<section aria-label="Up next"')
    expect(links(h)).toEqual([{ href: '/learn/p0/assignments/d-a', name: 'Assignment d-a' }])
    expect(metaOf(h)).toBe('Practise before moving on · 3 shots to go')
    expect(metaOf(render(practise, 3))).toBe('Practise before moving on · 3 of 3 shots')
  })

  it('is exactly the L7 meta without the practise flag', () => {
    const h = render({ ...practise, practise: false })
    expect(metaOf(h)).toBe('Drill · 3 shots to go')
    expect(h).not.toContain('Practise before moving on')
  })
})
