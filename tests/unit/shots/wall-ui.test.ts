import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { FrameSlots } from '@/domains/learning/ui/FrameSlots'
import { lightboxModel, type LightboxShot, type ShotWallRef } from '@/domains/shots/domain/lightbox-model'
import { Lightbox } from '@/domains/shots/ui/Lightbox'
import { Wall, type WallItem } from '@/domains/shots/ui/Wall'

// L6 components, rendered to static HTML (no DOM library in the repo). Names follow design spec §5 and §9.
const A = '11111111-1111-4111-8111-111111111111'
const B = '22222222-2222-4222-8222-222222222222'
const WALL = '/learn/composition/assignments/follow-me'
const text = (html: string) => html.replace(/&#x27;/g, "'").replace(/&amp;/g, '&')

describe('FrameSlots (filled)', () => {
  const render = (src: string | null) =>
    renderToStaticMarkup(
      createElement(FrameSlots, {
        size: 'large',
        slots: [
          { href: `/shots/${A}?from=${encodeURIComponent(WALL)}`, id: `shot-${A}`, src, name: 'Shot 1 of 3, 12 October 2026' },
          { label: 'Shot 2', srLabel: 'Shot 2 of 3, empty' },
        ],
      }),
    )
  it('renders a filled slot as a link with the shot anchor id, then the empty slot text', () => {
    const html = render('https://r2.test/thumb')
    expect(html).toContain('aria-label="Shot frames"')
    expect(html).toMatch(new RegExp(`<a[^>]*id="shot-${A}"`))
    expect(html).toContain(`href="/shots/${A}?from=%2Flearn%2Fcomposition%2Fassignments%2Ffollow-me"`)
    expect(html).toMatch(/<img[^>]*alt="Shot 1 of 3, 12 October 2026"/)
    expect(html).toContain('src="https://r2.test/thumb"')
    expect(html).toContain('Shot 2 of 3, empty')
  })
  it('renders an unavailable tile, still a link, when the thumb URL is null', () => {
    const html = render(null)
    expect(html).toContain(`href="/shots/${A}?`)
    expect(html).toContain('Image unavailable')
    expect(html).toContain('Shot 1 of 3, 12 October 2026, image unavailable')
    expect(html).not.toContain('<img')
  })
})

describe('Wall', () => {
  const items: WallItem[] = [
    { id: A, thumbUrl: 'https://r2.test/a', name: 'Shot 4, 12 October 2026' },
    { id: B, thumbUrl: null, name: 'Shot 5, 13 October 2026' },
  ]
  const render = (over: Partial<Parameters<typeof Wall>[0]> = {}) =>
    renderToStaticMarkup(createElement(Wall, { title: 'More shots', items, wallHref: WALL, ...over }))

  it('renders a labelled section with the title as h2 and one link per shot, in order', () => {
    const html = render()
    expect(html).toMatch(/<section[^>]*aria-labelledby="([^"]+)"/)
    const labelId = /aria-labelledby="([^"]+)"/.exec(html)?.[1]
    expect(html).toMatch(new RegExp(`<h2[^>]*id="${labelId}"[^>]*>More shots</h2>`))
    expect(html.indexOf(`id="shot-${A}"`)).toBeGreaterThan(-1)
    expect(html.indexOf(`id="shot-${A}"`)).toBeLessThan(html.indexOf(`id="shot-${B}"`))
    expect(html).toContain(`href="/shots/${A}?from=%2Flearn%2Fcomposition%2Fassignments%2Ffollow-me"`)
    expect(html).toMatch(/<img[^>]*alt="Shot 4, 12 October 2026"/)
  })
  it('encodes a wall href with reserved characters so `from` cannot inject query parameters', () => {
    const html = render({ wallHref: '/learn/c/l?x=1&evil=2' })
    expect(html).not.toContain('evil=2"')
    expect(html).toContain('from=%2Flearn%2Fc%2Fl%3Fx%3D1%26evil%3D2')
  })
  it('renders an unavailable tile for a null thumb and keeps the other shot as an image', () => {
    const html = render()
    expect(html).toContain('Shot 5, 13 October 2026, image unavailable')
    expect(html).toContain('Image unavailable')
    expect(html.match(/<img/g)).toHaveLength(1)
  })
  it('shows the empty text and no list when there are no shots', () => {
    const empty = "No shots yet. Shots you post for this lesson's drills show here."
    const html = text(render({ title: 'Your shots', items: [], emptyText: empty }))
    expect(html).toContain('Your shots')
    expect(html).toContain(empty)
    expect(html).not.toContain('<ul')
    expect(html).not.toContain('<a ')
  })
  it('renders a distinct grid class for columns={4} (the extras grid at 1440px), and the CSS gives it 4 columns from 1440px', () => {
    const grid = (html: string) => /<ul[^>]*class="([^"]*)"/.exec(html)?.[1]
    const four = grid(render({ columns: 4 }))
    expect(four).toBeTruthy()
    expect(four).not.toBe(grid(render()))
    const css = readFileSync(join(process.cwd(), 'src/domains/shots/ui/shots-ui.module.css'), 'utf8')
    expect(css).toMatch(/@media \(min-width: 1440px\)\s*\{[^@]*repeat\(4,/)
  })
  it('does not show the empty text when there are shots', () => {
    expect(text(render({ emptyText: 'No shots yet.' }))).not.toContain('No shots yet.')
  })
})

describe('Lightbox', () => {
  const shot: LightboxShot & { fullUrl: string | null } = {
    id: A, taken_at: null, created_at: '2026-10-12T10:00:00Z', device_type: 'camera',
    aperture: 2.8, shutter: '1/320', iso: 100, focal_mm: 50, lens: 'Nikkor 50', fullUrl: 'https://r2.test/full',
  }
  const drill: ShotWallRef = { href: WALL, title: 'Follow me', selfCheck: ['Is it level?', 'Is it sharp?', 'Is the subject clear?'] }
  const lesson: ShotWallRef = { href: '/learn/composition/leading-lines', title: 'Leading lines', selfCheck: null }
  const render = (s = shot, walls = [drill, lesson], from: string | null = WALL) =>
    renderToStaticMarkup(createElement(Lightbox, { shot: s, model: lightboxModel(s, walls, from), wallTitle: 'Follow me' }))

  it('renders the date h1, device line, photo with alt, and EXIF terms and values in order', () => {
    const html = render()
    expect(html).toMatch(/<h1[^>]*>12 October 2026<\/h1>/)
    expect(html).toContain('Camera')
    expect(html).toMatch(/<img[^>]*alt="Your shot for Follow me, 12 October 2026"/)
    expect(html).toContain('src="https://r2.test/full"')
    const terms = [...html.matchAll(/<dt[^>]*>([^<]*)<\/dt>/g)].map((m) => m[1])
    expect(terms).toEqual(['Aperture', 'Shutter', 'ISO', 'Focal length', 'Lens'])
    const defs = [...html.matchAll(/<dd[^>]*>([^<]*)<\/dd>/g)].map((m) => m[1])
    expect(defs).toEqual(['f/2.8', '1/320 s', '100', '50 mm', 'Nikkor 50'])
  })
  it('omits missing EXIF rows, and shows the no-settings line instead of a dl when all five are null', () => {
    const partial = render({ ...shot, aperture: null, shutter: null, focal_mm: null, lens: null })
    expect([...partial.matchAll(/<dt[^>]*>([^<]*)<\/dt>/g)].map((m) => m[1])).toEqual(['ISO'])
    expect(partial).not.toContain('No camera settings')
    const none = render({ ...shot, aperture: null, shutter: null, iso: null, focal_mm: null, lens: null })
    expect(none).not.toContain('<dl')
    expect(none).toContain('No camera settings were saved with this shot.')
  })
  it('escapes a hostile lens string as text', () => {
    const html = render({ ...shot, lens: '<img src=x onerror=alert(1)>' })
    expect(html).not.toMatch(/<img[^>]*onerror/)
    expect(html).toContain('&lt;img src=x onerror=alert(1)&gt;')
  })
  it('shows the Self-check heading and three plain list items, with no checkboxes', () => {
    const html = render()
    expect(html).toMatch(/<h2[^>]*>Self-check<\/h2>/)
    expect(html.match(/<li/g)).toHaveLength(3)
    expect(html).toContain('Is it level?')
    expect(html).not.toContain('type="checkbox"')
  })
  it('has no Self-check heading or list when no wall is an assignment wall', () => {
    const html = render(shot, [lesson], lesson.href)
    expect(html).not.toContain('Self-check')
    expect(html).not.toContain('<ol')
  })
  it('links Back to the allowlisted wall with the shot anchor, and falls back to /shots', () => {
    const html = render()
    expect(html).toMatch(new RegExp(`<a[^>]*href="${WALL}#shot-${A}"[^>]*>[^]*Back to Follow me`))
    const forged = render(shot, [drill, lesson], 'https://evil.example')
    expect(forged).toContain(`href="/shots#shot-${A}"`)
    expect(forged).not.toContain('evil.example')
  })
  it('lists the other walls under "Also on:" with the shot anchor, and omits the line when there are none', () => {
    const html = render()
    expect(html).toContain('Also on:')
    expect(html).toContain(`href="/learn/composition/leading-lines#shot-${A}"`)
    expect(html).toContain('Leading lines')
    expect(render(shot, [drill], WALL)).not.toContain('Also on:')
  })
  it('shows the unavailable message instead of an image when the full URL is null, keeping the details', () => {
    const html = text(render({ ...shot, fullUrl: null }))
    expect(html).toContain("This image couldn't load. Try again in a moment.")
    expect(html).not.toMatch(/<img/)
    expect(html).toContain('f/2.8')
  })
  it('renders no Add shot button (L5); the Delete shot control is covered in delete-shot-ui.test.ts (L8)', () => {
    expect(render()).not.toContain('Add shot')
  })
})
