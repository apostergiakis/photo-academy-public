import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Red first (F2): CountBadge and FriendsLink do not exist, and Sidebar and TopBar have no Friends link yet.
//
// PINNED PROPS
//   src/app/(app)/_components/CountBadge.tsx  named export CountBadge({ count, one, other }: { count: number | null;
//     one: string; other: string })  server-safe. count > 0 renders a pill whose digits are aria-hidden plus a visually
//     hidden ", n noun" (one for 1, other otherwise). Renders nothing for 0, null, negative or non-integer counts.
//   nav.tsx: Sidebar({ username, userId, friendRequests }) and TopBar({ username, friendRequests }), friendRequests:
//     number | null (null = the count read failed). TabBar({ userId }) is unchanged. The Friends link name is "Friends"
//     or "Friends, n request(s)", from either an aria-label or the visually hidden text (both give the same name).
//   src/domains/identity/ui/FriendsLink.tsx   named export FriendsLink({ badge }: { badge: React.ReactNode })  the /me row;
//     identity does not import the shell, so the page passes <CountBadge/> in. It is a plain link (never aria-current).
// Static markup only; the active state comes from a mocked usePathname. TabBar tests are characterisation: they pass on
// the current code by design and guard "no fifth tab" (G8).
const nav = vi.hoisted(() => ({ path: '/learn' }))
vi.mock('next/navigation', () => ({ usePathname: () => nav.path }))
vi.mock('@/domains/shots', async () => {
  const { createElement } = await import('react')
  return { PostShotsLink: ({ children }: { children: React.ReactNode }) => createElement('a', { href: '/post-stub' }, children) }
})
vi.mock('@/app/(app)/_components/up-next', () => ({ UpNext: () => null }))

const { CountBadge } = await import('@/app/(app)/_components/CountBadge')
const { Sidebar, TopBar, TabBar } = await import('@/app/(app)/_components/nav')
const { FriendsLink } = await import('@/domains/identity/ui/FriendsLink')

const decode = (s: string) => s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&')
const plain = (html: string) => decode(html.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim()
const withoutHidden = (html: string) => html.replace(/<(svg|span)\b[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/\1>/g, '')
const attr = (attrs: string, name: string) => {
  const m = new RegExp(`(?:^|\\s)${name}(?:="([^"]*)")?(?=\\s|/|$)`, 'i').exec(attrs)
  return m ? decode(m[1] ?? '') : null
}
type Link = { href: string | null; name: string; current: string | null; inner: string }
/** The links of a markup fragment with their accessible name (aria-label, else the text that is not aria-hidden). */
const links = (html: string): Link[] =>
  [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => ({
    href: attr(m[1] ?? '', 'href'),
    name: attr(m[1] ?? '', 'aria-label') ?? plain(withoutHidden(m[2] ?? '')),
    current: attr(m[1] ?? '', 'aria-current'),
    inner: m[2] ?? '',
  }))
const NOT_POST = (l: Link) => l.href !== '/post-stub'
const badge = (count: number | null) => createElement(CountBadge, { count, one: 'request', other: 'requests' })
const sidebar = (friendRequests: number | null) => renderToStaticMarkup(createElement(Sidebar, { username: 'sam', userId: 'u1', friendRequests }))
const topbar = (friendRequests: number | null) => renderToStaticMarkup(createElement(TopBar, { username: 'sam', friendRequests }))

beforeEach(() => {
  nav.path = '/learn'
})

describe('CountBadge', () => {
  it.each([
    [1, 'request', 'requests', ', 1 request'],
    [2, 'request', 'requests', ', 2 requests'],
    [12, 'request', 'requests', ', 12 requests'],
    [1, 'invite', 'invites', ', 1 invite'],
    [3, 'invite', 'invites', ', 3 invites'],
  ] as const)('count %s (%s / %s) has the digits aria-hidden and the hidden text "%s"', (count, one, other, hidden) => {
    const html = renderToStaticMarkup(createElement(CountBadge, { count, one, other }))
    expect(html).toMatch(new RegExp(`<[a-z]+\\b[^>]*aria-hidden="true"[^>]*>${count}</`))
    expect(plain(withoutHidden(html))).toBe(hidden)
  })

  it.each([0, null, -1, 1.5, Number.NaN])('renders nothing at all for %s', (count) => {
    expect(renderToStaticMarkup(createElement(CountBadge, { count, one: 'request', other: 'requests' }))).toBe('')
  })
})

describe('Sidebar (laptop)', () => {
  it('lists Learn, Spin, Boards, Friends, Notifications, My shots, then Me, in Primary nav', () => {
    const html = sidebar(2)
    expect(html).toMatch(/<nav\b[^>]*aria-label="Primary"/)
    const hrefs = links(html).filter(NOT_POST).map((l) => l.href)
    expect(hrefs).toEqual(['/learn', '/spin', '/boards', '/friends', '/notifications', '/shots', '/me']) // N4: Notifications after Friends
  })

  it.each([
    [2, 'Friends, 2 requests'],
    [1, 'Friends, 1 request'],
    [0, 'Friends'],
    [null, 'Friends'],
  ] as const)('with friendRequests %s the Friends link is named "%s"', (count, name) => {
    const friends = links(sidebar(count)).find((l) => l.href === '/friends')
    expect(friends?.name).toBe(name)
  })

  it('shows no request count at zero or when the read failed', () => {
    for (const count of [0, null]) {
      const friends = links(sidebar(count)).find((l) => l.href === '/friends')!
      expect(plain(friends.inner)).toBe('Friends')
    }
  })

  it('shows the count in the Friends link when there are requests, and nowhere else', () => {
    const l = links(sidebar(2))
    expect(plain(l.find((x) => x.href === '/friends')!.inner)).toContain('2')
    for (const other of l.filter((x) => x.href !== '/friends')) expect(other.name).not.toMatch(/request/i)
  })

  it('keeps the other items named as before', () => {
    const names = links(sidebar(2)).filter(NOT_POST).filter((l) => l.href !== '/friends').map((l) => l.name)
    expect(names).toEqual(['Learn', 'Spin', 'Boards', 'Notifications', 'My shots', 'Me, sam'])
  })

  it('has an aria-hidden icon in the Friends link, so the name stays the label', () => {
    expect(links(sidebar(0)).find((l) => l.href === '/friends')!.inner).toMatch(/<svg\b[^>]*aria-hidden="true"/)
  })

  it('marks Friends current on /friends and no other item', () => {
    nav.path = '/friends'
    const l = links(sidebar(2)).filter(NOT_POST)
    expect(l.filter((x) => x.current === 'page').map((x) => x.href)).toEqual(['/friends'])
  })

  it('does not mark Friends current on another page', () => {
    nav.path = '/boards'
    const friends = links(sidebar(2)).find((l) => l.href === '/friends')!
    expect(friends.current).toBeNull()
  })
})

describe('TopBar (phone and tablet)', () => {
  it('has the Friends link, then the Notifications bell (N4), then the Me link, with the visible label "Friends"', () => {
    const l = links(topbar(0))
    expect(l.map((x) => x.href)).toEqual(['/friends', '/notifications', '/me'])
    expect(plain(l[0]!.inner)).toBe('Friends')
    expect(l[2]!.name).toBe('Me, sam')
  })

  it.each([
    [2, 'Friends, 2 requests'],
    [1, 'Friends, 1 request'],
    [0, 'Friends'],
    [null, 'Friends'],
  ] as const)('with friendRequests %s the Friends link is named "%s"', (count, name) => {
    expect(links(topbar(count)).find((l) => l.href === '/friends')?.name).toBe(name)
  })

  it('shows no request count at zero or when the read failed', () => {
    for (const count of [0, null]) expect(plain(links(topbar(count))[0]!.inner)).toBe('Friends')
  })

  it('has an aria-hidden icon in the Friends link', () => {
    expect(links(topbar(0))[0]!.inner).toMatch(/<svg\b[^>]*aria-hidden="true"/)
  })

  it('marks Friends current on /friends (and Me not), and neither on another page', () => {
    nav.path = '/friends'
    expect(links(topbar(0)).map((l) => l.current)).toEqual(['page', null, null])
    nav.path = '/learn'
    expect(links(topbar(0)).map((l) => l.current)).toEqual([null, null, null])
  })

  it('marks Me current on /me and Friends not', () => {
    nav.path = '/me'
    expect(links(topbar(0)).map((l) => l.current)).toEqual([null, null, 'page'])
  })
})

describe('TabBar (characterisation, passes today): no fifth tab', () => {
  const html = renderToStaticMarkup(createElement(TabBar, { userId: 'u1' }))

  it('still has exactly Learn, Spin, Boards, My shots and the camera', () => {
    const l = links(html)
    expect(l.filter(NOT_POST).map((x) => x.name)).toEqual(['Learn', 'Spin', 'Boards', 'My shots'])
    expect(l.filter((x) => !NOT_POST(x))).toHaveLength(1)
    expect(l).toHaveLength(5)
  })

  it('has no Friends tab', () => {
    expect(links(html).some((l) => l.href === '/friends')).toBe(false)
  })
})

describe('FriendsLink (the /me row)', () => {
  const render = (b: React.ReactNode) => links(renderToStaticMarkup(createElement(FriendsLink, { badge: b })))

  it('links to /friends with the visible label Friends', () => {
    const [l] = render(null)
    expect(l!.href).toBe('/friends')
    expect(l!.name).toBe('Friends')
  })

  it.each([
    [2, 'Friends, 2 requests'],
    [1, 'Friends, 1 request'],
  ] as const)('with the badge slot at %s the name is "%s"', (count, name) => {
    expect(render(badge(count))[0]!.name).toBe(name)
  })

  it.each([0, null])('with the badge slot at %s the name is just Friends and no count shows', (count) => {
    const [l] = render(badge(count))
    expect(l!.name).toBe('Friends')
    expect(plain(l!.inner)).toBe('Friends')
  })

  it('is one link, with aria-hidden icons, and never aria-current', () => {
    const l = render(badge(2))
    expect(l).toHaveLength(1)
    expect(l[0]!.inner).toMatch(/<svg\b[^>]*aria-hidden="true"/)
    expect(l[0]!.current).toBeNull()
    nav.path = '/friends'
    expect(render(badge(2))[0]!.current).toBeNull()
  })
})
