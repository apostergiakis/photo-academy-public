import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { BoardDestination, Destination, PostDestination, SpinDestination } from '@/domains/shots/domain/upload-sheet-model'

// B3 red-first (spec B3-board-destination.md §2, §3.1, §5, §6, §9): the UploadSheet's "Boards" optgroup, members line,
// preselection and share default, rendered to static HTML (the S5 spin-sheet-ui.test.ts pattern). Board destinations
// arrive in the same `destinations` prop (the implementer widens its type; the cast below goes away). The G9 Posted row
// and live message need client state and are covered at the model/flush level; the verifier checks them by hand.
const nav = vi.hoisted(() => ({ path: '/shots', search: 'post' }))
vi.mock('next/navigation', () => ({
  usePathname: () => nav.path,
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(nav.search),
}))
const { UploadSheet } = await import('@/domains/shots/ui/UploadSheet')

// Same constant uuids as tests/unit/shots/client/upload-sheet-model-board.test.ts.
const BOARD_A = '00000000-0000-4000-8000-0000000000b1'
const BOARD_B = '00000000-0000-4000-8000-0000000000b2'
const CELL = '00000000-0000-4000-8000-0000000000c1'
const SPIN = '00000000-0000-4000-8000-0000000000a1'
const board = (id: string, title: string, createdAt: string): BoardDestination => ({ kind: 'board', slug: `board:${id}`, boardId: id, title, createdAt })
const walk = board(BOARD_A, 'Saturday walk', '2026-10-10T09:00:00Z')
const doors = board(BOARD_B, 'Doors club', '2026-10-15T09:00:00Z')
const spin: SpinDestination = { kind: 'spin', slug: `spin:${SPIN}`, spinId: SPIN, title: 'Something red', twist: null, spunAt: '2026-10-16T09:00:00Z', timerEndsAt: null }
const drill: Destination = { slug: 'composition/follow-me', title: 'Follow me', courseTitle: 'Composition', kind: 'capstone', covers: [{ slug: 'composition/leading-lines', title: 'Leading lines' }] }

const text = (s: string) => s.replace(/<!-- -->/g, '').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/&quot;/g, '"')
const strip = (html: string) => text(html.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim()
const render = (dests: PostDestination[], path = '/shots', search = 'post', shareByDefault = false) => {
  nav.path = path
  nav.search = search
  const html = renderToStaticMarkup(createElement(UploadSheet, { destinations: dests, owner: SPIN, shareByDefault }))
  return /<dialog\b[\s\S]*<\/dialog>/.exec(html)?.[0] ?? ''
}
const selectOf = (html: string) => /<select\b[^>]*id="upload-destination"[\s\S]*?<\/select>/.exec(html)?.[0] ?? ''
const selectTag = (html: string) => /<select\b[^>]*id="upload-destination"[^>]*>/.exec(html)?.[0] ?? ''
const options = (html: string) => [...selectOf(html).matchAll(/<option\b([^>]*)>([\s\S]*?)<\/option>/g)].map((m) => ({ value: /value="([^"]*)"/.exec(m[1] ?? '')?.[1] ?? '', selected: /\bselected\b/.test(m[1] ?? ''), text: strip(m[2] ?? '') }))
const groups = (html: string) => [...selectOf(html).matchAll(/<optgroup\b[^>]*label="([^"]*)"/g)].map((m) => text(m[1] ?? ''))
const selected = (html: string) => options(html).filter((o) => o.selected).map((o) => o.value)
const shareSwitch = (html: string) => /<input\b[^>]*id="upload-share"[^>]*>/.exec(html)?.[0] ?? ''
const describedBy = (tag: string) => (/aria-describedby="([^"]*)"/.exec(tag)?.[1] ?? '').split(' ').filter(Boolean)
const MEMBERS = 'Board members see this shot.'

beforeEach(() => { nav.path = '/shots'; nav.search = 'post' })

describe('UploadSheet Boards group', () => {
  it('lists an optgroup "Boards" first, then "Spins", then the course groups', () => {
    const html = render([drill, spin, walk])
    expect(groups(html)).toEqual(['Boards', 'Spins', 'Composition'])
    const values = options(html).map((o) => o.value)
    expect(values).toEqual(['', `board:${BOARD_A}`, `spin:${SPIN}`, 'composition/follow-me'])
  })
  it('puts the Board option before every spin and assignment option, whatever order the destinations arrive in', () => {
    const values = options(render([spin, drill, walk, doors])).map((o) => o.value)
    expect(values.slice(1, 3)).toEqual([`board:${BOARD_B}`, `board:${BOARD_A}`]) // newest first
  })
  it('shows the Board name as the option text and nothing else', () => {
    expect(options(render([drill, walk]))[1]).toMatchObject({ value: `board:${BOARD_A}`, text: 'Saturday walk' })
  })
  it('renders no empty or undefined optgroup label with Boards and no assignments', () => {
    const html = render([walk])
    expect(groups(html)).toEqual(['Boards'])
    expect(html).not.toContain('label="undefined"')
  })
  it('keeps the select enabled and shows no "Nothing to post to yet" helper when only Boards exist', () => {
    const html = render([walk])
    expect(selectTag(html)).not.toMatch(/\bdisabled\b/)
    expect(strip(html)).not.toContain('Nothing to post to yet')
  })
  it('reads "Choose a board or assignment" as the empty option when Boards are listed', () => {
    expect(options(render([drill, walk]))[0]).toMatchObject({ value: '', text: 'Choose a board or assignment' })
  })
  it('reads "Choose a board, spin or assignment" when Boards and spins are listed', () => {
    expect(options(render([drill, spin, walk]))[0]).toMatchObject({ value: '', text: 'Choose a board, spin or assignment' })
  })
  // Guards (pass today, must stay green): no Boards means no group and the S5/L5 placeholders.
  it('has no Boards group, and the S5 placeholder, when the learner has no open Boards', () => {
    const html = render([drill, spin])
    expect(groups(html)).toEqual(['Spins', 'Composition'])
    expect(options(html)[0]).toMatchObject({ value: '', text: 'Choose a spin or assignment' })
  })
  it('has no Boards group, and the L5 placeholder, with assignments only', () => {
    const html = render([drill])
    expect(groups(html)).toEqual(['Composition'])
    expect(options(html)[0]).toMatchObject({ value: '', text: 'Choose an assignment' })
  })
})

describe('UploadSheet Board preselection', () => {
  it('selects the Board on /boards/<uuid>', () => {
    expect(selected(render([drill, walk], `/boards/${BOARD_A}`))).toEqual([`board:${BOARD_A}`])
  })
  it('selects the Board on ?post&board=<uuid>&cell=<uuid> from any page', () => {
    expect(selected(render([drill, walk, doors], '/learn', `post&board=${BOARD_B}&cell=${CELL}`))).toEqual([`board:${BOARD_B}`])
  })
  it('the query Board wins over a different path Board', () => {
    expect(selected(render([drill, walk, doors], `/boards/${BOARD_A}`, `post&board=${BOARD_B}`))).toEqual([`board:${BOARD_B}`])
  })
  it.each([
    ['a closed or unlisted Board on the path', `/boards/${BOARD_B}`, 'post'],
    ['a closed or unlisted Board in the query', '/shots', `post&board=${BOARD_B}`],
    ['a malformed Board id', '/shots', 'post&board=not-a-uuid'],
    ['a cell without a board', '/shots', `post&cell=${CELL}`],
  ])('selects only the empty option for %s, and names no closed Board', (_n, path, search) => {
    const html = render([drill, walk], path, search)
    expect(selected(html)).toEqual([''])
    expect(strip(html)).not.toMatch(/closed/i)
  })
  it('selects only the empty option elsewhere even though Boards are listed', () => {
    const html = render([drill, walk], '/learn')
    expect(selected(html)).toEqual([''])
    expect(options(html).map((o) => o.value)).toContain(`board:${BOARD_A}`)
  })
  it('lists no option for a Board that is not in the destinations (closed, left or removed)', () => {
    expect(options(render([drill, walk])).map((o) => o.text)).not.toContain('Doors club')
  })
  // Guard: assignment behaviour is unchanged by Boards in the list.
  it('still preselects an assignment path and shows its Technique chips', () => {
    const html = render([drill, walk], '/learn/composition/assignments/follow-me')
    expect(selected(html)).toEqual(['composition/follow-me'])
    expect(html).toContain('Technique (optional)')
  })
})

describe('UploadSheet members line, chips and share (G10)', () => {
  it('shows "Board members see this shot." once, in the select description, while a Board is selected', () => {
    const html = render([drill, walk], `/boards/${BOARD_A}`)
    expect(strip(html).split(MEMBERS)).toHaveLength(2)
    const ids = describedBy(selectTag(html))
    expect(ids.length).toBeGreaterThan(0)
    const line = new RegExp(`<p\\b[^>]*id="${ids[0]}"[^>]*>[\\s\\S]*?${MEMBERS.replace('.', '\\.')}`)
    expect(html).toMatch(line) // the members line comes first in aria-describedby
  })
  it('lists the members line before the helper in aria-describedby when both show', () => {
    const ids = describedBy(selectTag(render([drill, walk], `/boards/${BOARD_A}`)))
    expect(ids).toHaveLength(2) // members line, then the "Choose photos to post." helper
  })
  it('does not show the members line with an assignment, a spin, or nothing selected', () => {
    for (const [path, search] of [['/learn/composition/assignments/follow-me', 'post'], [`/spin/${SPIN}`, 'post'], ['/learn', 'post']] as const) {
      expect(strip(render([drill, spin, walk], path, search))).not.toContain(MEMBERS)
    }
  })
  it('shows no Technique chips with a Board selected', () => {
    expect(render([drill, walk], `/boards/${BOARD_A}`)).not.toContain('Technique (optional)')
  })
  it('starts the Share to Everyone switch off for a Board even with the Me setting on', () => {
    expect(shareSwitch(render([drill, walk], `/boards/${BOARD_A}`, 'post', true))).not.toMatch(/\bchecked\b/)
  })
  // Guard: the Me setting still pre-selects sharing for an assignment.
  it('still starts the switch on for an assignment when the Me setting is on', () => {
    expect(shareSwitch(render([drill, walk], '/learn/composition/assignments/follow-me', 'post', true))).toMatch(/\bchecked\b/)
  })
})
