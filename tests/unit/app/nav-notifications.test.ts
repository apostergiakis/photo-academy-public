import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Red first (N4): Sidebar, TopBar have no Notifications link yet.
//
// PINNED PROPS (design spec N4 sections 2.3, 6, 9): Sidebar({ ..., unreadNotifications? }) and TopBar({ ..., unreadNotifications? }),
// unreadNotifications: boolean | null (null = the unread read failed; absent = null). TabBar is unchanged (no sixth tab).
//   Sidebar: a link to /notifications directly after Friends: Learn, Spin, Boards, Friends, Notifications, My shots, Me.
//   TopBar:  Friends, then an icon-only Notifications bell, then Me. The bell's name comes from visually hidden TEXT, not an
//            aria-label, so it equals the Sidebar link's name.
//   Names: "Notifications", or "Notifications, unread" when unreadNotifications is true; false and null give no dot.
//   Active on /notifications: aria-current="page" on that link and on no other.
// The existing nav tests (count-badge-and-nav, nav-board-invites) are updated for the new order and now fail for that reason.
const nav = vi.hoisted(() => ({ path: '/learn' }))
vi.mock('next/navigation', () => ({ usePathname: () => nav.path }))
vi.mock('@/domains/shots', async () => {
  const { createElement } = await import('react')
  return { PostShotsLink: ({ children }: { children: React.ReactNode }) => createElement('a', { href: '/post-stub' }, children) }
})
vi.mock('@/app/(app)/_components/up-next', () => ({ UpNext: () => null }))

const { Sidebar, TopBar, TabBar } = await import('@/app/(app)/_components/nav')

const decode = (s: string) => s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&')
const plain = (html: string) => decode(html.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim()
const withoutHidden = (html: string) => html.replace(/<(svg|span)\b[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/\1>/g, '')
const attr = (attrs: string, name: string) => {
  const m = new RegExp(`(?:^|\\s)${name}(?:="([^"]*)")?(?=\\s|/|$)`, 'i').exec(attrs)
  return m ? decode(m[1] ?? '') : null
}
const links = (html: string) =>
  [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => ({
    attrs: m[1] ?? '',
    href: attr(m[1] ?? '', 'href'),
    ariaLabel: attr(m[1] ?? '', 'aria-label'),
    name: attr(m[1] ?? '', 'aria-label') ?? plain(withoutHidden(m[2] ?? '')),
    current: attr(m[1] ?? '', 'aria-current'),
    inner: m[2] ?? '',
  }))
const bell = (html: string) => links(html).find((l) => l.href === '/notifications')

type Unread = boolean | null | undefined
const sidebar = (unread: Unread) => renderToStaticMarkup(createElement(Sidebar, { username: 'sam', userId: 'u1', friendRequests: 0, ...(unread === undefined ? {} : { unreadNotifications: unread }) } as never))
const topbar = (unread: Unread) => renderToStaticMarkup(createElement(TopBar, { username: 'sam', friendRequests: 0, ...(unread === undefined ? {} : { unreadNotifications: unread }) } as never))

beforeEach(() => {
  nav.path = '/learn'
})

describe.each([
  ['Sidebar (laptop)', sidebar],
  ['TopBar (phone and tablet)', topbar],
] as const)('%s Notifications link', (_label, render) => {
  it.each([
    [true, 'Notifications, unread'],
    [false, 'Notifications'],
    [null, 'Notifications'],
    [undefined, 'Notifications'],
  ] as const)('with unreadNotifications %s it is named "%s"', (unread, name) => {
    expect(bell(render(unread))?.name).toBe(name)
  })

  it('links to /notifications as a plain link', () => {
    expect(bell(render(false))?.href).toBe('/notifications')
  })

  it('is named by text, not by aria-label, so it matches across both bars', () => {
    expect(bell(render(true))?.ariaLabel).toBeNull()
    expect(plain(bell(render(true))?.inner ?? '')).toContain('Notifications')
  })

  it('has only decorative svgs, so the name is the text', () => {
    const inner = bell(render(true))?.inner ?? ''
    const svgs = [...inner.matchAll(/<svg\b([^>]*)>/g)]
    expect(svgs.length).toBeGreaterThan(0)
    for (const s of svgs) expect(attr(s[1] ?? '', 'aria-hidden')).toBe('true')
  })

  it('shows the unread dot only when unread is true: aria-hidden dot, and no ", unread" text otherwise', () => {
    expect(bell(render(true))?.inner).toMatch(/<span\b[^>]*aria-hidden="true"/)
    for (const unread of [false, null, undefined] as const) expect(plain(withoutHidden(bell(render(unread))?.inner ?? ''))).not.toContain('unread')
  })

  it('is current on /notifications and no other link is', () => {
    nav.path = '/notifications'
    const l = links(render(false)).filter((x) => x.href !== '/post-stub')
    expect(l.filter((x) => x.current === 'page').map((x) => x.href)).toEqual(['/notifications'])
  })

  it('is not current on another page', () => {
    nav.path = '/friends'
    expect(bell(render(false))?.current).toBeNull()
  })
})

describe('Sidebar order and TopBar order', () => {
  it('the Sidebar puts Notifications directly after Friends and before My shots', () => {
    const hrefs = links(sidebar(false)).map((l) => l.href).filter((h) => h !== '/post-stub')
    expect(hrefs).toEqual(['/learn', '/spin', '/boards', '/friends', '/notifications', '/shots', '/me'])
  })

  it('the TopBar puts the bell between Friends and Me', () => {
    expect(links(topbar(false)).map((l) => l.href)).toEqual(['/friends', '/notifications', '/me'])
  })

  it('the TopBar bell is icon-only: no visible label beside it (the name is visually hidden text)', () => {
    const inner = bell(topbar(true))?.inner ?? ''
    // everything that is not aria-hidden is the hidden text: it sits in a span, never as a bare text node next to the svg
    expect(inner.replace(/<[^>]*>/g, '').trim().length).toBeGreaterThan(0)
    expect(inner).toMatch(/<span\b[^>]*>Notifications<\/span>|<span\b[^>]*>\s*Notifications\s*<\/span>/)
  })
})

describe('TabBar (characterisation, passes today): no sixth tab', () => {
  it('has no Notifications tab', () => {
    const html = renderToStaticMarkup(createElement(TabBar, { userId: 'u1' }))
    expect(links(html).some((l) => l.href === '/notifications')).toBe(false)
    expect(links(html).filter((l) => l.href !== '/post-stub').map((l) => l.name)).toEqual(['Learn', 'Spin', 'Boards', 'My shots'])
  })
})
