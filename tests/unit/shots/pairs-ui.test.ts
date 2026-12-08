import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { pairPickHref } from '@/domains/shots/domain/archive'
import { lightboxModel, type LightboxShot, type ShotWallRef } from '@/domains/shots/domain/lightbox-model'
import type { PairShot, ShotPair } from '@/domains/shots/domain/pairs'
import type { Destination } from '@/domains/shots/domain/upload-sheet-model'
import { ArchiveView, type ArchiveViewProps } from '@/domains/shots/ui/ArchiveView'
import { Lightbox } from '@/domains/shots/ui/Lightbox'
import { PairPickGrid } from '@/domains/shots/ui/PairPickGrid'
import { PairsSection } from '@/domains/shots/ui/PairsSection'
import { ShotPairs } from '@/domains/shots/ui/ShotPairs'

// P3 components rendered to static HTML (no DOM library in the repo: effects and events do not run). Names follow design spec §9.
// Interaction states that need events (Unpairing…, Pairing…, focus moves, offline submit) are pinned as pure functions in
// pairs-model.test.ts (pairPickView, unpairView); focus and live-region behaviour are for the verifier by hand.
// Assumed props: ShotPairs { shotId, pairs, action }; PairPickGrid { items, sourceId, action }; PairsSection { pairs, total, failed? };
// Lightbox gains { pairs?: ShotPair[] }; ArchiveView gains { pairWith?: { id, date } | null, pairs?: ShotPair[], pairsFailed?: boolean }.
const S1 = '11111111-1111-4111-8111-111111111111'
const S2 = '22222222-2222-4222-8222-222222222222'
const S3 = '33333333-3333-4333-8333-333333333333'
const S4 = '44444444-4444-4444-8444-444444444444'
const text = (html: string) => html.replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"')
const action = vi.fn()

const shot = (id: string, takenAt: string | null, createdAt = '2026-06-01T00:00:00Z', thumbUrl: string | null = `https://r2.test/${id}`): PairShot => ({ id, takenAt, createdAt, thumbUrl })
const mar3 = shot(S1, '2026-03-03T10:00:00Z')
const apr9 = shot(S2, null, '2026-04-09T10:00:00Z')
const may1 = shot(S3, '2026-05-01T10:00:00Z')
const jun2 = shot(S4, '2026-06-02T10:00:00Z', '2026-06-02T11:00:00Z', null)
const pair = (id: string, createdAt: string, before: PairShot, after: PairShot): ShotPair => ({ id, createdAt, before, after })

/** Accessible name of an element's inner HTML: img alt counts, aria-hidden parts do not. */
const accName = (inner: string) =>
  text(
    inner
      .replace(/<(span|svg)\b[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/\1>/g, '')
      .replace(/<img\b[^>]*\balt="([^"]*)"[^>]*>/g, ' $1 ')
      .replace(/<[^>]*>/g, ' '),
  )
    .replace(/\s+/g, ' ')
    .trim()
const els = (html: string, tag: 'a' | 'button') =>
  [...html.matchAll(new RegExp(`<${tag}\\b([^>]*)>([\\s\\S]*?)</${tag}>`, 'g'))].map((m) => {
    const attrs = m[1] ?? ''
    return { attrs, inner: m[2] ?? '', href: text(/\bhref="([^"]*)"/.exec(attrs)?.[1] ?? ''), name: /\baria-label="([^"]*)"/.exec(attrs)?.[1] ?? accName(m[2] ?? '') }
  })
const links = (html: string) => els(html, 'a')
const buttons = (html: string) => els(html, 'button')
const regionOf = (html: string, title: string) => {
  const h2 = new RegExp(`<h2\\b[^>]*id="([^"]+)"[^>]*>${title}</h2>`).exec(html)
  if (!h2) return null
  return new RegExp(`<section\\b[^>]*aria-labelledby="${h2[1]}"[^>]*>([\\s\\S]*?)</section>`).exec(html)?.[1] ?? null
}
const listItems = (html: string, label: string) => {
  const ul = new RegExp(`<ul\\b[^>]*aria-label="${label}"[^>]*>([\\s\\S]*?)</ul>`).exec(html)?.[1] ?? null
  return ul === null ? null : [...ul.matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map((m) => m[1] ?? '')
}

describe('ShotPairs: the lightbox section', () => {
  const render = (shotId: string, pairs: ShotPair[]) => renderToStaticMarkup(createElement(ShotPairs, { shotId, pairs, action }))

  it('is a region named by its h2 "Before and after"', () => {
    expect(regionOf(render(S1, []), 'Before and after')).not.toBeNull()
  })

  describe('no pairs', () => {
    const html = render(S1, [])
    it('shows the one-line prompt instead of a list, and no Unpair', () => {
      expect(text(html)).toContain('Pair this shot with an older or newer shot of the same subject.')
      expect(html).not.toMatch(/<ul\b[^>]*aria-label="Paired shots"/)
      expect(buttons(html).filter((b) => b.name.startsWith('Unpair'))).toHaveLength(0)
    })

    it('offers Pair with… as a plain link to pairPickHref(shot), no JS needed', () => {
      const link = links(html).find((l) => l.name === 'Pair with…')
      expect(link?.href).toBe(pairPickHref(S1))
      expect(link?.href).toBe(`/shots?pairWith=${S1}`)
    })

    it('has a status live region that is empty until an unpair succeeds, and no alert', () => {
      expect(html).toMatch(/role="status"/)
      expect(text(html)).not.toContain('Unpaired')
      expect(html).not.toContain('role="alert"')
    })
  })

  describe('an "after": one Before row', () => {
    const html = render(S2, [pair('p1', '2026-07-01T00:00:00Z', mar3, apr9)])
    const items = listItems(html, 'Paired shots') ?? []

    it('lists exactly one row, labelled Before, with the date', () => {
      expect(items).toHaveLength(1)
      expect(accName(items[0]!)).toContain('Before')
      expect(text(items[0]!)).toContain('3 March 2026')
    })

    it('links the partner thumb to its lightbox (Back reads My shots) and names it by the alt "Before, 3 March 2026"', () => {
      const link = links(items[0]!).find((l) => l.name === 'Before, 3 March 2026')
      expect(link?.href).toBe(`/shots/${S1}?from=%2Fshots`)
      expect(html).toMatch(/<img[^>]*alt="Before, 3 March 2026"/)
    })

    it('has an Unpair button named "Unpair Before, 3 March 2026", visible text Unpair, with the pair id in a hidden field', () => {
      const unpair = buttons(items[0]!).find((b) => b.name === 'Unpair Before, 3 March 2026')
      expect(unpair).toBeDefined()
      expect(text(unpair!.inner.replace(/<[^>]*>/g, '')).trim()).toMatch(/^Unpair\b/)
      expect(items[0]).toMatch(/<form\b/)
      expect(items[0]).toMatch(/<input\b(?=[^>]*type="hidden")(?=[^>]*name="pairId")(?=[^>]*value="p1")[^>]*>/)
      expect(unpair!.attrs).not.toMatch(/\bdisabled\b/)
    })

    it('still offers Pair with…', () => {
      expect(links(html).some((l) => l.name === 'Pair with…')).toBe(true)
    })
  })

  describe('a "before" of two: After rows oldest first', () => {
    const html = render(S1, [pair('p2', '2026-08-01T00:00:00Z', mar3, may1), pair('p1', '2026-07-01T00:00:00Z', mar3, apr9)])
    it('lists After rows in date order, each with its own Unpair', () => {
      const items = listItems(html, 'Paired shots') ?? []
      expect(items.map((i) => accName(i))).toEqual([expect.stringContaining('After'), expect.stringContaining('After')])
      const names = buttons(html).map((b) => b.name).filter((n) => n.startsWith('Unpair'))
      expect(names).toEqual(['Unpair After, 9 April 2026', 'Unpair After, 1 May 2026'])
      expect(links(html).filter((l) => /^After, /.test(l.name)).map((l) => l.href)).toEqual([`/shots/${S2}?from=%2Fshots`, `/shots/${S3}?from=%2Fshots`])
    })
  })

  describe('both: an after that is also a before', () => {
    it('shows the Before row first, then the After rows', () => {
      const html = render(S2, [pair('p2', '2026-08-01T00:00:00Z', apr9, may1), pair('p1', '2026-07-01T00:00:00Z', mar3, apr9)])
      const names = buttons(html).map((b) => b.name).filter((n) => n.startsWith('Unpair'))
      expect(names).toEqual(['Unpair Before, 3 March 2026', 'Unpair After, 1 May 2026'])
    })
  })

  describe('partner image unavailable', () => {
    const html = render(S3, [pair('p1', '2026-07-01T00:00:00Z', jun2, may1)])
    it('shows the missing tile, still a link named with "image unavailable"', () => {
      expect(html).not.toMatch(/<img/)
      expect(html).toContain('Before, 2 June 2026, image unavailable')
      expect(links(html).some((l) => l.href === `/shots/${S4}?from=%2Fshots`)).toBe(true)
    })
  })
})

describe('Lightbox: Before and after only for the owner', () => {
  const lbShot: LightboxShot & { fullUrl: string | null } = { id: S2, taken_at: null, created_at: '2026-04-09T10:00:00Z', device_type: 'camera', aperture: null, shutter: null, iso: null, focal_mm: null, lens: null, fullUrl: 'https://r2.test/full' }
  const WALL = '/learn/composition/assignments/follow-me'
  const drill: ShotWallRef = { href: WALL, title: 'Follow me', selfCheck: ['Is it level?'] }
  const pairs = [pair('p1', '2026-07-01T00:00:00Z', mar3, apr9)]
  const page = (extra: { isOwner?: boolean; note?: string | null; pairs?: ShotPair[] }) =>
    renderToStaticMarkup(createElement(Lightbox, { shot: lbShot, model: lightboxModel(lbShot, [drill], WALL), wallTitle: 'Follow me', ...extra }))

  it('renders the section after Self-critique and before Also on and Delete shot for the owner', () => {
    const html = page({ isOwner: true, note: null, pairs })
    expect(regionOf(html, 'Before and after')).not.toBeNull()
    const at = (s: string) => html.indexOf(s)
    expect(at('>Before and after</h2>')).toBeGreaterThan(at('>Self-critique</h2>'))
    expect(html.indexOf('Also on:') === -1 || at('Also on:') > at('>Before and after</h2>')).toBe(true)
    expect(html.lastIndexOf('Delete shot')).toBeGreaterThan(at('>Before and after</h2>'))
  })

  it('renders the "no pairs" prompt for an owner whose shot is in no pair', () => {
    expect(text(page({ isOwner: true, pairs: [] }))).toContain('Pair this shot with an older or newer shot of the same subject.')
    expect(text(page({ isOwner: true }))).toContain('Pair this shot with an older or newer shot of the same subject.')
  })

  it.each([
    ['isOwner false', { isOwner: false, pairs: [] }],
    ['isOwner omitted', {}],
    ['isOwner false even if pairs leaked in', { isOwner: false, pairs }],
  ])('renders no section, no partner, no Pair with…, no Unpair for a non-owner (%s)', (_n, extra) => {
    const html = page(extra)
    expect(html).not.toContain('Before and after')
    expect(html).not.toContain('Paired shots')
    expect(html).not.toContain('Unpair')
    expect(html).not.toContain('pairWith')
    expect(html).not.toContain('Pair with')
    expect(html).not.toContain(S1)
  })
})

describe('PairPickGrid (pick mode grid)', () => {
  const items = [
    { id: S1, thumbUrl: 'https://r2.test/s1', name: 'Follow me, 3 March 2026' },
    { id: S2, thumbUrl: 'https://r2.test/s2', name: 'Golden hour, 9 April 2026' },
    { id: S3, thumbUrl: null, name: 'Your shot, 1 May 2026' },
  ]
  const render = (sourceId = S1) => renderToStaticMarkup(createElement(PairPickGrid, { items, sourceId, action }))

  it('is a "Your shots" list with one choose button per shot except the source', () => {
    const lis = listItems(render(), 'Your shots') ?? []
    expect(lis).toHaveLength(2)
    const bs = lis.flatMap((li) => buttons(li))
    expect(bs.map((b) => b.name)).toEqual(['Pair with Golden hour, 9 April 2026', expect.stringMatching(/^Pair with Your shot, 1 May 2026/)])
  })

  it('never offers the source shot: no button, no image, no hidden target for it', () => {
    const html = render()
    expect(html).not.toContain('Follow me, 3 March 2026')
    expect(html).not.toMatch(new RegExp(`name="target"[^>]*value="${S1}"|value="${S1}"[^>]*name="target"`))
    expect(html).not.toContain('https://r2.test/s1')
    // and it follows whichever shot is the source
    expect(buttons(render(S2)).map((b) => b.name).join('|')).not.toContain('Golden hour')
  })

  it('wraps each choice in a form with hidden source and target, and a submit button (works before hydration)', () => {
    const lis = listItems(render(), 'Your shots') ?? []
    for (const [li, target] of [[lis[0]!, S2], [lis[1]!, S3]] as const) {
      expect(li).toMatch(/<form\b/)
      expect(li).toMatch(new RegExp(`<input\\b(?=[^>]*type="hidden")(?=[^>]*name="source")(?=[^>]*value="${S1}")[^>]*>`))
      expect(li).toMatch(new RegExp(`<input\\b(?=[^>]*type="hidden")(?=[^>]*name="target")(?=[^>]*value="${target}")[^>]*>`))
      expect(buttons(li)).toHaveLength(1)
      expect(buttons(li)[0]!.attrs).not.toMatch(/\bdisabled\b/)
      expect(buttons(li)[0]!.attrs).toMatch(/type="submit"/)
    }
  })

  it('uses the thumb image alt as the name source, and the missing tile for a null thumb', () => {
    const html = render()
    expect(html).toMatch(/<img[^>]*alt="Golden hour, 9 April 2026"/)
    expect(html).toContain('Your shot, 1 May 2026, image unavailable')
  })

  it('has a status live region (empty when idle), an alert slot that is empty, and is not busy', () => {
    const html = render()
    expect(html).toMatch(/role="status"/)
    expect(text(html)).not.toContain('Pairing…')
    expect(html).not.toContain('role="alert"')
    expect(html).not.toContain('aria-busy="true"')
  })
})

describe('ArchiveView: pick mode', () => {
  const courses = [{ slug: 'composition', title: 'Composition' }]
  const destinations: Destination[] = [{ slug: 'composition/follow-me', title: 'Follow me', courseTitle: 'Composition', kind: 'drill', covers: [] }]
  const items = [
    { id: S1, thumbUrl: 'https://r2.test/s1', name: 'Follow me, 3 March 2026' },
    { id: S2, thumbUrl: 'https://r2.test/s2', name: 'Golden hour, 9 April 2026' },
    { id: S3, thumbUrl: 'https://r2.test/s3', name: 'Your shot, 1 May 2026' },
  ]
  const none = { course: null, assignment: null, device: null }
  const pairs = [pair('p1', '2026-07-01T00:00:00Z', mar3, apr9)]
  const props = (over: Partial<ArchiveViewProps> = {}): ArchiveViewProps => ({ items, total: 3, totalKnown: true, filters: { ...none, pairWith: S1 }, courses, destinations, pairWith: { id: S1, date: '3 March 2026' }, pairs, ...over })
  const render = (over: Partial<ArchiveViewProps> = {}) => renderToStaticMarkup(createElement(ArchiveView, props(over)))
  const chooseButtons = (html: string) => (listItems(html, 'Your shots') ?? []).flatMap((li) => buttons(li)).filter((b) => b.name.startsWith('Pair with '))

  it('renders Cancel pairing, one h1 "Pair with…", the lead and the count, in that order, before the filter form', () => {
    const html = render()
    expect(html.match(/<h1\b/g)).toHaveLength(1)
    expect(html).toMatch(/<h1[^>]*>Pair with…<\/h1>/)
    expect(html).not.toContain('>My shots<')
    expect(links(html).find((l) => l.name === 'Cancel pairing')?.href).toBe(`/shots/${S1}#pairs`)
    const lead = 'Choose a shot to pair with your shot from 3 March 2026. The older one shows as Before.'
    const t = text(html)
    expect(t).toContain(lead)
    expect(t.indexOf('Cancel pairing')).toBeLessThan(t.indexOf('Pair with…'))
    expect(t.indexOf(lead)).toBeGreaterThan(t.indexOf('Pair with…'))
    expect(t.indexOf('2 shots')).toBeGreaterThan(t.indexOf(lead))
    expect(html.indexOf('<form')).toBeGreaterThan(html.indexOf('2 shots'))
  })

  it('lists choose buttons for every shot but the source, and counts the choices (2 shots, not 3)', () => {
    const html = render()
    expect(chooseButtons(html).map((b) => b.name)).toEqual(['Pair with Golden hour, 9 April 2026', 'Pair with Your shot, 1 May 2026'])
    expect(text(html)).toContain('2 shots')
    expect(text(html)).not.toContain('3 shots')
  })

  it('does not render the Pairs section, the hint or the "All shots" heading', () => {
    const html = render()
    expect(html).not.toContain('Before and after')
    expect(html).not.toContain('Your pairs')
    expect(html).not.toContain('All shots')
    expect(render({ pairs: [] })).not.toContain('Pair an early shot')
  })

  it('keeps the mode through the filter form: a hidden pairWith field with the source id', () => {
    const form = /<form\b[^>]*aria-label="Filter shots"[^>]*>[\s\S]*?<\/form>/.exec(render())?.[0] ?? ''
    expect(form).toMatch(/<input\b(?=[^>]*type="hidden")(?=[^>]*name="pairWith")[^>]*>/)
    expect(form).toContain(`value="${S1}"`)
    expect(form).toMatch(/action="\/shots"/)
  })

  it('filtered: the count reads "1 of 2 shots" and Clear filters keeps pairWith', () => {
    const html = render({ items: [items[0]!, items[1]!], filters: { ...none, device: 'phone', pairWith: S1 } })
    expect(text(html)).toContain('1 of 2 shots')
    expect(links(html).find((l) => l.name === 'Clear filters')?.href).toBe(`/shots?pairWith=${S1}`)
  })

  it('no matches: when the only match is the source, shows the no-match block and Clear filters (keeps pairWith), no buttons', () => {
    const html = render({ items: [items[0]!], filters: { ...none, device: 'phone', pairWith: S1 } })
    expect(text(html)).toContain('No shots match these filters.')
    expect(chooseButtons(html)).toHaveLength(0)
    expect(links(html).filter((l) => l.name === 'Clear filters').every((l) => l.href === `/shots?pairWith=${S1}`)).toBe(true)
  })

  it('nothing to pair with: the source is the only shot, so no count, no form, the message and a Post a shot link', () => {
    const html = render({ items: [items[0]!], total: 1 })
    expect(text(html)).toContain('You need one more shot to make a pair. Post a newer shot of the same subject, then pair them.')
    expect(links(html).find((l) => l.name === 'Post a shot')?.href).toBe('?post')
    expect(html).not.toContain('<form')
    expect(html).not.toMatch(/\d+ shots?</)
    expect(chooseButtons(html)).toHaveLength(0)
    expect(links(html).some((l) => l.name === 'Cancel pairing')).toBe(true)
  })

  it('total not known (count query failed): shows the no-match block, not "need one more", since the archive may hold more shots', () => {
    const html = render({ items: [], total: 1, totalKnown: false })
    expect(text(html)).toContain('No shots match these filters.')
    expect(text(html)).not.toContain('You need one more shot to make a pair.')
    expect(chooseButtons(html)).toHaveLength(0)
  })

  it('total known to be 1: still shows "need one more" when no choices are listed', () => {
    const html = render({ items: [], total: 1, totalKnown: true })
    expect(text(html)).toContain('You need one more shot to make a pair.')
    expect(text(html)).not.toContain('No shots match these filters.')
  })

  it('without pairWith it is the normal archive: "My shots", no choose buttons, no hidden pairWith field', () => {
    const html = render({ pairWith: null, filters: none, pairs: [] })
    expect(html).toMatch(/<h1[^>]*>My shots<\/h1>/)
    expect(html).not.toContain('Cancel pairing')
    expect(html).not.toMatch(/name="pairWith"/)
    expect(chooseButtons(html)).toHaveLength(0)
  })
})

describe('PairsSection and the My shots Pairs block', () => {
  const pairA = pair('p1', '2026-07-01T00:00:00Z', mar3, apr9)
  const pairB = pair('p2', '2026-08-01T00:00:00Z', may1, jun2)
  const section = (over: Partial<Parameters<typeof PairsSection>[0]> = {}) => renderToStaticMarkup(createElement(PairsSection, { pairs: [pairA, pairB], total: 4, ...over }))

  it('is a region "Before and after" with a "Your pairs" list, newest pair first, one li per pair', () => {
    const html = section()
    expect(regionOf(html, 'Before and after')).not.toBeNull()
    const lis = listItems(html, 'Your pairs') ?? []
    expect(lis).toHaveLength(2)
    expect(links(lis[0]!)[0]!.href).toBe(`/shots/${S3}?from=%2Fshots`)
    expect(links(lis[1]!)[0]!.href).toBe(`/shots/${S1}?from=%2Fshots`)
  })

  it('each pair holds two links, Before then After, named by the alt "Before, <date>" and "After, <date>"', () => {
    const lis = listItems(section(), 'Your pairs') ?? []
    expect(links(lis[1]!).map((l) => l.name)).toEqual(['Before, 3 March 2026', 'After, 9 April 2026'])
    expect(links(lis[1]!).map((l) => l.href)).toEqual([`/shots/${S1}?from=%2Fshots`, `/shots/${S2}?from=%2Fshots`])
    expect(lis[1]).toMatch(/<img[^>]*alt="Before, 3 March 2026"/)
  })

  it('shows the visible caption (label and date) but hides it from the link name so it is not read twice', () => {
    const lis = listItems(section(), 'Your pairs') ?? []
    const link = links(lis[1]!)[0]!
    expect(text(link.inner)).toContain('3 March 2026')
    expect(link.inner).toMatch(/aria-hidden="true"[^>]*>[^<]*(Before|3 March 2026)/)
    expect(link.name).toBe('Before, 3 March 2026')
  })

  it('a side with no thumb is the missing tile with its name, still a link', () => {
    const html = section()
    expect(html).toContain('After, 2 June 2026, image unavailable')
    expect(links(html).some((l) => l.href === `/shots/${S4}?from=%2Fshots`)).toBe(true)
  })

  // P4 moved the "All shots" heading to ArchiveView (it now follows the A year ago card too); the ArchiveView ordering test below keeps it pinned.
  it('does not render the "All shots" heading itself (ArchiveView owns it)', () => {
    expect(section()).not.toContain('All shots')
  })

  it('no pairs, two or more shots: the hint, no region, no "All shots" heading', () => {
    const html = section({ pairs: [], total: 2 })
    expect(text(html)).toMatch(/Pair an early shot with a newer one of the same subject to see what's changed\. Open either shot and choose Pair with…/)
    expect(html).not.toContain('Your pairs')
    expect(html).not.toContain('All shots')
    expect(regionOf(html, 'Before and after')).toBeNull()
  })

  it('fewer than two shots: renders nothing', () => {
    expect(section({ pairs: [], total: 1 })).toBe('')
    expect(section({ pairs: [], total: 0 })).toBe('')
  })

  it('a failed read: the heading and the failed line, no list, no hint', () => {
    const html = section({ pairs: [], total: 3, failed: true })
    expect(text(html)).toContain("Couldn't load your pairs. Reload to try again.")
    expect(html).not.toContain('Your pairs')
    expect(html).not.toContain('Pair an early shot')
  })

  describe('inside ArchiveView', () => {
    const courses = [{ slug: 'composition', title: 'Composition' }]
    const items = [{ id: S1, thumbUrl: 'https://r2.test/s1', name: 'Follow me, 3 March 2026' }, { id: S2, thumbUrl: 'https://r2.test/s2', name: 'Your shot, 9 April 2026' }]
    const none = { course: null, assignment: null, device: null }
    const view = (over: Partial<ArchiveViewProps> = {}) => renderToStaticMarkup(createElement(ArchiveView, { items, total: 2, totalKnown: true, filters: none, courses, destinations: [], ...over }))

    it('orders h1, count, Pairs, "All shots", the filter form, then the grid', () => {
      const html = view({ pairs: [pairA] })
      const at = (s: string) => html.indexOf(s)
      expect(at('>Before and after</h2>')).toBeGreaterThan(at('2 shots'))
      expect(at('>All shots</h2>')).toBeGreaterThan(at('Your pairs'))
      expect(at('<form')).toBeGreaterThan(at('>All shots</h2>'))
      expect(html.indexOf('aria-label="Your shots"')).toBeGreaterThan(at('<form'))
    })

    it('shows the hint under the count for two shots and no pairs, and nothing for one shot', () => {
      expect(text(view({ pairs: [] }))).toContain('Pair an early shot with a newer one')
      expect(view({ pairs: [], items: [items[0]!], total: 1 })).not.toContain('Pair an early shot')
    })

    it('shows no hint or Pairs block with no shots at all (the empty archive is unchanged)', () => {
      const html = view({ pairs: [], items: [], total: 0 })
      expect(html).not.toContain('Pair an early shot')
      expect(html).not.toContain('Before and after')
    })

    it('shows the failed line when the pairs read failed and the grid still renders', () => {
      const html = view({ pairs: [], pairsFailed: true })
      expect(text(html)).toContain("Couldn't load your pairs. Reload to try again.")
      expect(html).toContain('aria-label="Your shots"')
    })

    it('without the new props it renders as before: no region, no hint', () => {
      const html = view()
      expect(html).not.toContain('Before and after')
    })
  })
})
