import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { lightboxModel, type LightboxShot, type ShotWallRef } from '@/domains/shots/domain/lightbox-model'
import { Lightbox } from '@/domains/shots/ui/Lightbox'

// E3 design spec §2.2, §3.2, §5.2, §6, §9: the lightbox for a Shot the viewer does not own, rendered to static HTML.
// Props: the same as the owner's (`shot`, `model`, `wallTitle`); the branch is `model.viewer` (the Lightbox imports its own
// actions, as it does for Delete and the share switch, so no new prop is needed). Report open/close/pending are interactive
// and checked by hand; the control's markup is pinned in report-ui.test.ts.
const A = '11111111-1111-4111-8111-111111111111'
const WALL = '/learn/composition/assignments/follow-me'
const text = (html: string) => html.replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"')
const strip = (html: string) => text(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()
const buttons = (html: string) => [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map((m) => ({ attrs: m[1] ?? '', label: strip(m[2] ?? '') }))
const links = (html: string) => [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => ({ href: text(/href="([^"]*)"/.exec(m[1] ?? '')?.[1] ?? ''), name: strip(m[2] ?? '') }))
const outsideDialogs = (html: string) => html.replace(/<dialog\b[\s\S]*?<\/dialog>/g, '')

const shot: LightboxShot & { fullUrl: string | null } = {
  id: A, taken_at: null, created_at: '2026-10-12T10:00:00Z', device_type: 'camera', is_shared: true, is_hidden: false,
  aperture: 2.8, shutter: '1/320', iso: 100, focal_mm: 50, lens: 'Nikkor 50', fullUrl: 'https://r2.test/full',
}
const drill: ShotWallRef = { href: WALL, title: 'Follow me', selfCheck: ['Is it level?', 'Is it sharp?', 'Is the subject clear?'], kind: 'drill' }
const lesson: ShotWallRef = { href: '/learn/composition/leading-lines', title: 'Leading lines', selfCheck: null }

type Over = { shot?: typeof shot; walls?: ShotWallRef[]; from?: string | null; wallTitle?: string }
const other = ({ shot: s = shot, walls = [drill, lesson], from = WALL, wallTitle = 'Follow me' }: Over = {}) =>
  renderToStaticMarkup(createElement(Lightbox, { shot: s, model: lightboxModel(s, walls, from, 'other'), wallTitle }))
const owner = () =>
  renderToStaticMarkup(createElement(Lightbox, { shot, model: lightboxModel(shot, [drill, lesson], WALL, 'owner'), wallTitle: 'Follow me', isOwner: true, note: null, pairs: [] }))

describe('Lightbox, another viewer: what shows', () => {
  it('says "Shot by a member" in a paragraph after the one h1 (the date), and names no one', () => {
    const html = other()
    expect([...html.matchAll(/<h1\b/g)]).toHaveLength(1)
    expect(html).toMatch(/<h1[^>]*>12 October 2026<\/h1>/)
    expect(html).toMatch(/<p\b[^>]*>Shot by a member<\/p>/)
    expect(html.indexOf('Shot by a member</p>')).toBeGreaterThan(html.indexOf('</h1>'))
    expect(html).not.toMatch(/Your shot/)
  })

  it('names the photo "Shot by a member for <assignment>, <date>" (no wall: "Shot by a member, <date>")', () => {
    expect(text(other())).toMatch(/<img[^>]*alt="Shot by a member for Follow me, 12 October 2026"/)
    expect(text(other({ walls: [], from: null, wallTitle: 'Learn' }))).toMatch(/<img[^>]*alt="Shot by a member, 12 October 2026"/)
  })

  it('shows the device and the EXIF list as the owner sees it', () => {
    const html = other()
    expect(strip(html)).toContain('Camera')
    for (const [k, v] of [['Aperture', 'f/2.8'], ['Shutter', '1/320 s'], ['ISO', '100'], ['Focal length', '50 mm'], ['Lens', 'Nikkor 50']]) {
      expect(html).toMatch(new RegExp(`<dt>${k}</dt><dd>${v}</dd>`))
    }
  })

  it('keeps the L6 line when no settings were saved', () => {
    const bare = { ...shot, aperture: null, shutter: null, iso: null, focal_mm: null, lens: null }
    expect(strip(other({ shot: bare }))).toContain('No camera settings were saved with this shot.')
  })

  it('Back reads "Back to <assignment>", goes to its Everyone tab and ends #shot-<id>', () => {
    const back = links(other()).find((l) => /^Back to /.test(l.name))
    expect(back?.name).toBe('Back to Follow me')
    expect(back?.href).toBe(`${WALL}?view=everyone#shot-${A}`)
  })

  it('keeps an allowed device filter in Back and drops a forged query', () => {
    expect(links(other({ from: `${WALL}?view=everyone&device=phone` })).find((l) => /^Back to /.test(l.name))?.href).toBe(`${WALL}?view=everyone&device=phone#shot-${A}`)
    expect(links(other({ from: `${WALL}?view=everyone&next=//evil.example` })).find((l) => /^Back to /.test(l.name))?.href).toBe(`${WALL}?view=everyone#shot-${A}`)
  })

  it('offers "Try this drill" to the assignment page with no query; "Try this assignment" for a checkpoint', () => {
    expect(links(other()).find((l) => l.name === 'Try this drill')?.href).toBe(WALL)
    const html = other({ walls: [{ ...drill, kind: 'checkpoint' }] })
    expect(links(html).map((l) => l.name)).toContain('Try this assignment')
    expect(links(html).map((l) => l.name)).not.toContain('Try this drill')
  })

  it('draws the try arrow aria-hidden, so the link is named by its words', () => {
    expect(/<a\b[^>]*>[^]*?Try this drill[^]*?<svg\b[^>]*aria-hidden="true"/.exec(other())).not.toBeNull()
  })

  it('has no try link and goes Back to Learn when the Shot is on no assignment', () => {
    const l = links(other({ walls: [], from: null, wallTitle: 'Learn' }))
    expect(l.map((x) => x.name)).not.toContain('Try this drill')
    expect(l.find((x) => /^Back to /.test(x.name))).toMatchObject({ name: 'Back to Learn', href: `/learn#shot-${A}` })
  })

  it('has one Report button (type=button, aria-haspopup=dialog) after the try link, and its dialog', () => {
    const html = other()
    const out = outsideDialogs(html)
    const report = buttons(out).filter((b) => b.label === 'Report')
    expect(report).toHaveLength(1)
    expect(report[0]!.attrs).toContain('type="button"')
    expect(report[0]!.attrs).toContain('aria-haspopup="dialog"')
    expect(out.indexOf('Try this drill')).toBeLessThan(out.indexOf('Report'))
    expect(html).toMatch(/<dialog\b[^>]*>[\s\S]*Report this shot\?/)
  })

  it('orders the details: h1, member line, device, EXIF, try link, Report', () => {
    const html = outsideDialogs(other())
    const at = (s: string) => html.indexOf(s)
    const order = [at('</h1>'), at('Shot by a member</p>'), at('Camera</p>'), at('<dl'), at('Try this drill'), at('>Report<')]
    expect(order.every((n) => n > -1)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
  })
})

describe('Lightbox, another viewer: what must be absent (owner-only)', () => {
  const html = other()
  const out = outsideDialogs(html)
  it('has no share switch and no share form', () => {
    expect(html).not.toContain('role="switch"')
    expect(html).not.toContain('Share to Everyone')
    expect(html).not.toMatch(/name="shared"/)
  })
  it('has no Delete shot button or dialog', () => {
    expect(buttons(html).some((b) => b.label === 'Delete shot')).toBe(false)
    expect(html).not.toContain('Delete this shot?')
  })
  it('has no Self-check, Self-critique or Before and after sections', () => {
    expect(html).not.toContain('Self-check')
    expect(html).not.toContain('Is it level?')
    expect(html).not.toContain('Self-critique')
    expect(html).not.toContain('Before and after')
  })
  it('has no "Also on" links, even when the Shot is on other walls', () => {
    expect(out).not.toContain('Also on')
    expect(links(html).map((l) => l.name)).not.toContain('Leading lines')
  })
  it('exposes no owner or reporter ids and no forms other than the report', () => {
    const forms = [...html.matchAll(/<form\b/g)]
    expect(forms.length).toBeLessThanOrEqual(1)
    expect(html).not.toMatch(/owner_?id|reporter_?id/i)
    // The only uuid in the markup is the Shot's own id: no author id is exposed.
    const uuids = html.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi) ?? []
    expect(new Set(uuids)).toEqual(new Set([A]))
  })
})

describe('Lightbox, owner: unchanged', () => {
  const html = owner()
  it('keeps the share switch, Self-check, Also on and Delete shot', () => {
    expect(html).toContain('role="switch"')
    expect(html).toContain('Self-check')
    expect(html).toContain('Also on:')
    expect(buttons(outsideDialogs(html)).some((b) => b.label === 'Delete shot')).toBe(true)
  })
  it('says nothing of a member, has no Report button and no try link', () => {
    expect(html).not.toContain('Shot by a member')
    expect(buttons(outsideDialogs(html)).some((b) => b.label === 'Report')).toBe(false)
    expect(html).not.toContain('Report this shot?')
    expect(links(html).map((l) => l.name)).not.toContain('Try this drill')
  })
  it('keeps "Your shot for <wall>" and Back to the wall without the Everyone query', () => {
    expect(html).toMatch(/<img[^>]*alt="Your shot for Follow me, 12 October 2026"/)
    expect(links(html).find((l) => /^Back to /.test(l.name))?.href).toBe(`${WALL}#shot-${A}`)
  })
})
