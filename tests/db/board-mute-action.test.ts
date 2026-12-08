import { beforeAll, describe, expect, it, vi } from 'vitest'
import { castBoard } from './boards-fixtures'
import { admin, makeUser, type TestUser } from './helpers'
import { SLOW } from './notifications-fixtures'

// Red first (N4): src/domains/identity/server/board-mute.ts does not exist yet, so the import fails and every test is red.
// Contract (design spec N4 section 4, Blueprint 261019b section 4.5): setBoardMuted(prev, formData) with fields board_id and muted
// ("true" / "false"). It runs under the signed-in user's anon-key client, so RLS decides: insert needs
// private.is_board_member(board_id) and user_id = auth.uid(); delete is the owner's own rows. I call the REAL action with a real
// FormData against the real local stack. Only the request plumbing is mocked: createClient returns the test user's client (RLS
// applies) and next/cache is stubbed. admin() reads state back only; it never asserts access.
const session = vi.hoisted(() => ({ client: null as unknown }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => session.client }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), updateTag: vi.fn(), refresh: vi.fn() }))

import { setBoardMuted, boardMuted } from '@/domains/identity/server/board-mute'

const mutesOf = async (u: TestUser) => {
  const { data, error } = await admin().from('notification_board_mutes').select('board_id').eq('user_id', u.id)
  expect(error).toBeNull()
  return ((data ?? []) as { board_id: string }[]).map((r) => r.board_id)
}
const mute = (u: TestUser, boardId: string, muted: boolean) => {
  session.client = u.client
  const fd = new FormData()
  fd.set('board_id', boardId)
  fd.set('muted', String(muted))
  return setBoardMuted({ status: 'idle' } as never, fd)
}

describe('setBoardMuted against the real tables', () => {
  let cast: Awaited<ReturnType<typeof castBoard>>
  beforeAll(async () => {
    cast = await castBoard()
  }, SLOW)

  it('the Board creator mutes: saved, and exactly one row for them', async () => {
    expect(await mute(cast.creator, cast.boardId, true)).toEqual({ status: 'saved', muted: true })
    expect(await mutesOf(cast.creator)).toEqual([cast.boardId])
  })

  it('a member mutes and the row is theirs only', async () => {
    expect(await mute(cast.member, cast.boardId, true)).toEqual({ status: 'saved', muted: true })
    expect(await mutesOf(cast.member)).toEqual([cast.boardId])
    expect(await mutesOf(cast.creator)).toEqual([cast.boardId]) // the creator's own row is untouched
  })

  it('muting twice is saved both times and leaves one row (idempotent)', async () => {
    expect((await mute(cast.member, cast.boardId, true)).status).toBe('saved')
    expect(await mutesOf(cast.member)).toEqual([cast.boardId])
  })

  it('a member unmutes: saved, their row is gone, nobody else\'s is touched', async () => {
    expect(await mute(cast.member, cast.boardId, false)).toEqual({ status: 'saved', muted: false })
    expect(await mutesOf(cast.member)).toEqual([])
    expect(await mutesOf(cast.creator)).toEqual([cast.boardId])
  })

  it('unmuting when not muted is saved (idempotent)', async () => {
    expect(await mute(cast.member, cast.boardId, false)).toEqual({ status: 'saved', muted: false })
  })

  it('a signed-in non-member is refused by RLS: error, and no row exists afterwards (negative twin of the member case)', async () => {
    expect(await mute(cast.outsider, cast.boardId, true)).toEqual({ status: 'error' })
    expect(await mutesOf(cast.outsider)).toEqual([])
  })

  it('a member who was removed is refused too', async () => {
    expect(await mute(cast.removed, cast.boardId, true)).toEqual({ status: 'error' })
    expect(await mutesOf(cast.removed)).toEqual([])
  })

  it('a member who left is refused too', async () => {
    expect(await mute(cast.leaver, cast.boardId, true)).toEqual({ status: 'error' })
    expect(await mutesOf(cast.leaver)).toEqual([])
  })

  it('a Board id that does not exist is an error, not a probe of which ids exist (same answer as a non-member)', async () => {
    expect(await mute(cast.member, '00000000-0000-4000-8000-00000000dead', true)).toEqual({ status: 'error' })
  })

  it('the owner of a stale mute (the member left afterwards) can still unmute it', async () => {
    const u = await makeUser()
    // arrange: a mute row that outlives membership (ADR: a mute outlives leaving the Board)
    expect((await admin().from('notification_board_mutes').insert({ user_id: u.id, board_id: cast.boardId })).error).toBeNull()
    expect(await mute(u, cast.boardId, false)).toEqual({ status: 'saved', muted: false })
    expect(await mutesOf(u)).toEqual([])
  }, SLOW)

  it('cannot unmute for someone else: a forged user_id field does nothing, the caller\'s own rows are the only ones touched', async () => {
    session.client = cast.outsider.client
    const fd = new FormData()
    fd.set('board_id', cast.boardId)
    fd.set('muted', 'false')
    fd.set('user_id', cast.creator.id)
    await setBoardMuted({ status: 'idle' } as never, fd)
    expect(await mutesOf(cast.creator)).toEqual([cast.boardId])
  })
})

describe('boardMuted against the real table', () => {
  it('is true for the caller\'s own mute and false for a Board where only someone else muted (RLS hides their row)', async () => {
    const c = await castBoard()
    expect(await mute(c.member, c.boardId, true)).toEqual({ status: 'saved', muted: true })
    session.client = c.member.client
    expect(await boardMuted(c.boardId)).toBe(true)
    session.client = c.creator.client
    expect(await boardMuted(c.boardId)).toBe(false)
  }, SLOW)
})
