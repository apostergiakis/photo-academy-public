import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { SELF_CRITIQUE_ID } from '@/domains/shots/domain/self-critique'
import { lightboxModel, type LightboxShot, type ShotWallRef } from '@/domains/shots/domain/lightbox-model'
import { shotHref } from '@/domains/shots/domain/walls'
import { Lightbox } from '@/domains/shots/ui/Lightbox'
import { PostedNoteLink } from '@/domains/shots/ui/PostedNoteLink'
import { SelfCritique } from '@/domains/shots/ui/SelfCritique'
import { SHOT_A } from './support'

// P2 components rendered to static HTML (no DOM library in the repo, so effects and events do not run). Names follow design
// spec §9. Interaction rules (Enter, Escape, hash arrival, Save enablement) are pinned as pure functions in
// self-critique-schema.test.ts; focus-after-Edit and the live regions are for the verifier by hand.
// Assumed props: SelfCritique { shotId, note: string | null, action(shotId, text) }; PostedNoteLink { shotId | undefined, pathname, position };
// Lightbox gains { isOwner?: boolean; note?: string | null }.
const WALL = '/learn/composition/assignments/follow-me'
const text = (html: string) => html.replace(/&#x27;/g, "'").replace(/&amp;/g, '&')
const action = vi.fn()
const render = (note: string | null) => renderToStaticMarkup(createElement(SelfCritique, { shotId: SHOT_A, note, action }))
const buttons = (html: string) => [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map((m) => ({ attrs: m[1] ?? '', label: text((m[2] ?? '').replace(/<[^>]*>/g, '')).trim(), html: m[0] }))
const attr = (tag: string, name: string) => new RegExp(`\\b${name}="([^"]*)"`).exec(tag)?.[1]

describe('SelfCritique: empty state (owner, no note)', () => {
  const html = render(null)

  it('is a region named by its h2 "Self-critique"', () => {
    const section = /<section\b[^>]*>/.exec(html)?.[0] ?? ''
    const labelledBy = attr(section, 'aria-labelledby')
    expect(labelledBy).toBeTruthy()
    expect(html).toMatch(new RegExp(`<h2[^>]*id="${labelledBy}"[^>]*>Self-critique</h2>`))
  })

  it('has a visible label "What would I change?" bound to a textarea whose id is SELF_CRITIQUE_ID, max 280 characters', () => {
    expect(html).toMatch(new RegExp(`<label[^>]*for="${SELF_CRITIQUE_ID}"[^>]*>What would I change\\?</label>`))
    const area = /<textarea\b[^>]*>/.exec(html)?.[0] ?? ''
    expect(attr(area, 'id')).toBe(SELF_CRITIQUE_ID)
    expect(attr(area, 'maxLength')).toBe('280')
  })

  it('describes the textarea by the hint and the live count', () => {
    const area = /<textarea\b[^>]*>/.exec(html)?.[0] ?? ''
    const ids = (attr(area, 'aria-describedby') ?? '').split(' ')
    const bodies = ids.map((id) => new RegExp(`id="${id}"[^>]*>([^<]*)<`).exec(html)?.[1] ?? '')
    expect(bodies).toContain('Optional. Only you can see this.')
    expect(bodies).toContain('280 characters left')
  })

  it('shows "280 characters left", a disabled Save, and no Cancel and no Edit', () => {
    expect(text(html)).toContain('280 characters left')
    const bs = buttons(html)
    const save = bs.find((b) => b.label === 'Save')
    expect(save?.attrs).toMatch(/\bdisabled\b/)
    expect(bs.map((b) => b.label)).not.toContain('Cancel')
    expect(bs.map((b) => b.label)).not.toContain('Edit')
  })
})

describe('SelfCritique: saved state (a note exists)', () => {
  it('shows the saved text and an Edit button named "Edit self-critique", not the editor', () => {
    const html = render('Soften the shadows')
    expect(html).toContain('Soften the shadows')
    expect(html).toMatch(/<button\b[^>]*aria-label="Edit self-critique"/)
    expect(html).not.toContain('<textarea')
    expect(html).not.toContain('What would I change?')
  })

  it('renders the note as plain text: markup in it appears literally and creates no element', () => {
    const html = render('<b>x</b> & <script>alert(1)</script> **bold** [a](http://e.x)')
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;')
    expect(html).toContain('&lt;script&gt;')
    expect(html).toContain('**bold** [a](http://e.x)')
    expect(html).not.toMatch(/<b>|<script|<strong|<a\b[^>]*href="http:\/\/e\.x/)
  })

  it('has no dangerouslySetInnerHTML in the component source', () => {
    expect(readFileSync(join(__dirname, '../../../src/domains/shots/ui/SelfCritique.tsx'), 'utf8')).not.toContain('dangerouslySetInnerHTML')
  })
})

describe('Lightbox: Self-critique only for the owner', () => {
  const shot: LightboxShot & { fullUrl: string | null } = {
    id: SHOT_A, taken_at: null, created_at: '2026-10-12T10:00:00Z', device_type: 'camera', aperture: null, shutter: null, iso: null, focal_mm: null, lens: null, fullUrl: 'https://r2.test/full',
  }
  const drill: ShotWallRef = { href: WALL, title: 'Follow me', selfCheck: ['Is it level?', 'Is it sharp?', 'Is the subject clear?'] }
  const lesson: ShotWallRef = { href: '/learn/composition/leading-lines', title: 'Leading lines', selfCheck: null }
  const page = (extra: { isOwner?: boolean; note?: string | null }) =>
    renderToStaticMarkup(createElement(Lightbox, { shot, model: lightboxModel(shot, [drill, lesson], WALL), wallTitle: 'Follow me', ...extra }))
  const region = /<section\b[^>]*aria-labelledby/

  it('renders the Self-critique region, in order Self-check, Self-critique, Also on, Delete shot, when the viewer owns the shot', () => {
    const html = page({ isOwner: true, note: null })
    expect(html).toMatch(region)
    const at = (s: string) => html.indexOf(s)
    expect(at('Is the subject clear?')).toBeGreaterThan(-1)
    expect(at('>Self-critique</h2>')).toBeGreaterThan(at('Is the subject clear?'))
    expect(at('Also on:')).toBeGreaterThan(at('>Self-critique</h2>'))
    expect(html.lastIndexOf('Delete shot')).toBeGreaterThan(at('Also on:'))
  })

  it("shows the owner's saved note", () => {
    expect(page({ isOwner: true, note: 'Crop tighter' })).toContain('Crop tighter')
  })

  it.each([['isOwner false', { isOwner: false, note: null }], ['isOwner omitted', {}], ['isOwner false even if a note leaked in', { isOwner: false, note: 'leak' }]])(
    'renders no editor and no note for a non-owner (%s)',
    (_n, extra) => {
      const html = page(extra)
      expect(html).not.toContain('Self-critique</h2>')
      expect(html).not.toContain('<textarea')
      expect(html).not.toContain('What would I change?')
      expect(html).not.toContain('leak')
    },
  )
})

describe('Seam 2: upload sheet Posted row -> lightbox field', () => {
  const link = (props: { shotId: string | undefined; pathname: string; position: number }) => renderToStaticMarkup(createElement(PostedNoteLink, props))

  it('links "Add a note" to the lightbox of the posted shot, returning to the wall it was posted from', () => {
    const html = link({ shotId: SHOT_A, pathname: WALL, position: 1 })
    const a = /<a\b[^>]*>/.exec(html)?.[0] ?? ''
    expect(text(attr(a, 'href') ?? '')).toBe(`${shotHref(SHOT_A, WALL)}#${SELF_CRITIQUE_ID}`)
    expect(attr(a, 'href')).toMatch(/^\/shots\/[0-9a-f-]{36}\?from=.*#self-critique$/)
    expect(attr(a, 'aria-label')).toBe('Add a note to posted shot 1')
    expect(html.replace(/<[^>]*>/g, '')).toBe('Add a note')
  })

  it('names each row by its position among Posted rows', () => {
    expect(link({ shotId: SHOT_A, pathname: WALL, position: 2 })).toContain('aria-label="Add a note to posted shot 2"')
  })

  it("the link's hash is the id of the field the lightbox renders", () => {
    const a = /<a\b[^>]*>/.exec(link({ shotId: SHOT_A, pathname: WALL, position: 1 }))?.[0] ?? ''
    const hash = new URL(text(attr(a, 'href') ?? ''), 'https://x.test').hash
    const area = /<textarea\b[^>]*>/.exec(render(null))?.[0] ?? ''
    expect(hash).toBe(`#${attr(area, 'id')}`)
    expect(hash).toBe('#self-critique')
  })

  it('shows no link for a row without a shot id', () => {
    expect(link({ shotId: undefined, pathname: WALL, position: 1 })).toBe('')
  })
})
