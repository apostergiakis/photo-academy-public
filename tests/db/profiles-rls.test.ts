import { beforeAll, describe, expect, it } from 'vitest'
import { admin, anon, makeUser, type TestUser } from './helpers'

// Access is asserted only through a signed-in user's anon-key client or anon(); admin() only creates users.
// Red first: before the migration, PostgREST answers PGRST205 (table not in schema cache) and every test fails.
//
// Slug format (CHECK): ^[a-z0-9]+(-[a-z0-9]+)*$ — lowercase letters, digits, single inner hyphens, as content slugs
// `nikon-z30` and `phone`. The DB checks format only; the allowlist of known slugs is the action's job.

const PERMISSION_DENIED = '42501'
const CHECK_VIOLATION = '23514'

let a: TestUser
let b: TestUser

const readOwn = (u: TestUser) => u.client.from('profiles').select('id, gear_profile').eq('id', u.id)
const setGear = (u: TestUser, id: string, gear_profile: string) =>
  u.client.from('profiles').update({ gear_profile }).eq('id', id).select('id, gear_profile')

beforeAll(async () => {
  a = await makeUser()
  b = await makeUser()
})

describe('profiles: sign-up trigger', () => {
  it('creating an account creates exactly one profile row with gear_profile null', async () => {
    const u = await makeUser()
    const { data, error } = await u.client.from('profiles').select('id, gear_profile, created_at')
    expect(error).toBeNull()
    expect(data).toHaveLength(1)
    expect(data?.[0]).toMatchObject({ id: u.id, gear_profile: null })
    expect(data?.[0]?.created_at).toEqual(expect.any(String))
  })
})

describe('profiles: select', () => {
  it('the owner reads their own profile', async () => {
    const { data, error } = await readOwn(a)
    expect(error).toBeNull()
    expect(data).toHaveLength(1)
    expect(data?.[0]?.id).toBe(a.id)
  })

  it("the owner's select('*') works under column-level grants", async () => {
    // select is granted per column; '*' breaks with 42501 if a column is added without its own grant.
    const { data, error } = await a.client.from('profiles').select('*').eq('id', a.id)
    expect(error).toBeNull()
    expect(data).toHaveLength(1)
    expect(Object.keys(data?.[0] ?? {}).sort()).toEqual(['created_at', 'display_name', 'gear_profile', 'home_timezone', 'id', 'is_admin', 'share_by_default', 'theme_accent', 'theme_scheme'])
  })

  it("another user reads nothing of the owner's profile", async () => {
    const { data, error } = await b.client.from('profiles').select('id').eq('id', a.id)
    expect(error).toBeNull()
    expect(data).toEqual([])
  })

  it('a signed-in user sees only their own row in an unfiltered select', async () => {
    const { data, error } = await b.client.from('profiles').select('id')
    expect(error).toBeNull()
    expect(data).toEqual([{ id: b.id }])
  })

  it('an anonymous client cannot read profiles', async () => {
    const { data, error } = await anon().from('profiles').select('id').eq('id', a.id)
    expect(error?.code).toBe(PERMISSION_DENIED) // all privileges revoked from anon
    expect(data ?? []).toEqual([])
  })
})

describe('profiles: update gear_profile', () => {
  it('the owner sets their gear profile and reads it back', async () => {
    const { data, error } = await setGear(a, a.id, 'nikon-z30')
    expect(error).toBeNull()
    expect(data).toEqual([{ id: a.id, gear_profile: 'nikon-z30' }])
    expect((await readOwn(a)).data).toEqual([{ id: a.id, gear_profile: 'nikon-z30' }])
    expect((await setGear(a, a.id, 'phone')).data).toEqual([{ id: a.id, gear_profile: 'phone' }])
  })

  // N1 characterisation (green before and after: no migration). "Show all lessons" stores null; the column is nullable
  // and update is granted on gear_profile, so the owner can clear it and nobody else can.
  it('the owner clears their gear profile to null (Show all lessons) and reads null back', async () => {
    await setGear(a, a.id, 'nikon-z30')
    const { data, error } = await a.client.from('profiles').update({ gear_profile: null }).eq('id', a.id).select('id, gear_profile')
    expect(error).toBeNull()
    expect(data).toEqual([{ id: a.id, gear_profile: null }])
    expect((await readOwn(a)).data).toEqual([{ id: a.id, gear_profile: null }])
  })

  it("another user cannot clear the owner's gear profile to null", async () => {
    await setGear(a, a.id, 'nikon-z30')
    const { data, error } = await b.client.from('profiles').update({ gear_profile: null }).eq('id', a.id).select('id')
    expect(error).toBeNull()
    expect(data).toEqual([])
    expect((await readOwn(a)).data).toEqual([{ id: a.id, gear_profile: 'nikon-z30' }])
  })

  it('an anonymous client cannot clear a gear profile to null', async () => {
    await setGear(a, a.id, 'nikon-z30')
    const { error } = await anon().from('profiles').update({ gear_profile: null }).eq('id', a.id)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect((await readOwn(a)).data).toEqual([{ id: a.id, gear_profile: 'nikon-z30' }])
  })

  it("another user's update changes nothing", async () => {
    await setGear(a, a.id, 'nikon-z30')
    const { data, error } = await setGear(b, a.id, 'phone')
    expect(error).toBeNull()
    expect(data).toEqual([]) // no row matched under RLS
    expect((await readOwn(a)).data).toEqual([{ id: a.id, gear_profile: 'nikon-z30' }])
  })

  it('an anonymous client cannot update a profile', async () => {
    await setGear(a, a.id, 'nikon-z30')
    const { error } = await anon().from('profiles').update({ gear_profile: 'phone' }).eq('id', a.id)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect((await readOwn(a)).data).toEqual([{ id: a.id, gear_profile: 'nikon-z30' }])
  })

  it('accepts a well-formed slug that is not a known Gear profile (the allowlist is the action’s job)', async () => {
    const { data, error } = await setGear(a, a.id, 'canon-r50')
    expect(error).toBeNull()
    expect(data).toEqual([{ id: a.id, gear_profile: 'canon-r50' }])
    await setGear(a, a.id, 'nikon-z30')
  })

  it.each(['Nikon Z30', 'NIKON-Z30', '../x', '', ' phone', 'phone ', '-phone', 'phone-', 'nikon--z30', 'nikon_z30'])(
    'the CHECK rejects the malformed slug %j',
    async (slug) => {
      await setGear(a, a.id, 'nikon-z30')
      const { error } = await setGear(a, a.id, slug)
      expect(error?.code).toBe(CHECK_VIOLATION)
      expect((await readOwn(a)).data).toEqual([{ id: a.id, gear_profile: 'nikon-z30' }])
    },
  )
})

// 4.5 Appearance. Red first: before the migration PostgREST answers 42703 (column does not exist) for every query
// that names theme_accent or theme_scheme. Allowlists (CHECK): theme_accent ink|vermilion|cobalt (default ink),
// theme_scheme system|light|dark (default system).
type Theme = { theme_accent: string; theme_scheme: string }
const readTheme = (u: TestUser, id = u.id) => u.client.from('profiles').select('theme_accent, theme_scheme').eq('id', id)
const setTheme = (u: TestUser, id: string, patch: Partial<Theme>) =>
  u.client.from('profiles').update(patch).eq('id', id).select('theme_accent, theme_scheme')
const resetTheme = async (u: TestUser, theme: Theme = { theme_accent: 'ink', theme_scheme: 'system' }) => {
  const { error } = await setTheme(u, u.id, theme)
  expect(error).toBeNull()
}

describe('profiles: theme_accent and theme_scheme', () => {
  it('a new account starts on the Ink accent and the System scheme', async () => {
    const u = await makeUser()
    const { data, error } = await readTheme(u)
    expect(error).toBeNull()
    expect(data).toEqual([{ theme_accent: 'ink', theme_scheme: 'system' }])
  })

  it.each([
    ['theme_accent', ['vermilion', 'cobalt', 'ink']],
    ['theme_scheme', ['light', 'dark', 'system']],
  ] as const)('the owner sets every allowed %s value and reads it back', async (column, values) => {
    await resetTheme(a)
    for (const value of values) {
      const { data, error } = await setTheme(a, a.id, { [column]: value })
      expect(error).toBeNull()
      expect(data?.[0]?.[column]).toBe(value)
      expect((await readTheme(a)).data?.[0]?.[column]).toBe(value)
    }
  })

  it('the owner sets accent and scheme in one update', async () => {
    await resetTheme(a)
    const { data, error } = await setTheme(a, a.id, { theme_accent: 'cobalt', theme_scheme: 'dark' })
    expect(error).toBeNull()
    expect(data).toEqual([{ theme_accent: 'cobalt', theme_scheme: 'dark' }])
    await resetTheme(a)
  })

  it("another user reads nothing of the owner's theme", async () => {
    await resetTheme(a)
    const { data, error } = await readTheme(b, a.id)
    expect(error).toBeNull()
    expect(data).toEqual([])
  })

  it("another user's theme update changes nothing", async () => {
    await resetTheme(a, { theme_accent: 'vermilion', theme_scheme: 'light' })
    const { data, error } = await setTheme(b, a.id, { theme_accent: 'cobalt', theme_scheme: 'dark' })
    expect(error).toBeNull()
    expect(data).toEqual([]) // no row matched under RLS
    expect((await readTheme(a)).data).toEqual([{ theme_accent: 'vermilion', theme_scheme: 'light' }])
    await resetTheme(a)
  })

  it('an anonymous client cannot read a theme', async () => {
    const { data, error } = await anon().from('profiles').select('theme_accent, theme_scheme').eq('id', a.id)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(data ?? []).toEqual([])
  })

  it.each([{ theme_accent: 'cobalt' }, { theme_scheme: 'dark' }])('an anonymous client cannot update %j', async (patch) => {
    await resetTheme(a)
    const { error } = await anon().from('profiles').update(patch).eq('id', a.id)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect((await readTheme(a)).data).toEqual([{ theme_accent: 'ink', theme_scheme: 'system' }])
  })

  it.each(['red', 'Ink', 'INK', '', 'auto', ' ink', 'ink ', 'vermillion', 'dark'])(
    'the CHECK rejects the theme_accent %j',
    async (value) => {
      await resetTheme(a)
      const { error } = await setTheme(a, a.id, { theme_accent: value })
      expect(error?.code).toBe(CHECK_VIOLATION)
      expect((await readTheme(a)).data).toEqual([{ theme_accent: 'ink', theme_scheme: 'system' }])
    },
  )

  it.each(['auto', 'Dark', 'DARK', '', 'night', ' dark', 'ink'])('the CHECK rejects the theme_scheme %j', async (value) => {
    await resetTheme(a)
    const { error } = await setTheme(a, a.id, { theme_scheme: value })
    expect(error?.code).toBe(CHECK_VIOLATION)
    expect((await readTheme(a)).data).toEqual([{ theme_accent: 'ink', theme_scheme: 'system' }])
  })

  it.each(['theme_accent', 'theme_scheme'])('the owner cannot set %s to null', async (column) => {
    await resetTheme(a)
    const { error } = await a.client.from('profiles').update({ [column]: null }).eq('id', a.id)
    expect(error?.code).toBe('23502') // not null
    expect((await readTheme(a)).data).toEqual([{ theme_accent: 'ink', theme_scheme: 'system' }])
  })

  it('a theme update that also touches id or created_at is refused whole', async () => {
    await resetTheme(a)
    for (const extra of [{ id: crypto.randomUUID() }, { created_at: '2000-01-01T00:00:00Z' }]) {
      const { error } = await a.client.from('profiles').update({ theme_scheme: 'dark', ...extra }).eq('id', a.id)
      expect(error?.code).toBe(PERMISSION_DENIED)
    }
    expect((await readTheme(a)).data).toEqual([{ theme_accent: 'ink', theme_scheme: 'system' }])
  })
})

// E2 Share by default. Red first: before the migration PostgREST answers 42703 (column does not exist) for every query
// that names share_by_default. Column: boolean not null default false; select and update (share_by_default) granted
// to authenticated only (anon has no privileges on profiles). The setting never reaches shots.is_shared (ADR 0009).
const INVALID_TEXT = '22P02'
const NOT_NULL = '23502'
const readShare = (u: TestUser, id = u.id) => u.client.from('profiles').select('share_by_default').eq('id', id)
const setShare = (u: TestUser, id: string, share_by_default: boolean) =>
  u.client.from('profiles').update({ share_by_default }).eq('id', id).select('share_by_default')
const resetShare = async (u: TestUser) => {
  const { error } = await setShare(u, u.id, false)
  expect(error).toBeNull()
}

describe('profiles: share_by_default', () => {
  it('a new account starts with share_by_default off (private by default)', async () => {
    const u = await makeUser()
    const { data, error } = await readShare(u)
    expect(error).toBeNull()
    expect(data).toEqual([{ share_by_default: false }])
  })

  it('the owner turns share_by_default on and off and reads each value back', async () => {
    await resetShare(a)
    const on = await setShare(a, a.id, true)
    expect(on.error).toBeNull()
    expect(on.data).toEqual([{ share_by_default: true }])
    expect((await readShare(a)).data).toEqual([{ share_by_default: true }])
    const off = await setShare(a, a.id, false)
    expect(off.error).toBeNull()
    expect(off.data).toEqual([{ share_by_default: false }])
    expect((await readShare(a)).data).toEqual([{ share_by_default: false }])
  })

  it("another user reads nothing of the owner's share_by_default", async () => {
    await setShare(a, a.id, true)
    const { data, error } = await readShare(b, a.id)
    expect(error).toBeNull()
    expect(data).toEqual([])
    await resetShare(a)
  })

  it('an unfiltered select shows only the caller’s own share_by_default', async () => {
    await setShare(a, a.id, true)
    const { data, error } = await b.client.from('profiles').select('id, share_by_default')
    expect(error).toBeNull()
    expect(data).toEqual([{ id: b.id, share_by_default: false }])
    await resetShare(a)
  })

  it("another user's update changes nothing", async () => {
    await resetShare(a)
    const { data, error } = await setShare(b, a.id, true)
    expect(error).toBeNull()
    expect(data).toEqual([]) // no row matched under RLS
    expect((await readShare(a)).data).toEqual([{ share_by_default: false }])
    expect((await readShare(b)).data).toEqual([{ share_by_default: false }]) // and b's own row is untouched
  })

  it('an anonymous client cannot read share_by_default', async () => {
    const { data, error } = await anon().from('profiles').select('share_by_default').eq('id', a.id)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(data ?? []).toEqual([])
  })

  it('an anonymous client cannot update share_by_default', async () => {
    await resetShare(a)
    const { error } = await anon().from('profiles').update({ share_by_default: true }).eq('id', a.id)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect((await readShare(a)).data).toEqual([{ share_by_default: false }])
  })

  it('an update that adds a column outside the grant (id, created_at) is refused whole, share_by_default unchanged', async () => {
    await resetShare(a)
    for (const extra of [{ id: crypto.randomUUID() }, { created_at: '2000-01-01T00:00:00Z' }]) {
      const { error } = await a.client.from('profiles').update({ share_by_default: true, ...extra }).eq('id', a.id)
      expect(error?.code).toBe(PERMISSION_DENIED)
    }
    expect((await readShare(a)).data).toEqual([{ share_by_default: false }])
  })

  it('the owner cannot set share_by_default to null', async () => {
    await resetShare(a)
    const { error } = await a.client.from('profiles').update({ share_by_default: null }).eq('id', a.id)
    expect(error?.code).toBe(NOT_NULL)
    expect((await readShare(a)).data).toEqual([{ share_by_default: false }])
  })

  it.each(['maybe', 'yes-please', ''])('the owner cannot set share_by_default to the non-boolean %j', async (value) => {
    await resetShare(a)
    const { error } = await a.client.from('profiles').update({ share_by_default: value }).eq('id', a.id)
    expect(error?.code).toBe(INVALID_TEXT)
    expect((await readShare(a)).data).toEqual([{ share_by_default: false }])
  })

  it('turning the setting on does not change an existing Shot: no shots row appears or flips (the setting only seeds the sheet)', async () => {
    await resetShare(a)
    await setShare(a, a.id, true)
    const { data, error } = await a.client.from('shots').select('id, is_shared').eq('owner_id', a.id)
    expect(error).toBeNull()
    expect((data ?? []).filter((r: { is_shared: boolean }) => r.is_shared)).toEqual([])
    await resetShare(a)
  })
})

// E4 is_admin. Red first: before the `admin_review` migration PostgREST answers 42703 (column does not exist). Column:
// boolean not null default false; select granted to authenticated, NEVER update granted, so nobody promotes themselves.
// Admins are arranged with the service role (arrange only) and then queried with their own anon-key session.
const readAdmin = (u: TestUser, id = u.id) => u.client.from('profiles').select('is_admin').eq('id', id)

describe('profiles: is_admin', () => {
  it('a new account is not an admin and the owner reads that', async () => {
    const u = await makeUser()
    const { data, error } = await readAdmin(u)
    expect(error).toBeNull()
    expect(data).toEqual([{ is_admin: false }])
  })

  it('an account the service role made admin reads is_admin true on their own row (twin of the denials below)', async () => {
    const u = await makeUser()
    expect((await admin().from('profiles').update({ is_admin: true }).eq('id', u.id)).error).toBeNull() // arrange
    expect((await readAdmin(u)).data).toEqual([{ is_admin: true }])
  })

  it('the owner cannot set is_admin on themselves (42501) and it stays false', async () => {
    const u = await makeUser()
    const { error } = await u.client.from('profiles').update({ is_admin: true }).eq('id', u.id)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect((await readAdmin(u)).data).toEqual([{ is_admin: false }])
  })

  it('an update that adds is_admin to an allowed column is refused whole', async () => {
    const u = await makeUser()
    const { error } = await u.client.from('profiles').update({ share_by_default: true, is_admin: true }).eq('id', u.id)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect((await u.client.from('profiles').select('share_by_default, is_admin').eq('id', u.id)).data).toEqual([{ share_by_default: false, is_admin: false }])
  })

  it('an admin cannot demote or promote through the API either: is_admin has no update grant for anyone', async () => {
    const u = await makeUser()
    expect((await admin().from('profiles').update({ is_admin: true }).eq('id', u.id)).error).toBeNull() // arrange
    expect((await u.client.from('profiles').update({ is_admin: false }).eq('id', u.id)).error?.code).toBe(PERMISSION_DENIED)
    expect((await u.client.from('profiles').update({ is_admin: true }).eq('id', b.id)).error?.code).toBe(PERMISSION_DENIED)
    expect((await readAdmin(u)).data).toEqual([{ is_admin: true }])
    expect((await readAdmin(b)).data).toEqual([{ is_admin: false }])
  })

  it("another user reads nothing of the owner's is_admin, even when the owner is an admin", async () => {
    const u = await makeUser()
    expect((await admin().from('profiles').update({ is_admin: true }).eq('id', u.id)).error).toBeNull() // arrange
    expect((await readAdmin(u)).data).toEqual([{ is_admin: true }]) // twin
    const { data, error } = await readAdmin(b, u.id)
    expect(error).toBeNull()
    expect(data).toEqual([])
  })

  it('an admin still sees only their own profile row: is_admin does not widen profiles reads', async () => {
    const u = await makeUser()
    expect((await admin().from('profiles').update({ is_admin: true }).eq('id', u.id)).error).toBeNull() // arrange
    expect((await u.client.from('profiles').select('id')).data).toEqual([{ id: u.id }])
    expect((await readAdmin(u, a.id)).data).toEqual([])
  })

  it('an anonymous client can neither read nor set is_admin', async () => {
    const read = await anon().from('profiles').select('is_admin').eq('id', a.id)
    expect(read.error?.code).toBe(PERMISSION_DENIED)
    expect(read.data ?? []).toEqual([])
    expect((await anon().from('profiles').update({ is_admin: true }).eq('id', a.id)).error?.code).toBe(PERMISSION_DENIED)
    expect((await readAdmin(a)).data).toEqual([{ is_admin: false }])
  })

  it.each(['maybe', ''])('the service role cannot store the non-boolean %j (column type)', async (value) => {
    const { error } = await admin().from('profiles').update({ is_admin: value }).eq('id', a.id)
    expect(error?.code).toBe(INVALID_TEXT)
  })

  it('is_admin is not nullable', async () => {
    const { error } = await admin().from('profiles').update({ is_admin: null }).eq('id', a.id)
    expect(error?.code).toBe(NOT_NULL)
  })
})

describe('profiles: protected columns', () => {
  it('the owner cannot change id', async () => {
    const { error } = await a.client.from('profiles').update({ id: crypto.randomUUID() }).eq('id', a.id)
    expect(error?.code).toBe(PERMISSION_DENIED) // update is granted on gear_profile only
    expect((await readOwn(a)).data).toHaveLength(1)
  })

  it('the owner cannot change created_at', async () => {
    const before = (await a.client.from('profiles').select('created_at').eq('id', a.id)).data
    const { error } = await a.client.from('profiles').update({ created_at: '2000-01-01T00:00:00Z' }).eq('id', a.id)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(before).toHaveLength(1)
    expect((await a.client.from('profiles').select('created_at').eq('id', a.id)).data).toEqual(before)
  })
})

describe('profiles: insert and delete', () => {
  it('a signed-in user cannot insert a profile row', async () => {
    const { error } = await a.client.from('profiles').insert({ id: a.id, gear_profile: 'phone' })
    expect(error?.code).toBe(PERMISSION_DENIED)
  })

  it('a signed-in user cannot insert a profile row for someone else', async () => {
    const { error } = await a.client.from('profiles').insert({ id: crypto.randomUUID() })
    expect(error?.code).toBe(PERMISSION_DENIED)
  })

  it('an anonymous client cannot insert a profile row', async () => {
    const { error } = await anon().from('profiles').insert({ id: crypto.randomUUID() })
    expect(error?.code).toBe(PERMISSION_DENIED)
  })

  it('the owner cannot delete their own profile row', async () => {
    const { error } = await a.client.from('profiles').delete().eq('id', a.id)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect((await readOwn(a)).data).toHaveLength(1)
  })

  it("another user cannot delete the owner's profile row", async () => {
    const { error } = await b.client.from('profiles').delete().eq('id', a.id)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect((await readOwn(a)).data).toHaveLength(1)
  })

  it('an anonymous client cannot delete a profile row', async () => {
    const { error } = await anon().from('profiles').delete().eq('id', a.id)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect((await readOwn(a)).data).toHaveLength(1)
  })
})
