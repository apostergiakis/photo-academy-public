import { beforeAll, describe, expect, it } from 'vitest'
import { boardCodeArgs, removeBoardMemberArgs } from '@/domains/challenges/domain/board-rpc'
import { NO_TARGET, SWAP_STARTED, adminSwaps, draw, settingsFor, spinnerFor, startSwap, targetOf, withPool } from './board-targets-fixtures'
import { BOARD_CODE_INVALID, boardCode, closeBoardAsAdmin, createBoard, endBoard, joinBoard, RAISED, removeMember } from './boards-fixtures'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { CHECK_VIOLATION, ownShot, PERMISSION_DENIED } from './shots-fixtures'

// B5 (Rework R1). board_swaps (board_id, spinner_id, member_id): select only where spinner_id = auth.uid() (G4: who
// spun for whom is never shown, not even to the creator); no insert/update/delete policy, start_swap is the only writer.
// start_swap(p_board_id) computes the pairs in SQL (a shuffled cycle over the current members, so a derangement); the
// caller cannot pass pairs. 42501 unless the owner of an open (not closed, not ended) blind_swap board; P0001
// swap_started if swaps exist; 23514 with fewer than 2 members.

type Swap = { creator: TestUser; joiners: TestUser[]; all: TestUser[]; boardId: string; code: string }

/** A Blind Swap Board with `n` members in total (the creator plus n - 1 joiners), a pool, the swap not started. */
async function swapBoard(n: number, users?: TestUser[]): Promise<Swap> {
  const all = users ?? (await Promise.all(Array.from({ length: n }, () => makeUser())))
  const [creator, ...joiners] = all as [TestUser, ...TestUser[]]
  const boardId = await createBoard(creator, settingsFor('swap'))
  await withPool(creator, boardId)
  const code = await boardCode(creator, boardId)
  for (const u of joiners) await joinBoard(u, code)
  return { creator, joiners, all: [...all], boardId, code }
}

/** The pairs form one cycle over exactly these ids: everyone spins once, is spun once, never for themselves. */
async function expectDerangement(boardId: string, ids: string[]) {
  const rows = await adminSwaps(boardId)
  expect(rows).toHaveLength(ids.length)
  expect(rows.map((r) => r.spinner_id).sort()).toEqual([...ids].sort())
  expect(rows.map((r) => r.member_id).sort()).toEqual([...ids].sort())
  expect(rows.filter((r) => r.spinner_id === r.member_id)).toEqual([])
  return rows
}

describe.each([2, 5])('start_swap by the owner with %i members', (n) => {
  let s: Swap
  beforeAll(async () => {
    s = await swapBoard(n)
    expect((await startSwap(s.creator, s.boardId)).error).toBeNull()
  })

  it('stores a derangement over exactly the members', async () => {
    await expectDerangement(s.boardId, s.all.map((u) => u.id))
  })

  it('every member reads exactly one board_swaps row: the one where they are the spinner', async () => {
    for (const u of s.all) {
      const { data, error } = await u.client.from('board_swaps').select('spinner_id, member_id').eq('board_id', s.boardId)
      expect(error).toBeNull()
      expect(data ?? []).toHaveLength(1)
      expect(data?.[0]?.spinner_id).toBe(u.id)
    }
  })

  it('a recipient reads nothing about who spins for them', async () => {
    for (const u of s.all) {
      const { data, error } = await u.client.from('board_swaps').select('spinner_id').eq('board_id', s.boardId).eq('member_id', u.id)
      expect(error).toBeNull()
      expect(data).toEqual([])
    }
  })

  it('the creator does not read the other pairs', async () => {
    const { data } = await s.creator.client.from('board_swaps').select('spinner_id').eq('board_id', s.boardId).neq('spinner_id', s.creator.id)
    expect(data).toEqual([])
  })

  it('a non-member and a signed-out client read nothing', async () => {
    const outsider = await makeUser()
    const o = await outsider.client.from('board_swaps').select('spinner_id').eq('board_id', s.boardId)
    expect(o.error).toBeNull()
    expect(o.data).toEqual([])
    const a = await anon().from('board_swaps').select('spinner_id').eq('board_id', s.boardId)
    if (a.error) expect(a.error.code).toBe(PERMISSION_DENIED)
    else expect(a.data).toEqual([])
  })

  it('a second start is refused with swap_started and keeps the first pairs', async () => {
    const before = await adminSwaps(s.boardId)
    const { error } = await startSwap(s.creator, s.boardId)
    expect(error?.code).toBe(RAISED)
    expect(error?.message).toBe(SWAP_STARTED)
    expect(await adminSwaps(s.boardId)).toEqual(before)
  })
})

describe('start_swap: the pairing is drawn by the database', () => {
  it('the caller cannot pass pairs: the old two-argument call matches no function', async () => {
    const s = await swapBoard(2)
    const pairs = [{ spinner: s.creator.id, member: s.joiners[0]!.id }, { spinner: s.joiners[0]!.id, member: s.creator.id }]
    const { error } = await s.creator.client.rpc('start_swap', { p_board_id: s.boardId, p_pairs: pairs })
    expect(error?.code).toBe('PGRST202')
    expect(await adminSwaps(s.boardId)).toEqual([])
  })

  it('the pairing varies between Boards (shuffled, not join order)', async () => {
    // 4 members give 6 possible cycles; 6 Boards all landing on one has probability (1/6)^5.
    const users = await Promise.all(Array.from({ length: 4 }, () => makeUser()))
    const seen = new Set<string>()
    for (let i = 0; i < 6; i++) {
      const s = await swapBoard(4, users)
      expect((await startSwap(s.creator, s.boardId)).error).toBeNull()
      const rows = await expectDerangement(s.boardId, users.map((u) => u.id))
      seen.add(JSON.stringify(rows))
    }
    expect(seen.size).toBeGreaterThan(1)
  })
})

describe('board_swaps: no direct writes', () => {
  let s: Swap
  beforeAll(async () => {
    s = await swapBoard(3)
    expect((await startSwap(s.creator, s.boardId)).error).toBeNull()
  })

  it('a member cannot insert, update or delete a swap row', async () => {
    const before = await adminSwaps(s.boardId)
    const [a, b] = s.joiners as [TestUser, TestUser]
    const ins = await a.client.from('board_swaps').insert({ board_id: s.boardId, spinner_id: a.id, member_id: b.id })
    expect(ins.error?.code).toBe(PERMISSION_DENIED)
    const upd = await a.client.from('board_swaps').update({ member_id: s.creator.id }).eq('board_id', s.boardId).eq('spinner_id', a.id)
    if (upd.error) expect(upd.error.code).toBe(PERMISSION_DENIED)
    const del = await s.creator.client.from('board_swaps').delete().eq('board_id', s.boardId)
    if (del.error) expect(del.error.code).toBe(PERMISSION_DENIED)
    expect(await adminSwaps(s.boardId)).toEqual(before)
  })

  it('a signed-out client cannot insert', async () => {
    const { error } = await anon().from('board_swaps').insert({ board_id: s.boardId, spinner_id: s.creator.id, member_id: s.joiners[0]!.id })
    expect(error?.code).toBe(PERMISSION_DENIED)
  })
})

describe('start_swap: refusals leave no rows', () => {
  let s: Swap
  let outsider: TestUser
  beforeAll(async () => {
    s = await swapBoard(3)
    outsider = await makeUser()
  })
  const expectNone = async () => expect(await adminSwaps(s.boardId)).toEqual([])

  it('a member who is not the owner is refused (42501)', async () => {
    expect((await startSwap(s.joiners[0]!, s.boardId)).error?.code).toBe(PERMISSION_DENIED)
    await expectNone()
  })

  it('a non-member and a signed-out client are refused (42501)', async () => {
    expect((await startSwap(outsider, s.boardId)).error?.code).toBe(PERMISSION_DENIED)
    expect((await startSwap({ client: anon() }, s.boardId)).error?.code).toBe(PERMISSION_DENIED)
    await expectNone()
  })

  it('the positive twin: the owner starts the same board', async () => {
    expect((await startSwap(s.creator, s.boardId)).error).toBeNull()
    await expectDerangement(s.boardId, s.all.map((u) => u.id))
  })
})

describe('start_swap: board and member preconditions', () => {
  it('a Board with fewer than 2 members is refused (23514)', async () => {
    const creator = await makeUser()
    const boardId = await createBoard(creator, settingsFor('swap'))
    expect((await startSwap(creator, boardId)).error?.code).toBe(CHECK_VIOLATION)
    expect(await adminSwaps(boardId)).toEqual([])
  })

  it('a removed member is not paired; the swap covers the current members only', async () => {
    const s = await swapBoard(3)
    await removeMember(s.creator, s.boardId, s.joiners[1]!.id)
    expect((await startSwap(s.creator, s.boardId)).error).toBeNull()
    await expectDerangement(s.boardId, [s.creator.id, s.joiners[0]!.id])
  })

  it('a non-Blind-Swap board is refused for its owner (42501)', async () => {
    const creator = await makeUser()
    const other = await makeUser()
    const boardId = await createBoard(creator, settingsFor('creator'))
    await joinBoard(other, await boardCode(creator, boardId))
    expect((await startSwap(creator, boardId)).error?.code).toBe(PERMISSION_DENIED)
    expect(await adminSwaps(boardId)).toEqual([])
  })

  it('a closed board is refused for its owner (42501)', async () => {
    const s = await swapBoard(2)
    await closeBoardAsAdmin(s.boardId)
    expect((await startSwap(s.creator, s.boardId)).error?.code).toBe(PERMISSION_DENIED)
    expect(await adminSwaps(s.boardId)).toEqual([])
  })

  it('a board whose ends_at has passed is refused for its owner (42501)', async () => {
    const s = await swapBoard(2)
    await endBoard(s.boardId)
    expect((await startSwap(s.creator, s.boardId)).error?.code).toBe(PERMISSION_DENIED)
    expect(await adminSwaps(s.boardId)).toEqual([])
  })
})

describe('the swap spinner draws the target, once', () => {
  let s: Swap
  const byId = (id: string) => s.all.find((u) => u.id === id)!
  beforeAll(async () => {
    s = await swapBoard(4)
    expect((await startSwap(s.creator, s.boardId)).error).toBeNull()
  })

  it('each spinner draws their member target once', async () => {
    for (const m of s.all.slice(0, 2)) {
      const spinner = byId(await spinnerFor(s.boardId, m.id))
      expect((await draw(spinner, s.boardId, m.id, 'swap')).error).toBeNull()
      expect((await targetOf(s.boardId, m.id)).target_source).toBe('swap')
      const again = await draw(spinner, s.boardId, m.id, 'swap')
      expect(again.error?.code).toBe(RAISED)
      expect(again.error?.message).toBe('target_locked')
    }
  })

  it('a non-spinner cannot draw that member target, nor the recipient', async () => {
    const m = s.all[3]!
    const spinner = await spinnerFor(s.boardId, m.id)
    for (const u of s.all.filter((x) => x.id !== spinner)) {
      expect((await draw(u, s.boardId, m.id, 'swap')).error?.code).toBe(PERMISSION_DENIED)
    }
    expect(await targetOf(s.boardId, m.id)).toEqual(NO_TARGET)
  })

  it('the positive twin: the real spinner of that member can draw it', async () => {
    const m = s.all[3]!
    expect((await draw(byId(await spinnerFor(s.boardId, m.id)), s.boardId, m.id, 'swap')).error).toBeNull()
  })
})

describe('joining closes when the swap starts', () => {
  let s: Swap
  let late: TestUser
  beforeAll(async () => {
    s = await swapBoard(3)
    late = await makeUser()
  })

  it('before the start a new user previews and joins with the code (positive twin)', async () => {
    const pre = await late.client.rpc('join_board_preview', boardCodeArgs(s.code))
    expect(pre.error).toBeNull()
    expect(pre.data).toHaveLength(1)
    const early = await makeUser()
    expect((await early.client.rpc('join_board', boardCodeArgs(s.code))).error).toBeNull()
    s.all.push(early)
  })

  it('after the start join_board fails like a wrong code (board_code_invalid)', async () => {
    expect((await startSwap(s.creator, s.boardId)).error).toBeNull()
    const { error } = await late.client.rpc('join_board', boardCodeArgs(s.code))
    expect(error?.code).toBe(RAISED)
    expect(error?.message).toBe(BOARD_CODE_INVALID)
    const { data } = await admin().from('board_members').select('user_id').eq('board_id', s.boardId).eq('user_id', late.id)
    expect(data).toEqual([])
  })

  it('after the start a current member re-joining also gets board_code_invalid and stays a member', async () => {
    const member = s.joiners[0]!
    const { error } = await member.client.rpc('join_board', boardCodeArgs(s.code))
    expect(error?.code).toBe(RAISED)
    expect(error?.message).toBe(BOARD_CODE_INVALID)
    const { data } = await admin().from('board_members').select('user_id').eq('board_id', s.boardId).eq('user_id', member.id)
    expect(data).toHaveLength(1)
  })

  it('after the start join_board_preview returns no board, exactly like a wrong code', async () => {
    const wrong = await late.client.rpc('join_board_preview', boardCodeArgs('0'.repeat(20)))
    const started = await late.client.rpc('join_board_preview', boardCodeArgs(s.code))
    expect(started.error).toBeNull()
    expect(started.data).toEqual([])
    expect(started.data).toEqual(wrong.data)
  })
})

describe('boards.swap_started_at: members see that the swap started', () => {
  let s: Swap
  let outsider: TestUser
  const read = (u: { client: TestUser['client'] }) => u.client.from('boards').select('swap_started_at').eq('id', s.boardId)
  beforeAll(async () => {
    s = await swapBoard(3)
    outsider = await makeUser()
  })

  it('before the start every member reads null', async () => {
    for (const u of s.all) expect((await read(u)).data).toEqual([{ swap_started_at: null }])
  })

  it('after the start every member reads the start time', async () => {
    expect((await startSwap(s.creator, s.boardId)).error).toBeNull()
    for (const u of s.all) {
      const { data, error } = await read(u)
      expect(error).toBeNull()
      expect(data).toHaveLength(1)
      expect(Number.isNaN(Date.parse((data![0] as { swap_started_at: string }).swap_started_at))).toBe(false)
    }
  })

  it('a non-member and a signed-out client read nothing', async () => {
    const o = await read(outsider)
    expect(o.error).toBeNull()
    expect(o.data).toEqual([])
    const a = await read({ client: anon() })
    if (a.error) expect(a.error.code).toBe(PERMISSION_DENIED)
    else expect(a.data).toEqual([])
  })

  it('nobody writes it directly, not even the owner (column not granted)', async () => {
    const before = (await admin().from('boards').select('swap_started_at').eq('id', s.boardId).single()).data
    const { error } = await s.creator.client.from('boards').update({ swap_started_at: null }).eq('id', s.boardId)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect((await admin().from('boards').select('swap_started_at').eq('id', s.boardId).single()).data).toEqual(before)
  })
})

// R2: once the swap has started, the pairs are fixed: remove_board_member (the owner removing a member, or a member leaving)
// fails with P0001 swap_started on an open Board and changes nothing. A closed Board allows it again.
describe('remove_board_member after the swap starts', () => {
  const remove = (by: TestUser, boardId: string, userId: string) => by.client.rpc('remove_board_member', removeBoardMemberArgs(boardId, userId))
  const memberRows = async (boardId: string) =>
    ((await admin().from('board_members').select('user_id').eq('board_id', boardId)).data ?? []).map((r) => (r as { user_id: string }).user_id).sort()
  const codeOf = async (boardId: string) =>
    ((await admin().from('board_codes').select('code').eq('board_id', boardId).single()).data as { code: string }).code
  const linkCount = async (shotId: string) => ((await admin().from('shot_links').select('shot_id').eq('shot_id', shotId)).data ?? []).length

  /** A 3-member Blind Swap Board in which the joiner has a Shot linked to it. */
  async function arranged(started: boolean) {
    const s = await swapBoard(3)
    const target = s.joiners[0]!
    const shot = await ownShot(target)
    expect((await target.client.from('shot_links').insert({ shot_id: shot, board_id: s.boardId })).error).toBeNull()
    if (started) expect((await startSwap(s.creator, s.boardId)).error).toBeNull()
    return { s, target, shot, code: await codeOf(s.boardId), members: await memberRows(s.boardId) }
  }

  it.each([
    ['the owner removing a member', (s: Swap, t: TestUser) => remove(s.creator, s.boardId, t.id)],
    ['a member leaving', (s: Swap, t: TestUser) => remove(t, s.boardId, t.id)],
  ] as const)('%s is refused with swap_started and changes nothing', async (_label, act) => {
    const a = await arranged(true)
    const { error } = await act(a.s, a.target)
    expect(error?.code).toBe(RAISED)
    expect(error?.message).toBe(SWAP_STARTED)
    expect(await memberRows(a.s.boardId)).toEqual(a.members)
    expect(await codeOf(a.s.boardId)).toBe(a.code) // the code was not rotated
    expect(await linkCount(a.shot)).toBe(1)
    expect(await adminSwaps(a.s.boardId)).toHaveLength(3)
  })

  it.each([
    ['the owner removing a member', (s: Swap, t: TestUser) => remove(s.creator, s.boardId, t.id), true],
    ['a member leaving', (s: Swap, t: TestUser) => remove(t, s.boardId, t.id), false],
  ] as const)('before the swap starts, %s still works (positive twin)', async (_label, act, rotates) => {
    const a = await arranged(false)
    expect((await act(a.s, a.target)).error).toBeNull()
    expect(await memberRows(a.s.boardId)).toEqual(a.members.filter((id) => id !== a.target.id))
    if (rotates) expect(await codeOf(a.s.boardId)).not.toBe(a.code)
  })

  it.each([
    ['the owner removing a member', (s: Swap, t: TestUser) => remove(s.creator, s.boardId, t.id)],
    ['a member leaving', (s: Swap, t: TestUser) => remove(t, s.boardId, t.id)],
  ] as const)('after the Board is closed, %s works again', async (_label, act) => {
    const a = await arranged(true)
    await closeBoardAsAdmin(a.s.boardId)
    expect((await act(a.s, a.target)).error).toBeNull()
    expect(await memberRows(a.s.boardId)).toEqual(a.members.filter((id) => id !== a.target.id))
  })

  it('a Board that has ended (not closed_at) also allows it again', async () => {
    const a = await arranged(true)
    await endBoard(a.s.boardId)
    expect((await remove(a.target, a.s.boardId, a.target.id)).error).toBeNull()
  })
})
