import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Red first (N4): the Board page does not compose a mute switch yet.
//
// PINNED CONTRACT (design spec N4 sections 2.4, 3.5, 7). The page reads the caller's mute with identity's boardMuted(id) (a failed
// read becomes null, so the switch shows its load-error state) and passes BoardHeader a `mute` slot:
//   <BoardHeader mute={<BoardMuteSwitch boardId={id} muted={boolean | null} action={setBoardMuted} />} ... />
// BoardMuteSwitch, boardMuted and setBoardMuted come from '@/domains/identity' (the page imports only the index). The slot is
// absent (null or undefined) when the Board is closed: no new shots can arrive. challenges ui/ never imports identity ui/ (ADR 0014).
const ID = '33333333-3333-4333-8333-333333333333'
const USER = '00000000-0000-4000-8000-000000000001'
const s = vi.hoisted(() => ({
  closed: false,
  muted: vi.fn(),
}))
const fns = vi.hoisted(() => ({ boardDetail: vi.fn(), boardTargets: vi.fn() }))
vi.mock('next/navigation', () => ({
  notFound: () => {
    throw Object.assign(new Error('NEXT_HTTP_ERROR_FALLBACK;404'), { digest: 'NEXT_HTTP_ERROR_FALLBACK;404' })
  },
  unstable_rethrow: vi.fn(),
}))
vi.mock('@/domains/challenges', () => {
  function BoardHeader() { return null }
  return {
    BoardHeader,
    BoardWall: () => null,
    boardTimerEnd: async () => null,
    boardRoster: async () => [],
    closeBoardAction: vi.fn(),
    leaveBoardAction: vi.fn(),
    parseBoardView: () => 'members',
    InviteSheet: () => null,
    MemberTargets: () => null,
    boardDetail: fns.boardDetail,
    boardTargets: fns.boardTargets,
    boardPool: async () => [],
    boardInviteCode: async () => null,
    drawTargetAction: vi.fn(),
    setTargetAction: vi.fn(),
    startSwapAction: vi.fn(),
    regenerateBoardCodeAction: vi.fn(),
    cancelBoardInviteAction: vi.fn(),
    inviteToBoardAction: vi.fn(),
    boardInvitableFriends: async () => [],
  }
})
vi.mock('@/domains/shots', () => ({ boardShotOwners: async () => [], boardWall: async () => [] }))
vi.mock('@/domains/identity', () => {
  function BoardMuteSwitch() { return null }
  return { currentUserId: async () => USER, BoardMuteSwitch, boardMuted: (...a: unknown[]) => s.muted(...a), setBoardMuted: vi.fn() }
})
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
const header = async () => {
  const tree = (await Page({ params: Promise.resolve({ id: ID }), searchParams: Promise.resolve({}) })) as ReactNode
  return named(tree, 'BoardHeader')[0]?.props
}
const slot = (props: Props | undefined) => props?.mute as ReactElement<Props> | null | undefined

beforeEach(() => {
  vi.clearAllMocks()
  s.muted.mockResolvedValue(false)
  fns.boardDetail.mockImplementation(async () => ({ id: ID, ownerId: USER, name: 'Sunday walk', closed: s.closed }))
  fns.boardTargets.mockResolvedValue({ kind: 'separate', mode: 'spin', members: [], swapStarted: false, swapMemberId: null, deckRefs: ['colours'] })
  s.closed = false
})

describe('Board page: mute slot', () => {
  it('an open Board passes BoardHeader a mute slot holding the BoardMuteSwitch for this Board', async () => {
    const mute = slot(await header())
    expect(isValidElement(mute)).toBe(true)
    expect((mute?.type as { name?: string }).name).toBe('BoardMuteSwitch')
    expect(mute?.props.boardId).toBe(ID)
    expect(typeof mute?.props.action).toBe('function')
  })

  it.each([true, false])('passes the caller\'s mute state (%s) as muted', async (muted) => {
    s.muted.mockResolvedValue(muted)
    expect(slot(await header())?.props.muted).toBe(muted)
    expect(s.muted).toHaveBeenCalledWith(ID)
  })

  it('a failed mute read gives muted null (the switch shows its load-error state) and the page still renders', async () => {
    s.muted.mockRejectedValue(new Error('boom'))
    expect(slot(await header())?.props.muted).toBeNull()
  })

  it('a closed Board has no mute slot and does not read the mute', async () => {
    s.closed = true
    const mute = slot(await header())
    expect(mute === null || mute === undefined).toBe(true)
    expect(s.muted).not.toHaveBeenCalled()
  })
})
