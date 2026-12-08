import { beforeEach, describe, expect, it, vi } from 'vitest'

// B5 rework R2: the Board page needs a signed-in user. With none it calls notFound() and queries nothing; it must not
// carry an empty string as the viewer id into boardTargets (the page calls its helpers directly, so they are mocked here).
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
  // B6: the rebuilt page also reads the timer, the roster (same-target Boards) and the Shots.
  boardTimerEnd: vi.fn(),
  boardRoster: vi.fn(),
  boardShotOwners: vi.fn(),
  boardWall: vi.fn(),
}))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw Object.assign(new Error('NEXT_HTTP_ERROR_FALLBACK;404'), { digest: 'NEXT_HTTP_ERROR_FALLBACK;404' })
  },
}))
vi.mock('@/domains/challenges', () => ({
  BoardHeader: () => null,
  BoardWall: () => null,
  boardTimerEnd: fns.boardTimerEnd,
  boardRoster: fns.boardRoster,
  closeBoardAction: vi.fn(),
  leaveBoardAction: vi.fn(),
  parseBoardView: () => 'members',
  InviteSheet: () => null,
  MemberTargets: () => null,
  boardDetail: fns.boardDetail,
  boardTargets: fns.boardTargets,
  boardPool: fns.boardPool,
  boardInviteCode: fns.boardInviteCode,
  drawTargetAction: vi.fn(),
  setTargetAction: vi.fn(),
  startSwapAction: vi.fn(),
  regenerateBoardCodeAction: vi.fn(),
}))
vi.mock('@/domains/shots', () => ({ boardShotOwners: fns.boardShotOwners, boardWall: fns.boardWall }))
vi.mock('@/domains/identity', () => ({ currentUserId: async () => s.userId, boardMuted: async () => false, BoardMuteSwitch: () => null, setBoardMuted: vi.fn() })) // N4: the page composes the mute switch
vi.mock('@/domains/learning', () => ({ Breadcrumbs: () => null }))

const { default: Page } = await import('@/app/(app)/boards/[id]/page')

const ID = '33333333-3333-4333-8333-333333333333'
const USER = '00000000-0000-4000-8000-000000000001'
const run = () => Page({ params: Promise.resolve({ id: ID }), searchParams: Promise.resolve({}) })
const queried = () => [fns.boardTargets, fns.boardPool, fns.boardInviteCode].some((f) => f.mock.calls.length > 0)

beforeEach(() => {
  vi.clearAllMocks()
  s.userId = USER
  s.board = { id: ID, ownerId: USER, name: 'Sunday walk', closed: false }
  s.targets = { kind: 'separate', mode: 'spin', members: [], swapStarted: false, swapMemberId: null, deckRefs: ['colours'] }
  fns.boardDetail.mockImplementation(async () => s.board)
  fns.boardTargets.mockImplementation(async () => s.targets)
  fns.boardPool.mockResolvedValue([])
  fns.boardInviteCode.mockResolvedValue(null)
  fns.boardTimerEnd.mockResolvedValue(null)
  fns.boardRoster.mockResolvedValue([])
  fns.boardShotOwners.mockResolvedValue([])
  fns.boardWall.mockResolvedValue([])
})

describe('Board page: no signed-in user', () => {
  it('calls notFound() and never queries targets, the pool or the code with an empty viewer id', async () => {
    s.userId = null
    await expect(run()).rejects.toMatchObject({ digest: 'NEXT_HTTP_ERROR_FALLBACK;404' })
    expect(fns.boardTargets).not.toHaveBeenCalledWith(ID, '')
    expect(queried()).toBe(false)
  })

  it('a signed-in member gets the page, and boardTargets receives the real viewer id (the positive twin)', async () => {
    await expect(run()).resolves.toBeDefined()
    expect(fns.boardTargets).toHaveBeenCalledWith(ID, USER)
  })

  it('an absent Board is notFound() with a user too, so notFound does not depend on the user alone', async () => {
    s.board = null
    await expect(run()).rejects.toMatchObject({ digest: 'NEXT_HTTP_ERROR_FALLBACK;404' })
    expect(queried()).toBe(false)
  })
})
