import { readFileSync } from 'node:fs'
import { createElement, type ComponentType } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Red first (F4): BoardInvites is a throwing stub and BoardList has no invite props, status line or "Your boards" heading yet.
// Initial server render only (no DOM, no jsdom in this repo). Not reachable in static markup, so pinned elsewhere or left to
// the verifier and F5's E2E: Join then router.push('/boards/<id>'), Decline, stale removal, the pending labels, row alerts,
// the status text and focus movement. Their strings and logic are tested in board-invite-model.test.ts (inviteResultMessage,
// settleInviteCall, nextFocusAfterLeave).
//
// PINNED PROPS
//   src/domains/challenges/ui/BoardInvites.tsx  named export BoardInvites({ invites, accept, decline }) client component
//     invites: readonly { boardId, boardName, inviterUsername, inviterDisplayName: string | null, createdAt }[]  (F3's BoardInvite)
//     accept / decline: (boardId: unknown) => Promise<{ ok: true; boardId?: string } | { ok: false; error: string }>
//       the page passes acceptBoardInviteAction and declineBoardInviteAction
//     Renders the page status line, always: <p role="status" aria-atomic="true" id="boards-status"> empty at rest, so a
//     stale or declined row can leave (and the section vanish) without taking its message with it. With at least one invite
//     it then renders <section aria-labelledby="board-invites-heading"> holding <h2 id="board-invites-heading">Invites</h2>
//     and <ul aria-labelledby="board-invites-heading"> of rows, newest createdAt first. The component sorts itself.
//     Row: <p> "Saturday walk — from Anna" (not a link), then Join and Decline buttons (forms posting a hidden board_id).
//   src/domains/challenges/ui/BoardList.tsx  BoardList({ boards, extras?, invites?, acceptInvite?, declineInvite? })
//     invites defaults to []; with none the page is the B4/B6 page plus the empty status line.
//     DOM order: h1 (tabindex -1) -> [empty lead] -> New board -> status line -> Invites section -> <h2 id="boards-list-heading">
//     Your boards (only while invites show) -> board <ul> (aria-labelledby="boards-list-heading" only while shown).
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }), usePathname: () => '/boards' }))
const { BoardInvites } = await import('@/domains/challenges/ui/BoardInvites')
const { BoardList } = await import('@/domains/challenges/ui/BoardList')

type Invite = { boardId: string; boardName: string; inviterUsername: string; inviterDisplayName: string | null; createdAt: string }
const B1 = '33333333-3333-4333-8333-333333333331'
const B2 = '33333333-3333-4333-8333-333333333332'
const B3 = '33333333-3333-4333-8333-333333333333'
const inv = (boardId: string, boardName: string, over: Partial<Invite> = {}): Invite => ({
  boardId, boardName, inviterUsername: 'anna', inviterDisplayName: 'Anna', createdAt: '2026-10-17T10:00:00.000Z', ...over,
})
const ok = async () => ({ ok: true as const })

const invites = (list: readonly Invite[]) => renderToStaticMarkup(createElement(BoardInvites, { invites: list, accept: ok, decline: ok }))
const AnyList = BoardList as unknown as ComponentType<Record<string, unknown>>
const page = (props: Record<string, unknown>) => renderToStaticMarkup(createElement(AnyList, props))
const boardRow = (id: string, name: string) => ({ id, name, members: 3, endsAt: null, closed: false })

const decode = (s: string) => s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
const plain = (html: string) => decode(html.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim()
const withoutHidden = (html: string) => html.replace(/<(svg|span)\b[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/\1>/g, '')
const els = (html: string, tag: string) => [...html.matchAll(new RegExp(`<${tag}\\b([^>]*)>([\\s\\S]*?)</${tag}>`, 'g'))].map((m) => ({ attrs: m[1] ?? '', inner: m[2] ?? '' }))
const attr = (attrs: string, name: string) => {
  const m = new RegExp(`(?:^|\\s)${name}(?:="([^"]*)")?(?=\\s|/|$)`, 'i').exec(attrs)
  return m ? decode(m[1] ?? '') : null
}
const byId = (html: string, id: string) => {
  const m = new RegExp(`<(\\w+)\\b([^>]*\\sid="${id}"[^>]*)>([\\s\\S]*?)</\\1>`).exec(html)
  expect(m, `an element with id ${id}`).not.toBeNull()
  return m ? { tag: m[1]!, attrs: m[2]!, inner: m[3]! } : { tag: '', attrs: '', inner: '' }
}
const items = (html: string, headingId: string) => {
  const ul = new RegExp(`<ul\\b[^>]*aria-labelledby="${headingId}"[^>]*>([\\s\\S]*?)</ul>`).exec(html)?.[1] ?? ''
  return els(ul, 'li').map((li) => li.inner)
}
const nameOf = (b: { attrs: string; inner: string }) => attr(b.attrs, 'aria-label') ?? plain(withoutHidden(b.inner))
const buttons = (html: string) => els(html, 'button')
const hidden = (html: string) =>
  [...html.matchAll(/<input\b([^>]*)>/g)]
    .map((m) => m[1] ?? '')
    .filter((a) => attr(a, 'type') === 'hidden' && !(attr(a, 'name') ?? '').startsWith('$ACTION'))
    .map((a) => [attr(a, 'name'), attr(a, 'value')])
const at = (html: string, needle: string) => html.indexOf(needle)

const THREE = [
  inv(B1, 'Old walk', { createdAt: '2026-10-01T00:00:00.000Z' }),
  inv(B2, 'Saturday walk', { createdAt: '2026-10-17T00:00:00.000Z' }),
  inv(B3, 'Market day', { createdAt: '2026-10-09T00:00:00.000Z', inviterUsername: 'ben', inviterDisplayName: null }),
]

describe('BoardInvites: the page status line', () => {
  it.each([
    ['with invites', THREE],
    ['with no invites', []],
  ])('has a polite atomic status region, empty at rest, %s', (_n, list) => {
    const html = invites(list)
    const status = byId(html, 'boards-status')!
    expect(status.tag).toBe('p')
    expect(attr(status.attrs, 'role')).toBe('status')
    expect(attr(status.attrs, 'aria-atomic')).toBe('true')
    expect(plain(status.inner)).toBe('')
    expect(els(html, 'p').filter((p) => attr(p.attrs, 'role') === 'status')).toHaveLength(1)
  })

  it('has no alert at rest', () => {
    expect(invites(THREE)).not.toContain('role="alert"')
  })
})

describe('BoardInvites: the Invites section', () => {
  let html = ''
  beforeEach(() => {
    html = invites(THREE) // rendered per test, so the stub's throw is a test failure, not a collection error
  })

  it('is a region named "Invites": a section labelled by the h2, with a list labelled by the same h2', () => {
    expect(html).toMatch(/<section\b[^>]*aria-labelledby="board-invites-heading"/)
    const h2 = byId(html, 'board-invites-heading')!
    expect(h2.tag).toBe('h2')
    expect(plain(h2.inner)).toBe('Invites')
    expect(html).toMatch(/<ul\b[^>]*aria-labelledby="board-invites-heading"/)
  })

  it('lists newest invite first, whatever order the rows arrive in', () => {
    const texts = items(html, 'board-invites-heading').map((li) => plain(els(li, 'p')[0]!.inner))
    expect(texts).toEqual(['Saturday walk — from Anna', 'Market day — from ben', 'Old walk — from Anna'])
  })

  it('each row is not a link: the invitee is not a member yet and cannot open the board', () => {
    for (const li of items(html, 'board-invites-heading')) expect(li).not.toMatch(/<a\b/)
    expect(html).not.toContain('href="/boards/')
  })

  it('each row has Join and Decline named for its board, starting with their visible labels', () => {
    const rows = items(html, 'board-invites-heading')
    const bs = buttons(rows[0]!)
    expect(bs.map(nameOf)).toEqual(['Join Saturday walk', 'Decline invite to Saturday walk'])
    expect(plain(withoutHidden(bs[0]!.inner)).startsWith('Join')).toBe(true)
    expect(plain(withoutHidden(bs[1]!.inner)).startsWith('Decline')).toBe(true)
    for (const b of bs) {
      expect(attr(b.attrs, 'disabled')).toBeNull()
      expect(attr(b.attrs, 'aria-disabled')).toBeNull()
    }
  })

  it('names the right board on every row, not the first one', () => {
    const rows = items(html, 'board-invites-heading')
    expect(buttons(rows[1]!).map(nameOf)).toEqual(['Join Market day', 'Decline invite to Market day'])
    expect(buttons(rows[2]!).map(nameOf)).toEqual(['Join Old walk', 'Decline invite to Old walk'])
  })

  it('posts only the board id, never a username or user id: every hidden input is board_id with that row\'s id', () => {
    const rows = items(html, 'board-invites-heading')
    const ids = [B2, B3, B1]
    rows.forEach((li, i) => {
      const pairs = hidden(li)
      expect(pairs.length).toBeGreaterThan(0)
      for (const [name, value] of pairs) {
        expect(name).toBe('board_id')
        expect(value).toBe(ids[i])
      }
    })
  })

  it('every Join and Decline button sits inside a form', () => {
    for (const li of items(html, 'board-invites-heading')) {
      expect(els(li, 'form').flatMap((f) => buttons(f.inner))).toHaveLength(buttons(li).length)
    }
  })

  it('writes board and display names as text: markup in them is escaped', () => {
    const evil = invites([inv(B1, '<img src=x onerror=alert(1)>', { inviterDisplayName: '<b>Anna</b>' })])
    expect(evil).not.toContain('<img')
    expect(evil).not.toContain('<b>')
    expect(plain(items(evil, 'board-invites-heading')[0]!)).toContain('<img src=x onerror=alert(1)> — from <b>Anna</b>')
  })

  it('writes no user id, auth address, date or error code', () => {
    expect(html).not.toContain('@users.invalid')
    expect(html).not.toContain('2026-10')
    expect(plain(html)).not.toMatch(/board_invite_invalid|P0001|42501/)
    // The only ids in the markup are board ids (already in board URLs): no inviter or user id.
    const uuids = new Set(html.match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi) ?? [])
    expect([...uuids].filter((u) => ![B1, B2, B3].includes(u))).toEqual([])
  })
})

describe('BoardInvites: no invites', () => {
  let html = ''
  beforeEach(() => {
    html = invites([])
  })

  it('renders no Invites section, no heading, no list, no buttons', () => {
    expect(html).not.toContain('board-invites-heading')
    expect(html).not.toContain('<section')
    expect(html).not.toContain('<ul')
    expect(buttons(html)).toEqual([])
  })
})

describe('BoardList: with invites', () => {
  let list = ''
  beforeEach(() => {
    list = page({
      boards: [boardRow('b1', 'Sunday walk'), boardRow('b2', 'Street week')],
      invites: THREE,
      acceptInvite: ok,
      declineInvite: ok,
    })
  })

  it('has the h1 "Boards" that can take programmatic focus (tabindex -1)', () => {
    const [h1] = els(list, 'h1')
    expect(plain(h1!.inner)).toBe('Boards')
    expect(attr(h1!.attrs, 'tabindex')).toBe('-1')
  })

  it('DOM order: h1, New board, status line, Invites, "Your boards", then the board rows', () => {
    const order = ['<h1', 'href="/boards/new"', 'id="boards-status"', 'id="board-invites-heading"', 'id="boards-list-heading"', 'href="/boards/b1"'].map((n) => at(list, n))
    expect(order.every((i) => i >= 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
  })

  it('shows an h2 "Your boards" that labels the board list, so the rows are not read as Invites', () => {
    const h2 = byId(list, 'boards-list-heading')!
    expect(h2.tag).toBe('h2')
    expect(plain(h2.inner)).toBe('Your boards')
    const boards = items(list, 'boards-list-heading')
    expect(boards).toHaveLength(2)
    expect(boards.every((li) => /href="\/boards\/b\d"/.test(li))).toBe(true)
    expect(items(list, 'board-invites-heading')).toHaveLength(3)
  })

  it('keeps the B4/B6 board rows and the New board link', () => {
    expect(list).toContain('href="/boards/new"')
    expect(plain(list)).toContain('Sunday walk')
    expect(plain(list)).toContain('3 members')
  })

  it('has one status line on the page', () => {
    expect(els(list, 'p').filter((p) => attr(p.attrs, 'role') === 'status')).toHaveLength(1)
  })

  it('with invites but no boards still shows the empty lead under the h1 (open question 5 default)', () => {
    const only = page({ boards: [], invites: THREE, acceptInvite: ok, declineInvite: ok })
    expect(plain(only)).toContain('Shoot the same challenge with friends. Only members see the shots.')
    expect(items(only, 'board-invites-heading')).toHaveLength(3)
  })
})

describe('BoardList: without invites is the B4/B6 page', () => {
  it.each([
    ['no invites prop (every existing caller)', { boards: [boardRow('b1', 'Sunday walk')] }],
    ['an empty invites array', { boards: [boardRow('b1', 'Sunday walk')], invites: [], acceptInvite: ok, declineInvite: ok }],
  ])('%s: no Invites section and no "Your boards" heading', (_n, props) => {
    const html = page(props)
    expect(html).not.toContain('board-invites-heading')
    expect(html).not.toContain('boards-list-heading')
    expect(plain(html)).not.toContain('Your boards')
    expect(plain(html)).not.toContain('Invites')
    expect(html).not.toMatch(/<ul\b[^>]*aria-labelledby=/)
  })

  it('still has the h1 with tabindex -1, the board row and the empty status line', () => {
    const html = page({ boards: [boardRow('b1', 'Sunday walk')] })
    expect(attr(els(html, 'h1')[0]!.attrs, 'tabindex')).toBe('-1')
    expect(html).toContain('href="/boards/b1"')
    expect(plain(byId(html, 'boards-status')!.inner)).toBe('')
  })

  it('with no boards and no invites it shows the B4 empty lead and New board', () => {
    const html = page({ boards: [] })
    expect(plain(html)).toContain('Shoot the same challenge with friends. Only members see the shots.')
    expect(html).toContain('href="/boards/new"')
  })
})

describe('boards.module.css: the page status live region', () => {
  const css = readFileSync(new URL('../../../src/domains/challenges/ui/boards.module.css', import.meta.url), 'utf8')
  const rule = (selector: string) => new RegExp(`(?:^|\\})\\s*${selector}\\s*\\{([^}]*)\\}`, 'm').exec(css)?.[1] ?? ''

  it('never removes the role=status element from the accessibility tree', () => {
    expect(css).not.toMatch(/\.pageStatus:empty/)
    expect(rule('\\.pageStatus')).not.toMatch(/display:\s*none/)
  })

  it('puts the top margin on the filled line only, so the empty one takes no space', () => {
    expect(rule('\\.pageStatus')).not.toMatch(/margin:\s*16px/)
    expect(rule('\\.pageStatus:not\\(:empty\\)')).toMatch(/margin(-top)?:\s*16px/)
  })
})
