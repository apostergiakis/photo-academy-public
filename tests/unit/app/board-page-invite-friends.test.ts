import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Red first (F4, spec §7, §3.1): when the invite sheet opens (`?invite`), the Board page also reads
// boardInvitableFriends(boardId) (F3, challenges public API) and hands InviteSheet `friends`, `invite` and `cancelInvite`.
// The read is fail-soft: a throw gives `friends: null` (the sheet's "Couldn't load your friends" line) and the sheet still
// opens, because the invite link must keep working (G3). The friends are read ONLY where the sheet shows: the creator of an
// open Board whose swap has not started (B6 `boardActions().invite`, unchanged). For a member, a closed Board or a started
// swap there is no sheet and no read, whatever `?invite` says. The challenges API is mocked wholesale, so F3 need not be merged.
const ID = '33333333-3333-4333-8333-333333333333'
const OWNER = '00000000-0000-4000-8000-000000000001'
const MEMBER = '00000000-0000-4000-8000-000000000002'
const CODE = 'abcdef0123456789abcd'
const FRIENDS = [
  { username: 'amy', displayName: 'Amy', state: 'invitable' },
  { username: 'ben', displayName: null, state: 'invited' },
]
const s = vi.hoisted(() => ({
  userId: null as string | null,
  board: null as { id: string; ownerId: string; name: string; closed: boolean } | null,
  targets: null as unknown,
}))
const fns = vi.hoisted(() => ({
  boardDetail: vi.fn(),
  boardTargets: vi.fn(),
  boardPool: vi.fn(),
  boardInviteCode: vi.fn(),
  boardTimerEnd: vi.fn(),
  boardRoster: vi.fn(),
  boardShotOwners: vi.fn(),
  boardWall: vi.fn(),
  boardInvitableFriends: vi.fn(),
  inviteToBoardAction: vi.fn(),
  cancelBoardInviteAction: vi.fn(),
  regenerateBoardCodeAction: vi.fn(),
}))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw Object.assign(new Error('NEXT_HTTP_ERROR_FALLBACK;404'), { digest: 'NEXT_HTTP_ERROR_FALLBACK;404' })
  },
  // Next's own control-flow errors carry a digest and must pass through a catch.
  unstable_rethrow: (e: unknown) => {
    if (typeof e === 'object' && e !== null && 'digest' in e) throw e
  },
}))
vi.mock('@/domains/challenges', () => ({
  BoardHeader: () => null,
  BoardWall: () => null,
  MemberTargets: () => null,
  InviteSheet: function InviteSheet() {
    return null
  },
  parseBoardView: () => 'members',
  boardDetail: fns.boardDetail,
  boardTargets: fns.boardTargets,
  boardPool: fns.boardPool,
  boardInviteCode: fns.boardInviteCode,
  boardTimerEnd: fns.boardTimerEnd,
  boardRoster: fns.boardRoster,
  boardInvitableFriends: fns.boardInvitableFriends,
  closeBoardAction: vi.fn(),
  leaveBoardAction: vi.fn(),
  drawTargetAction: vi.fn(),
  setTargetAction: vi.fn(),
  startSwapAction: vi.fn(),
  regenerateBoardCodeAction: fns.regenerateBoardCodeAction,
  inviteToBoardAction: fns.inviteToBoardAction,
  cancelBoardInviteAction: fns.cancelBoardInviteAction,
}))
vi.mock('@/domains/shots', () => ({ boardShotOwners: fns.boardShotOwners, boardWall: fns.boardWall }))
vi.mock('@/domains/identity', () => ({ currentUserId: async () => s.userId, boardMuted: async () => false, BoardMuteSwitch: () => null, setBoardMuted: vi.fn() })) // N4: the page composes the mute switch
vi.mock('@/domains/learning', () => ({ Breadcrumbs: () => null }))

const { default: Page } = await import('@/app/(app)/boards/[id]/page')

type Props = Record<string, unknown>
function named(node: ReactNode, name: string, out: ReactElement<Props>[] = []): ReactElement<Props>[] {
  if (Array.isArray(node)) node.forEach((n) => named(n, name, out))
  else if (isValidElement<Props>(node)) {
    if (typeof node.type === 'function' && node.type.name === name) out.push(node)
    named(node.props.children as ReactNode, name, out)
  }
  return out
}
const sheet = async (query: Record<string, string | string[] | undefined> = { invite: '' }) => {
  const tree = (await Page({ params: Promise.resolve({ id: ID }), searchParams: Promise.resolve(query) })) as ReactNode
  return named(tree, 'InviteSheet')[0]?.props ?? null
}
const openTargets = (over: Record<string, unknown> = {}) => ({ kind: 'separate', mode: 'spin', members: [], swapStarted: false, swapMemberId: null, deckRefs: ['colours'], ...over })

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  s.userId = OWNER
  s.board = { id: ID, ownerId: OWNER, name: 'Saturday walk', closed: false }
  s.targets = openTargets()
  fns.boardDetail.mockImplementation(async () => s.board)
  fns.boardTargets.mockImplementation(async () => s.targets)
  fns.boardPool.mockResolvedValue([])
  fns.boardInviteCode.mockResolvedValue(CODE)
  fns.boardTimerEnd.mockResolvedValue(null)
  fns.boardRoster.mockResolvedValue([])
  fns.boardShotOwners.mockResolvedValue([])
  fns.boardWall.mockResolvedValue([])
  fns.boardInvitableFriends.mockResolvedValue(FRIENDS)
})

describe('Board page: the invite sheet reads the friends', () => {
  it('the creator of an open Board opening the sheet reads boardInvitableFriends once, for this Board', async () => {
    await sheet()
    expect(fns.boardInvitableFriends).toHaveBeenCalledTimes(1)
    expect(fns.boardInvitableFriends).toHaveBeenCalledWith(ID)
  })

  it('hands InviteSheet the rows, the two actions, and keeps the B4/B6 props', async () => {
    const p = await sheet()
    expect(p).toMatchObject({ boardId: ID, code: CODE, confirmFirst: false })
    expect(p?.friends).toEqual(FRIENDS)
    expect(p?.invite).toBe(fns.inviteToBoardAction)
    expect(p?.cancelInvite).toBe(fns.cancelBoardInviteAction)
    expect(p?.regenerate).toBe(fns.regenerateBoardCodeAction)
  })

  it('?invite=regenerate still opens with the confirm, and the friends are read too', async () => {
    const p = await sheet({ invite: 'regenerate' })
    expect(p?.confirmFirst).toBe(true)
    expect(p?.friends).toEqual(FRIENDS)
  })

  it('an empty friends list is passed as [] (the empty state), not as null (the failed state)', async () => {
    fns.boardInvitableFriends.mockResolvedValue([])
    expect((await sheet())?.friends).toEqual([])
  })

  it('a failed friends read gives friends null, and the sheet still opens with the link', async () => {
    fns.boardInvitableFriends.mockRejectedValue(new Error('board_invitable_friends failed (XX000)'))
    const p = await sheet()
    expect(p).not.toBeNull()
    expect(p?.friends).toBeNull()
    expect(p).toMatchObject({ boardId: ID, code: CODE })
  })

  it('a Next control-flow error (a digest) during the friends read is rethrown, not swallowed into null', async () => {
    fns.boardInvitableFriends.mockRejectedValue(Object.assign(new Error('NEXT_REDIRECT'), { digest: 'NEXT_REDIRECT;/login' }))
    await expect(sheet()).rejects.toThrow('NEXT_REDIRECT')
  })

  it('a failed friends read does not log a username, a display name or a user id', async () => {
    fns.boardInvitableFriends.mockRejectedValue(new Error('boom'))
    await sheet()
    expect(fns.boardInvitableFriends).toHaveBeenCalledTimes(1) // the failure under test really happened
    const logged = JSON.stringify(vi.mocked(console.error).mock.calls)
    expect(logged).not.toMatch(/amy|ben/i)
    expect(logged).not.toContain(OWNER)
  })
})

describe('Board page: no sheet and no friends read where B6 shows no Invite', () => {
  it('without ?invite the sheet is closed and the friends are not read', async () => {
    expect(await sheet({})).toBeNull()
    expect(fns.boardInvitableFriends).not.toHaveBeenCalled()
  })

  it('a member (not the creator) with ?invite gets no sheet, no code read and no friends read', async () => {
    s.userId = MEMBER
    expect(await sheet()).toBeNull()
    expect(fns.boardInvitableFriends).not.toHaveBeenCalled()
    expect(fns.boardInviteCode).not.toHaveBeenCalled()
  })

  it('a closed Board with ?invite gets no sheet and no friends read', async () => {
    s.board = { id: ID, ownerId: OWNER, name: 'Saturday walk', closed: true }
    expect(await sheet()).toBeNull()
    expect(fns.boardInvitableFriends).not.toHaveBeenCalled()
  })

  it('a Board whose swap has started gets no sheet and no friends read, even for the creator', async () => {
    s.targets = openTargets({ kind: 'swap', mode: 'swap', swapStarted: true })
    expect(await sheet()).toBeNull()
    expect(fns.boardInvitableFriends).not.toHaveBeenCalled()
  })

  it('the positive twin: the same Board, open and before the swap, for the creator, does show the sheet', async () => {
    expect(await sheet()).not.toBeNull()
  })
})
