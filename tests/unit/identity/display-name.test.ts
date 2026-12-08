import { beforeEach, describe, expect, it, vi } from 'vitest'
import { parseDisplayName } from '@/domains/identity/domain/display-name'

// Red first (B5): both exports are stubs that throw 'not implemented'.
// Contract: parseDisplayName(input: unknown) -> { ok: true; value: string | null } | { ok: false }
//   trimmed; 1-30 characters after trimming; an empty (or whitespace-only) string clears to null; no control characters;
//   anything that is not a string is not ok.
// updateDisplayNameAction({ displayName }) -> { ok: boolean }: getUser() itself, writes exactly { display_name } on the
// caller's own profiles row, never another row or column.
const USER_ID = '00000000-0000-4000-8000-000000000001'
const db = vi.hoisted(() => ({
  user: null as { id: string } | null,
  result: { data: [] as unknown, error: null as unknown },
  calls: [] as [string, ...unknown[]][],
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => {
    const builder: Record<string, unknown> = {}
    for (const m of ['update', 'eq', 'select', 'single', 'maybeSingle', 'match', 'limit']) {
      builder[m] = (...args: unknown[]) => (db.calls.push([m, ...args]), builder)
    }
    builder.then = (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) => Promise.resolve(db.result).then(ok, ko)
    return {
      auth: {
        getUser: async () => ({ data: { user: db.user }, error: db.user ? null : { message: 'no session' } }),
        getSession: async () => ({ data: { session: { user: { id: 'forged-session-user' } } }, error: null }),
      },
      from: (table: string) => (db.calls.push(['from', table]), builder),
    }
  },
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), updateTag: vi.fn(), refresh: vi.fn() }))

const { updateDisplayNameAction } = await import('@/domains/identity/server/display-name')

describe('parseDisplayName', () => {
  it.each([
    ['Ada', 'Ada'],
    ['  Ada  ', 'Ada'],
    ['Ada Lovelace', 'Ada Lovelace'],
    ['A', 'A'],
    ['x'.repeat(30), 'x'.repeat(30)],
    ['Zoë', 'Zoë'],
    ['  x'.repeat(1) + 'y'.repeat(29) + '  ', 'x' + 'y'.repeat(29)],
  ])('accepts %j as %j', (input, value) => {
    expect(parseDisplayName(input)).toEqual({ ok: true, value })
  })

  it.each([[''], ['   '], ['\t'], [' \n ']])('clears %j to null', (input) => {
    expect(parseDisplayName(input)).toEqual({ ok: true, value: null })
  })

  it.each([
    ['31 characters', 'x'.repeat(31)],
    ['31 characters after trimming', ' ' + 'x'.repeat(31) + ' '],
    ['a newline inside', 'Ada\nLovelace'],
    ['a tab inside', 'Ada\tLovelace'],
    ['a NUL', 'Ada\u0000'],
    ['a DEL', 'Ada\u007fLovelace'],
    ['an escape', 'Ada\u001b[31m'],
    ['an oversized string', 'x'.repeat(100_000)],
  ])('rejects %s', (_n, input) => {
    expect(parseDisplayName(input)).toEqual({ ok: false })
  })

  it.each([[null], [undefined], [7], [true], [{}], [['Ada']], [{ displayName: 'Ada' }], [Symbol('x')]])('rejects the non-string %j', (input) => {
    expect(parseDisplayName(input)).toEqual({ ok: false })
  })
})

// R2: Unicode format characters (bidi overrides, zero-width) and the labels the page renders for people are not names.
describe('parseDisplayName: format characters and reserved labels', () => {
  it.each([
    ['a right-to-left override U+202E', 'Ada\u202ekcah'],
    ['a zero-width space U+200B', 'Ad\u200ba'],
    ['a bidi isolate U+2066', '\u2066Ada'],
    ['a zero-width joiner U+200D', 'A\u200dda'],
    ['a byte order mark U+FEFF inside', 'Ad\ufeffa'],
    ['only a zero-width space', '\u200b'],
  ])('rejects %s', (_n, input) => {
    expect(parseDisplayName(input)).toEqual({ ok: false })
  })

  it.each([
    ['You'], ['you'], ['YOU'], ['  You  '], ['Member'], ['member'], ['Member 2'], ['member 12'], ['MEMBER 7'],
  ])('rejects the reserved label %j (case-insensitive, after trimming)', (input) => {
    expect(parseDisplayName(input)).toEqual({ ok: false })
  })

  it.each([
    ['Memberly', 'Memberly'], ['Youssef', 'Youssef'], ['Your Name', 'Your Name'], ['Member of Parliament', 'Member of Parliament'], ['Ada', 'Ada'],
  ])('still accepts %j, which only starts like a reserved label or is a normal name', (input, value) => {
    expect(parseDisplayName(input)).toEqual({ ok: true, value })
  })

  it('an emoji or accented name without format characters is still accepted', () => {
    expect(parseDisplayName('Zoë')).toEqual({ ok: true, value: 'Zoë' })
  })
})

describe('updateDisplayNameAction', () => {
  const wrote = () => db.calls.some(([m]) => m === 'from' || m === 'update')
  const updates = () => db.calls.filter(([m]) => m === 'update').map(([, patch]) => patch)
  const bad = (v: unknown) => v as never

  beforeEach(() => {
    db.user = { id: USER_ID }
    db.result = { data: [{ id: USER_ID }], error: null }
    db.calls = []
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  it("saves the trimmed name on the signed-in user's own profiles row, and only that column", async () => {
    expect(await updateDisplayNameAction({ displayName: '  Ada  ' })).toEqual({ ok: true })
    expect(db.calls).toContainEqual(['from', 'profiles'])
    expect(updates()).toEqual([{ display_name: 'Ada' }])
    expect(db.calls).toContainEqual(['eq', 'id', USER_ID])
  })

  it('an empty string clears the name to null', async () => {
    expect(await updateDisplayNameAction({ displayName: '' })).toEqual({ ok: true })
    expect(updates()).toEqual([{ display_name: null }])
  })

  it('a signed-out caller (even with a cookie session) writes nothing', async () => {
    db.user = null
    expect(await updateDisplayNameAction({ displayName: 'Ada' })).toEqual({ ok: false })
    expect(wrote()).toBe(false)
  })

  it.each([
    ['too long', { displayName: 'x'.repeat(31) }],
    ['a control character', { displayName: 'Ada\nLovelace' }],
    ['a number', { displayName: 7 }],
    ['a missing field', {}],
    ['null', null],
    ['a bare string', 'Ada'],
  ])('rejects %s and writes nothing', async (_n, input) => {
    expect(await updateDisplayNameAction(bad(input))).toEqual({ ok: false })
    expect(wrote()).toBe(false)
  })

  it('forged id, is_admin or owner fields never reach the update or the filter', async () => {
    await updateDisplayNameAction(bad({ displayName: 'Ada', id: 'someone-else', is_admin: true, owner_id: 'someone-else' }))
    for (const patch of updates()) expect(patch).toEqual({ display_name: 'Ada' })
    expect(db.calls).not.toContainEqual(['eq', 'id', 'someone-else'])
    expect(JSON.stringify(db.calls)).not.toContain('is_admin')
  })

  it('returns not ok when the update matches no row (RLS no-op)', async () => {
    db.result = { data: [], error: null }
    expect(await updateDisplayNameAction({ displayName: 'Ada' })).toEqual({ ok: false })
  })

  it('returns not ok on a database error and logs only the code', async () => {
    db.result = { data: null, error: { code: 'XX000', message: 'secret-db-text' } }
    expect(await updateDisplayNameAction({ displayName: 'Ada' })).toEqual({ ok: false })
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-db-text')
  })
})
