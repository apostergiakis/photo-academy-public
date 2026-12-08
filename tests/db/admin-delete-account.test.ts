import { beforeAll, describe, expect, it } from 'vitest'
import { boardEl, postShot } from './board-shots-fixtures'
import { boardCode, createBoard, joinBoard } from './boards-fixtures'
import { admin, makeUser, type TestUser } from './helpers'
import { grantUpload, ownShot, PERMISSION_DENIED } from './shots-fixtures'

// PRD 8 / ADR 0040, subtask 4.4. CHARACTERISATION of the database half of Delete account: the RPC-backed purge inputs and a real
// auth.admin.deleteUser cascade. Expected GREEN before the app code exists (the migration for the RPCs shipped in 4.1). R2 is not touched.
// The service-role admin() runs only the call under test (deleteUser), promotes the admin and arranges data; every claim about what
// survives is read through the survivors' own anon-key clients, and deletions are read back with admin() as state (a denial would
// look the same through RLS, so the row-gone claims use the service role to see past it). The local DB holds more than 1,000
// users, so every read here is filtered by id.

const SLOW = 60_000
const idsOf = (rows: { id: string }[] | null) => (rows ?? []).map((r) => r.id).sort()

let adm: TestUser
let target: TestUser // 2 Shots (one shared), 1 orphan grant, a Board with a co-member, membership of the co-member's Board
let co: TestUser // member of the target's Board, owns a Board the target joined, posts a Shot to the target's Board
let bystander: TestUser // unrelated: a Shot, a grant, a Board
let targetShots: string[]
let orphanGrant: string
let targetShared: string
let targetBoard: string
let coBoard: string
let coBoardShot: string // co's Shot linked to the target's Board
let coPlainShot: string
let bystanderShot: string
let bystanderBoard: string

beforeAll(async () => {
  ;[adm, target, co, bystander] = [await makeUser(), await makeUser(), await makeUser(), await makeUser()]
  expect((await admin().from('profiles').update({ is_admin: true }).eq('id', adm.id)).error).toBeNull() // arrange only
  targetShared = await postShot(target, [{ assignment_slug: 'c/framing', techniques: [] }], { shared: true })
  targetShots = [await ownShot(target), targetShared]
  orphanGrant = await grantUpload(target)
  targetBoard = await createBoard(target)
  await joinBoard(co, await boardCode(target, targetBoard))
  coBoardShot = await postShot(co, [boardEl(targetBoard)])
  coBoard = await createBoard(co)
  await joinBoard(target, await boardCode(co, coBoard))
  coPlainShot = await ownShot(co)
  bystanderShot = await ownShot(bystander)
  await grantUpload(bystander)
  bystanderBoard = await createBoard(bystander)
}, SLOW)

describe('before the delete: the purge inputs an admin reads through the RPCs', () => {
  it('lists every upload grant of the target: its Shots and the orphan grant, nothing of anyone else', async () => {
    const { data, error } = await adm.client.rpc('admin_upload_grant_ids', { p_user_id: target.id })
    expect(error).toBeNull()
    expect((data as string[]).slice().sort()).toEqual([...targetShots, orphanGrant].sort())
    expect(data as string[]).not.toContain(coBoardShot)
  }, SLOW)

  it('counts the one Board the target created, not the Board it only joined', async () => {
    const { data, error } = await adm.client.rpc('admin_boards_created', { p_user_id: target.id })
    expect(error).toBeNull()
    expect(Number(data)).toBe(1)
  }, SLOW)

  it('refuses a non-admin both RPCs with 42501 (negative twin: no R2 key list for a learner)', async () => {
    for (const [fn, args] of [['admin_upload_grant_ids', { p_user_id: target.id }], ['admin_boards_created', { p_user_id: target.id }]] as const) {
      expect((await co.client.rpc(fn, args)).error?.code, fn).toBe(PERMISSION_DENIED)
    }
  }, SLOW)

  it('shows the co-member the target\'s shared Shot and Board, and the target the co-member\'s Board (the positive side of what goes)', async () => {
    expect(idsOf((await co.client.from('shots').select('id').eq('id', targetShared)).data)).toEqual([targetShared])
    expect(idsOf((await co.client.from('boards').select('id').eq('id', targetBoard)).data)).toEqual([targetBoard])
    expect(idsOf((await target.client.from('boards').select('id').eq('id', coBoard)).data)).toEqual([coBoard])
  }, SLOW)
})

describe('deleteUser on a target with Shots, an orphan grant and a shared Board', () => {
  beforeAll(async () => {
    const { error } = await admin().auth.admin.deleteUser(target.id) // the call under test, via the same method deleteAuthUser uses
    expect(error).toBeNull()
  }, SLOW)

  it('removes the Auth user: its session no longer resolves and the admin list no longer has the account', async () => {
    expect((await target.client.auth.getUser()).error).not.toBeNull()
    const gone = await adm.client.rpc('admin_accounts').eq('user_id', target.id)
    expect(gone.error).toBeNull()
    expect(gone.data).toEqual([])
    const kept = await adm.client.rpc('admin_accounts').eq('user_id', bystander.id)
    expect((kept.data as unknown[]).length).toBe(1) // twin: the same read still finds a surviving account
  }, SLOW)

  it('leaves no row of the target in profiles, shots, upload_grants, boards, board_members or shot_links', async () => {
    const a = admin() // read-back of state only
    const count = async (table: string, col: string, ids: string[]) => {
      const { data, error } = await a.from(table).select(col).in(col, ids)
      expect(error, table).toBeNull()
      return (data ?? []).length
    }
    expect(await count('profiles', 'id', [target.id])).toBe(0)
    expect(await count('shots', 'owner_id', [target.id])).toBe(0)
    expect(await count('shots', 'id', targetShots)).toBe(0)
    expect(await count('upload_grants', 'user_id', [target.id])).toBe(0)
    expect(await count('upload_grants', 'shot_id', [...targetShots, orphanGrant])).toBe(0)
    expect(await count('boards', 'owner_id', [target.id])).toBe(0)
    expect(await count('boards', 'id', [targetBoard])).toBe(0)
    expect(await count('board_members', 'user_id', [target.id])).toBe(0)
    expect(await count('shot_links', 'shot_id', targetShots)).toBe(0)
  }, SLOW)

  it('no longer lets the co-member read the target\'s shared Shot or Board (read as the co-member)', async () => {
    expect((await co.client.from('shots').select('id').eq('id', targetShared)).data).toEqual([])
    expect((await co.client.from('boards').select('id').eq('id', targetBoard)).data).toEqual([])
    expect((await co.client.from('board_members').select('user_id').eq('board_id', targetBoard)).data).toEqual([])
  }, SLOW)

  it('keeps the co-member\'s own Shots, including the one linked to the deleted Board, but drops that link', async () => {
    expect(idsOf((await co.client.from('shots').select('id').in('id', [coBoardShot, coPlainShot])).data)).toEqual([coBoardShot, coPlainShot].sort())
    const { data } = await co.client.from('shots').select('owner_id').eq('id', coBoardShot)
    expect(data).toEqual([{ owner_id: co.id }])
    const links = await co.client.from('shot_links').select('board_id').eq('shot_id', coBoardShot)
    expect(links.error).toBeNull()
    expect(links.data).toEqual([])
  }, SLOW)

  it('keeps the co-member\'s own Board and drops only the target from its members', async () => {
    expect(idsOf((await co.client.from('boards').select('id').eq('id', coBoard)).data)).toEqual([coBoard])
    const { data } = await co.client.from('board_members').select('user_id').eq('board_id', coBoard)
    expect((data as { user_id: string }[]).map((r) => r.user_id)).toEqual([co.id])
  }, SLOW)

  it('leaves an unrelated user\'s Shot, grant and Board untouched (read as that user)', async () => {
    expect(idsOf((await bystander.client.from('shots').select('id').eq('id', bystanderShot)).data)).toEqual([bystanderShot])
    expect(((await bystander.client.from('upload_grants').select('shot_id').eq('user_id', bystander.id)).data ?? []).length).toBe(2)
    expect(idsOf((await bystander.client.from('boards').select('id').eq('id', bystanderBoard)).data)).toEqual([bystanderBoard])
  }, SLOW)

  it('answers the purge RPC for the deleted account with an empty list (a retry after delete finds nothing to purge)', async () => {
    const { data, error } = await adm.client.rpc('admin_upload_grant_ids', { p_user_id: target.id })
    expect(error).toBeNull()
    expect(data).toEqual([])
  }, SLOW)
})
