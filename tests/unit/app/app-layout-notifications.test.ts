import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Red first (N4): the (app) layout does not read the unread flag yet.
//
// PINNED CONTRACT (Blueprint 261019b section 4.5, design spec N4 section 3.3): the layout calls identity's
// hasUnreadNotifications() once per navigation (from '@/domains/identity') and hands the boolean to Sidebar and TopBar as
// `unreadNotifications`. A failed read is fail-soft like the Friends badge: the layout still renders, unstable_rethrow is offered
// the error first, and both bars get null (no dot). TabBar gets no such prop (no sixth tab).
const USER = '00000000-0000-4000-8000-0000000000aa'
const mocks = vi.hoisted(() => ({ unread: vi.fn(), rethrow: vi.fn() }))

vi.mock('next/navigation', () => ({ redirect: vi.fn(), unstable_rethrow: mocks.rethrow }))
vi.mock('@/domains/challenges', async (orig) => ({
  ...(await orig<typeof import('@/domains/challenges')>()),
  recentSpins: async () => [],
  openBoards: async () => [],
  pendingBoardInviteCount: async () => 0,
}))
vi.mock('@/domains/identity', async (orig) => ({
  ...(await orig<typeof import('@/domains/identity')>()),
  currentUsername: async () => 'sam',
  currentUserId: async () => USER,
  currentShareByDefault: async () => ({ status: 'loaded', on: false }),
  incomingFriendRequestCount: async () => 0,
  hasUnreadNotifications: mocks.unread,
}))
vi.mock('@/domains/shots', async (orig) => ({ ...(await orig<typeof import('@/domains/shots')>()), shotCount: async () => 7 }))
vi.mock('@/domains/learning', async (orig) => ({
  ...(await orig<typeof import('@/domains/learning')>()),
  loadCatalog: async () => ({ profiles: [], courses: [], lessons: [], assignments: [], tips: [] }),
}))
vi.mock('@/app/(app)/_components/nav', () => ({ Sidebar: () => null, TabBar: () => null, TopBar: () => null }))

const { default: Layout } = await import('@/app/(app)/layout')

type Props = Record<string, unknown>
function named(node: ReactNode, name: string, out: ReactElement<Props>[] = []): ReactElement<Props>[] {
  if (Array.isArray(node)) node.forEach((n) => named(n, name, out))
  else if (isValidElement<Props>(node)) {
    if (typeof node.type === 'function' && node.type.name === name) out.push(node)
    named(node.props.children as ReactNode, name, out)
  }
  return out
}
const shell = async () => {
  const tree = (await Layout({ children: null })) as ReactNode
  return { sidebar: named(tree, 'Sidebar')[0]!.props, topBar: named(tree, 'TopBar')[0]!.props, tabBar: named(tree, 'TabBar')[0]!.props }
}

beforeEach(() => {
  mocks.unread.mockReset().mockResolvedValue(true)
  mocks.rethrow.mockReset()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('(app) layout unread dot', () => {
  it.each([true, false])('passes %s to Sidebar and TopBar as unreadNotifications', async (unread) => {
    mocks.unread.mockResolvedValue(unread)
    const { sidebar, topBar } = await shell()
    expect(sidebar.unreadNotifications).toBe(unread)
    expect(topBar.unreadNotifications).toBe(unread)
  })

  it('reads the flag once per navigation, not once per bar', async () => {
    await shell()
    expect(mocks.unread).toHaveBeenCalledTimes(1)
  })

  it('a failed read is fail-soft: the layout still renders and both bars get null (no dot)', async () => {
    mocks.unread.mockRejectedValue(new Error('secret-db-text'))
    const { sidebar, topBar } = await shell()
    expect(sidebar.unreadNotifications).toBeNull()
    expect(topBar.unreadNotifications).toBeNull()
  })

  it('offers a failed read to unstable_rethrow first, so Next control-flow errors escape', async () => {
    const boom = new Error('boom')
    mocks.unread.mockRejectedValue(boom)
    await shell()
    expect(mocks.rethrow).toHaveBeenCalledWith(boom)
  })

  it('does not log the error message of a failed read (it can carry row data)', async () => {
    mocks.unread.mockRejectedValue(new Error('secret-db-text'))
    await shell()
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-db-text')
  })

  it('gives TabBar no unread prop (no sixth tab)', async () => {
    const { tabBar } = await shell()
    expect('unreadNotifications' in tabBar).toBe(false)
  })
})
