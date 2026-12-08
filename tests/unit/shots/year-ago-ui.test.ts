import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { lightboxModel, type LightboxShot, type ShotWallRef } from '@/domains/shots/domain/lightbox-model'
import type { PairShot, ShotPair } from '@/domains/shots/domain/pairs'
import { reshootHref } from '@/domains/shots/domain/year-ago'
import { ArchiveView, type ArchiveViewProps } from '@/domains/shots/ui/ArchiveView'
import { Lightbox } from '@/domains/shots/ui/Lightbox'
import { YearAgoSection, type YearAgoItem } from '@/domains/shots/ui/YearAgoSection'

// P4 components rendered to static HTML (no DOM library). Names follow design spec §9.
// Assumed props: YearAgoSection { items: YearAgoItem[] } (title already resolved to the assignment title or "Your shot");
// ArchiveView gains { yearAgo?: YearAgoItem[] } and owns the "All shots" h2 (rendered when the card OR Pairs renders).
// Interaction (opening the sheet from the link, focus) is for the verifier by hand; the href contract is pinned here and in upload-sheet-model-reshoot.test.ts.
vi.mock('next/cache', () => ({ revalidatePath: vi.fn() }))

const S1 = '11111111-1111-4111-8111-111111111111'
const S2 = '22222222-2222-4222-8222-222222222222'
const S3 = '33333333-3333-4333-8333-333333333333'
const text = (html: string) => html.replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"')
const accName = (inner: string) =>
  text(
    inner
      .replace(/<(span|svg)\b[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/\1>/g, '')
      .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/g, '')
      .replace(/<img\b[^>]*\balt="([^"]*)"[^>]*>/g, ' $1 ')
      .replace(/<[^>]*>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim()
const links = (html: string) =>
  [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => {
    const attrs = m[1] ?? ''
    return { attrs, inner: m[2] ?? '', href: text(/\bhref="([^"]*)"/.exec(attrs)?.[1] ?? ''), name: text(/\baria-label="([^"]*)"/.exec(attrs)?.[1] ?? accName(m[2] ?? '')) }
  })
const regionOf = (html: string, title: string) => {
  const h2 = new RegExp(`<h2\\b[^>]*id="([^"]+)"[^>]*>${title}</h2>`).exec(html)
  if (!h2) return null
  return new RegExp(`<section\\b[^>]*aria-labelledby="${h2[1]}"[^>]*>([\\s\\S]*?)</section>`).exec(html)?.[1] ?? null
}
const listItems = (html: string, label: string) => {
  const ul = new RegExp(`<ul\\b[^>]*aria-label="${label}"[^>]*>([\\s\\S]*?)</ul>`).exec(html)?.[1] ?? null
  return ul === null ? null : [...ul.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map((m) => m[1] ?? '')
}
const BANNED = /don'?t (miss|lose|forget)|countdown|streak|days? (left|remaining|to go)|hurry|last chance|expire|reminder|notif|running out|\bmissed\b|\blost\b|badge/i

const items: YearAgoItem[] = [
  { id: S1, takenAt: '2025-03-03T10:00:00Z', createdAt: '2026-01-01T00:00:00Z', thumbUrl: 'https://r2.test/s1', title: 'Golden hour' },
  { id: S2, takenAt: null, createdAt: '2025-10-12T10:00:00Z', thumbUrl: 'https://r2.test/s2', title: 'Your shot' },
  { id: S3, takenAt: '2025-10-20T10:00:00Z', createdAt: '2026-01-01T00:00:00Z', thumbUrl: null, title: 'Follow me' },
]
const card = (over: YearAgoItem[] = items) => renderToStaticMarkup(createElement(YearAgoSection, { items: over }))

describe('YearAgoSection', () => {
  it.each([[[]], [undefined]])('renders nothing at all when there is nothing to show (%j): no heading, no wrapper', (empty) => {
    expect(card((empty ?? []) as YearAgoItem[])).toBe('')
  })

  const html = card()
  const region = regionOf(html, 'A year ago')

  it('is a region named by its h2 "A year ago", with the lead line', () => {
    expect(region).not.toBeNull()
    expect(text(html)).toContain("Shots from around this date last year. Take one again and see what's changed.")
  })

  it('lists the shots in a list named "Shots from a year ago", one item each, in the order given (nearest first)', () => {
    const lis = listItems(html, 'Shots from a year ago') ?? []
    expect(lis).toHaveLength(3)
    expect(lis.map((li) => links(li)[0]!.name)).toEqual(['Golden hour, 3 March 2025', 'Your shot, 12 October 2025', 'Follow me, 20 October 2025'])
  })

  it('each item is the thumb link, then the Reshoot link: two links, thumb first (keyboard order thumb, Reshoot, thumb, Reshoot)', () => {
    const lis = listItems(html, 'Shots from a year ago') ?? []
    expect(lis).toHaveLength(3)
    for (const li of lis) {
      const ls = links(li)
      expect(ls).toHaveLength(2)
      expect(ls[0]!.href).toMatch(/^\/shots\/[0-9a-f-]{36}\?from=/)
      expect(ls[1]!.name).toMatch(/^Reshoot .+, \d{1,2} \w+ \d{4}$/)
    }
  })

  it('thumb links go to the lightbox with Back reading My shots, and the image is named by the L8 thumb name', () => {
    const l = links(html).find((x) => x.name === 'Golden hour, 3 March 2025')
    expect(l?.href).toBe(`/shots/${S1}?from=%2Fshots`)
    expect(html).toMatch(/<img[^>]*alt="Golden hour, 3 March 2025"/)
  })

  it('Reshoot links are named "Reshoot <name>", start with the visible word Reshoot (WCAG 2.5.3) and use reshootHref, the one builder', () => {
    const reshoots = links(html).filter((l) => l.name.startsWith('Reshoot'))
    expect(reshoots.map((l) => l.name)).toEqual(['Reshoot Golden hour, 3 March 2025', 'Reshoot Your shot, 12 October 2025', 'Reshoot Follow me, 20 October 2025'])
    expect(reshoots.map((l) => l.href)).toEqual([reshootHref(S1), reshootHref(S2), reshootHref(S3)])
    for (const l of reshoots) expect(accName(l.inner)).toBe('Reshoot')
  })

  it('shows the caption (assignment title or Your shot) aria-hidden, so the thumb is not read twice', () => {
    expect(html).toMatch(/aria-hidden="true"[^>]*>[^<]*Golden hour/)
    expect(html).toMatch(/aria-hidden="true"[^>]*>[^<]*Your shot/)
  })

  it('a missing thumb is the missing tile with words for assistive tech, still a link, and Reshoot is still offered', () => {
    const li = (listItems(html, 'Shots from a year ago') ?? [])[2]!
    expect(li).not.toMatch(/<img/)
    expect(text(li)).toContain('Follow me, 20 October 2025, image unavailable')
    expect(links(li).map((l) => l.name)).toContain('Reshoot Follow me, 20 October 2025')
  })

  it('makes no notification of any kind: no status or alert, no live region, no badge or count, no banned copy', () => {
    expect(region).not.toBeNull()
    expect(html).not.toMatch(/role="(status|alert)"|aria-live|aria-atomic/)
    expect(text(html)).not.toMatch(BANNED)
    expect(accName(region ?? '')).not.toMatch(/\b\d+ (new|shots?)\b/i)
  })
})

describe('ArchiveView: the A year ago card and the "All shots" heading', () => {
  const courses = [{ slug: 'composition', title: 'Composition' }]
  const grid = [{ id: S1, thumbUrl: 'https://r2.test/s1', name: 'Follow me, 3 March 2026' }, { id: S2, thumbUrl: 'https://r2.test/s2', name: 'Your shot, 9 April 2026' }]
  const none = { course: null, assignment: null, device: null }
  const shot = (id: string, takenAt: string): PairShot => ({ id, takenAt, createdAt: takenAt, thumbUrl: null })
  const pairs: ShotPair[] = [{ id: 'p1', createdAt: '2026-07-01T00:00:00Z', before: shot(S1, '2026-03-03T10:00:00Z'), after: shot(S2, '2026-04-09T10:00:00Z') }]
  const view = (over: Partial<ArchiveViewProps> = {}) =>
    renderToStaticMarkup(createElement(ArchiveView, { items: grid, total: 2, totalKnown: true, filters: none, courses, destinations: [], ...over }))
  const allShots = (html: string) => html.match(/<h2\b[^>]*>All shots<\/h2>/g) ?? []

  it('renders the card with the cards items, and orders h1, count, A year ago, Pairs, "All shots", the filter form, then the grid', () => {
    const html = view({ yearAgo: items, pairs })
    const at = (s: string) => html.indexOf(s)
    expect(regionOf(html, 'A year ago')).not.toBeNull()
    expect(at('>A year ago</h2>')).toBeGreaterThan(at('2 shots'))
    expect(at('>Before and after</h2>')).toBeGreaterThan(at('>A year ago</h2>'))
    expect(at('>All shots</h2>')).toBeGreaterThan(at('Your pairs'))
    expect(at('<form')).toBeGreaterThan(at('>All shots</h2>'))
    expect(at('aria-label="Your shots"')).toBeGreaterThan(at('<form'))
    expect(allShots(html)).toHaveLength(1) // one heading, not one from the card and one from Pairs
  })

  it('"All shots" follows the card alone, so the filter form is never read as part of it (no pairs, only the hint)', () => {
    const html = view({ yearAgo: items, pairs: [] })
    expect(allShots(html)).toHaveLength(1)
    expect(html.indexOf('>All shots</h2>')).toBeGreaterThan(html.indexOf('>A year ago</h2>'))
    expect(html.indexOf('<form')).toBeGreaterThan(html.indexOf('>All shots</h2>'))
  })

  it('"All shots" still follows Pairs alone (existing behaviour kept)', () => {
    expect(allShots(view({ pairs }))).toHaveLength(1)
    expect(allShots(view({ yearAgo: [], pairs }))).toHaveLength(1)
  })

  it.each([
    ['yearAgo undefined, no pairs', { pairs: [] as ShotPair[] }],
    ['yearAgo empty, no pairs', { yearAgo: [], pairs: [] as ShotPair[] }],
    ['yearAgo empty, pairs not passed', { yearAgo: [] }],
  ])('renders no card and no "All shots" heading when %s', (_n, over) => {
    const html = view(over)
    expect(regionOf(html, 'A year ago')).toBeNull()
    expect(html).not.toContain('A year ago')
    expect(allShots(html)).toHaveLength(0)
  })

  it('renders no card in pick mode (Pair with…) even when given items', () => {
    const html = view({ yearAgo: items, pairWith: { id: S1, date: '3 March 2026' }, filters: { ...none, pairWith: S1 } })
    expect(html).not.toContain('A year ago')
    expect(html).not.toContain('Reshoot')
    expect(allShots(html)).toHaveLength(0)
  })

  it('renders no card for a learner with no shots (the empty archive is unchanged)', () => {
    const html = view({ items: [], total: 0, yearAgo: items })
    expect(html).not.toContain('A year ago')
    expect(html).not.toContain('Reshoot')
    expect(text(html)).toContain('No shots yet.')
  })
})

describe('Lightbox: Reshoot only for the owner', () => {
  const lbShot: LightboxShot & { fullUrl: string | null } = { id: S2, taken_at: null, created_at: '2026-04-09T10:00:00Z', device_type: 'camera', aperture: null, shutter: null, iso: null, focal_mm: null, lens: null, fullUrl: 'https://r2.test/full' }
  const WALL = '/learn/composition/assignments/follow-me'
  const drill: ShotWallRef = { href: WALL, title: 'Follow me', selfCheck: ['Is it level?'] }
  const sh = (id: string, takenAt: string): PairShot => ({ id, takenAt, createdAt: takenAt, thumbUrl: null })
  const asBefore: ShotPair = { id: 'p1', createdAt: '2026-07-01T00:00:00Z', before: sh(S2, '2026-04-09T10:00:00Z'), after: sh(S3, '2026-05-01T10:00:00Z') }
  const asAfter: ShotPair = { id: 'p2', createdAt: '2026-07-01T00:00:00Z', before: sh(S1, '2026-03-03T10:00:00Z'), after: sh(S2, '2026-04-09T10:00:00Z') }
  const page = (extra: { isOwner?: boolean; pairs?: ShotPair[] }) =>
    renderToStaticMarkup(createElement(Lightbox, { shot: lbShot, model: lightboxModel(lbShot, [drill], WALL), wallTitle: 'Follow me', ...extra }))
  const reshootLinks = (html: string) => links(html).filter((l) => /^Reshoot/.test(l.name))

  it('shows "Reshoot this shot" inside Before and after, after Pair with…, as a link to reshootHref(this shot)', () => {
    const html = page({ isOwner: true, pairs: [] })
    const region = regionOf(html, 'Before and after')!
    expect(region).not.toBeNull()
    const ls = links(region)
    const names = ls.map((l) => l.name)
    expect(names).toContain('Reshoot this shot')
    expect(names.indexOf('Reshoot this shot')).toBeGreaterThan(names.indexOf('Pair with…'))
    expect(ls.find((l) => l.name === 'Reshoot this shot')?.href).toBe(reshootHref(S2))
    expect(accName(ls.find((l) => l.name === 'Reshoot this shot')!.inner)).toBe('Reshoot')
  })

  it.each([
    ['in no pair', []],
    ['a "before" already (G1: it can be reshot again)', [asBefore]],
    ['an "after"', [asAfter]],
    ['both', [asBefore, asAfter]],
  ])('offers exactly one Reshoot for a shot that is %s', (_n, pairs) => {
    expect(reshootLinks(page({ isOwner: true, pairs })).map((l) => l.name)).toEqual(['Reshoot this shot'])
  })

  it.each([
    ['isOwner false', { isOwner: false, pairs: [] }],
    ['isOwner omitted', {}],
    ['isOwner false even if pairs leaked in', { isOwner: false, pairs: [asBefore] }],
  ])('offers no Reshoot, and no reshoot URL, to a non-owner (%s)', (_n, extra) => {
    const html = page(extra)
    expect(reshootLinks(html)).toHaveLength(0)
    expect(text(html)).not.toContain('Reshoot')
    expect(text(html)).not.toContain('reshoot=')
  })
})
