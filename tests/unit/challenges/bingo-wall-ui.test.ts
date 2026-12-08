import { createElement, type ComponentType } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { TargetMember } from '@/domains/challenges/domain/member-targets-model'
import { ANNA, BOARD, CELLS, CELLS_5, cid, flat, imgs, links, linkNamed, listNamed, plain, sid, tags, TEXTS } from './bingo-support'

// Red first (B7, design spec B7-bingo.md §2.5, §3.3, §5.6, §9 "Grid view" and "My shots empty"): the wall's grid view on the
// Members tab. Characterisation of the Same / Separate wall is in board-page-ui.test.ts; this file pins only the grid mode.
// Pinned props (the spec says "mode adds 'grid'; grid renders groups with BingoGrid (small) and the member's ThumbGrid"; the
// props that carry the card are the test-writer's contract):
//   <BoardWall mode="grid" grid={{ size: 3 | 5, cells: { id, position, text }[] }} wall={{ owners: { id, ownerId, cellId }[], shots }} ... />
//   `owners[].cellId` is the Shot's link cell (boardShotOwners now returns it); each member's card is built from their own Shots.
// BoardWall's new props are reached through a cast so this file typechecks before the implementer adds them.
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), unstable_rethrow: vi.fn() }))
const { BoardWall } = await import('@/domains/challenges/ui/BoardWall')
const Wall = BoardWall as unknown as ComponentType<Record<string, unknown>>

const OWNER = '00000000-0000-4000-8000-0000000000a9' // "Member 1": joined first
const ME = '00000000-0000-4000-8000-0000000000a2' // the viewer, "Member 2" with no display name
const TRIO: TargetMember[] = [
  { userId: OWNER, username: null, displayName: null, joinedAt: '2026-10-17T09:00:00.000Z', targetText: null, hasShot: false },
  { userId: ME, username: null, displayName: null, joinedAt: '2026-10-17T09:10:00.000Z', targetText: null, hasShot: false },
  { userId: ANNA, username: null, displayName: 'Anna', joinedAt: '2026-10-17T09:20:00.000Z', targetText: null, hasShot: false },
]
type Owner = { id: string; ownerId: string; cellId: string | null }
/** Shots in posting order: [owner, cell position or null]; every one has a signed thumb. */
const wallOf = (rows: [string, number | null][]) => ({
  owners: rows.map(([ownerId, cell], i): Owner => ({ id: sid(i + 1), ownerId, cellId: cell === null ? null : cid(cell) })),
  shots: rows.map(([ownerId], i) => ({
    id: sid(i + 1), ownerId, createdAt: '2026-10-12T10:00:00Z', takenAt: null, assignmentSlugs: [], isShared: false, isHidden: false, thumbUrl: `https://r2.test/t${i + 1}`,
  })),
})
type Props = { view?: 'members' | 'mine'; closed?: boolean; size?: 3 | 5; wall: ReturnType<typeof wallOf> | null }
const render = ({ view = 'members', closed = false, size = 3, wall }: Props) =>
  renderToStaticMarkup(
    createElement(Wall, {
      boardId: BOARD, view, closed, mode: 'grid', viewerId: ME, required: 3, members: TRIO, wall,
      grid: { size, cells: size === 3 ? CELLS : CELLS_5 },
    }),
  )
// Anna: three marks in row 2 (a line) plus a Shot with no cell. Member 1: one mark in the cell Anna also marked. Me: one mark.
const SCENE = wallOf([[ANNA, 3], [ANNA, 4], [ANNA, 5], [ANNA, null], [ME, 0], [OWNER, 3]])
// A group runs from its h3 to the next h3 (or the end): its line, small card and thumbs.
const group = (html: string, name: string) =>
  html.split('<h3').slice(1).find((part) => plain(/^[^>]*>([\s\S]*?)<\/h3>/.exec(part)?.[1] ?? '') === name) ?? ''
const lineOf = (html: string, name: string) => {
  const g = group(html, name)
  return tags(g, 'p').map((p) => plain(p.inner)).find((t) => /of \d+ marked/.test(t))
}

describe('BoardWall grid view: one group per member on the Members tab', () => {
  it('has an h3 per member, the viewer first ("You") and then by joined_at', () => {
    expect(tags(render({ wall: SCENE }), 'h3').map((h) => plain(h.inner))).toEqual(['You', 'Member 1', 'Anna'])
  })
  it('shows every member even with no Shots at all, each with "No shots yet." and "0 of 9 marked"', () => {
    const html = render({ wall: wallOf([]) })
    expect(tags(html, 'h3').map((h) => plain(h.inner))).toEqual(['You', 'Member 1', 'Anna'])
    expect(plain(html).match(/No shots yet\./g)).toHaveLength(3)
    for (const name of ['You', 'Member 1', 'Anna']) expect(lineOf(html, name)).toBe('0 of 9 marked')
  })
  it('never shows the flat wall\'s empty state or its "Post the first shot" link on a Bingo Board', () => {
    for (const closed of [false, true]) {
      const html = render({ closed, wall: wallOf([]) })
      expect(plain(html)).not.toContain('When members post, their shots show here')
      expect(plain(html)).not.toContain('Nobody posted to this board')
      expect(linkNamed(html, 'Post the first shot')).toBeUndefined()
    }
  })
  it('a closed Board still shows the groups, with their progress lines', () => {
    const html = render({ closed: true, wall: SCENE })
    expect(tags(html, 'h3')).toHaveLength(3)
    expect(lineOf(html, 'Anna')).toBe('3 of 9 marked · Line!')
  })
  it('is not shown on the My shots tab', () => {
    expect(tags(render({ view: 'mine', wall: SCENE }), 'h3')).toEqual([])
  })
  it('keeps the section, the help line and the tabs unchanged', () => {
    const html = render({ wall: SCENE })
    expect(plain(tags(html, 'h2')[0]!.inner)).toBe('Board shots')
    expect(plain(html)).toContain('Board shots are visible to members only, unless a member shares them to Everyone.')
    expect(links(html).filter((l) => l.href.startsWith('?view=')).map((l) => l.name)).toEqual(['Members · 6', 'My shots · 1'])
  })
})

describe('BoardWall grid view: each group line is that member\'s progress', () => {
  const html = render({ wall: SCENE })
  it('"k of n marked", counting only Shots with a cell: Anna\'s Shot without one is not a mark', () => {
    expect(lineOf(html, 'You')).toBe('1 of 9 marked')
    expect(lineOf(html, 'Member 1')).toBe('1 of 9 marked')
  })
  it('names a line without saying which: "3 of 9 marked · Line!"', () => {
    expect(lineOf(html, 'Anna')).toBe('3 of 9 marked · Line!')
  })
  it('says "Full card" at n of n', () => {
    const full = wallOf(CELLS.map((c): [string, number] => [ANNA, c.position]))
    expect(lineOf(render({ wall: full }), 'Anna')).toBe('9 of 9 marked · Full card')
  })
  it('counts against 25 on a 5 x 5 card', () => {
    expect(lineOf(render({ size: 5, wall: wallOf([[ANNA, 0], [ANNA, 6]]) }), 'Anna')).toBe('2 of 25 marked')
  })
  it('a line on another member\'s card does not change the viewer\'s own line', () => {
    expect(lineOf(html, 'You')).toBe('1 of 9 marked')
  })
})

describe('BoardWall grid view: the small cards', () => {
  const html = render({ wall: SCENE })
  it('are lists named "<name>\'s card" ("Your card on the wall" for the viewer), with one item per prompt', () => {
    for (const label of ['Your card on the wall', "Member 1's card", "Anna's card"]) {
      expect(listNamed(html, label), `a list named ${label}`).toBeDefined()
      expect(listNamed(html, label)!.items).toHaveLength(9)
    }
  })
  it('a 5 x 5 board draws 25 items per small card', () => {
    const list = listNamed(render({ size: 5, wall: SCENE }), "Anna's card")
    expect(list, "a list named Anna's card").toBeDefined()
    expect(list!.items).toHaveLength(25)
  })
  it('name each cell by its state: Anna\'s row 2 is marked, the rest "not marked"', () => {
    const anna = listNamed(html, "Anna's card")!.items.map((li) => flat(li.inner))
    expect(anna).toEqual(TEXTS.map((t, i) => `${t}, ${[3, 4, 5].includes(i) ? 'marked' : 'not marked'}`))
  })
  it("one member's marks are not another's: the viewer's cell 0 is marked only on the viewer's card", () => {
    expect(flat(listNamed(html, 'Your card on the wall')!.items[0]!.inner)).toBe('Something red, marked')
    expect(flat(listNamed(html, "Anna's card")!.items[0]!.inner)).toBe('Something red, not marked')
    expect(flat(listNamed(html, "Member 1's card")!.items[0]!.inner)).toBe('Something red, not marked')
  })
  it('a cell two members marked shows as marked on both of their cards', () => {
    expect(flat(listNamed(html, "Member 1's card")!.items[3]!.inner)).toBe('Leading lines, marked')
    expect(flat(listNamed(html, "Anna's card")!.items[3]!.inner)).toBe('Leading lines, marked')
  })
  it('hold no link and no control: they are pictures of progress', () => {
    for (const label of ['Your card on the wall', "Member 1's card", "Anna's card"]) {
      const list = listNamed(html, label)!
      expect(links(list.inner)).toEqual([])
      expect(tags(list.inner, 'button')).toEqual([])
    }
  })
  it('show the member\'s photos in their marked cells, decorative', () => {
    // Anna's three marks are Shots 1..3 (thumbs t1..t3), Member 1's is Shot 6, the viewer's is Shot 5.
    expect(imgs(listNamed(html, "Anna's card")!.inner)).toEqual([1, 2, 3].map((n) => ({ src: `https://r2.test/t${n}`, alt: '' })))
    expect(imgs(listNamed(html, 'Your card on the wall')!.inner)).toEqual([{ src: 'https://r2.test/t5', alt: '' }])
  })
})

describe('BoardWall grid view: the thumbs of each group', () => {
  const html = render({ wall: SCENE })
  const thumbs = (label: string) => {
    const ul = tags(html, 'ul').find((u) => (/aria-label="([^"]*)"/.exec(u.attrs)?.[1] ?? '') === label)
    return ul ? links(ul.inner).map((l) => l.href) : undefined
  }
  it('lists every Shot of the member, with or without a cell, in a list named for them', () => {
    expect(thumbs('Shots by Anna')).toEqual([1, 2, 3, 4].map((n) => `/shots/${sid(n)}?from=board:${BOARD}`))
    expect(thumbs('Your shots')).toEqual([`/shots/${sid(5)}?from=board:${BOARD}`])
    expect(thumbs('Shots by Member 1')).toEqual([`/shots/${sid(6)}?from=board:${BOARD}`])
  })
  it('puts the small card before the thumbs in each group (DOM and tab order: the card is not a stop)', () => {
    const anna = group(html, 'Anna')
    expect(anna.indexOf('Anna&#x27;s card')).toBeGreaterThan(-1)
    expect(anna.indexOf('Anna&#x27;s card')).toBeLessThan(anna.indexOf('Shots by Anna'))
  })
  it('the only links in the Members tab groups are the tab links and the thumbs: 6 thumbs, 2 tabs', () => {
    expect(links(html)).toHaveLength(8)
  })
  it('a member with no Shots shows "No shots yet." in the thumbs place and still has the small card', () => {
    const html2 = render({ wall: wallOf([[ANNA, 0]]) })
    expect(plain(group(html2, 'Member 1'))).toContain('No shots yet.')
    expect(listNamed(html2, "Member 1's card")?.items).toHaveLength(9)
  })
})

describe('BoardWall grid view: failure and the My shots tab', () => {
  it('a failed Shots read shows the failure line and Try again, and renders no group and no small card', () => {
    const html = render({ wall: null })
    expect(plain(html)).toContain("Couldn't load the board's shots.")
    expect(linkNamed(html, 'Try again')?.href).toBe(`/boards/${BOARD}?view=members#wall`)
    expect(tags(html, 'h3')).toEqual([])
    expect(tags(html, 'ol')).toEqual([])
  })
  it('My shots, empty, open: "No shots yet. Tap a prompt on your card to post one." and a Go to your card link to #card', () => {
    const html = render({ view: 'mine', wall: wallOf([[ANNA, 0], [OWNER, 1]]) })
    expect(plain(html)).toContain('No shots yet. Tap a prompt on your card to post one.')
    expect(linkNamed(html, 'Go to your card')?.href.endsWith('#card')).toBe(true)
  })
  it('My shots, empty, open: no "Post your first shot" link and none to ?post (the card is where you post)', () => {
    const html = render({ view: 'mine', wall: wallOf([]) })
    expect(linkNamed(html, 'Post your first shot')).toBeUndefined()
    expect(links(html).filter((l) => l.href === '?post')).toEqual([])
    expect(plain(html)).not.toContain('Post your first shot for this board.')
  })
  it('My shots, empty, closed: "You didn\'t post to this board." and no link', () => {
    const html = render({ view: 'mine', closed: true, wall: wallOf([[ANNA, 0]]) })
    expect(plain(html)).toContain("You didn't post to this board.")
    expect(linkNamed(html, 'Go to your card')).toBeUndefined()
    expect(plain(html)).not.toContain('Tap a prompt on your card')
  })
  it('My shots with Shots: the viewer\'s thumbs as on any Board, with no empty state', () => {
    const html = render({ view: 'mine', wall: wallOf([[ME, 0], [ANNA, 1], [ME, null]]) })
    expect(links(html).filter((l) => l.href.startsWith('/shots/')).map((l) => l.href)).toEqual([
      `/shots/${sid(1)}?from=board:${BOARD}:mine`, `/shots/${sid(3)}?from=board:${BOARD}:mine`,
    ])
    expect(plain(html)).not.toContain('No shots yet')
    expect(linkNamed(html, 'Go to your card')).toBeUndefined()
  })
  it('a Board that is not a grid keeps its own My shots empty state (the negative twin)', () => {
    const html = renderToStaticMarkup(
      createElement(Wall, { boardId: BOARD, view: 'mine', closed: false, mode: 'same', viewerId: ME, required: 3, members: TRIO, wall: wallOf([[ANNA, 0]]) }),
    )
    expect(plain(html)).toContain('No shots yet. Post your first shot for this board.')
    expect(plain(html)).not.toContain('Tap a prompt on your card')
  })
})
