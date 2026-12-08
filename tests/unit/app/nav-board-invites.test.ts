import { createElement, type ComponentType } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Red first (F4): Sidebar and TabBar do not take `boardInvites` yet, so the Boards link never carries a count.
//
// PINNED PROPS (src/app/(app)/_components/nav.tsx; CountBadge is F2's and unchanged)
//   Sidebar({ username, userId, friendRequests, boardInvites? }) and TabBar({ userId, boardInvites? }), boardInvites:
//   number | null (null = the count read failed). Optional with a default of null so the F2 tests that render the bars
//   without it keep passing. TopBar is unchanged: Boards is not in the top bar.
//   The Boards link (and only it) renders <CountBadge count={boardInvites} one="invite" other="invites" />, so its name is
//   "Boards", "Boards, 1 invite" or "Boards, n invites", and the pill digit is aria-hidden.
//   shell.module.css: `.tab .badge` places the pill beside the tab icon (design spec F4 §2.3).
// Static markup only; the active state comes from a mocked usePathname, as in count-badge-and-nav.test.ts.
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
type Link = { href: string | null; name: string; current: string | null; inner: string }
const links = (html: string): Link[] =>
  [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => ({
    href: attr(m[1] ?? '', 'href'),
    name: attr(m[1] ?? '', 'aria-label') ?? plain(withoutHidden(m[2] ?? '')),
    current: attr(m[1] ?? '', 'aria-current'),
    inner: m[2] ?? '',
  }))
const NOT_POST = (l: Link) => l.href !== '/post-stub'

const Side = Sidebar as unknown as ComponentType<Record<string, unknown>>
const Tabs = TabBar as unknown as ComponentType<Record<string, unknown>>
const sidebar = (boardInvites: number | null | undefined, friendRequests: number | null = null) =>
  renderToStaticMarkup(createElement(Side, { username: 'sam', userId: 'u1', friendRequests, ...(boardInvites === undefined ? {} : { boardInvites }) }))
const tabbar = (boardInvites: number | null | undefined) =>
  renderToStaticMarkup(createElement(Tabs, { userId: 'u1', ...(boardInvites === undefined ? {} : { boardInvites }) }))
const boards = (html: string) => links(html).find((l) => l.href === '/boards')!

beforeEach(() => {
  nav.path = '/learn'
})

describe.each([
  ['Sidebar (laptop)', sidebar],
  ['TabBar (phone and tablet)', tabbar],
])('%s: Boards badge', (_where, render) => {
  it.each([
    [1, 'Boards, 1 invite'],
    [2, 'Boards, 2 invites'],
    [12, 'Boards, 12 invites'],
    [0, 'Boards'],
    [null, 'Boards'],
    [undefined, 'Boards'],
  ] as const)('with boardInvites %s the Boards link is named "%s"', (count, name) => {
    expect(boards(render(count)).name).toBe(name)
  })

  it('shows the count as a pill when there are invites, with the digit aria-hidden', () => {
    const l = boards(render(3))
    expect(l.inner).toMatch(/<[a-z]+\b[^>]*aria-hidden="true"[^>]*>3</)
    expect(plain(l.inner)).toContain('3')
  })

  it.each([0, null, undefined])('shows no pill at all for %s: the link text is just the label', (count) => {
    expect(plain(boards(render(count)).inner)).toBe('Boards')
  })

  it('keeps the visible label first in the name (WCAG 2.5.3) and the icon aria-hidden', () => {
    const l = boards(render(2))
    expect(l.name.startsWith('Boards')).toBe(true)
    expect(l.inner).toMatch(/<svg\b[^>]*aria-hidden="true"/)
  })

  it('the count belongs to Boards only: no other link mentions invites', () => {
    for (const l of links(render(2)).filter((x) => x.href !== '/boards')) expect(l.name).not.toMatch(/invite/i)
  })

  it('keeps the link target /boards and marks it current on /boards, with the pill still there', () => {
    nav.path = '/boards'
    const l = boards(render(2))
    expect(l.href).toBe('/boards')
    expect(l.current).toBe('page')
    expect(l.name).toBe('Boards, 2 invites')
  })

  it('is not current on another page', () => {
    nav.path = '/learn'
    expect(boards(render(2)).current).toBeNull()
  })
})

describe('Sidebar: Friends and Boards counts are independent', () => {
  it('shows both counts at once, each on its own link', () => {
    const l = links(sidebar(2, 3))
    expect(l.find((x) => x.href === '/friends')!.name).toBe('Friends, 3 requests')
    expect(l.find((x) => x.href === '/boards')!.name).toBe('Boards, 2 invites')
  })

  it('a Boards count does not change the Friends link, and a Friends count does not change Boards', () => {
    expect(links(sidebar(2, null)).find((x) => x.href === '/friends')!.name).toBe('Friends')
    expect(links(sidebar(null, 3)).find((x) => x.href === '/boards')!.name).toBe('Boards')
  })

  it('keeps the same items in the same order', () => {
    expect(links(sidebar(2)).filter(NOT_POST).map((l) => l.href)).toEqual(['/learn', '/spin', '/boards', '/friends', '/notifications', '/shots', '/me'])
  })
})

describe('TabBar: still four tabs and the camera', () => {
  it('has no fifth tab and no Friends tab with a count', () => {
    const l = links(tabbar(2))
    expect(l.filter(NOT_POST).map((x) => x.name)).toEqual(['Learn', 'Spin', 'Boards, 2 invites', 'My shots'])
    expect(l).toHaveLength(5)
    expect(l.some((x) => x.href === '/friends')).toBe(false)
  })
})

describe('TopBar: unchanged', () => {
  it('has Friends, the Notifications bell and Me only, and no Boards link or invite text', () => {
    const html = renderToStaticMarkup(createElement(TopBar, { username: 'sam', friendRequests: 2 }))
    expect(links(html).map((l) => l.href)).toEqual(['/friends', '/notifications', '/me'])
    expect(plain(html)).not.toMatch(/invite/i)
  })
})

describe('shell.module.css: the tab pill placement (design spec F4 §2.3)', () => {
  const css = readFileSync(new URL('../../../src/app/(app)/_components/shell.module.css', import.meta.url), 'utf8')
  const rule = /(?:^|\})\s*\.tab\s+\.badge\s*\{([^}]*)\}/m.exec(css)?.[1] ?? ''

  it('has a `.tab .badge` rule that takes the pill out of the column flow beside the icon', () => {
    expect(rule).not.toBe('')
    expect(rule).toMatch(/position:\s*absolute/)
    expect(rule).toMatch(/left:\s*calc\(\s*50%\s*\+\s*12px\s*\)/)
    expect(rule).toMatch(/margin-left:\s*0/)
  })

  it('keeps the sidebar rule `.item .badge` pushing the pill to the right end', () => {
    expect(css).toMatch(/\.item\s+\.badge\s*\{[^}]*margin-left:\s*auto/)
  })

  it('uses tokens, no hard-coded colour, in the new rule', () => {
    expect(rule).not.toBe('')
    expect(rule).not.toMatch(/#[0-9a-f]{3,8}\b|rgb\(|hsl\(/i)
  })
})
