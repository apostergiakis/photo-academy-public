import { beforeAll, describe, expect, it } from 'vitest'
import { boardIdArgs } from '@/domains/challenges/domain/board-rpc'
import { castBoard, createBoard, boardCode, joinBoard, type Cast } from './boards-fixtures'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { CHECK_VIOLATION, PERMISSION_DENIED } from './shots-fixtures'

// Red first (B5): profiles.display_name and board_member_names do not exist (42703 / PGRST202).
// board_member_names(p_board_id) returns (user_id, display_name) for the members of a Board the caller is a member of,
// nothing otherwise. It is the ONLY way a co-member's display_name is read (profiles stay owner-only), and no other
// profile column (home_timezone, is_admin, gear_profile) comes with it. DL-0049.
// Red first (DL-0055): it also returns each member's username (the local part of a <username>@users.invalid email,
// null for any other address) and never the email itself.

type Row = { user_id: string; username: string | null; display_name: string | null }
const names = (u: { client: TestUser['client'] }, boardId: string) => u.client.rpc('board_member_names', boardIdArgs(boardId))
const setName = (u: TestUser, id: string, display_name: string | null) =>
  u.client.from('profiles').update({ display_name }).eq('id', id).select('id, display_name')

let c: Cast & { boardId: string; code: string }
let unnamed: TestUser

beforeAll(async () => {
  c = await castBoard()
  unnamed = await makeUser()
  // castBoard's code is stale: the owner's removal regenerated it (DL-0045).
  await joinBoard(unnamed, await boardCode(c.creator, c.boardId))
  expect((await setName(c.creator, c.creator.id, 'Ada')).error).toBeNull()
  expect((await setName(c.member, c.member.id, 'Grace')).error).toBeNull()
  // The removed member and the outsider have names too: neither may appear to, or be shown to, the wrong side.
  expect((await setName(c.removed, c.removed.id, 'Removed Rae')).error).toBeNull()
  expect((await setName(c.outsider, c.outsider.id, 'Outside Olu')).error).toBeNull()
  expect((await c.member.client.from('profiles').update({ home_timezone: 'Europe/Athens' }).eq('id', c.member.id)).error).toBeNull()
})

describe('board_member_names: co-members', () => {
  it.each(['creator', 'member'] as const)('%s reads every current member name, null for a member with no name', async (who) => {
    const { data, error } = await names(c[who], c.boardId)
    expect(error).toBeNull()
    const rows = (data as Row[]).sort((a, b) => a.user_id.localeCompare(b.user_id))
    expect(rows).toEqual(
      [
        { user_id: c.creator.id, username: c.creator.username, display_name: 'Ada' },
        { user_id: c.member.id, username: c.member.username, display_name: 'Grace' },
        { user_id: unnamed.id, username: unnamed.username, display_name: null },
      ].sort((a, b) => a.user_id.localeCompare(b.user_id)),
    )
  })

  it('returns only user_id, username and display_name: never an email, home_timezone or any other column', async () => {
    const { data } = await names(c.creator, c.boardId)
    for (const row of data as Row[]) expect(Object.keys(row).sort()).toEqual(['display_name', 'user_id', 'username'])
    expect(JSON.stringify(data)).not.toContain('Europe/Athens')
    expect(JSON.stringify(data)).not.toContain('@')
  })

  it('an email outside users.invalid gives a null username, never its local part', async () => {
    const creator = await makeUser()
    const id = await createBoard(creator)
    const odd = await makeUser()
    await joinBoard(odd, await boardCode(creator, id))
    const local = `real_${odd.username}`
    expect((await admin().auth.admin.updateUserById(odd.id, { email: `${local}@example.com` })).error).toBeNull()
    const { data, error } = await names(creator, id)
    expect(error).toBeNull()
    expect((data as Row[]).find((r) => r.user_id === odd.id)).toEqual({ user_id: odd.id, username: null, display_name: null })
    expect(JSON.stringify(data)).not.toContain(local)
  })

  it('a removed member no longer appears in the list', async () => {
    const { data } = await names(c.creator, c.boardId)
    expect((data as Row[]).map((r) => r.user_id)).not.toContain(c.removed.id)
  })

  it('a Board the caller is not on returns nothing even when the id is real', async () => {
    const otherCreator = await makeUser()
    const other = await createBoard(otherCreator)
    const { data, error } = await names(c.member, other)
    expect(error).toBeNull()
    expect(data).toEqual([])
  })
})

describe('board_member_names: everyone else gets nothing', () => {
  for (const who of ['outsider', 'removed', 'leaver'] as const) {
    it(`${who}: empty list`, async () => {
      const { data, error } = await names(c[who], c.boardId)
      expect(error).toBeNull()
      expect(data).toEqual([])
    })
  }

  it('a signed-out client is denied (42501)', async () => {
    expect((await names({ client: anon() }, c.boardId)).error?.code).toBe(PERMISSION_DENIED)
  })
})

describe('profiles.display_name: co-members do not read it from profiles', () => {
  it('a member reading profiles for a co-member gets nothing', async () => {
    const { data, error } = await c.creator.client.from('profiles').select('id, display_name').eq('id', c.member.id)
    expect(error).toBeNull()
    expect(data).toEqual([])
  })

  it('a signed-out client reads no display_name', async () => {
    const { data, error } = await anon().from('profiles').select('display_name').eq('id', c.member.id)
    if (error) expect(error.code).toBe(PERMISSION_DENIED)
    else expect(data).toEqual([])
  })
})

describe('profiles.display_name: own row, 1 to 30 characters, no control characters, trimmed', () => {
  let u: TestUser
  let other: TestUser
  beforeAll(async () => {
    u = await makeUser()
    other = await makeUser()
  })
  const stored = async (id: string) =>
    ((await admin().from('profiles').select('display_name').eq('id', id).single()).data as { display_name: string | null }).display_name

  it('a new profile has no display name, and the owner reads their own', async () => {
    const { data, error } = await u.client.from('profiles').select('display_name').eq('id', u.id).single()
    expect(error).toBeNull()
    expect(data).toEqual({ display_name: null })
  })

  it.each(['A', 'Ada Lovelace', 'x'.repeat(30), 'Zoë', 'Ünal', 'Memberly', 'Youssef', 'Member X'])('the owner sets %j', async (name) => {
    const { data, error } = await setName(u, u.id, name)
    expect(error).toBeNull()
    expect(data).toEqual([{ id: u.id, display_name: name }])
  })

  it('the owner clears it with null', async () => {
    expect((await setName(u, u.id, null)).error).toBeNull()
    expect(await stored(u.id)).toBeNull()
  })

  it.each([
    ['empty', ''],
    ['31 characters', 'x'.repeat(31)],
    ['a newline', 'Ada\nLovelace'],
    ['a tab', 'Ada\tLovelace'],
    ['a DEL', 'Ada\u007fLovelace'],
    ['a leading space', ' Ada'],
    ['a trailing space', 'Ada '],
    ['only spaces', '   '],
    // R2: the labels the page renders for the viewer and for unnamed members cannot be claimed (case-insensitive, as parseDisplayName).
    ['the reserved label You', 'You'],
    ['the reserved label you in lower case', 'you'],
    ['the reserved label Member 3', 'Member 3'],
    ['the reserved label member 12 in lower case', 'member 12'],
    ['a right-to-left override', 'Ann\u202Ea'],
    ['a zero-width space', 'An\u200Bna'],
    ['a bidi isolate', '\u2066Anna\u2069'],
  ])('rejects %s (23514) and keeps the old name', async (_label, name) => {
    expect((await setName(u, u.id, 'Keep')).error).toBeNull()
    const { error } = await setName(u, u.id, name)
    expect(error?.code).toBe(CHECK_VIOLATION)
    expect(await stored(u.id)).toBe('Keep')
  })

  it('another user cannot rename someone else (no row changes)', async () => {
    expect((await setName(u, u.id, 'Mine')).error).toBeNull()
    const { data } = await setName(other, u.id, 'pwned')
    expect(data ?? []).toEqual([])
    expect(await stored(u.id)).toBe('Mine')
  })

  it('a signed-out client cannot set a display name', async () => {
    const { error } = await anon().from('profiles').update({ display_name: 'pwned' }).eq('id', u.id)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await stored(u.id)).toBe('Mine')
  })

  it('protected columns stay protected: the owner still cannot set is_admin', async () => {
    const { error } = await u.client.from('profiles').update({ display_name: 'Ada', is_admin: true }).eq('id', u.id)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await stored(u.id)).toBe('Mine')
  })
})

// Contract note: a board-linked read of names for a Board the caller joined moments ago works at once.
describe('board_member_names: reflects joins', () => {
  it('a joiner appears in the list the creator reads', async () => {
    const creator = await makeUser()
    const id = await createBoard(creator)
    const joiner = await makeUser()
    expect((await setName(joiner, joiner.id, 'Newcomer')).error).toBeNull()
    await joinBoard(joiner, await boardCode(creator, id))
    const { data } = await names(creator, id)
    expect((data as Row[]).find((r) => r.user_id === joiner.id)).toEqual({ user_id: joiner.id, username: joiner.username, display_name: 'Newcomer' })
  })
})
