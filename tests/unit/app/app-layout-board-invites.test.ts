import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Red first (F4, G9, DL-0054): the (app) layout reads pendingBoardInviteCount() once per navigation and hands it to Sidebar and
// TabBar as `boardInvites`. A failed read is fail-soft (like openBoards() and F2's friend count): boardInvites is null, the
// layout still renders, nothing throws and no error page. TopBar gets no Boards count (Boards is not in the top bar).
// pendingBoardInviteCount is imported from the challenges public API '@/domains/challenges' (F3 exports it); the mock below
// adds it, so this test does not need F3 merged to fail for the right reason: the layout never passes `boardInvites`.
const USER = '00000000-0000-4000-8000-0000000000aa'
const mocks = vi.hoisted(() => ({ count: vi.fn() }))

vi.mock('next/navigation', () => ({ redirect: vi.fn(), unstable_rethrow: vi.fn() }))
vi.mock('@/domains/challenges', async (orig) => ({
  ...(await orig<typeof import('@/domains/challenges')>()),
  recentSpins: async () => [],
  openBoards: async () => [],
  pendingBoardInviteCount: mocks.count,
}))
vi.mock('@/domains/identity', async (orig) => ({
  ...(await orig<typeof import('@/domains/identity')>()),
  currentUsername: async () => 'sam',
  currentUserId: async () => USER,
  currentShareByDefault: async () => ({ status: 'loaded', on: false }),
  incomingFriendRequestCount: async () => 4,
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
  mocks.count.mockReset().mockResolvedValue(2)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('(app) layout Boards invite badge', () => {
  it('passes the pending Board invite count to Sidebar and TabBar', async () => {
    const { sidebar, tabBar } = await shell()
    expect(sidebar.boardInvites).toBe(2)
    expect(tabBar.boardInvites).toBe(2)
  })

  it('passes a zero count through as 0 (the badge hides itself; the layout does not turn it into null)', async () => {
    mocks.count.mockResolvedValue(0)
    const { sidebar, tabBar } = await shell()
    expect(sidebar.boardInvites).toBe(0)
    expect(tabBar.boardInvites).toBe(0)
  })

  it('reads the count once per navigation, not once per bar', async () => {
    await shell()
    expect(mocks.count).toHaveBeenCalledTimes(1)
  })

  it('a failed count read renders the nav without a badge: boardInvites null, no throw', async () => {
    mocks.count.mockRejectedValue(new Error('pendingBoardInviteCount failed (XX000)'))
    const { sidebar, tabBar } = await shell()
    expect(sidebar.boardInvites).toBeNull()
    expect(tabBar.boardInvites).toBeNull()
  })

  it('a failed count read leaves the rest of the shell intact, including the friend request count', async () => {
    mocks.count.mockRejectedValue(new Error('boom'))
    const { sidebar, topBar, tabBar } = await shell()
    expect(sidebar).toMatchObject({ username: 'sam', userId: USER, friendRequests: 4 })
    expect(topBar).toMatchObject({ username: 'sam', friendRequests: 4 })
    expect(tabBar).toMatchObject({ userId: USER })
  })

  it('does not hand the Boards count to the top bar (Boards is not in it)', async () => {
    const { topBar } = await shell()
    expect(topBar).not.toHaveProperty('boardInvites')
  })

  it('keeps the friend request count where it was: the Boards count does not replace it', async () => {
    const { sidebar } = await shell()
    expect(sidebar.friendRequests).toBe(4)
    expect(sidebar.boardInvites).toBe(2)
  })

  it('does not log a user id, username or board name when the count fails', async () => {
    mocks.count.mockRejectedValue(new Error('boom'))
    await shell()
    expect(mocks.count).toHaveBeenCalledTimes(1) // the failure under test really happened
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(USER)
  })
})
