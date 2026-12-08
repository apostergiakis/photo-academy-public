import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { lightboxModel, type LightboxShot, type ShotWallRef } from '@/domains/shots/domain/lightbox-model'
import { Lightbox } from '@/domains/shots/ui/Lightbox'
import { BOARD_ID, BOARD_NAME } from '../../fixtures/board-page'

// B6 spec §3.6, §5.7, §9: the lightbox opened from a board wall, rendered to static HTML (same style as lightbox-other-ui).
// Prop proposal: `memberName?: string | null` names the owner for "Shot by <name>" (null or absent: "a member").
// Red first: the model does not parse from=board yet, the line and alt never name the member, and Report shows on private Shots.
const A = '11111111-1111-4111-8111-111111111111'
const text = (html: string) => html.replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"')
const strip = (html: string) => text(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()
const links = (html: string) => [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => ({ href: text(/href="([^"]*)"/.exec(m[1] ?? '')?.[1] ?? ''), name: strip(m[2] ?? '') }))

const shot: LightboxShot & { fullUrl: string | null } = {
  id: A, taken_at: null, created_at: '2026-10-12T10:00:00Z', device_type: 'camera', is_shared: false, is_hidden: false,
  aperture: 2.8, shutter: '1/320', iso: 100, focal_mm: 50, lens: 'Nikkor 50', fullUrl: 'https://r2.test/full',
}
// A literal, not boardWallRef(): the stub throws at collection, and boardWallRef itself is pinned in lightbox-model.test.ts.
const board: ShotWallRef = { href: `/boards/${BOARD_ID}`, title: BOARD_NAME, selfCheck: null }
const drill: ShotWallRef = { href: '/learn/composition/assignments/follow-me', title: 'Follow me', selfCheck: ['Is it level?', 'Is it sharp?', 'Is the subject clear?'], kind: 'drill' }

const other = (over: { shot?: typeof shot; memberName?: string | null; from?: string } = {}) => {
  const s = over.shot ?? shot
  const model = lightboxModel(s, [board, drill], over.from ?? `board:${BOARD_ID}`, 'other')
  return renderToStaticMarkup(createElement(Lightbox, { shot: s, model, wallTitle: BOARD_NAME, memberName: over.memberName ?? null }))
}
const owner = (from: string) =>
  renderToStaticMarkup(createElement(Lightbox, { shot, model: lightboxModel(shot, [board, drill], from, 'owner'), wallTitle: BOARD_NAME, isOwner: true, note: null, pairs: [] }))

describe('Lightbox, another viewer, from a board wall', () => {
  it('Back reads "Back to <board name>" and goes to /boards/<id>#shot-<id>', () => {
    const back = links(other()).find((l) => /^Back to /.test(l.name))
    expect(back).toEqual({ name: `Back to ${BOARD_NAME}`, href: `/boards/${BOARD_ID}#shot-${A}` })
  })

  it('names the owner: "Shot by Anna", and the photo "Shot by Anna for <board name>, <date>"', () => {
    const html = other({ memberName: 'Anna' })
    expect(html).toMatch(/<p\b[^>]*>Shot by Anna<\/p>/)
    expect(text(html)).toMatch(/<img[^>]*alt="Shot by Anna for Sunday walk, 12 October 2026"/)
  })

  it('without a known name it says "a member" (never "Member N" or an id)', () => {
    const html = other()
    expect(html).toMatch(/<p\b[^>]*>Shot by a member<\/p>/)
    expect(text(html)).toMatch(/<img[^>]*alt="Shot by a member for Sunday walk, 12 October 2026"/)
  })

  it('renders a hostile member name as text', () => {
    const html = other({ memberName: '<img src=x onerror=alert(1)>' })
    expect(html).not.toContain('<img src=x')
    expect(html).toContain('Shot by &lt;img src=x onerror=alert(1)&gt;')
  })

  it('hides every owner-only section: no share switch, Self-check, Pairs, Also on, Delete shot, Self-critique, try link', () => {
    const html = other({ memberName: 'Anna' })
    expect(html).not.toMatch(/role="switch"/)
    for (const t of ['Self-check', 'Delete shot', 'Also on', 'Try this drill', 'Self-critique', 'Before and after']) expect(strip(html)).not.toContain(t)
  })

  it('still shows the device and the EXIF list', () => {
    const html = other()
    expect(strip(html)).toContain('Camera')
    expect(html).toMatch(/<dt>Aperture<\/dt><dd>f\/2.8<\/dd>/)
  })

  it('shows no Report control on a private board Shot, and does show it once the Shot is shared and not hidden', () => {
    expect(strip(other())).not.toMatch(/Report/)
    expect(strip(other({ shot: { ...shot, is_shared: true } }))).toMatch(/Report/)
    expect(strip(other({ shot: { ...shot, is_shared: true, is_hidden: true } }))).not.toMatch(/Report/)
  })
})

describe('Lightbox, the owner, from a board wall', () => {
  it('Back reads "Back to <board name>" to the Members tab, or to My shots for :mine', () => {
    expect(links(owner(`board:${BOARD_ID}`)).find((l) => /^Back to /.test(l.name))?.href).toBe(`/boards/${BOARD_ID}#shot-${A}`)
    expect(links(owner(`board:${BOARD_ID}:mine`)).find((l) => /^Back to /.test(l.name))?.href).toBe(`/boards/${BOARD_ID}?view=mine#shot-${A}`)
  })

  it('keeps the owner sections (share switch, Delete shot) and leaves this Board out of "Also on"', () => {
    const html = owner(`board:${BOARD_ID}`)
    expect(html).toMatch(/role="switch"/)
    expect(strip(html)).toContain('Delete shot')
    expect(links(html).filter((l) => l.href.startsWith(`/boards/${BOARD_ID}`) && l.name === BOARD_NAME)).toHaveLength(0)
  })

  it('from elsewhere, lists the Board under "Also on" linking to /boards/<id>#shot-<id>', () => {
    const html = owner('/shots')
    expect(strip(html)).toContain(`Also on: ${BOARD_NAME}`)
    expect(links(html)).toContainEqual({ href: `/boards/${BOARD_ID}#shot-${A}`, name: BOARD_NAME })
  })
})

// B7 (design spec B7-bingo.md §4, §9): from a marked Bingo cell (`from=board:<id>:card`), Back lands on the card cell, not the wall
// thumb. The cell's element id is `card-<shotId>` (BingoGrid), which FocusFromHash focuses (hashTargetId, keyboard.test.ts).
// Red first: the model does not parse `:card`, and the Lightbox always adds `#shot-<id>`.
describe('Lightbox, the owner, from a Bingo card', () => {
  const backOf = (html: string) => links(html).find((l) => /^Back to /.test(l.name))

  it('Back reads "Back to <board name>" and goes to /boards/<id>#card-<shotId>', () => {
    expect(backOf(owner(`board:${BOARD_ID}:card`))).toEqual({ name: `Back to ${BOARD_NAME}`, href: `/boards/${BOARD_ID}#card-${A}` })
  })
  it('the wall thumb forms keep #shot-<shotId> (the card hash is only for :card)', () => {
    expect(backOf(owner(`board:${BOARD_ID}`))?.href).toBe(`/boards/${BOARD_ID}#shot-${A}`)
    expect(backOf(owner(`board:${BOARD_ID}:mine`))?.href).toBe(`/boards/${BOARD_ID}?view=mine#shot-${A}`)
  })
  it('an unknown suffix falls back to /shots#shot-<id>, never to a card hash', () => {
    expect(backOf(owner(`board:${BOARD_ID}:cards`))?.href).toBe(`/shots#shot-${A}`)
  })
  it('keeps the owner sections and leaves this Board out of "Also on"', () => {
    const html = owner(`board:${BOARD_ID}:card`)
    expect(html).toMatch(/role="switch"/)
    expect(strip(html)).toContain('Delete shot')
    expect(strip(html)).not.toContain(`Also on: ${BOARD_NAME}`)
  })
})
