import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { WallShot } from '@/domains/shots/domain/walls'
import type { TargetMember } from '@/domains/challenges/domain/member-targets-model'

// B6 rework (code review MEDIUM: missing render coverage). Characterisation: these pass on the current code by design.
// Initial server render only (no DOM, no effects), like board-targets-ui.test.ts. Each group was checked against a temporary
// one-line mutation of the component (see the hand-off table). Design spec B6 §2 (layout), §3 (rules), §5 (copy).
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), unstable_rethrow: vi.fn() }))
const { BoardWall } = await import('@/domains/challenges/ui/BoardWall')
const { MemberTargets } = await import('@/domains/challenges/ui/MemberTargets')
const { BoardHeader } = await import('@/domains/challenges/ui/BoardHeader')
const { BoardList } = await import('@/domains/challenges/ui/BoardList')

const text = (html: string) => html.replace(/<!-- -->/g, '').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&')
const plain = (html: string) => text(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()
const tags = (html: string, tag: string) =>
  [...html.matchAll(new RegExp(`<${tag}\\b([^>]*?)(?:/>|>([\\s\\S]*?)</${tag}>)`, 'g'))].map((m) => ({ attrs: m[1] ?? '', inner: m[2] ?? '' }))
const attr = (attrs: string, name: string) => new RegExp(`(?:^|\\s)${name}="([^"]*)"`, 'i').exec(attrs)?.[1]
const links = (html: string) => tags(html, 'a').map((a) => ({ ...a, href: text(attr(a.attrs, 'href') ?? ''), name: attr(a.attrs, 'aria-label') ?? plain(a.inner) }))
const linkNamed = (html: string, name: string | RegExp) => links(html).find((l) => (typeof name === 'string' ? l.name === name : name.test(l.name)))

const BOARD = '33333333-3333-4333-8333-333333333333'
const OWNER = '00000000-0000-4000-8000-0000000000a1' // Member 1
const ME = '00000000-0000-4000-8000-0000000000a2' // Member 2
const ANNA = '00000000-0000-4000-8000-0000000000a3' // "Anna", joined last
const sid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const member = (userId: string, displayName: string | null, minute: number, targetText: string | null = null): TargetMember => ({
  userId, username: null, displayName, joinedAt: `2026-10-17T09:${String(minute).padStart(2, '0')}:00.000Z`, targetText, hasShot: false,
})
const TRIO = [member(OWNER, null, 0, 'Window light'), member(ME, null, 10, 'Something red'), member(ANNA, 'Anna', 20)]
const DATE = '12 October 2026'

// --- BoardWall ---------------------------------------------------------------------------------------------------------------

type Wall = { owners: { id: string; ownerId: string }[]; shots: (WallShot & { ownerId: string })[] }
/** Shots 1..n posted in this order by `owners`; every one has a signed thumb unless `unsigned` lists it. */
const wallOf = (owners: string[], o: { shared?: number[]; hidden?: number[]; unsigned?: number[] } = {}): Wall => ({
  owners: owners.map((ownerId, i) => ({ id: sid(i + 1), ownerId })),
  shots: owners.map((ownerId, i) => ({
    id: sid(i + 1), ownerId, createdAt: '2026-10-12T10:00:00Z', takenAt: null, assignmentSlugs: [],
    isShared: o.shared?.includes(i + 1) ?? false, isHidden: o.hidden?.includes(i + 1) ?? false,
    thumbUrl: o.unsigned?.includes(i + 1) ? null : `https://r2.test/t${i + 1}`,
  })),
})
type WallProps = { view?: 'members' | 'mine'; closed?: boolean; mode?: 'same' | 'separate'; required?: number; wall: Wall | null }
const renderWall = ({ view = 'members', closed = false, mode = 'same', required = 3, wall }: WallProps) =>
  renderToStaticMarkup(createElement(BoardWall, { boardId: BOARD, view, closed, mode, viewerId: ME, required, members: TRIO, wall }))
const thumbLinks = (html: string) => links(html).filter((l) => l.href.startsWith('/shots/'))
const items = (html: string) => tags(html, 'li').filter((li) => li.inner.includes('/shots/'))

describe('BoardWall: tabs', () => {
  const wall = wallOf([OWNER, ME, ME, ANNA, ANNA]) // 2 mine, 3 theirs: a wrong filter cannot give the same count
  it('is a nav named "Shots" with the Members and My shots tabs, labelled with how many Shots each holds', () => {
    const html = renderWall({ wall })
    expect(attr(tags(html, 'nav')[0]!.attrs, 'aria-label')).toBe('Shots')
    expect(links(html).filter((l) => l.href.startsWith('?view=')).map((l) => [l.name, l.href])).toEqual([
      ['Members · 5', '?view=members#wall'],
      ['My shots · 2', '?view=mine#wall'],
    ])
  })
  it('counts My shots by the owners list, not by the thumbs, and not the other members', () => {
    // Two thumbs missing from the thumbs read still count: the counts come from who posted.
    const html = renderWall({ wall: { ...wall, shots: [] } })
    expect(linkNamed(html, /^My shots/)?.name).toBe('My shots · 2')
    expect(linkNamed(html, /^Members/)?.name).toBe('Members · 5')
  })
  it('puts aria-current="page" on the active tab only', () => {
    for (const [view, active, idle] of [['members', /^Members/, /^My shots/], ['mine', /^My shots/, /^Members/]] as const) {
      const html = renderWall({ view, wall })
      expect(attr(linkNamed(html, active)!.attrs, 'aria-current')).toBe('page')
      expect(attr(linkNamed(html, idle)!.attrs, 'aria-current')).toBeUndefined()
    }
  })
  it('counts zero Shots as "Members · 0" and "My shots · 0" when nobody posted', () => {
    const html = renderWall({ wall: wallOf([]) })
    expect(links(html).filter((l) => l.href.startsWith('?view=')).map((l) => l.name)).toEqual(['Members · 0', 'My shots · 0'])
  })
  it('drops the counts when the wall read failed: "Members" and "My shots"', () => {
    const html = renderWall({ wall: null })
    expect(links(html).filter((l) => l.href.startsWith('?view=')).map((l) => l.name)).toEqual(['Members', 'My shots'])
  })
})

describe('BoardWall: thumbs', () => {
  it('links every thumb to its lightbox with from=board:<id> on the Members tab', () => {
    const html = renderWall({ wall: wallOf([OWNER, ME]) })
    expect(thumbLinks(html).map((l) => l.href)).toEqual([`/shots/${sid(1)}?from=board:${BOARD}`, `/shots/${sid(2)}?from=board:${BOARD}`])
  })
  it('adds :mine on My shots, and lists only the viewer\'s Shots there', () => {
    const html = renderWall({ view: 'mine', wall: wallOf([OWNER, ME, ANNA, ME]) })
    expect(thumbLinks(html).map((l) => l.href)).toEqual([`/shots/${sid(2)}?from=board:${BOARD}:mine`, `/shots/${sid(4)}?from=board:${BOARD}:mine`])
  })
  it('never adds :mine on the Members tab, even for the viewer\'s own Shot', () => {
    const html = renderWall({ wall: wallOf([ME]) })
    expect(thumbLinks(html)[0]!.href).not.toContain(':mine')
  })
  it('names the viewer\'s Shot "Your shot, <date>" and a co-member\'s "Shot by <name>, <date>" ("Member N" with no display name)', () => {
    const html = renderWall({ wall: wallOf([OWNER, ME, ANNA]) })
    expect(thumbLinks(html).map((l) => attr(/<img\b([^>]*)>/.exec(l.inner)?.[1] ?? '', 'alt'))).toEqual([
      `Shot by Member 1, ${DATE}`, `Your shot, ${DATE}`, `Shot by Anna, ${DATE}`,
    ])
  })
  it('shows "Image unavailable" with the same name for a Shot whose thumb did not sign', () => {
    const html = renderWall({ wall: wallOf([OWNER, ME], { unsigned: [1] }) })
    expect(plain(html)).toContain(`Shot by Member 1, ${DATE}, image unavailable`)
    expect(html.match(/<img\b/g)).toHaveLength(1)
  })
})

describe('BoardWall: share badge', () => {
  const li = (html: string, n: number) => items(html).find((x) => x.inner.includes(sid(n)))!
  it('shows the Private / Shared badge on the viewer\'s own thumbs and on nobody else\'s', () => {
    const html = renderWall({ wall: wallOf([OWNER, ME, ANNA, ME], { shared: [4] }) })
    expect(plain(li(html, 1).inner)).not.toMatch(/Private|Shared/)
    expect(plain(li(html, 3).inner)).not.toMatch(/Private|Shared/)
    expect(tags(li(html, 1).inner, 'button')).toHaveLength(0)
    expect(plain(li(html, 2).inner)).toContain('Private')
    expect(plain(li(html, 4).inner)).toContain('Shared')
    expect(tags(html, 'button')).toHaveLength(2)
  })
  it('shows a static Hidden pill (no button) on the viewer\'s own hidden Shot, and none on another member\'s hidden Shot', () => {
    const html = renderWall({ wall: wallOf([OWNER, ME], { hidden: [1, 2] }) })
    expect(plain(li(html, 2).inner)).toContain('Hidden')
    expect(plain(li(html, 1).inner)).not.toContain('Hidden')
    expect(tags(html, 'button')).toHaveLength(0)
  })
  it('shows the badge on My shots too, for every thumb', () => {
    const html = renderWall({ view: 'mine', wall: wallOf([OWNER, ME, ME]) })
    expect(tags(html, 'button')).toHaveLength(2)
  })
  it('shows no badge for an own Shot missing from the thumbs read (nothing to read its flags from)', () => {
    const html = renderWall({ wall: { ...wallOf([ME]), shots: [] } })
    expect(tags(html, 'button')).toHaveLength(0)
  })
})

describe('BoardWall: Post links', () => {
  const POST = (html: string) => links(html).filter((l) => l.href === '?post')
  it('an empty Members tab on an open Board says so and links "Post the first shot" to ?post', () => {
    const html = renderWall({ wall: wallOf([]) })
    expect(plain(html)).toContain('No shots yet. When members post, their shots show here.')
    expect(POST(html).map((l) => l.name)).toEqual(['Post the first shot'])
  })
  it('an empty Members tab on a closed Board says nobody posted, with no Post link', () => {
    const html = renderWall({ closed: true, wall: wallOf([]) })
    expect(plain(html)).toContain('Nobody posted to this board.')
    expect(plain(html)).not.toContain('No shots yet')
    expect(POST(html)).toEqual([])
  })
  it('an empty My shots on an open Board links "Post your first shot"; a closed one says "You didn\'t post" and links nothing', () => {
    const open = renderWall({ view: 'mine', wall: wallOf([OWNER, ANNA]) }) // others posted, the viewer did not
    expect(plain(open)).toContain('No shots yet. Post your first shot for this board.')
    expect(POST(open).map((l) => l.name)).toEqual(['Post your first shot'])
    const closed = renderWall({ view: 'mine', closed: true, wall: wallOf([OWNER, ANNA]) })
    expect(plain(closed)).toContain("You didn't post to this board.")
    expect(POST(closed)).toEqual([])
  })
  it('shows no empty state and no Post link once there are Shots to show', () => {
    const html = renderWall({ wall: wallOf([ME]) })
    expect(POST(html)).toEqual([])
    expect(plain(html)).not.toMatch(/No shots yet|Nobody posted/)
  })
})

describe('BoardWall: failed read', () => {
  it('shows "Couldn\'t load the board\'s shots." with a Try again link back to the same tab, and no thumbs', () => {
    for (const view of ['members', 'mine'] as const) {
      const html = renderWall({ view, wall: null })
      expect(plain(html)).toContain("Couldn't load the board's shots.")
      expect(linkNamed(html, 'Try again')?.href).toBe(`/boards/${BOARD}?view=${view}#wall`)
      expect(thumbLinks(html)).toEqual([])
    }
  })
  it('shows no failure line when the read worked, empty or not', () => {
    expect(plain(renderWall({ wall: wallOf([]) }))).not.toContain("Couldn't load")
    expect(plain(renderWall({ wall: wallOf([ME]) }))).not.toContain("Couldn't load")
  })
  it('keeps the section, its h2 and the tabs when the read failed', () => {
    const html = renderWall({ wall: null })
    expect(attr(tags(html, 'section')[0]!.attrs, 'aria-labelledby')).toBe('wall-heading')
    expect(plain(tags(html, 'h2')[0]!.inner)).toBe('Board shots')
    expect(tags(html, 'nav')).toHaveLength(1)
  })
})

describe('BoardWall: grouping', () => {
  const wall = wallOf([ANNA, ME, OWNER, ME])
  it('Same target: one flat list captioned with each member\'s name, no group headings', () => {
    const html = renderWall({ mode: 'same', wall })
    expect(tags(html, 'h3')).toHaveLength(0)
    expect(tags(html, 'figcaption').map((c) => plain(c.inner))).toEqual(['Anna', 'You', 'Member 1', 'You'])
    expect(tags(html, 'ul').filter((u) => text(attr(u.attrs, 'aria-label') ?? '') === "Members' shots")).toHaveLength(1)
  })
  it('Separate targets: one group per member, the viewer first and then by joined_at, headed by the target', () => {
    const html = renderWall({ mode: 'separate', wall })
    expect(tags(html, 'h3').map((h) => plain(h.inner))).toEqual(['Something red', 'Window light', 'No target yet'])
    expect(tags(html, 'figcaption')).toHaveLength(0)
  })
  it('Separate targets: each group line is "<name> · k of n", capped at n', () => {
    const html = renderWall({ mode: 'separate', required: 1, wall })
    const lines = tags(html, 'p').map((p) => plain(p.inner)).filter((t) => t.includes(' · ') && /of \d/.test(t))
    expect(lines).toEqual(['You · 1 of 1', 'Member 1 · 1 of 1', 'Anna · 1 of 1'])
  })
  it('Separate targets: a member with no Shots shows "No shots yet." and no list; the others keep a list named for the member', () => {
    const html = renderWall({ mode: 'separate', wall: wallOf([ME]) })
    expect(plain(html).match(/No shots yet\./g)).toHaveLength(2) // Member 1 and Anna
    const labels = tags(html, 'ul').map((u) => attr(u.attrs, 'aria-label')).filter(Boolean)
    expect(labels).toEqual(['Your shots'])
    const named = renderWall({ mode: 'separate', wall: wallOf([ANNA, OWNER]) })
    expect(tags(named, 'ul').map((u) => attr(u.attrs, 'aria-label')).filter(Boolean)).toEqual(['Shots by Member 1', 'Shots by Anna'])
  })
  it('My shots stays one flat list in Separate targets: no group headings', () => {
    const html = renderWall({ view: 'mine', mode: 'separate', wall })
    expect(tags(html, 'h3')).toHaveLength(0)
    expect(thumbLinks(html)).toHaveLength(2)
  })
  it('an empty Separate-targets Members tab shows the empty state, not empty groups', () => {
    const html = renderWall({ mode: 'separate', wall: wallOf([]) })
    expect(tags(html, 'h3')).toHaveLength(0)
    expect(plain(html)).toContain('No shots yet. When members post, their shots show here.')
  })
})

// --- MemberTargets: progress and frame slots ------------------------------------------------------------------------------------

const noop = async () => ({ ok: true as const })
type Prog = { required: number; shots: Record<string, (string | null)[]> | null }
const renderCards = (progress: Prog | undefined, o: { mode?: 'spin' | null; closed?: boolean; viewerId?: string } = {}) =>
  renderToStaticMarkup(
    createElement(MemberTargets, {
      boardId: BOARD, mode: o.mode === undefined ? 'spin' : o.mode, ...(progress ? { progress } : {}), viewerId: o.viewerId ?? ME, ownerId: OWNER,
      members: TRIO, swapStarted: false, swapMemberId: null, closed: o.closed ?? false, pool: [], actions: { draw: noop, set: noop, start: noop },
    }),
  )
const card = (html: string, name: string) => tags(html, 'li').find((li) => plain(tags(li.inner, 'h3')[0]?.inner ?? '') === name)!
// CSS-module class names carry a hash suffix (`_frame_03f5f8`); `_frameMissing_…` and `_frameEmpty_…` are different words.
const frames = (li: { inner: string }) => [...li.inner.matchAll(/<(?:span|a)\b[^>]*class="(?:[^"]* )?_frame_\w+[ "][^>]*>/g)]
const postFrames = (li: { inner: string }) => links(li.inner).filter((l) => l.href === '?post')

describe('MemberTargets: frame slots and progress', () => {
  it('draws "required" frames per card, in each card, filled left to right with the member\'s thumbs', () => {
    const html = renderCards({ required: 3, shots: { [OWNER]: ['https://r2.test/a'], [ME]: ['https://r2.test/b', 'https://r2.test/c'] } })
    expect(frames(card(html, 'Member 1'))).toHaveLength(3)
    expect(frames(card(html, 'You'))).toHaveLength(3)
    expect(frames(card(html, 'Anna'))).toHaveLength(3)
    expect(card(html, 'Member 1').inner.match(/<img\b/g)).toHaveLength(1)
    expect(card(html, 'You').inner.match(/<img\b/g)).toHaveLength(2)
    expect(card(html, 'Anna').inner.match(/<img\b/g)).toBeNull()
  })
  it('the Post frame is the viewer\'s first empty frame only, named "Add shot k of n" and linking to ?post', () => {
    const html = renderCards({ required: 3, shots: { [ME]: ['https://r2.test/b'] } })
    expect(postFrames(card(html, 'You')).map((l) => l.name)).toEqual(['Add shot 2 of 3'])
    expect(postFrames(card(html, 'You'))).toHaveLength(1) // not for the third frame as well
  })
  it('the Post frame index follows the count: first frame with no Shots, last frame with n-1', () => {
    expect(postFrames(card(renderCards({ required: 3, shots: {} }), 'You')).map((l) => l.name)).toEqual(['Add shot 1 of 3'])
    expect(postFrames(card(renderCards({ required: 3, shots: { [ME]: ['a', 'b'] } }), 'You')).map((l) => l.name)).toEqual(['Add shot 3 of 3'])
  })
  it('no Post frame on another member\'s card, even when it has empty frames', () => {
    const html = renderCards({ required: 3, shots: {} })
    expect(postFrames(card(html, 'Member 1'))).toEqual([])
    expect(postFrames(card(html, 'Anna'))).toEqual([])
  })
  it('no Post frame once the viewer\'s frames are full (extras beyond n draw no more frames)', () => {
    const html = renderCards({ required: 2, shots: { [ME]: ['a', 'b', 'c'] } })
    expect(postFrames(card(html, 'You'))).toEqual([])
    expect(frames(card(html, 'You'))).toHaveLength(2)
  })
  it('no Post frame on a closed Board, but the frames and thumbs still show', () => {
    const html = renderCards({ required: 3, shots: { [ME]: ['a'] } }, { closed: true })
    expect(postFrames(card(html, 'You'))).toEqual([])
    expect(frames(card(html, 'You'))).toHaveLength(3)
    expect(card(html, 'You').inner.match(/<img\b/g)).toHaveLength(1)
  })
  it('no Post frame, and no progress text, when the Shots read failed (shots: null); the frames still show empty', () => {
    const html = renderCards({ required: 3, shots: null })
    expect(postFrames(card(html, 'You'))).toEqual([])
    expect(plain(html)).not.toMatch(/\d of \d/)
    expect(frames(card(html, 'You'))).toHaveLength(3)
  })
  it('shows an unsigned thumb as an unavailable frame (no img) that still counts toward the Post frame index', () => {
    const html = renderCards({ required: 3, shots: { [ME]: [null] } })
    expect(card(html, 'You').inner).not.toContain('<img')
    expect(postFrames(card(html, 'You')).map((l) => l.name)).toEqual(['Add shot 2 of 3'])
  })
  it('without progress (B5 cards) there are no frames and no Post frame', () => {
    const html = renderCards(undefined)
    expect(frames(card(html, 'You'))).toEqual([])
    expect(links(html).filter((l) => l.href === '?post')).toEqual([])
  })
  it('shows "k of n" on each card, capped at n, next to how the target was set', () => {
    const html = renderCards({ required: 2, shots: { [OWNER]: ['a'], [ME]: ['a', 'b', 'c'] } })
    expect(plain(card(html, 'Member 1').inner)).toContain('spun · 1 of 2')
    expect(plain(card(html, 'You').inner)).toContain('2 of 2')
    expect(plain(card(html, 'You').inner)).not.toContain('3 of 2')
    expect(plain(card(html, 'Anna').inner)).toContain('0 of 2')
  })
  it('a shared-target Board ("Members") shows a name, "k of n" and frames, and no target or action', () => {
    const html = renderCards({ required: 3, shots: { [ME]: ['a'] } }, { mode: null })
    expect(plain(tags(html, 'h2')[0]!.inner)).toBe('Members')
    expect(plain(card(html, 'You').inner)).toContain('1 of 3')
    expect(tags(html, 'button')).toEqual([])
    expect(plain(html)).not.toContain('Window light')
    expect(postFrames(card(html, 'You')).map((l) => l.name)).toEqual(['Add shot 2 of 3'])
  })
})

// --- BoardHeader ------------------------------------------------------------------------------------------------------------

const END = '2026-10-17T12:00:00.000Z'
const BEFORE = '2026-10-17T11:30:00.000Z'
const AFTER = '2026-10-17T12:30:00.000Z'
const header = (o: { closed?: boolean; timerEndsAt?: string | null; now?: string; viewerId?: string; swapStarted?: boolean; extraCreditText?: string | null; sharedTargetText?: string | null; children?: string } = {}) =>
  renderToStaticMarkup(
    createElement(
      BoardHeader,
      {
        board: {
          id: BOARD, ownerId: OWNER, name: 'Sunday walk', sharedTargetText: o.sharedTargetText ?? null, shotsRequired: 3, endsAt: null, members: 3, closed: o.closed ?? false,
          extraCreditText: o.extraCreditText ?? null,
        },
        viewerId: o.viewerId ?? OWNER, kind: 'same', swapStarted: o.swapStarted ?? false, timerEndsAt: o.timerEndsAt === undefined ? null : o.timerEndsAt,
        initialNow: o.now ?? BEFORE, breadcrumbs: null, closeAction: noop, leaveAction: noop,
      },
      o.children === undefined ? undefined : createElement('div', null, o.children),
    ),
  )
const timer = (html: string) => {
  const m = /<span role="timer">([^<]*)</.exec(html.replace(/<!-- -->/g, ''))
  return m ? text(m[1] ?? '') : undefined
}

describe('BoardHeader: open and closed', () => {
  it('an open Board with a running timer shows the countdown and no "Time\'s up" or "Posting stays open."', () => {
    const html = header({ timerEndsAt: END })
    expect(timer(html)).toBe('30:00 left')
    expect(plain(html)).not.toContain("Time's up")
    expect(plain(html)).not.toContain('Posting stays open.')
  })
  it('an open Board whose timer ended shows "Time\'s up" and "Posting stays open.", and Post shot stays', () => {
    const html = header({ timerEndsAt: END, now: AFTER })
    expect(timer(html)).toBe("Time's up")
    expect(plain(html)).toContain('Posting stays open.')
    expect(linkNamed(html, 'Post shot to Sunday walk')).toBeDefined()
  })
  it('a Board with no timer shows no countdown at all', () => {
    const html = header({ timerEndsAt: null })
    expect(timer(html)).toBeUndefined()
    expect(plain(html)).not.toContain('Posting stays open.')
  })
  it('an open Board shows Post shot (?post, named for the Board) and no closed note', () => {
    const html = header()
    expect(linkNamed(html, 'Post shot to Sunday walk')?.href).toBe('?post')
    expect(plain(html)).not.toContain('This board is closed.')
  })
  it('a closed Board hides Post shot and the countdown even with a timer, and says it is closed', () => {
    for (const now of [BEFORE, AFTER]) {
      const html = header({ closed: true, timerEndsAt: END, now })
      expect(linkNamed(html, /^Post shot/)).toBeUndefined()
      expect(timer(html)).toBeUndefined()
      expect(plain(html)).not.toContain('Posting stays open.')
      expect(plain(html)).toContain('This board is closed. Members can still see every shot.')
      expect(plain(tags(html, 'p').find((p) => attr(p.attrs, 'id') === 'board-status')!.inner)).toBe('Closed')
    }
  })
  it('Invite shows for the creator of an open Board only: not for a member, not once the swap started, not when closed', () => {
    expect(linkNamed(header(), 'Invite')?.href).toBe(`/boards/${BOARD}?invite`)
    expect(linkNamed(header({ viewerId: ME }), 'Invite')).toBeUndefined()
    expect(linkNamed(header({ swapStarted: true }), 'Invite')).toBeUndefined()
    expect(linkNamed(header({ closed: true }), 'Invite')).toBeUndefined()
  })
})

// --- BoardHeader: extra credit and the countdown (B9, design spec B9 §2.2, §3.2, §6.1, §9) ---------------------------------------
// Red first: BoardHeader has no `extraCreditText` on its board prop and renders no line for it. The countdown group and the
// "shots each" guard are characterisation (they pass now).
const TWIST = 'Shoot from ground level'
const extraP = (html: string) => tags(html, 'p').filter((p) => plain(p.inner).startsWith('Extra credit'))

describe('BoardHeader: extra credit line', () => {
  it('shows one paragraph "Extra credit (optional): <twist>" when the Board has extra credit', () => {
    const html = header({ extraCreditText: TWIST })
    const lines = extraP(html)
    expect(lines).toHaveLength(1)
    expect(plain(lines[0]!.inner)).toBe(`Extra credit (optional): ${TWIST}`)
    expect(plain(lines[0]!.inner)).toMatch(/^Extra credit \(optional\): .+/)
  })

  it('the label is its own span inside the same paragraph as the twist, not a heading', () => {
    const html = header({ extraCreditText: TWIST })
    const inner = extraP(html)[0]!.inner
    expect(tags(inner, 'span').map((sp) => plain(sp.inner))).toContain('Extra credit (optional):')
    expect(html).not.toMatch(/<h[1-6][^>]*>\s*Extra credit/)
  })

  it('shows nothing that starts with "Extra credit" when the Board has none', () => {
    const html = header({ extraCreditText: null })
    expect(extraP(html)).toEqual([])
    expect(plain(html)).not.toContain('Extra credit')
  })

  it('a closed Board still shows what the twist was', () => {
    const html = header({ closed: true, extraCreditText: TWIST })
    expect(plain(extraP(html)[0]!.inner)).toBe(`Extra credit (optional): ${TWIST}`)
    expect(plain(html)).toContain('This board is closed.')
  })

  it('a closed Board with no extra credit shows no line (the matching negative)', () => {
    expect(extraP(header({ closed: true, extraCreditText: null }))).toEqual([])
  })

  it('shows a long twist whole: no truncation, no ellipsis', () => {
    const longest = 'Take three shots from three distances, then pick one' // 52 characters is the longest built-in
    expect(longest.length).toBeGreaterThanOrEqual(52)
    const html = header({ extraCreditText: longest })
    expect(plain(extraP(html)[0]!.inner)).toBe(`Extra credit (optional): ${longest}`)
    expect(html).not.toContain('…')
  })

  it('renders the twist as text, never HTML', () => {
    const html = header({ extraCreditText: '<img src=x onerror=alert(1)>' })
    expect(html).not.toContain('<img')
    expect(extraP(html)[0]!.inner).toContain('&lt;img src=x onerror=alert(1)&gt;') // escaped by React, so it shows as text
  })

  it('sits after the shared target and before the member cards (DOM order)', () => {
    const html = header({ sharedTargetText: 'Window light', extraCreditText: TWIST, children: 'MEMBER-CARDS' })
    const at = (needle: string) => html.indexOf(needle)
    expect(at('Window light')).toBeGreaterThan(-1)
    expect(at('Window light')).toBeLessThan(at('Extra credit (optional):'))
    expect(at('Extra credit (optional):')).toBeLessThan(at('MEMBER-CARDS'))
  })

  it('with separate targets (no shared target) it still shows, before the member cards', () => {
    const html = header({ sharedTargetText: null, extraCreditText: TWIST, children: 'MEMBER-CARDS' })
    expect(html.indexOf('Extra credit (optional):')).toBeGreaterThan(-1)
    expect(html.indexOf('Extra credit (optional):')).toBeLessThan(html.indexOf('MEMBER-CARDS'))
  })

  it('adds no control: no link, button or input comes with the line', () => {
    const base = header({ extraCreditText: null })
    const withLine = header({ extraCreditText: TWIST })
    for (const tag of ['a', 'button', 'input']) expect(tags(withLine, tag)).toHaveLength(tags(base, tag).length)
  })
})

describe('BoardHeader: extra credit never counts toward "shots each"', () => {
  it('the meta line is the same with and without extra credit: "3 members · same target · 3 shots each"', () => {
    const metaOf = (html: string) => plain(tags(html, 'p').find((p) => attr(p.attrs, 'class')?.includes('meta') ?? false)!.inner)
    expect(metaOf(header({ extraCreditText: TWIST }))).toBe('3 members · same target · 3 shots each')
    expect(metaOf(header({ extraCreditText: null }))).toBe('3 members · same target · 3 shots each')
  })
})

describe('BoardHeader: countdown through SpinTimer (B9 §6.1)', () => {
  const statuses = (html: string) => (html.match(/role="status"/g) ?? []).length

  it('a running timer renders the readout as role=timer "30:00 left" with one polite status region more than a Board without a timer', () => {
    const running = header({ timerEndsAt: END })
    expect(timer(running)).toBe('30:00 left')
    expect(statuses(running)).toBe(statuses(header({ timerEndsAt: null })) + 1)
  })

  it('the status region is visually hidden and starts empty: "Time\'s up." is only spoken after a watched expiry', () => {
    const html = header({ timerEndsAt: END })
    const status = /<span role="status"([^>]*)>([^<]*)<\/span>/.exec(html)
    expect(status).not.toBeNull()
    expect(attr(status![1] ?? '', 'class')).toMatch(/srOnly/)
    expect(status![2]).toBe('')
    expect(text(html)).not.toContain("Time's up.") // the one-sentence form with the full stop
  })

  it('a page that loads already ended stays silent: "Time\'s up" in the readout, no spoken line', () => {
    const html = header({ timerEndsAt: END, now: AFTER })
    expect(timer(html)).toBe("Time's up")
    expect(text(html)).not.toContain("Time's up.")
    expect(plain(html)).toContain('Posting stays open.')
  })

  it('a closed Board has no timer and no extra status region; no timer means none either (the matching negatives)', () => {
    expect(statuses(header({ closed: true, timerEndsAt: END }))).toBe(statuses(header({ closed: true, timerEndsAt: null })))
    expect(timer(header({ closed: true, timerEndsAt: END }))).toBeUndefined()
    expect(timer(header({ timerEndsAt: null }))).toBeUndefined()
  })
})

// --- BoardList: the extras line -----------------------------------------------------------------------------------------------

const row = (id: string, o: Partial<{ name: string; members: number; endsAt: string | null; closed: boolean }> = {}) => ({ id, name: `Board ${id}`, members: 3, endsAt: null, closed: false, ...o })
const metaOf = (html: string, id: string) => {
  const li = tags(html, 'li').find((x) => x.inner.includes(`href="/boards/${id}"`))!
  return plain(tags(li.inner, 'p')[0]!.inner)
}
type Extra = { mode: 'same' | 'separate' | 'grid'; required: number; targetText: string | null; mine: number }
const list = (boards: ReturnType<typeof row>[], extras: Map<string, Extra> | null | undefined) =>
  renderToStaticMarkup(createElement(BoardList, { boards, ...(extras === undefined ? {} : { extras }) }))

describe('BoardList: your target and progress', () => {
  it('a separate-targets row reads "<members> · your target: <text> · k of n"', () => {
    const html = list([row('a')], new Map([['a', { mode: 'separate', required: 3, targetText: 'Something red', mine: 1 }]]))
    expect(metaOf(html, 'a')).toBe('3 members · your target: Something red · 1 of 3')
  })
  it('a separate-targets row with no target yet reads "waiting for your target"', () => {
    const html = list([row('a')], new Map([['a', { mode: 'separate', required: 3, targetText: null, mine: 0 }]]))
    expect(metaOf(html, 'a')).toBe('3 members · waiting for your target · 0 of 3')
  })
  it('a same-target row shows the shared target and progress', () => {
    const html = list([row('a')], new Map([['a', { mode: 'same', required: 2, targetText: 'Window light', mine: 2 }]]))
    expect(metaOf(html, 'a')).toBe('3 members · your target: Window light · 2 of 2')
  })
  it('caps progress at n', () => {
    const html = list([row('a')], new Map([['a', { mode: 'same', required: 2, targetText: 'x', mine: 5 }]]))
    expect(metaOf(html, 'a')).toContain('2 of 2')
    expect(metaOf(html, 'a')).not.toContain('5 of')
  })
  it('a Bingo (grid) Board keeps the B4 line: no target, no progress', () => {
    const html = list([row('a')], new Map([['a', { mode: 'grid', required: 9, targetText: null, mine: 4 }]]))
    expect(metaOf(html, 'a')).toBe('3 members')
  })
  it('keeps the B4 line when the extras read failed (null) or is absent, and for a Board missing from the extras', () => {
    expect(metaOf(list([row('a')], null), 'a')).toBe('3 members')
    expect(metaOf(list([row('a')], undefined), 'a')).toBe('3 members')
    expect(metaOf(list([row('a')], new Map()), 'a')).toBe('3 members')
  })
  it('puts "Closed" between the members and the target on a closed Board, and each row reads only its own extras', () => {
    const html = list([row('a', { closed: true }), row('b')], new Map([
      ['a', { mode: 'same', required: 3, targetText: 'Window light', mine: 1 }],
      ['b', { mode: 'separate', required: 4, targetText: null, mine: 0 }],
    ]))
    expect(metaOf(html, 'a')).toBe('3 members · Closed · your target: Window light · 1 of 3')
    expect(metaOf(html, 'b')).toBe('3 members · waiting for your target · 0 of 4')
  })
})
