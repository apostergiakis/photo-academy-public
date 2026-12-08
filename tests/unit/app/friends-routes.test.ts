import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Friend } from '@/domains/identity/domain/friends'

// Red first (F2): the /friends route files and the Me row do not exist yet.
//   src/app/(app)/friends/page.tsx   default async server component, no props; metadata.title "Friends · Photo Academy".
//     Reads myFriends() from '@/domains/identity' and renders <FriendsPage rows={rows} /> (also from identity). A throwing
//     myFriends is NOT caught here: the rejection reaches error.tsx.
//   src/app/(app)/friends/error.tsx  'use client', default export ({ error, reset }); no hooks (as boards/error.tsx):
//     h1 "Couldn't load your friends", the line "Something went wrong loading Friends. Try again." and a button "Try again"
//     whose onClick is reset. It never shows the error's message or digest.
//   src/app/(app)/me/page.tsx        renders <FriendsLink badge={...}/> as the first thing after the h1, before the grid.
//     The badge slot is <CountBadge count one="request" other="requests"/> for the incoming count, and renders nothing when
//     the count is 0 or its read failed (fail-soft: Me still renders).
const mocks = vi.hoisted(() => ({ myFriends: vi.fn(), count: vi.fn() }))
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NEXT_NOT_FOUND') }, unstable_rethrow: vi.fn() }))
vi.mock('@/domains/identity', async (orig) => ({
  ...(await orig<typeof import('@/domains/identity')>()),
  myFriends: mocks.myFriends,
  incomingFriendRequestCount: mocks.count,
  isAdmin: async () => false,
  currentUsername: async () => 'tester',
  currentGearProfile: async () => ({ status: 'loaded', slug: 'phone' }),
  loadGearProfiles: async () => [],
  currentAppearance: async () => ({ status: 'loaded', accent: 'ink', scheme: 'light' }),
  currentShareByDefault: async () => ({ status: 'loaded', on: true }),
  currentDisplayName: async () => ({ status: 'loaded', name: null }),
}))
vi.mock('@/domains/shots', async (orig) => ({
  ...(await orig<typeof import('@/domains/shots')>()),
  shotCount: async () => 3,
  sharedShotCount: async () => 1,
  openReportCount: async () => 0,
}))

const { default: FriendsRoute, metadata } = await import('@/app/(app)/friends/page')
const { default: FriendsError } = await import('@/app/(app)/friends/error')
const { default: MePage } = await import('@/app/(app)/me/page')

type Props = Record<string, unknown>
function named(node: ReactNode, name: string, out: ReactElement<Props>[] = []): ReactElement<Props>[] {
  if (Array.isArray(node)) node.forEach((n) => named(n, name, out))
  else if (isValidElement<Props>(node)) {
    if (typeof node.type === 'function' && node.type.name === name) out.push(node)
    named(node.props.children as ReactNode, name, out)
  }
  return out
}
const labels = (node: ReactNode): string[] => {
  const kids = isValidElement<{ children?: ReactNode }>(node) ? ([] as ReactNode[]).concat(node.props.children ?? []) : []
  return kids.map((k) => (isValidElement(k) ? (typeof k.type === 'function' ? k.type.name : String(k.type)) : ''))
}
const decode = (s: string) => s.replace(/&#x27;/g, "'").replace(/&amp;/g, '&')
const plain = (html: string) => decode(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()
const ROWS: Friend[] = [{ username: 'anna', displayName: 'Anna', state: 'friend', since: '2026-10-10T10:00:00.000Z' }]

beforeEach(() => {
  mocks.myFriends.mockReset().mockResolvedValue(ROWS)
  mocks.count.mockReset().mockResolvedValue(3)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('/friends page', () => {
  it('titles the page "Friends · Photo Academy"', () => {
    expect((metadata as { title?: unknown } | undefined)?.title).toBe('Friends · Photo Academy')
  })

  it('renders FriendsPage with the rows myFriends() returned, and nothing else from the database', async () => {
    const tree = (await FriendsRoute()) as ReactNode
    const [page] = named(tree, 'FriendsPage')
    expect(page?.props.rows).toEqual(ROWS)
    expect(mocks.myFriends).toHaveBeenCalledTimes(1)
  })

  it('passes an empty list through (the page shows the empty state)', async () => {
    mocks.myFriends.mockResolvedValue([])
    const [page] = named((await FriendsRoute()) as ReactNode, 'FriendsPage')
    expect(page?.props.rows).toEqual([])
  })

  it('does not catch a failed read: the rejection reaches error.tsx', async () => {
    mocks.myFriends.mockRejectedValue(new Error('my_friends failed (XX000)'))
    await expect(FriendsRoute()).rejects.toThrow()
  })
})

describe('/friends error page', () => {
  const reset = vi.fn()
  const error = Object.assign(new Error('relation friendships secret-db-text'), { digest: 'digest-123' })
  const tree = () => FriendsError({ error, reset }) as ReactNode
  const html = () => renderToStaticMarkup(tree() as ReactElement)

  it("has the h1 \"Couldn't load your friends\", the line and a Try again button", () => {
    const out = html()
    expect(out).toMatch(/<h1\b[^>]*>Couldn(?:'|&#x27;)t load your friends<\/h1>/)
    expect(plain(out)).toContain('Something went wrong loading Friends. Try again.')
    expect(out).toMatch(/<button\b[^>]*type="button"[^>]*>Try again<\/button>/)
  })

  it('uses exactly the FRIENDS_PAGE_COPY strings (the file cannot import them)', async () => {
    const { FRIENDS_PAGE_COPY: C } = await import('@/domains/identity/domain/friends-page-model')
    const out = html()
    expect(plain(out)).toContain(C.errorHeading)
    expect(plain(out)).toContain(C.errorLine)
    expect(plain(out)).toContain(C.retry)
    expect(plain(out)).toBe(`${C.errorHeading} ${C.errorLine} ${C.retry}`)
  })

  it('has no inline style', () => {
    expect(html()).not.toContain('style=')
  })

  it('wires Try again to reset', () => {
    const button = (function find(n: ReactNode): ReactElement<Props> | null {
      if (Array.isArray(n)) return n.map(find).find(Boolean) ?? null
      if (!isValidElement<Props>(n)) return null
      return n.type === 'button' ? n : find(n.props.children as ReactNode)
    })(tree())
    expect(button?.props.onClick).toBe(reset)
  })

  it('never shows the error message or digest', () => {
    expect(html()).not.toContain('secret-db-text')
    expect(html()).not.toContain('digest-123')
    expect(html()).not.toContain('friendships')
  })
})

describe('/me Friends row', () => {
  const tree = async () => (await MePage()) as ReactElement<{ children: ReactNode }>
  const badgeMarkup = (el: ReactElement<Props> | undefined) => {
    const b = el?.props.badge
    return isValidElement(b) ? renderToStaticMarkup(b) : ''
  }

  it('renders FriendsLink right after the h1 and before the settings grid', async () => {
    const t = await tree()
    expect(named(t, 'FriendsLink')).toHaveLength(1)
    expect(labels(t).slice(0, 3)).toEqual(['h1', 'FriendsLink', 'div'])
  })

  it('puts the incoming request count in the row as a CountBadge', async () => {
    const [link] = named(await tree(), 'FriendsLink')
    const badge = link?.props.badge
    expect(isValidElement<Props>(badge) && typeof badge.type === 'function' && badge.type.name).toBe('CountBadge')
    expect(plain(badgeMarkup(link))).toContain('3')
    expect(plain(badgeMarkup(link))).toContain(', 3 requests')
  })

  it('shows no badge when there are no requests', async () => {
    mocks.count.mockResolvedValue(0)
    expect(badgeMarkup(named(await tree(), 'FriendsLink')[0])).toBe('')
  })

  it('still renders Me, without a badge, when the count read fails (fail-soft)', async () => {
    mocks.count.mockRejectedValue(new Error('incoming_friend_request_count failed (XX000)'))
    const t = await tree()
    expect(named(t, 'FriendsLink')).toHaveLength(1)
    expect(badgeMarkup(named(t, 'FriendsLink')[0])).toBe('')
    expect(named(t, 'GearPicker')).toHaveLength(1)
  })
})
