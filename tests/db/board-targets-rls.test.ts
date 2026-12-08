import { beforeAll, describe, expect, it } from 'vitest'
import { boardEl, postShot } from './board-shots-fixtures'
import {
  ASSIGN_MODES, NOT_IN_POOL, NO_TARGET, POOL_EMPTY, REFS, TARGET_LOCKED, draw, expectDrawn, setTarget, setTargetArgs, settingsFor, spinnerFor,
  startSwap, targetOf, textOf, withPool,
} from './board-targets-fixtures'
import { boardCode, castBoard, closeBoardAsAdmin, createBoard, endBoard, joinBoard, RAISED, type Cast } from './boards-fixtures'
import { anon, makeUser, type TestUser } from './helpers'
import { CHECK_VIOLATION, PERMISSION_DENIED } from './shots-fixtures'

// B5 (Rework R1). set_member_target(p_board_id, p_member_id, p_source, p_ref default null) is the only way to write a member's
// target. The text always comes from the Board's pool snapshot (board_prompts); there is no text argument.
// Drawn sources (spin, self, swap): p_ref must be null and the database draws a pool ref no other member holds (any
// ref once all are taken). Creator: p_ref must be in the pool. Source values come from B1's AssignMode list and must
// equal boards.assign_mode. Denials read the row back with admin() (arrange/read-back only); every access assertion
// runs as a user or anon().
//
// Contract pinned: 42501 not allowed (also: not a member, board closed or ended, wrong mode, source mismatch,
// non-member target); P0001 target_locked / pool_empty; 23514 a ref not in the pool, or any ref on a drawn source.

type Board = Cast & { boardId: string; code: string }
const poolBoard = async (mode: Parameters<typeof settingsFor>[0]): Promise<Board> => {
  const c = await castBoard(settingsFor(mode))
  await withPool(c.creator, c.boardId)
  return c
}

describe('contract', () => {
  it('the four assign modes the RPC accepts (typed as B1 AssignMode in the fixtures)', () => {
    expect([...ASSIGN_MODES].sort()).toEqual(['creator', 'self', 'spin', 'swap'])
  })

  it('the argument names are the contract (no p_text)', () => {
    expect(Object.keys(setTargetArgs('b', 'm', null, 'spin')).sort()).toEqual(['p_board_id', 'p_member_id', 'p_ref', 'p_source'])
  })

  it('a caller cannot supply the text: the old five-argument call matches no function', async () => {
    const c = await poolBoard('creator')
    const { error } = await c.creator.client.rpc('set_member_target', { ...setTargetArgs(c.boardId, c.member.id, REFS[0], 'creator'), p_text: 'my own text' })
    expect(error?.code).toBe('PGRST202')
    expect(await targetOf(c.boardId, c.member.id)).toEqual(NO_TARGET)
  })
})

describe('creator mode: the creator picks from the pool', () => {
  let c: Board
  beforeAll(async () => { c = await poolBoard('creator') })

  it('the creator sets a member target; the member reads it with the pool text and source creator', async () => {
    const { error } = await setTarget(c.creator, c.boardId, c.member.id, REFS[0], 'creator')
    expect(error).toBeNull()
    const { data } = await c.member.client.from('board_members').select('target_ref, target_text, target_source')
      .eq('board_id', c.boardId).eq('user_id', c.member.id).single()
    expect(data).toEqual({ target_ref: REFS[0], target_text: textOf(REFS[0]), target_source: 'creator' })
  })

  it('the creator edits the target again while the member has no board Shot', async () => {
    expect((await setTarget(c.creator, c.boardId, c.member.id, REFS[1], 'creator')).error).toBeNull()
    expect((await targetOf(c.boardId, c.member.id)).target_ref).toBe(REFS[1])
  })

  it('creator-set targets may repeat across members (no-repeat applies to drawn sources only)', async () => {
    expect((await setTarget(c.creator, c.boardId, c.creator.id, REFS[1], 'creator')).error).toBeNull()
    expect((await targetOf(c.boardId, c.creator.id)).target_ref).toBe(REFS[1])
  })

  it('a ref that is not in the pool is 23514, even when well-formed; a malformed or null ref too', async () => {
    const before = await targetOf(c.boardId, c.member.id)
    for (const ref of [NOT_IN_POOL, 'not a ref!', null]) {
      expect((await setTarget(c.creator, c.boardId, c.member.id, ref, 'creator')).error?.code).toBe(CHECK_VIOLATION)
    }
    expect(await targetOf(c.boardId, c.member.id)).toEqual(before)
  })

  it('a member cannot set their own target in creator mode', async () => {
    const before = await targetOf(c.boardId, c.member.id)
    expect((await setTarget(c.member, c.boardId, c.member.id, REFS[2], 'creator')).error?.code).toBe(PERMISSION_DENIED)
    expect(await targetOf(c.boardId, c.member.id)).toEqual(before)
  })

  it('a member cannot set another member target, nor draw one', async () => {
    const before = await targetOf(c.boardId, c.creator.id)
    expect((await setTarget(c.member, c.boardId, c.creator.id, REFS[2], 'creator')).error?.code).toBe(PERMISSION_DENIED)
    expect((await draw(c.member, c.boardId, c.creator.id, 'creator')).error?.code).toBe(PERMISSION_DENIED)
    expect(await targetOf(c.boardId, c.creator.id)).toEqual(before)
  })

  for (const who of ['outsider', 'removed', 'leaver'] as const) {
    it(`${who}: cannot set a member target`, async () => {
      const before = await targetOf(c.boardId, c.member.id)
      expect((await setTarget(c[who], c.boardId, c.member.id, REFS[3], 'creator')).error?.code).toBe(PERMISSION_DENIED)
      expect(await targetOf(c.boardId, c.member.id)).toEqual(before)
    })
  }

  it('a signed-out client cannot call set_member_target', async () => {
    expect((await setTarget({ client: anon() }, c.boardId, c.member.id, REFS[3], 'creator')).error?.code).toBe(PERMISSION_DENIED)
  })

  for (const who of ['outsider', 'removed', 'leaver'] as const) {
    it(`the creator cannot set a target for ${who} (not a member)`, async () => {
      expect((await setTarget(c.creator, c.boardId, c[who].id, REFS[3], 'creator')).error?.code).toBe(PERMISSION_DENIED)
      const { data } = await c.creator.client.from('board_members').select('user_id').eq('board_id', c.boardId).eq('user_id', c[who].id)
      expect(data).toEqual([])
    })
  }

  it.each(['spin', 'self', 'swap', 'hacker'])('a source that is not the board assign mode (%s) is denied', async (source) => {
    const before = await targetOf(c.boardId, c.member.id)
    expect((await setTarget(c.creator, c.boardId, c.member.id, REFS[4], source)).error?.code).toBe(PERMISSION_DENIED)
    expect((await draw(c.creator, c.boardId, c.member.id, source)).error?.code).toBe(PERMISSION_DENIED)
    expect(await targetOf(c.boardId, c.member.id)).toEqual(before)
  })
})

describe('creator mode: the first board Shot locks the target', () => {
  let c: Board
  beforeAll(async () => {
    c = await poolBoard('creator')
    expect((await setTarget(c.creator, c.boardId, c.member.id, REFS[0], 'creator')).error).toBeNull()
  })

  it('another member posting a board Shot does not lock this member', async () => {
    await postShot(c.creator, [boardEl(c.boardId)])
    expect((await setTarget(c.creator, c.boardId, c.member.id, REFS[1], 'creator')).error).toBeNull()
  })

  it('a Shot not linked to the board does not lock the member', async () => {
    await postShot(c.member, [{ assignment_slug: 'c/framing', techniques: [] }])
    expect((await setTarget(c.creator, c.boardId, c.member.id, REFS[2], 'creator')).error).toBeNull()
  })

  it('after the member posts their first board Shot the creator is refused with target_locked', async () => {
    await postShot(c.member, [boardEl(c.boardId)])
    const { error } = await setTarget(c.creator, c.boardId, c.member.id, REFS[3], 'creator')
    expect(error?.code).toBe(RAISED)
    expect(error?.message).toBe(TARGET_LOCKED)
    expect((await targetOf(c.boardId, c.member.id)).target_ref).toBe(REFS[2])
  })
})

describe('self mode: each member draws their own, once', () => {
  let c: Board
  beforeAll(async () => { c = await poolBoard('self') })

  it('a member who names a ref is refused (23514): the database draws', async () => {
    expect((await setTarget(c.member, c.boardId, c.member.id, REFS[0], 'self')).error?.code).toBe(CHECK_VIOLATION)
    expect(await targetOf(c.boardId, c.member.id)).toEqual(NO_TARGET)
  })

  it('a member draws their own target once: a pool ref, its pool text, source self', async () => {
    expect((await draw(c.member, c.boardId, c.member.id, 'self')).error).toBeNull()
    expectDrawn(await targetOf(c.boardId, c.member.id), 'self')
  })

  it('a second draw is refused with target_locked and keeps the first', async () => {
    const before = await targetOf(c.boardId, c.member.id)
    const { error } = await draw(c.member, c.boardId, c.member.id, 'self')
    expect(error?.code).toBe(RAISED)
    expect(error?.message).toBe(TARGET_LOCKED)
    expect(await targetOf(c.boardId, c.member.id)).toEqual(before)
  })

  it('the creator is a member too and draws a different ref than the member holds', async () => {
    expect((await draw(c.creator, c.boardId, c.creator.id, 'self')).error).toBeNull()
    const mine = await targetOf(c.boardId, c.creator.id)
    expectDrawn(mine, 'self')
    expect(mine.target_ref).not.toBe((await targetOf(c.boardId, c.member.id)).target_ref)
  })

  it('the creator cannot draw for another member in self mode (nor can a member)', async () => {
    const fresh = await poolBoard('self')
    expect((await draw(fresh.creator, fresh.boardId, fresh.member.id, 'self')).error?.code).toBe(PERMISSION_DENIED)
    expect((await draw(fresh.member, fresh.boardId, fresh.creator.id, 'self')).error?.code).toBe(PERMISSION_DENIED)
    expect(await targetOf(fresh.boardId, fresh.member.id)).toEqual(NO_TARGET)
    expect(await targetOf(fresh.boardId, fresh.creator.id)).toEqual(NO_TARGET)
  })

  for (const who of ['outsider', 'removed', 'leaver'] as const) {
    it(`${who}: cannot draw on the board`, async () => {
      expect((await draw(c[who], c.boardId, c[who].id, 'self')).error?.code).toBe(PERMISSION_DENIED)
      expect((await draw(c[who], c.boardId, c.member.id, 'self')).error?.code).toBe(PERMISSION_DENIED)
    })
  }

  it('a signed-out client cannot call set_member_target', async () => {
    expect((await draw({ client: anon() }, c.boardId, c.member.id, 'self')).error?.code).toBe(PERMISSION_DENIED)
  })

  it('a Board without a pool snapshot answers pool_empty and stores nothing', async () => {
    const bare = await castBoard(settingsFor('self'))
    const { error } = await draw(bare.member, bare.boardId, bare.member.id, 'self')
    expect(error?.code).toBe(RAISED)
    expect(error?.message).toBe(POOL_EMPTY)
    expect(await targetOf(bare.boardId, bare.member.id)).toEqual(NO_TARGET)
  })
})

describe('spin mode: the creator or the member draws, never twice for a member with a Shot', () => {
  let c: Board
  beforeAll(async () => { c = await poolBoard('spin') })

  it('a named ref is refused (23514) for the creator and the member alike', async () => {
    expect((await setTarget(c.creator, c.boardId, c.member.id, REFS[0], 'spin')).error?.code).toBe(CHECK_VIOLATION)
    expect((await setTarget(c.member, c.boardId, c.member.id, REFS[0], 'spin')).error?.code).toBe(CHECK_VIOLATION)
    expect(await targetOf(c.boardId, c.member.id)).toEqual(NO_TARGET)
  })

  it('the creator draws for a member; source is spin', async () => {
    expect((await draw(c.creator, c.boardId, c.member.id, 'spin')).error).toBeNull()
    expectDrawn(await targetOf(c.boardId, c.member.id), 'spin')
  })

  it('the creator can re-draw a member who has no board Shot', async () => {
    expect((await draw(c.creator, c.boardId, c.member.id, 'spin')).error).toBeNull()
    expectDrawn(await targetOf(c.boardId, c.member.id), 'spin')
  })

  it('a re-draw never lands on a ref another member holds while the pool has room', async () => {
    expect((await draw(c.creator, c.boardId, c.creator.id, 'spin')).error).toBeNull() // owner on self
    const held = (await targetOf(c.boardId, c.creator.id)).target_ref
    for (let i = 0; i < 10; i++) {
      expect((await draw(c.creator, c.boardId, c.member.id, 'spin')).error).toBeNull()
      expect((await targetOf(c.boardId, c.member.id)).target_ref).not.toBe(held)
    }
  })

  it('a member cannot draw again for themselves once a target is set (target_locked)', async () => {
    const before = await targetOf(c.boardId, c.member.id)
    const { error } = await draw(c.member, c.boardId, c.member.id, 'spin')
    expect(error?.code).toBe(RAISED)
    expect(error?.message).toBe(TARGET_LOCKED)
    expect(await targetOf(c.boardId, c.member.id)).toEqual(before)
  })

  it('a member draws for themselves while their target is null', async () => {
    const fresh = await poolBoard('spin')
    expect((await draw(fresh.member, fresh.boardId, fresh.member.id, 'spin')).error).toBeNull()
    expectDrawn(await targetOf(fresh.boardId, fresh.member.id), 'spin')
  })

  it('a member cannot draw for another member', async () => {
    const fresh = await poolBoard('spin')
    expect((await draw(fresh.member, fresh.boardId, fresh.creator.id, 'spin')).error?.code).toBe(PERMISSION_DENIED)
    expect(await targetOf(fresh.boardId, fresh.creator.id)).toEqual(NO_TARGET)
  })

  for (const who of ['outsider', 'removed', 'leaver'] as const) {
    it(`${who}: cannot draw for a member`, async () => {
      const before = await targetOf(c.boardId, c.member.id)
      expect((await draw(c[who], c.boardId, c.member.id, 'spin')).error?.code).toBe(PERMISSION_DENIED)
      expect(await targetOf(c.boardId, c.member.id)).toEqual(before)
    })
  }

  it('a signed-out client cannot call set_member_target', async () => {
    expect((await draw({ client: anon() }, c.boardId, c.member.id, 'spin')).error?.code).toBe(PERMISSION_DENIED)
  })

  it('after the member posts their first board Shot the creator cannot re-draw them (target_locked)', async () => {
    const fresh = await poolBoard('spin')
    expect((await draw(fresh.creator, fresh.boardId, fresh.member.id, 'spin')).error).toBeNull()
    const before = await targetOf(fresh.boardId, fresh.member.id)
    await postShot(fresh.member, [boardEl(fresh.boardId)])
    const { error } = await draw(fresh.creator, fresh.boardId, fresh.member.id, 'spin')
    expect(error?.code).toBe(RAISED)
    expect(error?.message).toBe(TARGET_LOCKED)
    expect(await targetOf(fresh.boardId, fresh.member.id)).toEqual(before)
  })
})

describe('3-prompt pool with 4 members: the first 3 drawn refs are distinct, the 4th repeats', () => {
  let creator: TestUser
  let joiners: TestUser[]
  let boardId: string
  beforeAll(async () => {
    ;[creator, ...joiners] = await Promise.all([makeUser(), makeUser(), makeUser(), makeUser()])
    boardId = await createBoard(creator, settingsFor('spin'))
    await withPool(creator, boardId, 3)
    const code = await boardCode(creator, boardId)
    for (const u of joiners) await joinBoard(u, code)
  })

  it('the first 3 draws cover the whole pool, each ref once', async () => {
    for (const u of joiners) expect((await draw(u, boardId, u.id, 'spin')).error).toBeNull()
    const refs = await Promise.all(joiners.map(async (u) => (await targetOf(boardId, u.id)).target_ref))
    expect([...refs].sort()).toEqual([...REFS.slice(0, 3)].sort())
  })

  it('the 4th member still gets a pool ref (a repeat) once every prompt is taken', async () => {
    expect((await draw(creator, boardId, creator.id, 'spin')).error).toBeNull()
    expectDrawn(await targetOf(boardId, creator.id), 'spin', REFS.slice(0, 3))
  })
})

describe('swap mode: only the assigned spinner draws a member target', () => {
  let creator: TestUser
  let a: TestUser
  let b: TestUser
  let outsider: TestUser
  let all: TestUser[]
  let boardId: string
  const byId = (id: string) => all.find((u) => u.id === id)!
  beforeAll(async () => {
    ;[creator, a, b, outsider] = await Promise.all([makeUser(), makeUser(), makeUser(), makeUser()])
    all = [creator, a, b]
    boardId = await createBoard(creator, settingsFor('swap'))
    await withPool(creator, boardId)
    const code = await boardCode(creator, boardId)
    await joinBoard(a, code)
    await joinBoard(b, code)
  })

  it('before the swap starts nobody can set a target, not even the creator', async () => {
    for (const u of all) expect((await draw(u, boardId, b.id, 'swap')).error?.code).toBe(PERMISSION_DENIED)
    expect(await targetOf(boardId, b.id)).toEqual(NO_TARGET)
  })

  it('after start_swap the spinner draws their member target with source swap', async () => {
    expect((await startSwap(creator, boardId)).error).toBeNull()
    const spinner = byId(await spinnerFor(boardId, a.id))
    expect((await draw(spinner, boardId, a.id, 'swap')).error).toBeNull()
    expectDrawn(await targetOf(boardId, a.id), 'swap')
  })

  it('the spinner cannot choose the ref (23514)', async () => {
    const spinner = byId(await spinnerFor(boardId, b.id))
    expect((await setTarget(spinner, boardId, b.id, REFS[0], 'swap')).error?.code).toBe(CHECK_VIOLATION)
    expect(await targetOf(boardId, b.id)).toEqual(NO_TARGET)
  })

  it('every member who is not the spinner is denied, the recipient included', async () => {
    const spinner = await spinnerFor(boardId, b.id)
    for (const u of all.filter((x) => x.id !== spinner)) {
      expect((await draw(u, boardId, b.id, 'swap')).error?.code).toBe(PERMISSION_DENIED)
    }
    expect(await targetOf(boardId, b.id)).toEqual(NO_TARGET)
  })

  it('the spinner draws once: a second draw is target_locked', async () => {
    const spinner = byId(await spinnerFor(boardId, a.id))
    const before = await targetOf(boardId, a.id)
    const { error } = await draw(spinner, boardId, a.id, 'swap')
    expect(error?.code).toBe(RAISED)
    expect(error?.message).toBe(TARGET_LOCKED)
    expect(await targetOf(boardId, a.id)).toEqual(before)
  })

  it('another spinner draws a ref nobody else holds', async () => {
    expect((await draw(byId(await spinnerFor(boardId, b.id)), boardId, b.id, 'swap')).error).toBeNull()
    expect((await targetOf(boardId, b.id)).target_ref).not.toBe((await targetOf(boardId, a.id)).target_ref)
  })

  it('a non-member and a signed-out client are denied', async () => {
    expect((await draw(outsider, boardId, creator.id, 'swap')).error?.code).toBe(PERMISSION_DENIED)
    expect((await draw({ client: anon() }, boardId, creator.id, 'swap')).error?.code).toBe(PERMISSION_DENIED)
    expect(await targetOf(boardId, creator.id)).toEqual(NO_TARGET)
  })
})

describe('boards where set_member_target never applies', () => {
  it('same-target boards refuse every source', async () => {
    const c = await castBoard() // plain, same target
    await withPool(c.creator, c.boardId)
    for (const source of ASSIGN_MODES) {
      expect((await setTarget(c.creator, c.boardId, c.member.id, REFS[0], source)).error?.code).toBe(PERMISSION_DENIED)
      expect((await draw(c.creator, c.boardId, c.member.id, source)).error?.code).toBe(PERMISSION_DENIED)
    }
    expect(await targetOf(c.boardId, c.member.id)).toEqual(NO_TARGET)
  })

  it('a closed board refuses the creator, positive twin on the open board', async () => {
    const c = await poolBoard('creator')
    expect((await setTarget(c.creator, c.boardId, c.member.id, REFS[0], 'creator')).error).toBeNull()
    await closeBoardAsAdmin(c.boardId)
    expect((await setTarget(c.creator, c.boardId, c.member.id, REFS[1], 'creator')).error?.code).toBe(PERMISSION_DENIED)
    expect((await targetOf(c.boardId, c.member.id)).target_ref).toBe(REFS[0])
  })

  it('a board whose ends_at has passed refuses a draw, positive twin before', async () => {
    const c = await poolBoard('spin')
    expect((await draw(c.creator, c.boardId, c.member.id, 'spin')).error).toBeNull()
    const before = await targetOf(c.boardId, c.member.id)
    await endBoard(c.boardId)
    expect((await draw(c.creator, c.boardId, c.member.id, 'spin')).error?.code).toBe(PERMISSION_DENIED)
    expect((await draw(c.creator, c.boardId, c.creator.id, 'spin')).error?.code).toBe(PERMISSION_DENIED)
    expect(await targetOf(c.boardId, c.member.id)).toEqual(before)
    expect(await targetOf(c.boardId, c.creator.id)).toEqual(NO_TARGET)
  })
})
