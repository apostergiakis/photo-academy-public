import { createElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { learnHomeModel, type Catalog } from '@/domains/learning'
import { LearnHomeView } from '@/domains/learning/ui/views'
import type { Destination } from '@/domains/shots/domain/upload-sheet-model'
import { ArchiveView, type ArchiveViewProps } from '@/domains/shots/ui/ArchiveView'
import { Rhythm, type RhythmProps } from '@/domains/shots/ui/Rhythm'

// P5 design spec §2, §3, §6, §9, rendered to static HTML. Props are the spec §7 contract:
// Rhythm { weeks (oldest first), count, href?, next? }; ArchiveView and LearnHomeView gain `rhythm?: ReactNode`.
const text = (html: string) => html.replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"')
const flat = (s: string) => text(s).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').replace(/ ([,.;:])/g, '$1').trim() // tags flatten to spaces; none belongs before punctuation
const WEEKS = {
  0: [false, false, false, false],
  1: [false, false, false, true],
  2: [false, false, true, true],
  3: [false, true, true, true],
  4: [true, true, true, true],
} as const
const render = (over: Partial<RhythmProps> & { count: 0 | 1 | 2 | 3 | 4 }) =>
  renderToStaticMarkup(createElement(Rhythm, { weeks: WEEKS[over.count], ...over }))
const links = (html: string) => [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => ({ href: text(/\bhref="([^"]*)"/.exec(m[1] ?? '')?.[1] ?? ''), name: flat(m[2] ?? '') }))
const dots = (html: string) => {
  const group = /<span\b[^>]*aria-hidden="true"[^>]*>((?:(?!<\/span><\/span>)[\s\S])*?<\/span>)<\/span>/.exec(html)?.[1] ?? ''
  return [...group.matchAll(/<span\b[^>]*data-filled="(true|false)"/g)].map((m) => m[1] === 'true')
}
const NEXT = { href: '/learn/composition/leading-lines/drill', title: 'Leading lines' }

describe('Rhythm: some weeks (count 1 to 4)', () => {
  it.each([1, 2, 3, 4] as const)('count %i reads "%i of the last 4 weeks" once, with that many dots filled, oldest first', (count) => {
    const html = render({ count })
    expect(html.match(new RegExp(`${count} of the last 4 weeks`, 'g'))).toHaveLength(1)
    expect(dots(html)).toEqual([...WEEKS[count]])
    expect(html).not.toContain('Ready when you are')
  })

  it('is one <p> line, not a heading, landmark or card', () => {
    const html = render({ count: 2 })
    expect(html).toMatch(/^<p\b/)
    expect(html).not.toMatch(/<h\d|<section|<nav|<aside|role=/)
  })

  it('is plain text on My shots (no href): no link at all', () => {
    expect(links(render({ count: 3 }))).toEqual([])
  })

  it('with href (Learn home) is one link to it, named "N of the last 4 weeks, My shots"', () => {
    const html = render({ count: 2, href: '/shots' })
    expect(links(html)).toEqual([{ href: '/shots', name: '2 of the last 4 weeks, My shots' }])
    expect(html.match(/My shots/g)).toHaveLength(1) // the suffix is in the name exactly once
    expect(html.match(/<a\b/g)).toHaveLength(1)
  })

  it('puts the dots inside the Learn home link, with a hidden-from-AT chevron', () => {
    const html = render({ count: 2, href: '/shots' })
    const a = /<a\b[\s\S]*<\/a>/.exec(html)?.[0] ?? ''
    expect(dots(a)).toHaveLength(4)
    for (const svg of html.match(/<svg\b[^>]*>/g) ?? []) expect(svg).toContain('aria-hidden="true"')
    expect(html).toMatch(/<svg\b/)
  })

  it('ignores `next` when count is 1 to 4', () => {
    expect(links(render({ count: 1, next: NEXT }))).toEqual([])
    expect(render({ count: 1, next: NEXT })).not.toContain('Up next')
  })
})

describe('Rhythm: zero', () => {
  it('four empty dots and "Ready when you are", once', () => {
    const html = render({ count: 0 })
    expect(dots(html)).toEqual([false, false, false, false])
    expect(html.match(/Ready when you are/g)).toHaveLength(1)
    expect(html).not.toMatch(/of the last 4 weeks/)
  })

  it('with `next`: the line, " · ", then one link "Up next: <title>" to next.href', () => {
    const html = render({ count: 0, next: NEXT })
    expect(links(html)).toEqual([{ href: NEXT.href, name: 'Up next: Leading lines' }])
    expect(flat(html)).toContain('Ready when you are · Up next: Leading lines')
  })

  it('with `next: null` or no `next`: text only, no link', () => {
    for (const html of [render({ count: 0, next: null }), render({ count: 0 })]) {
      expect(links(html)).toEqual([])
      expect(html).not.toContain('Up next')
    }
  })

  it('does not link to `href` at zero: the only link is the Up next one', () => {
    expect(links(render({ count: 0, href: '/shots', next: NEXT })).map((l) => l.href)).toEqual([NEXT.href])
    expect(links(render({ count: 0, href: '/shots' }))).toEqual([])
  })
})

describe('Rhythm: read once, never by the dots', () => {
  it.each([0, 1, 2, 3, 4] as const)('count %i: the dot group is aria-hidden, has no text and no role or label', (count) => {
    const html = render({ count })
    const group = /<span\b[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/span><\/span>/.exec(html)?.[0] ?? ''
    expect(group).not.toBe('')
    expect(flat(group)).toBe('')
    expect(group).not.toMatch(/role=|aria-label|<title/)
    expect(dots(html)).toHaveLength(4)
  })

  it('filled versus empty is carried by data-filled, not by colour alone, and no per-dot labels exist', () => {
    expect(render({ count: 2 })).not.toMatch(/aria-label|role="img"|aria-live/)
  })

  it('uses no copy from the PRD 07 "never" list', () => {
    for (const count of [0, 1, 2, 3, 4] as const) expect(flat(render({ count, next: NEXT, href: '/shots' }))).not.toMatch(/streak|missed|broke|lose|don't|behind|keep up|days left/i)
  })
})

// Slots: the route composes <Rhythm/> and hands it to the view; the views never import `shots` (learning) or compute it.
const MARK = '<p>RHYTHM-SLOT</p>'
const slot = createElement('p', null, 'RHYTHM-SLOT') as ReactNode
const at = (html: string, s: string) => html.indexOf(s)

describe('ArchiveView: rhythm slot (spec §2)', () => {
  const destinations: Destination[] = []
  const items = [{ id: '11111111-1111-4111-8111-111111111111', thumbUrl: 'https://r2.test/a', name: 'Follow me, 12 October 2026' }]
  const none = { course: null, assignment: null, device: null, shared: false }
  const props = (over: Partial<ArchiveViewProps> = {}): ArchiveViewProps => ({ items, total: 1, totalKnown: true, filters: none, courses: [], destinations, rhythm: slot, ...over })
  const html = (over: Partial<ArchiveViewProps> = {}) => renderToStaticMarkup(createElement(ArchiveView, props(over)))

  it('renders under the count line and before the filter form and the grid', () => {
    const h = html()
    expect(h).toContain(MARK)
    expect(at(h, MARK)).toBeGreaterThan(at(h, '1 shot'))
    expect(at(h, MARK)).toBeLessThan(at(h, '<form'))
    expect(at(h, MARK)).toBeLessThan(at(h, '<ul'))
  })

  it('renders before the Pairs block when pairs exist', () => {
    // Pairs hide below 2 shots (pairsModel), so use 2 shots; the failed state still renders the "Before and after" block.
    const two = [...items, { id: '22222222-2222-4222-8222-222222222222', thumbUrl: null, name: 'Your shot, 11 October 2026' }]
    const h = html({ items: two, total: 2, pairs: [], pairsFailed: true })
    expect(at(h, 'Before and after')).toBeGreaterThan(-1)
    expect(at(h, MARK)).toBeGreaterThan(-1)
    expect(at(h, MARK)).toBeLessThan(at(h, 'Before and after'))
  })

  it('is absent without the prop', () => {
    expect(html({ rhythm: undefined })).not.toContain('RHYTHM-SLOT')
  })

  it('is hidden in pick mode (?pairWith=)', () => {
    const S1 = '11111111-1111-4111-8111-111111111111'
    const two = [...items, { id: '22222222-2222-4222-8222-222222222222', thumbUrl: null, name: 'Your shot, 11 October 2026' }]
    expect(html({ items: two, total: 2, pairWith: { id: S1, date: '3 March 2026' }, filters: { ...none, pairWith: S1 } })).not.toContain('RHYTHM-SLOT')
  })

  it('is hidden on the empty archive (0 shots)', () => {
    expect(html({ items: [], total: 0 })).not.toContain('RHYTHM-SLOT')
  })
})

describe('LearnHomeView: rhythm slot (spec §2)', () => {
  const empty = { profiles: [], courses: [], lessons: [], assignments: [], tips: [] } as unknown as Catalog
  const model = learnHomeModel(empty, { gear: 'camera' } as unknown as Parameters<typeof learnHomeModel>[1])
  const view = (extra: Record<string, ReactNode> = {}) => renderToStaticMarkup(createElement(LearnHomeView, { model, rhythm: slot, ...extra }))

  it('renders after the Continue card, before Bookmarks and the Courses heading', () => {
    const h = view({ continueCard: createElement('p', null, 'CONTINUE-CARD'), bookmarks: createElement('p', null, 'BOOKMARKS') })
    expect(at(h, MARK)).toBeGreaterThan(at(h, 'CONTINUE-CARD'))
    expect(at(h, MARK)).toBeLessThan(at(h, 'BOOKMARKS'))
    expect(at(h, MARK)).toBeLessThan(at(h, 'Courses'))
  })

  it('renders with no Continue card, after the h1', () => {
    const h = view()
    expect(at(h, MARK)).toBeGreaterThan(at(h, '</h1>'))
  })

  it('is absent without the prop', () => {
    expect(renderToStaticMarkup(createElement(LearnHomeView, { model }))).not.toContain('RHYTHM-SLOT')
  })
})
