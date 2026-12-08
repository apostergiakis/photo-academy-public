import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// Red first (F4, spec §7): the /boards page reads my_board_invites() through myBoardInvites() (F3, challenges public API)
// and hands the rows to BoardList as `invites`, with the two actions as `acceptInvite` and `declineInvite`.
// A failed invites read is fail-soft: invites [], the board list renders as normal, no error page (spec §3.2). A failed
// myBoards() read still throws (boards/error.tsx), as before. The challenges API is mocked wholesale, so F3 need not be merged.
const USER = '00000000-0000-4000-8000-000000000001'
const INVITES = [{ boardId: '33333333-3333-4333-8333-333333333333', boardName: 'Saturday walk', inviterUsername: 'anna', inviterDisplayName: 'Anna', createdAt: '2026-10-17T10:00:00.000Z' }]
const fns = vi.hoisted(() => ({
  myBoards: vi.fn(),
  boardRowExtras: vi.fn(),
  myBoardInvites: vi.fn(),
  acceptBoardInviteAction: vi.fn(),
  declineBoardInviteAction: vi.fn(),
  userId: vi.fn(),
}))
vi.mock('@/domains/challenges', () => ({
  BOARD_COPY: { list: { title: 'Boards · Photo Academy' } },
  BoardList: function BoardList() {
    return null
  },
  myBoards: fns.myBoards,
  boardRowExtras: fns.boardRowExtras,
  myBoardInvites: fns.myBoardInvites,
  acceptBoardInviteAction: fns.acceptBoardInviteAction,
  declineBoardInviteAction: fns.declineBoardInviteAction,
}))
vi.mock('@/domains/identity', () => ({ currentUserId: fns.userId }))

const { default: Page } = await import('@/app/(app)/boards/page')

type Props = Record<string, unknown>
const listProps = async (): Promise<Props> => {
  const el = (await Page()) as ReactNode
  if (!isValidElement<Props>(el)) throw new Error('page did not return an element')
  return (el as ReactElement<Props>).props
}
const BOARDS = [{ id: 'b1', name: 'Sunday walk', members: 3, endsAt: null, closed: false }]

beforeEach(() => {
  vi.clearAllMocks()
  vi.spyOn(console, 'error').mockImplementation(() => {})
  fns.userId.mockResolvedValue(USER)
  fns.myBoards.mockResolvedValue(BOARDS)
  fns.boardRowExtras.mockResolvedValue(new Map())
  fns.myBoardInvites.mockResolvedValue(INVITES)
})

describe('/boards page: Board invites', () => {
  it('passes the invites to BoardList, beside the boards and the extras', async () => {
    const props = await listProps()
    expect(props.invites).toEqual(INVITES)
    expect(props.boards).toEqual(BOARDS)
    expect(props.extras).toBeInstanceOf(Map)
  })

  it('hands BoardList the accept and decline actions, not copies of their results', async () => {
    const props = await listProps()
    expect(props.acceptInvite).toBe(fns.acceptBoardInviteAction)
    expect(props.declineInvite).toBe(fns.declineBoardInviteAction)
  })

  it('reads the invites once per render', async () => {
    await listProps()
    expect(fns.myBoardInvites).toHaveBeenCalledTimes(1)
  })

  it('no invites: invites is an empty array', async () => {
    fns.myBoardInvites.mockResolvedValue([])
    expect((await listProps()).invites).toEqual([])
  })

  it('a failed invites read gives invites [] and still renders the boards (fail-soft)', async () => {
    fns.myBoardInvites.mockRejectedValue(new Error('my_board_invites failed (XX000)'))
    const props = await listProps()
    expect(props.invites).toEqual([])
    expect(props.boards).toEqual(BOARDS)
  })

  it('a failed invites read does not log a board name, a username or a user id', async () => {
    fns.myBoardInvites.mockRejectedValue(new Error('boom'))
    await listProps()
    expect(fns.myBoardInvites).toHaveBeenCalledTimes(1) // the failure under test really happened
    const logged = JSON.stringify(vi.mocked(console.error).mock.calls)
    expect(logged).not.toMatch(/Saturday walk|anna/i)
    expect(logged).not.toContain(USER)
  })

  it('a failed boards read still throws (boards/error.tsx), even when the invites read works', async () => {
    fns.myBoards.mockRejectedValue(new Error('myBoards failed'))
    await expect(Page()).rejects.toThrow('myBoards failed')
  })

  it('a failed progress read keeps the page up without extras, as before', async () => {
    fns.boardRowExtras.mockRejectedValue(new Error('progress failed'))
    const props = await listProps()
    expect(props.extras).toBeNull()
    expect(props.invites).toEqual(INVITES)
  })
})
