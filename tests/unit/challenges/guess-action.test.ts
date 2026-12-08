import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PORTRAIT, SHOT_1, VIEWER, ANNA } from '../../fixtures/guess'

// B8 spec §7, §4 and Blueprint B8: guessTechniqueAction in challenges/server/guess.ts is a public endpoint. It authenticates
// with getUser (never getSession), Zod-parses { shotId: uuid, technique: lesson slug }, inserts ONE row into technique_guesses
// under the caller's own RLS with guesser_id taken from the verified user, and maps the database outcome:
//   no error -> { ok: true }; 23505 (guessed in another tab) -> { ok: true }; 42501 (RLS) -> not_guessable;
//   anything else, or a throw -> server_error; bad input -> invalid (no insert); no user -> unauthenticated (no insert).
// The result is only ever { ok } or { ok: false, error }: the answer, the EXIF and database text never travel back.
// Red first: the action is a stub that throws.
type DbError = { code: string; message: string } | null
const db = vi.hoisted(() => ({
  user: null as { id: string } | null,
  inserts: [] as { table: string; payload: unknown }[],
  other: [] as string[], // any table access that is not an insert into technique_guesses
  error: null as DbError,
  throws: false,
  admin: vi.fn(),
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: {
      getUser: async () => ({ data: { user: db.user }, error: null }),
      getSession: async () => ({ data: { session: { user: { id: 'forged-session-user' } } }, error: null }),
    },
    from: (table: string) => {
      if (table !== 'technique_guesses') db.other.push(table)
      return {
        insert: async (payload: unknown) => {
          db.inserts.push({ table, payload })
          if (db.throws) throw new Error('network down')
          return { data: null, error: db.error }
        },
        select: () => (db.other.push(`${table}.select`), { eq: async () => ({ data: [], error: null }) }),
        update: () => (db.other.push(`${table}.update`), { eq: async () => ({ error: null }) }),
        upsert: async () => (db.other.push(`${table}.upsert`), { error: null }),
        delete: () => (db.other.push(`${table}.delete`), { eq: async () => ({ error: null }) }),
      }
    },
    rpc: async (fn: string) => (db.other.push(`rpc.${fn}`), { data: null, error: null }),
  }),
}))
// ADR 0019: the service-role client is for sign-up only. Any use here fails the test.
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: db.admin.mockImplementation(() => { throw new Error('service role used') }) }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), updateTag: vi.fn(), refresh: vi.fn() }))

const { guessTechniqueAction } = await import('@/domains/challenges/server/guess')

const good = { shotId: SHOT_1, technique: PORTRAIT }
const fails = (code: string, message = 'boom') => {
  db.error = { code, message }
}
let logged: unknown[][]
beforeEach(() => {
  db.user = { id: VIEWER }
  db.inserts = []
  db.other = []
  db.error = null
  db.throws = false
  db.admin.mockClear()
  logged = []
  for (const m of ['error', 'warn', 'log', 'info'] as const) vi.spyOn(console, m).mockImplementation((...a) => void logged.push(a))
})
afterEach(() => vi.restoreAllMocks())

describe('guessTechniqueAction: the write', () => {
  it('inserts exactly { shot_id, guesser_id, technique } with guesser_id from the verified user, and returns ok with no answer', async () => {
    expect(await guessTechniqueAction(good)).toEqual({ ok: true })
    expect(db.inserts).toEqual([{ table: 'technique_guesses', payload: { shot_id: SHOT_1, guesser_id: VIEWER, technique: PORTRAIT } }])
  })
  it('a wrong guess (a valid slug that is not a tag, or not in the catalog at all) is stored the same way: right or wrong is not decided here', async () => {
    expect(await guessTechniqueAction({ shotId: SHOT_1, technique: 'genres/street' })).toEqual({ ok: true })
    expect(await guessTechniqueAction({ shotId: SHOT_1, technique: 'nope/removed' })).toEqual({ ok: true })
    expect(db.inserts).toHaveLength(2)
  })
  it('never takes the guesser from the client: a forged guesser_id or guesserId is not inserted (stripped or rejected)', async () => {
    await guessTechniqueAction({ ...good, guesser_id: ANNA, guesserId: ANNA, user_id: ANNA } as unknown)
    for (const i of db.inserts) {
      expect(i.payload).toEqual({ shot_id: SHOT_1, guesser_id: VIEWER, technique: PORTRAIT })
    }
  })
  it('does not read the session cookie: the user comes from getUser (a forged getSession user is ignored)', async () => {
    await guessTechniqueAction(good)
    expect(JSON.stringify(db.inserts)).not.toContain('forged-session-user')
  })
  it('touches nothing but the one insert: no shot read, no update, no upsert, no delete, no rpc, no service role', async () => {
    await guessTechniqueAction(good)
    expect(db.other).toEqual([])
    expect(db.admin).not.toHaveBeenCalled()
  })
})

describe('guessTechniqueAction: authentication', () => {
  it('is unauthenticated when signed out, with no insert', async () => {
    db.user = null
    expect(await guessTechniqueAction(good)).toEqual({ ok: false, error: 'unauthenticated' })
    expect(db.inserts).toEqual([])
  })
})

describe('guessTechniqueAction: Zod at the boundary (invalid, no insert)', () => {
  const longSlug = `${'a'.repeat(60)}/${'b'.repeat(60)}`
  it.each([
    ['no input', undefined],
    ['null', null],
    ['a string', 'genres/portrait'],
    ['an array', [SHOT_1, PORTRAIT]],
    ['no technique', { shotId: SHOT_1 }],
    ['no shotId', { technique: PORTRAIT }],
    ['a non-uuid shotId', { shotId: 'not-a-uuid', technique: PORTRAIT }],
    ['a uuid with a suffix', { shotId: `${SHOT_1}x`, technique: PORTRAIT }],
    ['a numeric shotId', { shotId: 7, technique: PORTRAIT }],
    ['a forged enum value', { shotId: SHOT_1, technique: 'hacker' }],
    ['a bare stem', { shotId: SHOT_1, technique: 'portrait' }],
    ['an empty technique', { shotId: SHOT_1, technique: '' }],
    ['upper case', { shotId: SHOT_1, technique: 'Genres/Portrait' }],
    ['three segments', { shotId: SHOT_1, technique: 'genres/portrait/extra' }],
    ['a leading dash', { shotId: SHOT_1, technique: '-genres/portrait' }],
    ['a trailing space', { shotId: SHOT_1, technique: 'genres/portrait ' }],
    ['a newline', { shotId: SHOT_1, technique: 'genres/portrait\n' }],
    ['an over-long slug (121 chars)', { shotId: SHOT_1, technique: longSlug }],
    ['an array of slugs', { shotId: SHOT_1, technique: [PORTRAIT] }],
    ['a number', { shotId: SHOT_1, technique: 7 }],
    ['an object', { shotId: SHOT_1, technique: { slug: PORTRAIT } }],
    ['sql', { shotId: SHOT_1, technique: "genres/portrait'; drop table shots;--" }],
  ])('rejects %s', async (_label, input) => {
    expect(await guessTechniqueAction(input)).toEqual({ ok: false, error: 'invalid' })
    expect(db.inserts).toEqual([])
  })
  it('positive twin: the longest legal slug (100 chars) is accepted', async () => {
    const slug = `${'a'.repeat(49)}/${'b'.repeat(50)}`
    expect(slug).toHaveLength(100)
    expect(await guessTechniqueAction({ shotId: SHOT_1, technique: slug })).toEqual({ ok: true })
  })
  it('validates before it authenticates a write: bad input never reaches the insert even when signed in', async () => {
    await guessTechniqueAction({ shotId: 'x', technique: 'y' })
    expect(db.inserts).toEqual([])
  })
})

describe('guessTechniqueAction: database outcomes', () => {
  it('treats a unique violation (guessed in another tab) as success', async () => {
    fails('23505', 'duplicate key value violates unique constraint "technique_guesses_pkey"')
    expect(await guessTechniqueAction(good)).toEqual({ ok: true })
  })
  it('maps an RLS refusal (42501: own Shot, untagged, not a member, left, removed) to not_guessable', async () => {
    fails('42501', 'new row violates row-level security policy for table "technique_guesses"')
    expect(await guessTechniqueAction(good)).toEqual({ ok: false, error: 'not_guessable' })
  })
  it.each([['23514', 'check constraint'], ['23503', 'foreign key'], ['XX000', 'internal'], ['PGRST301', 'jwt'], ['', 'unknown']])('maps %s to server_error', async (code, message) => {
    fails(code, message)
    expect(await guessTechniqueAction(good)).toEqual({ ok: false, error: 'server_error' })
  })
  it('maps a thrown error (network) to server_error instead of throwing', async () => {
    db.throws = true
    expect(await guessTechniqueAction(good)).toEqual({ ok: false, error: 'server_error' })
  })
  it('returns only { ok } or { ok, error }: no database message, code, shot id or technique', async () => {
    fails('42501', `new row violates row-level security policy for shot ${SHOT_1}`)
    const r = await guessTechniqueAction(good)
    expect(Object.keys(r).sort()).toEqual(['error', 'ok'])
    expect(JSON.stringify(r)).not.toMatch(/violates|42501|row-level|portrait/)
  })
  it('logs no database message, shot id or technique', async () => {
    fails('XX000', `internal failure for ${SHOT_1} ${PORTRAIT}`)
    await guessTechniqueAction(good)
    const text = JSON.stringify(logged)
    expect(text).not.toContain(SHOT_1)
    expect(text).not.toContain(PORTRAIT)
    expect(text).not.toContain('internal failure')
  })
})
