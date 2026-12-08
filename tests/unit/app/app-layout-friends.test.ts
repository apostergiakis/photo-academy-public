import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Red first (F2, DL-0054): the (app) layout reads incomingFriendRequestCount() once per navigation and hands it to
// Sidebar and TopBar as `friendRequests`. A failed read is fail-soft (like openBoards()): friendRequests is null, the
// layout still renders, nothing throws and no error page. TabBar gets no count (no fifth tab, G8). The count is imported
// from the identity public API '@/domains/identity' (F1 exports it).
const USER = '00000000-0000-4000-8000-0000000000aa'
const mocks = vi.hoisted(() => ({ count: vi.fn() }))

vi.mock('next/navigation', () => ({ redirect: vi.fn(), unstable_rethrow: vi.fn() }))
vi.mock('@/domains/challenges', async (orig) => ({
  ...(await orig<typeof import('@/domains/challenges')>()),
  recentSpins: async () => [],
  openBoards: async () => [],
}))
vi.mock('@/domains/identity', async (orig) => ({
  ...(await orig<typeof import('@/domains/identity')>()),
  currentUsername: async () => 'sam',
  currentUserId: async () => USER,
  currentShareByDefault: async () => ({ status: 'loaded', on: false }),
  incomingFriendRequestCount: mocks.count,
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
const render = async () => (await Layout({ children: null })) as ReactNode
const shell = async () => {
  const tree = await render()
  const [sidebar] = named(tree, 'Sidebar')
  const [topBar] = named(tree, 'TopBar')
  const [tabBar] = named(tree, 'TabBar')
  return { sidebar: sidebar!.props, topBar: topBar!.props, tabBar: tabBar!.props }
}

beforeEach(() => {
  mocks.count.mockReset().mockResolvedValue(2)
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('(app) layout friend request badge', () => {
  it('passes the incoming request count to Sidebar and TopBar', async () => {
    const { sidebar, topBar } = await shell()
    expect(sidebar.friendRequests).toBe(2)
    expect(topBar.friendRequests).toBe(2)
  })

  it('passes a zero count through as 0 (the badge hides itself; the layout does not turn it into null)', async () => {
    mocks.count.mockResolvedValue(0)
    const { sidebar, topBar } = await shell()
    expect(sidebar.friendRequests).toBe(0)
    expect(topBar.friendRequests).toBe(0)
  })

  it('reads the count once per navigation, not once per bar', async () => {
    await shell()
    expect(mocks.count).toHaveBeenCalledTimes(1)
  })

  it('a failed count read renders the nav without a badge: friendRequests null, no throw', async () => {
    mocks.count.mockRejectedValue(new Error('incoming_friend_request_count failed (XX000)'))
    const { sidebar, topBar } = await shell()
    expect(sidebar.friendRequests).toBeNull()
    expect(topBar.friendRequests).toBeNull()
  })

  it('a failed count read leaves the rest of the shell intact', async () => {
    mocks.count.mockRejectedValue(new Error('boom'))
    const { sidebar, topBar, tabBar } = await shell()
    expect(sidebar).toMatchObject({ username: 'sam', userId: USER })
    expect(topBar).toMatchObject({ username: 'sam' })
    expect(tabBar).toMatchObject({ userId: USER })
  })

  it('does not hand the count to the tab bar (no fifth tab)', async () => {
    const { tabBar } = await shell()
    expect(tabBar).not.toHaveProperty('friendRequests')
  })

  it('does not log a username or a user id when the count fails', async () => {
    mocks.count.mockRejectedValue(new Error('boom'))
    await shell()
    const logged = JSON.stringify(vi.mocked(console.error).mock.calls)
    expect(logged).not.toContain(USER)
  })
})
