import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it } from 'vitest'
import { SpinDetail } from '@/domains/challenges/ui/SpinDetail'
import { spinWallLayout, type WallShot } from '@/domains/shots/domain/walls'
import { SpinWall } from '@/domains/shots/ui/SpinWall'

// S5 red-first: the spin wall component (spec §2, §3, §5, §6, §9 hooks), rendered to static HTML like wall-ui.test.ts.
// Required: `src/domains/shots/ui/SpinWall.tsx` exports `SpinWall({ spinId, layout })`, a server component. `layout`
// is `spinWallLayout(...)`'s result, or null when the wall read failed. SpinDetail takes the wall as a `wall` node and
// no longer renders its own "Your shots" h2 or the placeholder: SpinWall owns the section and its h2.
const SPIN = '00000000-0000-4000-8000-0000000000a1'
const sid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const shot = (n: number, o: Partial<WallShot> = {}): WallShot => ({ id: sid(n), createdAt: `2026-10-12T1${n}:00:00Z`, takenAt: null, assignmentSlugs: [], thumbUrl: `https://r2.test/t${n}`, ...o })
const text = (html: string) => html.replace(/<!-- -->/g, '').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"')
const strip = (html: string) => text(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()
const render = (shots: WallShot[] | null, isOutside: (s: WallShot) => boolean = () => false) =>
  renderToStaticMarkup(createElement(SpinWall, { spinId: SPIN, layout: shots === null ? null : spinWallLayout(shots, isOutside) }))
const items = (html: string) => [...html.matchAll(/<li\b([^>]*)>([\s\S]*?)<\/li>/g)].map((m) => ({ attrs: m[1] ?? '', inner: m[2] ?? '' }))
const links = (html: string) => [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => ({ attrs: m[1] ?? '', href: text(/href="([^"]*)"/.exec(m[1] ?? '')?.[1] ?? ''), inner: m[2] ?? '' }))
const EMPTY = 'No shots yet. Go shoot it, then post your shots here.'
const FAILED = "Couldn't load your shots for this spin. Reload to try again."
const NOTE = 'Outside time means the photo was taken before this spin or after its timer ended. It stays on this spin.'

describe('SpinWall structure', () => {
  let html = ''
  beforeEach(() => {
    html = render([shot(1), shot(2)])
  })
  it('is a section labelled by an h2 "Your shots", holding a list named "Shots on this spin"', () => {
    const labelId = /<section\b[^>]*aria-labelledby="([^"]+)"/.exec(html)?.[1]
    expect(labelId).toBeTruthy()
    expect(html).toMatch(new RegExp(`<h2\\b[^>]*id="${labelId}"[^>]*>Your shots</h2>`))
    expect(html).toMatch(/<ul\b[^>]*aria-label="Shots on this spin"/)
  })
  it('links each shot thumbnail to its lightbox with the spin wall as `from`, in posting order, named by the thumb alt', () => {
    const shotLinks = links(html).filter((l) => l.href.startsWith('/shots/'))
    expect(shotLinks.map((l) => l.href)).toEqual([
      `/shots/${sid(1)}?from=${encodeURIComponent(`/spin/${SPIN}`)}`,
      `/shots/${sid(2)}?from=${encodeURIComponent(`/spin/${SPIN}`)}`,
    ])
    expect(shotLinks.map((l) => /<img[^>]*alt="([^"]*)"/.exec(l.inner)?.[1])).toEqual(['Shot 1, 12 October 2026', 'Shot 2, 12 October 2026'])
    expect(shotLinks[0]!.attrs).toContain(`id="shot-${sid(1)}"`) // FocusFromHash target
  })
  it('puts the Post shots frame after the shots, as a link named "Post shots to this spin" to ?post', () => {
    const post = links(html).find((l) => /aria-label="Post shots to this spin"/.test(l.attrs))
    expect(post).toBeDefined()
    expect(post!.href).toMatch(/\?post$/)
    expect(strip(post!.inner)).toBe('Post shots')
    expect(post!.inner).toContain('lucide-camera')
    expect(post!.inner).toMatch(/<svg[^>]*aria-hidden="true"/)
    expect(html.indexOf('aria-label="Post shots to this spin"')).toBeGreaterThan(html.indexOf(`id="shot-${sid(2)}"`))
  })
  it('shows the owner’s share badge on each shot', () => {
    expect(html).toContain('Private. Share to Everyone')
  })
  it('does not render the S4 placeholder', () => {
    expect(text(html)).not.toContain('Posting shots to a spin arrives in a later update.')
  })
})

describe('SpinWall states', () => {
  it('empty: Post shots frame, two decorative frames, and the empty line after the grid; no shot links', () => {
    const html = render([])
    const lis = items(html)
    expect(lis).toHaveLength(3)
    expect(lis.filter((l) => /aria-hidden="true"/.test(l.attrs))).toHaveLength(2)
    for (const l of lis.filter((x) => /aria-hidden="true"/.test(x.attrs))) expect(strip(l.inner)).toBe('') // no text, no icon label
    expect(links(html).filter((l) => l.href.startsWith('/shots/'))).toHaveLength(0)
    expect(text(html)).toContain(EMPTY)
    expect(text(html).indexOf(EMPTY)).toBeGreaterThan(html.lastIndexOf('</ul>') - 1)
  })
  it('one shot: the shot, Post shots, one decorative frame, and no empty line', () => {
    const html = render([shot(1)])
    expect(items(html)).toHaveLength(3)
    expect(items(html).filter((l) => /aria-hidden="true"/.test(l.attrs))).toHaveLength(1)
    expect(text(html)).not.toContain(EMPTY)
  })
  it('two or more shots: no decorative frames', () => {
    const html = render([shot(1), shot(2), shot(3), shot(4)])
    expect(items(html)).toHaveLength(5)
    expect(items(html).filter((l) => /aria-hidden="true"/.test(l.attrs))).toHaveLength(0)
  })
  it('unsigned thumb: still a lightbox link, with the "Image unavailable" frame and no img', () => {
    const html = render([shot(1, { thumbUrl: null })])
    expect(html).toContain('Image unavailable')
    expect(html).toContain('Shot 1, 12 October 2026, image unavailable')
    expect(html).not.toContain('<img')
    expect(links(html).some((l) => l.href.startsWith(`/shots/${sid(1)}`))).toBe(true)
  })
  it('failed: the failure line and the Post shots link, no shots, and not the empty line', () => {
    const html = render(null)
    expect(text(html)).toContain(FAILED)
    expect(text(html)).not.toContain(EMPTY)
    expect(links(html).some((l) => /aria-label="Post shots to this spin"/.test(l.attrs) && /\?post$/.test(l.href))).toBe(true)
    expect(links(html).filter((l) => l.href.startsWith('/shots/'))).toHaveLength(0)
    expect(html).toMatch(/<h2\b[^>]*>Your shots<\/h2>/)
  })
})

describe('SpinWall outside time (words and icon, never colour alone, never over the photo)', () => {
  const flagged = (s: WallShot) => s.id === sid(2)
  let html = ''
  let shotItems: ReturnType<typeof items> = []
  beforeEach(() => {
    html = render([shot(1), shot(2), shot(3)], flagged)
    shotItems = items(html).filter((l) => l.inner.includes(`/shots/`))
  })

  it('names the flagged thumb link ", outside time" and no other', () => {
    const names = shotItems.map((l) => /<img[^>]*alt="([^"]*)"/.exec(l.inner)?.[1])
    expect(names).toEqual(['Shot 1, 12 October 2026', 'Shot 2, 12 October 2026, outside time', 'Shot 3, 12 October 2026'])
    expect(links(html).filter((l) => /, outside time"/.test(l.inner))).toHaveLength(1)
  })
  it('adds a visible "Outside time" caption with a Clock icon under the flagged thumb only, outside the link', () => {
    const [one, two, three] = shotItems
    expect(strip(two!.inner.replace(/<a\b[\s\S]*?<\/a>/, ''))).toContain('Outside time')
    expect(two!.inner).toContain('lucide-clock')
    expect(two!.inner.replace(/<a\b[\s\S]*?<\/a>/, '')).toContain('lucide-clock') // the icon is in the caption, not the link
    for (const l of [one!, three!]) {
      expect(l.inner).not.toContain('lucide-clock')
      expect(strip(l.inner.replace(/<a\b[\s\S]*?<\/a>/, ''))).not.toContain('Outside time')
    }
  })
  it('keeps the Clock icon decorative (the words carry the meaning)', () => {
    const svg = /<svg\b[^>]*lucide-clock[^>]*>/.exec(html)?.[0] ?? ''
    expect(svg).toContain('aria-hidden="true"')
  })
  it('shows the note as a plain paragraph between the h2 and the grid, only when a shot is flagged', () => {
    expect(text(html)).toContain(NOTE)
    expect(text(html).indexOf(NOTE)).toBeGreaterThan(html.indexOf('Your shots'))
    expect(text(html).indexOf(NOTE)).toBeLessThan(html.indexOf('<ul'))
    expect(html).toMatch(/<p\b[^>]*>Outside time means/)
    const note = /<p\b[^>]*>Outside time means[\s\S]*?<\/p>/.exec(html)?.[0] ?? ''
    expect(note).not.toBe('')
    expect(note).not.toMatch(/role=|aria-live/) // ShareBadge elsewhere on the wall legitimately has role="status"
    const plain = render([shot(1), shot(2)])
    expect(text(plain)).not.toContain('Outside time')
    expect(text(plain)).not.toContain('outside time')
  })
  it('never uses the words late, invalid or "doesn’t count"', () => {
    for (const w of [/\blate\b/i, /\binvalid\b/i, /doesn't count/i]) expect(strip(html)).not.toMatch(w)
  })
})

describe('SpinDetail with the wall node', () => {
  const spin = { prompt_text: 'Something red', modifier_text: null, spun_at: '2026-10-12T10:00:00Z', timer_ends_at: null }
  const detail = (wall: unknown) =>
    renderToStaticMarkup(createElement(SpinDetail, { spin, breadcrumbs: null, lessonHref: null, nowIso: '2026-10-12T11:00:00Z', wall } as Parameters<typeof SpinDetail>[0]))
  it('renders the given wall node and no placeholder', () => {
    const html = detail(createElement('p', null, 'THE-WALL'))
    expect(html).toContain('THE-WALL')
    expect(text(html)).not.toContain('Posting shots to a spin arrives in a later update.')
  })
  it('has exactly one "Your shots" heading when the wall is a SpinWall (the wall owns it)', () => {
    const html = detail(createElement(SpinWall, { spinId: SPIN, layout: spinWallLayout([], () => false) }))
    expect(html.match(/<h2\b[^>]*>Your shots<\/h2>/g)).toHaveLength(1)
  })
  it('puts the wall after the lesson link and title, in S4 DOM order', () => {
    const html = renderToStaticMarkup(createElement(SpinDetail, { spin, breadcrumbs: null, lessonHref: '/learn/c/l', nowIso: '2026-10-12T11:00:00Z', wall: createElement('p', null, 'THE-WALL') } as Parameters<typeof SpinDetail>[0]))
    expect(html.indexOf('THE-WALL')).toBeGreaterThan(html.indexOf('Open the lesson'))
    expect(html.indexOf('Open the lesson')).toBeGreaterThan(html.indexOf('Something red'))
  })
})
