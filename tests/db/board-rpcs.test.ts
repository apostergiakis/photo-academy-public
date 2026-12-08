import { beforeAll, describe, expect, it } from 'vitest'
import type { BoardSettings } from '@/domains/challenges'
import { boardCodeArgs, boardIdArgs, toCreateBoardArgs } from '@/domains/challenges/domain/board-rpc'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { CHECK_VIOLATION, PERMISSION_DENIED, QUOTA_EXCEEDED, UNIQUE_VIOLATION } from './shots-fixtures'
import {
  BOARD_CODE_INVALID, boardCode, cellsFor, closeBoardAsAdmin, createBoard, endBoard, joinBoard, PLAIN, RAISED,
} from './boards-fixtures'
import { boardSettingsFixtures, INVALID_BOARD_SETTINGS, VALID_BOARD_SETTINGS } from '../fixtures/board-settings'

// Red first: before the boards migration PostgREST answers PGRST202 (function missing) and every test fails.
// Contract (B2): every RPC is called with the argument builders server/boards.ts uses (domain/board-rpc.ts), and
// B1's shared BoardSettings fixtures are replayed against the CHECKs and create_board.
// admin() arranges dates and reads state back; it asserts access only for the catalog audit, which reads the
// privileges of the authenticated and anon roles, not rows.

// Creating 12 users or 21 boards outlasts the 5 s default on a loaded machine.
const SLOW = 30_000
const randomCode = () => Array.from(crypto.getRandomValues(new Uint8Array(10)), (b) => b.toString(16).padStart(2, '0')).join('')
const adminBoardIds = async (owner: TestUser) =>
  ((await admin().from('boards').select('id').eq('owner_id', owner.id)).data ?? []).map((r) => r.id)
const adminMemberCount = async (boardId: string) =>
  ((await admin().from('board_members').select('user_id').eq('board_id', boardId)).data ?? []).length
const cellsForSettings = (s: BoardSettings) =>
  s.targetMode === 'grid' && (s.gridSize === 3 || s.gridSize === 5) ? cellsFor(s.gridSize ** 2) : []

// The ends_at bounds are relative to the database's now() (created_at), which runs a few ms after the test builds a
// fixture. The two fixtures that sit on the lower or upper edge are rebuilt one minute ahead so latency cannot flip
// them; every other fixture is rebuilt at the real now.
const AHEAD = new Set(['endsAt 1 ms from now', 'endsAt now + 31 days + 1 ms'])
function fixtureNow(list: 'valid' | 'invalid', label: string): BoardSettings {
  const f = boardSettingsFixtures(new Date(Date.now() + (AHEAD.has(label) ? 60_000 : 0)))[list].find((x) => x.label === label)
  if (!f) throw new Error(`fixture ${label} missing`)
  return f.settings
}

describe('create_board: B1 fixture replay', () => {
  let creator: TestUser
  beforeAll(async () => {
    creator = await makeUser()
  })

  for (const { label } of VALID_BOARD_SETTINGS) {
    it(`accepts valid settings: ${label}`, async () => {
      const s = fixtureNow('valid', label)
      const id = await createBoard(creator, s, cellsForSettings(s))
      const { data } = await creator.client.from('boards').select('name, template, target_mode, deck_refs, pool_size').eq('id', id)
      expect(data).toEqual([{ name: s.name, template: s.template, target_mode: s.targetMode, deck_refs: s.deckRefs, pool_size: s.poolSize }])
      // Closed straight away so 22 fixtures stay under the 20-open-boards cap.
      expect((await creator.client.rpc('close_board', boardIdArgs(id))).error).toBeNull()
    })
  }

  for (const { label, rule } of INVALID_BOARD_SETTINGS) {
    it(`rejects invalid settings (${rule}): ${label}`, async () => {
      const before = await adminBoardIds(creator)
      const s = fixtureNow('invalid', label)
      const { data, error } = await creator.client.rpc('create_board', toCreateBoardArgs(s, cellsForSettings(s)))
      expect(error?.code).toBe(CHECK_VIOLATION)
      expect(data).toBeNull()
      expect(await adminBoardIds(creator)).toEqual(before)
    })
  }
})

describe('create_board', () => {
  let creator: TestUser
  beforeAll(async () => {
    creator = await makeUser()
  })

  it('returns the board id, makes the creator its first member and writes a code', async () => {
    const id = await createBoard(creator)
    expect((await creator.client.from('board_members').select('user_id').eq('board_id', id)).data).toEqual([{ user_id: creator.id }])
    expect(await boardCode(creator, id)).toMatch(/^[0-9a-f]{20}$/)
  })

  it('defaults shots_required to 3 when the settings leave it out', async () => {
    const args = toCreateBoardArgs(PLAIN)
    const settings: Record<string, unknown> = { ...args.p_settings }
    delete settings.shots_required
    const { data, error } = await creator.client.rpc('create_board', { ...args, p_settings: settings })
    expect(error).toBeNull()
    expect((await creator.client.from('boards').select('shots_required').eq('id', data as string)).data).toEqual([{ shots_required: 3 }])
  })

  it('ignores owner, id and closed_at smuggled into the settings', async () => {
    const victim = await makeUser()
    const args = toCreateBoardArgs(PLAIN)
    const forged = { ...args.p_settings, owner_id: victim.id, id: crypto.randomUUID(), closed_at: new Date().toISOString() }
    const { data, error } = await creator.client.rpc('create_board', { ...args, p_settings: forged })
    expect(error).toBeNull()
    expect((await admin().from('boards').select('id, owner_id, closed_at').eq('id', data as string)).data)
      .toEqual([{ id: data, owner_id: creator.id, closed_at: null }])
  })

  it('writes 5 x 5 Bingo cells in grid order', async () => {
    const s = fixtureNow('valid', 'bingo 5, pool 25')
    const id = await createBoard(creator, s, cellsFor(25))
    const { data } = await creator.client.from('board_cells').select('position, prompt_ref').eq('board_id', id).order('position')
    expect(data).toEqual(cellsFor(25).map((c, i) => ({ position: i, prompt_ref: c.ref })))
    await creator.client.rpc('close_board', boardIdArgs(id))
  })

  it('rejects 26 cells, a cell count that does not fill the grid, and cells on a board without a grid', async () => {
    const before = await adminBoardIds(creator)
    const bingo5 = fixtureNow('valid', 'bingo 5, pool 25')
    const bingo3 = fixtureNow('valid', 'bingo 3, pool 9')
    for (const [s, n] of [[bingo5, 26], [bingo3, 8], [bingo3, 10], [PLAIN, 1]] as const) {
      expect((await creator.client.rpc('create_board', toCreateBoardArgs(s, cellsFor(n)))).error?.code).toBe(CHECK_VIOLATION)
    }
    expect(await adminBoardIds(creator)).toEqual(before)
  })

  it('rejects a repeated Prompt on one card', async () => {
    const before = await adminBoardIds(creator)
    const cells = [...cellsFor(8), ...cellsFor(1)]
    const { error } = await creator.client.rpc('create_board', toCreateBoardArgs(fixtureNow('valid', 'bingo 3, pool 9'), cells))
    expect(error?.code).toBe(UNIQUE_VIOLATION)
    expect(await adminBoardIds(creator)).toEqual(before)
  })

  it('a signed-out client cannot create a board', async () => {
    expect((await anon().rpc('create_board', toCreateBoardArgs(PLAIN))).error?.code).toBe(PERMISSION_DENIED)
  })
})

describe('create_board: 20 open boards per creator (G7)', () => {
  it('the 21st open board fails; closing or ending one frees a place', async () => {
    const creator = await makeUser()
    const ids: string[] = []
    for (let i = 0; i < 20; i++) ids.push(await createBoard(creator))
    const over = await creator.client.rpc('create_board', toCreateBoardArgs(PLAIN))
    expect(over.error?.code).toBe(QUOTA_EXCEEDED)
    expect(await adminBoardIds(creator)).toHaveLength(20)

    expect((await creator.client.rpc('close_board', boardIdArgs(ids[0]!))).error).toBeNull()
    await createBoard(creator)
    await endBoard(ids[1]!)
    await createBoard(creator)
    expect((await creator.client.rpc('create_board', toCreateBoardArgs(PLAIN))).error?.code).toBe(QUOTA_EXCEEDED)
   }, SLOW)
})

describe('join_board_preview and join_board', () => {
  let creator: TestUser
  let joiner: TestUser
  let boardId: string
  let code: string

  beforeAll(async () => {
    ;[creator, joiner] = await Promise.all([makeUser(), makeUser()])
    boardId = await createBoard(creator)
    code = await boardCode(creator, boardId)
  })

  it('a non-member previews a valid code: the board id and name only', async () => {
    const { data, error } = await joiner.client.rpc('join_board_preview', boardCodeArgs(code))
    expect(error).toBeNull()
    expect(data).toEqual([{ board_id: boardId, name: PLAIN.name }])
  })

  it('a wrong or malformed code previews nothing', async () => {
    for (const bad of [randomCode(), 'not-a-code', '', code.toUpperCase()]) {
      const { data, error } = await joiner.client.rpc('join_board_preview', boardCodeArgs(bad))
      expect(error).toBeNull()
      expect(data).toEqual([])
    }
  })

  it('a signed-out client cannot preview or join', async () => {
    expect((await anon().rpc('join_board_preview', boardCodeArgs(code))).error?.code).toBe(PERMISSION_DENIED)
    expect((await anon().rpc('join_board', boardCodeArgs(code))).error?.code).toBe(PERMISSION_DENIED)
  })

  it('joining with a valid code returns the board id; joining again is a no-op', async () => {
    for (let i = 0; i < 2; i++) {
      const { data, error } = await joiner.client.rpc('join_board', boardCodeArgs(code))
      expect(error).toBeNull()
      expect(data).toBe(boardId)
    }
    expect(await adminMemberCount(boardId)).toBe(2)
  })

  it('a wrong or malformed code fails with the one generic error', async () => {
    const u = await makeUser()
    for (const bad of [randomCode(), 'not-a-code', '']) {
      const { data, error } = await u.client.rpc('join_board', boardCodeArgs(bad))
      expect(data).toBeNull()
      expect(error?.code).toBe(RAISED)
      expect(error?.message).toBe(BOARD_CODE_INVALID)
    }
  })

  for (const [how, close] of [['closed', closeBoardAsAdmin], ['past its end date', endBoard]] as const) {
    it(`a board ${how}: its code fails with the same error and previews nothing`, async () => {
      const id = await createBoard(creator)
      const c = await boardCode(creator, id)
      await close(id)
      const u = await makeUser()
      const { error } = await u.client.rpc('join_board', boardCodeArgs(c))
      expect(error?.code).toBe(RAISED)
      expect(error?.message).toBe(BOARD_CODE_INVALID)
      expect((await u.client.rpc('join_board_preview', boardCodeArgs(c))).data).toEqual([])
      expect(await adminMemberCount(id)).toBe(1)
    })
  }

  it('a full board (12 members) refuses a 13th with the same error; members still rejoin idempotently', async () => {
    const id = await createBoard(creator)
    const c = await boardCode(creator, id)
    const members = await Promise.all(Array.from({ length: 11 }, () => makeUser()))
    for (const m of members) await joinBoard(m, c)
    expect(await adminMemberCount(id)).toBe(12)

    const thirteenth = await makeUser()
    const { error } = await thirteenth.client.rpc('join_board', boardCodeArgs(c))
    expect(error?.code).toBe(RAISED)
    expect(error?.message).toBe(BOARD_CODE_INVALID)
    expect((await thirteenth.client.rpc('join_board_preview', boardCodeArgs(c))).data).toEqual([])
    expect(await adminMemberCount(id)).toBe(12)

    expect((await members[0]!.client.rpc('join_board', boardCodeArgs(c))).data).toBe(id)
    expect(await adminMemberCount(id)).toBe(12)

    // The preview's existing-member branch: a member of the full board still sees it, the 13th user does not.
    const memberPreview = await members[0]!.client.rpc('join_board_preview', boardCodeArgs(c))
    expect(memberPreview.error).toBeNull()
    expect(memberPreview.data).toEqual([{ board_id: id, name: PLAIN.name }])
    expect((await thirteenth.client.rpc('join_board_preview', boardCodeArgs(c))).data).toEqual([])
   }, SLOW)
})

describe('close_board', () => {
  let creator: TestUser
  let member: TestUser
  let outsider: TestUser
  let boardId: string
  const closedAt = async () => (await admin().from('boards').select('closed_at').eq('id', boardId).single()).data?.closed_at

  beforeAll(async () => {
    ;[creator, member, outsider] = await Promise.all([makeUser(), makeUser(), makeUser()])
    boardId = await createBoard(creator)
    await joinBoard(member, await boardCode(creator, boardId))
  })

  it('a member, a non-member, another creator and a signed-out client cannot close it', async () => {
    const other = await makeUser()
    await createBoard(other)
    for (const u of [member, outsider, other]) {
      expect((await u.client.rpc('close_board', boardIdArgs(boardId))).error?.code).toBe(PERMISSION_DENIED)
    }
    expect((await anon().rpc('close_board', boardIdArgs(boardId))).error?.code).toBe(PERMISSION_DENIED)
    expect(await closedAt()).toBeNull()
  })

  it('the creator closes it; closing again keeps the first closed_at', async () => {
    expect((await creator.client.rpc('close_board', boardIdArgs(boardId))).error).toBeNull()
    const first = await closedAt()
    expect(first).not.toBeNull()
    expect((await creator.client.rpc('close_board', boardIdArgs(boardId))).error).toBeNull()
    expect(await closedAt()).toBe(first)
  })
})

describe('private schema after grant usage to authenticated', () => {
  type Privilege = { function_name: string; is_trigger: boolean; authenticated_can_execute: boolean; anon_can_execute: boolean }
  let rows: Privilege[]

  beforeAll(async () => {
    const { data, error } = await admin().rpc('private_function_privileges')
    expect(error).toBeNull()
    rows = data as Privilege[]
  })

  it('authenticated cannot execute any private trigger function', () => {
    const triggers = rows.filter((r) => r.is_trigger)
    expect(triggers.map((r) => r.function_name)).toEqual(expect.arrayContaining(['add_board_creator_as_member', 'handle_new_user']))
    expect(triggers.filter((r) => r.authenticated_can_execute || r.anon_can_execute)).toEqual([])
  })

  it('authenticated executes exactly the policy and CHECK helpers; anon executes nothing', () => {
    expect(rows.filter((r) => r.authenticated_can_execute).map((r) => r.function_name).sort()).toEqual(
      ['board_is_open', 'can_post_to_board', 'is_admin', 'is_board_member', 'is_board_owner', 'is_prompt_ref', 'shot_guessable', 'shot_on_my_board', 'valid_deck_refs', 'valid_techniques'],
    )
    expect(rows.filter((r) => r.anon_can_execute)).toEqual([])
  })

  it('add_board_member (F3, the shared member-insert helper) exists and no client role can execute it', () => {
    const helper = rows.filter((r) => r.function_name === 'add_board_member')
    expect(helper).toHaveLength(1)
    expect(helper[0]).toMatchObject({ is_trigger: false, authenticated_can_execute: false, anon_can_execute: false })
  })

  it('the privilege audit itself is service-role only', async () => {
    const user = await makeUser()
    expect((await user.client.rpc('private_function_privileges')).error?.code).toBe(PERMISSION_DENIED)
    expect((await anon().rpc('private_function_privileges')).error?.code).toBe(PERMISSION_DENIED)
  })
})
