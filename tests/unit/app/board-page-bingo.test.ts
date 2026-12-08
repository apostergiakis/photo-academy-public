import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { TargetMember } from '@/domains/challenges/domain/member-targets-model'
import { ANNA, BEN, BOARD, CELLS, cardSection, cid, imgs, links, linkNamed, listNamed, plain, postHref, shotHref, sid, tags, TEXTS } from '../challenges/bingo-support'

// Red first (B7, design spec B7-bingo.md §2.2, §3.2, §3.3, §3.4, §7, §9): the Board page for a grid (Photo Bingo) Board. The page
// is rendered for real (header, card, wall); only the data reads are replaced, so the test does not depend on which reader the page
// calls them through. Pinned reads (design spec §7):
//   boardDetail(id) also returns targetMode ('same' | 'separate' | 'grid') and gridSize (3 | 5 | null);
//   boardCells(id) -> { id, position, text }[] in position order (throws on a failed read);
//   boardShotOwners(id) -> { id, ownerId, cellId }[] in posting order.
// A grid Board shows the viewer's card in the targets slot instead of MemberTargets, and no header Post shot.
const q = vi.hoisted(() => ({
  userId: null as string | null,
  boardDetail: vi.fn(),
  boardTargets: vi.fn(),
  boardTimerEnd: vi.fn(),
  boardRoster: vi.fn(),
  boardCells: vi.fn(),
  boardPool: vi.fn(),
  boardInviteCode: vi.fn(),
  boardShotOwners: vi.fn(),
  boardWall: vi.fn(),
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => {
    throw new Error('unexpected database read: every read of this page is mocked below')
  },
}))
vi.mock('@/domains/challenges/server/board-queries', async (orig) => ({
  ...(await orig<typeof import('@/domains/challenges/server/board-queries')>()),
  boardDetail: q.boardDetail,
  boardTargets: q.boardTargets,
  boardTimerEnd: q.boardTimerEnd,
  boardRoster: q.boardRoster,
  boardCells: q.boardCells,
  boardPool: q.boardPool,
  boardInviteCode: q.boardInviteCode,
}))
vi.mock('@/domains/shots', async (orig) => ({ ...(await orig<typeof import('@/domains/shots')>()), boardShotOwners: q.boardShotOwners, boardWall: q.boardWall }))
vi.mock('@/domains/identity', async (orig) => ({ ...(await orig<typeof import('@/domains/identity')>()), currentUserId: async () => q.userId }))
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  unstable_rethrow: vi.fn(),
  notFound: () => {
    throw Object.assign(new Error('NEXT_HTTP_ERROR_FALLBACK;404'), { digest: 'NEXT_HTTP_ERROR_FALLBACK;404' })
  },
}))

const { default: Page } = await import('@/app/(app)/boards/[id]/page')

const member = (userId: string, displayName: string, minute: number): TargetMember => ({
  userId, username: null, displayName, joinedAt: `2026-10-17T09:${String(minute).padStart(2, '0')}:00.000Z`, targetText: null, hasShot: false,
})
const ROSTER = [member(ANNA, 'Anna', 0), member(BEN, 'Ben', 10)]
type Owner = { id: string; ownerId: string; cellId: string | null }
const shot = (n: number, ownerId: string, cell: number | null): Owner => ({ id: sid(n), ownerId, cellId: cell === null ? null : cid(cell) })
const wallFor = (owners: Owner[]) =>
  owners.map((o) => ({ id: o.id, ownerId: o.ownerId, createdAt: '2026-10-12T10:00:00Z', takenAt: null, assignmentSlugs: [], isShared: false, isHidden: false, thumbUrl: `https://r2.test/${o.id.slice(-2)}` }))
const thumb = (n: number) => `https://r2.test/${sid(n).slice(-2)}`

const board = (over: Record<string, unknown> = {}) => ({
  id: BOARD, ownerId: ANNA, name: 'Sunday walk', sharedTargetText: null, shotsRequired: 3, endsAt: null, members: 2, closed: false,
  targetMode: 'grid', gridSize: 3, ...over,
})
let owners: Owner[]
beforeEach(() => {
  vi.clearAllMocks()
  q.userId = ANNA
  owners = []
  q.boardDetail.mockImplementation(async () => board())
  // What boardTargets gives a Board with no per-member targets today; the page must take the Bingo meta from boardDetail.
  q.boardTargets.mockResolvedValue({ kind: 'same', mode: null, members: [], swapStarted: false, swapMemberId: null, deckRefs: ['colours'] })
  q.boardTimerEnd.mockResolvedValue(null)
  q.boardRoster.mockResolvedValue(ROSTER)
  q.boardCells.mockImplementation(async () => CELLS)
  q.boardPool.mockResolvedValue([])
  q.boardInviteCode.mockResolvedValue(null)
  q.boardShotOwners.mockImplementation(async () => owners)
  q.boardWall.mockImplementation(async () => wallFor(owners))
})

const render = async (query: Record<string, string> = {}) =>
  renderToStaticMarkup(await Page({ params: Promise.resolve({ id: BOARD }), searchParams: Promise.resolve(query) }))

describe('Board page, a grid Board: the card replaces the targets and the header Post shot', () => {
  it('shows the card section "Your card" with the 9 prompts as post links, in row order', async () => {
    const html = await render()
    const section = cardSection(html)
    expect(section).not.toBe('')
    expect(plain(tags(section, 'h2')[0]!.inner)).toBe('Your card')
    expect(listNamed(section, 'Your card, 3 by 3')?.items).toHaveLength(9)
    expect(links(section).map((l) => [l.name, l.href])).toEqual(CELLS.map((c) => [`${c.text}, post a shot`, postHref(c.position)]))
  })
  it('the page\'s h2s are the card and the wall: no "Members" targets section on a Bingo Board', async () => {
    const html = await render()
    expect(tags(html, 'h2').map((h) => plain(h.inner))).toEqual(['Your card', 'Board shots'])
  })
  it('has no header "Post shot to <board>" link, for the creator or for a member', async () => {
    for (const userId of [ANNA, BEN]) {
      q.userId = userId
      expect(linkNamed(await render(), /^Post shot to /)).toBeUndefined()
    }
  })
  it('still has Invite for the creator, and Options', async () => {
    const html = await render()
    expect(linkNamed(html, 'Invite')?.href).toBe(`/boards/${BOARD}?invite`)
    expect(plain(html)).toContain('Options')
  })
  it('the meta line reads "2 members · Photo Bingo · 3 × 3", with no "shots each"', async () => {
    const html = await render()
    expect(plain(html)).toContain('2 members · Photo Bingo · 3 × 3')
    expect(plain(html)).not.toMatch(/shots? each/)
  })
  it('a 5 x 5 Board reads "Photo Bingo · 5 × 5" and draws 25 prompts', async () => {
    q.boardDetail.mockImplementation(async () => board({ gridSize: 5 }))
    q.boardCells.mockImplementation(async () => Array.from({ length: 25 }, (_, p) => ({ id: cid(p), position: p, text: `Prompt ${p}` })))
    const html = await render()
    expect(plain(html)).toContain('Photo Bingo · 5 × 5')
    expect(listNamed(cardSection(html), 'Your card, 5 by 5')?.items).toHaveLength(25)
  })
  it('puts the card after the header and before the wall (DOM and focus order)', async () => {
    const html = await render()
    expect(html.indexOf('id="board-invite"')).toBeLessThan(html.indexOf('id="card"'))
    expect(html.indexOf('id="card"')).toBeLessThan(html.indexOf('id="wall"'))
  })
  it('reads the cells for this Board, once', async () => {
    await render()
    expect(q.boardCells).toHaveBeenCalledTimes(1)
    expect(q.boardCells).toHaveBeenCalledWith(BOARD)
  })
})

describe('Board page, a grid Board: marks come from the viewer\'s own Shots only', () => {
  it('the viewer\'s Shot in a cell turns it into a photo link to the Shot, coming Back to the card', async () => {
    owners = [shot(1, ANNA, 1)]
    const section = cardSection(await render())
    const cell = linkNamed(section, 'Window light, marked')!
    expect(cell.href).toBe(shotHref(1))
    expect(cell.id).toBe(`card-${sid(1)}`)
    expect(imgs(cell.inner)).toEqual([{ src: thumb(1), alt: '' }])
    expect(plain(section)).toContain('1 of 9 marked')
  })
  it('journey C2: Ben posts to "Something red"; Anna\'s card still offers to post it, and has no marked link', async () => {
    owners = [shot(1, BEN, 0)]
    const section = cardSection(await render())
    expect(linkNamed(section, 'Something red, post a shot')?.href).toBe(postHref(0))
    expect(linkNamed(section, /, marked$/)).toBeUndefined()
    expect(plain(section)).toContain('0 of 9 marked')
  })
  it('and the same Shot is a mark on Ben\'s own page', async () => {
    owners = [shot(1, BEN, 0)]
    q.userId = BEN
    const section = cardSection(await render())
    expect(linkNamed(section, 'Something red, marked')?.href).toBe(shotHref(1))
    expect(plain(section)).toContain('1 of 9 marked')
  })
  it('a Shot posted from the tab bar camera (no cell) marks nothing, and is still on the wall', async () => {
    owners = [shot(1, ANNA, null)]
    const html = await render()
    expect(plain(cardSection(html))).toContain('0 of 9 marked')
    expect(links(html).some((l) => l.href === `/shots/${sid(1)}?from=board:${BOARD}`)).toBe(true)
  })
  it('journey C3: a full row is "Line!" naming the row; Ben\'s row is no line for Anna', async () => {
    owners = [shot(1, ANNA, 3), shot(2, ANNA, 4), shot(3, ANNA, 5), shot(4, BEN, 0), shot(5, BEN, 1), shot(6, BEN, 2)]
    const section = cardSection(await render())
    expect(plain(section)).toContain('Line!')
    expect(plain(section)).toContain('3 of 9 marked · Row 2')
    q.userId = BEN
    const bens = cardSection(await render())
    expect(plain(bens)).toContain('3 of 9 marked · Row 1')
  })
  it('all nine marked: "Full card" and 9 photo links', async () => {
    owners = CELLS.map((c) => shot(c.position + 1, ANNA, c.position))
    const section = cardSection(await render())
    expect(plain(section)).toContain('Full card')
    expect(plain(section)).toContain('9 of 9 marked')
    expect(links(section).every((l) => l.name.endsWith(', marked'))).toBe(true)
  })
  it('two Shots in one cell: the first posted is the cell\'s link', async () => {
    owners = [shot(9, ANNA, 2), shot(1, ANNA, 2)]
    const cell = linkNamed(cardSection(await render()), 'A shadow, marked')!
    expect(cell.href).toBe(shotHref(9))
  })
})

describe('Board page, a grid Board: states', () => {
  it('closed: no post link, the closed help line, marked cells still open their Shot, no header Post shot', async () => {
    q.boardDetail.mockImplementation(async () => board({ closed: true }))
    owners = [shot(1, ANNA, 0)]
    const html = await render()
    const section = cardSection(html)
    expect(links(section).filter((l) => /, post a shot$/.test(l.name))).toEqual([])
    expect(links(section).map((l) => l.name)).toEqual(['Something red, marked'])
    expect(plain(section)).toContain('The board is closed, so your card stays as it is.')
    expect(linkNamed(html, /^Post shot to /)).toBeUndefined()
  })
  it('the marks could not be read: every prompt is still a post link, no summary or headline, and a Try again to the card', async () => {
    q.boardShotOwners.mockRejectedValue(new Error('boardShotOwners failed'))
    const html = await render()
    const section = cardSection(html)
    expect(plain(section)).toContain("Couldn't load your marks.")
    expect(linkNamed(section, 'Try again')?.href).toBe(`/boards/${BOARD}#card`)
    expect(links(listNamed(section, 'Your card, 3 by 3')!.inner).map((l) => l.name)).toEqual(TEXTS.map((t) => `${t}, post a shot`))
    expect(plain(section)).not.toMatch(/of 9 marked|Line!|Full card/)
    expect(plain(html)).toContain("Couldn't load the board's shots.")
  })
  it('the cells could not be read: the page throws (the route\'s error page shows), it does not render an empty card', async () => {
    q.boardCells.mockRejectedValue(new Error('boardCells failed (XX000)'))
    await expect(render()).rejects.toThrow('boardCells failed')
  })
  it.each([[0], [8]])('a card with %i cells for a 3 x 3 Board throws too, rather than drawing a short card', async (n) => {
    q.boardCells.mockImplementation(async () => CELLS.slice(0, n))
    await expect(render()).rejects.toBeDefined()
  })
  it('a Board RLS hides is the 404 page, and no cells are read for it', async () => {
    q.boardDetail.mockImplementation(async () => null)
    await expect(render()).rejects.toMatchObject({ digest: 'NEXT_HTTP_ERROR_FALLBACK;404' })
    expect(q.boardCells).not.toHaveBeenCalled()
  })
})

describe('Board page, a grid Board: the wall', () => {
  it('Members tab: a group per member, the viewer first, each with a small card and a progress line', async () => {
    owners = [shot(1, ANNA, 3), shot(2, ANNA, 4), shot(3, ANNA, 5), shot(4, BEN, 0)]
    const html = await render()
    expect(tags(html, 'h3').map((h) => plain(h.inner))).toEqual(['You', 'Ben'])
    expect(plain(html)).toContain('3 of 9 marked · Line!')
    expect(plain(html)).toContain('1 of 9 marked')
    expect(listNamed(html, 'Your card on the wall')?.items).toHaveLength(9)
    expect(listNamed(html, "Ben's card")?.items).toHaveLength(9)
  })
  it('the viewer\'s card and Ben\'s small card agree about whose marks are whose', async () => {
    owners = [shot(1, BEN, 0)]
    const html = await render()
    expect(plain(listNamed(html, "Ben's card")!.items[0]!.inner)).toContain('Something red, marked')
    expect(plain(listNamed(html, 'Your card on the wall')!.items[0]!.inner)).toContain('Something red, not marked')
  })
  it('My shots, with none of the viewer\'s: the empty state with a Go to your card link, and no flat "Post your first shot"', async () => {
    owners = [shot(1, BEN, 0)]
    const html = await render({ view: 'mine' })
    expect(plain(html)).toContain('No shots yet. Tap a prompt on your card to post one.')
    expect(linkNamed(html, 'Go to your card')?.href.endsWith('#card')).toBe(true)
    expect(linkNamed(html, 'Post your first shot')).toBeUndefined()
  })
})

describe('Board page, a Board that is not a grid (the negative twin)', () => {
  beforeEach(() => {
    q.boardDetail.mockImplementation(async () => board({ targetMode: 'same', gridSize: null, sharedTargetText: 'Something red' }))
  })
  it('shows no card, keeps Post shot, and reads no cells', async () => {
    const html = await render()
    expect(cardSection(html)).toBe('')
    expect(plain(html)).not.toContain('Your card')
    expect(linkNamed(html, 'Post shot to Sunday walk')?.href).toBe('?post')
    expect(q.boardCells).not.toHaveBeenCalled()
  })
  it('keeps the same-target meta line', async () => {
    expect(plain(await render())).toContain('2 members · same target · 3 shots each')
  })
})

