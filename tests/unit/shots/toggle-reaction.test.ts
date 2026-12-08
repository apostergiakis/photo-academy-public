import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db, OTHER_ID, SHOT_A, USER_ID } from './support'

// E5: toggleReaction(prev, formData) is a public endpoint ('use server'), src/domains/shots/server/reactions.ts.
// Contract the implementer must match:
//   FormData fields: shotId (uuid), promptKey (must be a key of reactionPrompts()), on ('1' | '0'): the state the viewer
//     WANTS (design spec E5). Missing or any other value for `on` is invalid.
//   Result (ReactionState, src/domains/shots/domain/reactions.ts): { status: 'idle' | 'on' | 'off' | 'invalid' |
//     'unauthenticated' | 'gone' | 'error' }; on/off is the NEW pressed state; never database text.
//   Flow: instanceof FormData -> Zod -> key in the loaded set (else invalid) -> getUser() ->
//     on '1': insert { shot_id, prompt_key } ONLY (reactor_id is the column default), no .select() (return=minimal);
//       ok -> 'on' + revalidatePath; 23505 (already set) -> 'on'; 42501 (private, hidden, own or unshared Shot) -> 'gone'; other -> 'error'.
//     on '0': delete eq shot_id, eq prompt_key (RLS scopes it to own rows; NEVER eq reactor_id: that column has no
//       select grant, so filtering on it would fail) -> 'off' + revalidatePath (zero rows deleted is still 'off'); error -> 'error'.
//     Errors log the code only.
vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('./support')).db.client() }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), updateTag: vi.fn(), refresh: vi.fn() }))
vi.mock('@/domains/shots/server/reaction-prompts', () => ({
  reactionPrompts: async () => [
    { key: 'tell-me-more', label: 'Tell me more' },
    { key: 'sharp-eyes', label: 'Sharp eyes' },
  ],
}))

const { toggleReaction } = await import('@/domains/shots/server/reactions')
const { revalidatePath } = await import('next/cache')

const KEY = 'tell-me-more'
const form = (fields: Record<string, string>) => {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}
const run = (fd: unknown) => toggleReaction({ status: 'idle' }, fd as FormData)
const press = (over: Record<string, string> = {}) => form({ shotId: SHOT_A, promptKey: KEY, on: '1', ...over })
const unpress = (over: Record<string, string> = {}) => press({ on: '0', ...over })
const inserts = () => db.of('reactions', 'insert')
const deletes = () => db.of('reactions', 'delete')

beforeEach(() => {
  db.reset()
  db.results['reactions.insert'] = {}
  db.results['reactions.delete'] = {}
  vi.mocked(revalidatePath).mockClear()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe('toggleReaction: pressing a prompt (on=1)', () => {
  it('inserts only shot_id and prompt_key, answers on and revalidates', async () => {
    expect(await run(press())).toEqual({ status: 'on' })
    expect(inserts()).toHaveLength(1)
    expect(inserts()[0]!.payload).toEqual({ shot_id: SHOT_A, prompt_key: KEY })
    expect(db.calls.every((c) => c.table === 'reactions')).toBe(true)
    expect(deletes()).toEqual([])
    expect(revalidatePath).toHaveBeenCalled()
  })

  it('never chains select() on the insert (return=minimal)', async () => {
    await run(press())
    expect(inserts()[0]!.chain.some(([m]) => m === 'select')).toBe(false)
  })

  it('ignores a forged reactor id in the form: the insert carries no reactor_id', async () => {
    await run(press({ reactorId: OTHER_ID, reactor_id: OTHER_ID, user_id: OTHER_ID }))
    expect(inserts()[0]!.payload).toEqual({ shot_id: SHOT_A, prompt_key: KEY })
    expect(JSON.stringify(inserts()[0]!.payload)).not.toContain(OTHER_ID)
    expect(JSON.stringify(inserts()[0]!.payload)).not.toContain(USER_ID)
  })

  it('accepts every key of the loaded set', async () => {
    expect(await run(press({ promptKey: 'sharp-eyes' }))).toEqual({ status: 'on' })
    expect(inserts()[0]!.payload).toEqual({ shot_id: SHOT_A, prompt_key: 'sharp-eyes' })
  })

  it('23505 (already set) answers on, not an error, with no database text', async () => {
    db.results['reactions.insert'] = { error: { code: '23505', message: 'secret-db-text' } }
    const result = await run(press())
    expect(result).toEqual({ status: 'on' })
    expect(JSON.stringify(result)).not.toContain('secret-db-text')
    expect(console.error).not.toHaveBeenCalled()
  })

  it('42501 (private, hidden, own or unshared Shot) answers gone, with no database text and no revalidation', async () => {
    db.results['reactions.insert'] = { error: { code: '42501', message: 'secret-db-text' } }
    const result = await run(press())
    expect(result).toEqual({ status: 'gone' })
    expect(JSON.stringify(result)).not.toContain('secret-db-text')
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-db-text')
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it.each([['23514'], ['PGRST205'], ['XX000']])('error %s answers error, logging the code only, with no revalidation', async (code) => {
    db.results['reactions.insert'] = { error: { code, message: 'secret-db-text' } }
    const result = await run(press())
    expect(result).toEqual({ status: 'error' })
    expect(JSON.stringify(result)).not.toContain('secret-db-text')
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-db-text')
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).toContain(code)
    expect(revalidatePath).not.toHaveBeenCalled()
  })
})

describe('toggleReaction: releasing a prompt (on=0)', () => {
  it('deletes on shot_id and prompt_key only, answers off and revalidates', async () => {
    expect(await run(unpress())).toEqual({ status: 'off' })
    expect(deletes()).toHaveLength(1)
    const eqs = deletes()[0]!.chain.filter(([m]) => m === 'eq')
    expect(eqs).toEqual([['eq', 'shot_id', SHOT_A], ['eq', 'prompt_key', KEY]])
    expect(inserts()).toEqual([])
    expect(revalidatePath).toHaveBeenCalled()
  })

  it('never filters or selects reactor_id or created_at: they have no select grant', async () => {
    await run(unpress())
    expect(JSON.stringify(deletes()[0]!.chain)).not.toMatch(/reactor_id|created_at/)
  })

  it('a database error answers error, with no database text, and no revalidation', async () => {
    db.results['reactions.delete'] = { error: { code: 'XX000', message: 'secret-db-text' } }
    const result = await run(unpress())
    expect(result).toEqual({ status: 'error' })
    expect(JSON.stringify(result)).not.toContain('secret-db-text')
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('secret-db-text')
    expect(revalidatePath).not.toHaveBeenCalled()
  })
})

describe('toggleReaction: bad input never reaches the database', () => {
  it.each([
    ['not a FormData', { shotId: SHOT_A, promptKey: KEY, on: '1' }],
    ['null', null],
    ['no fields', form({})],
    ['no promptKey', form({ shotId: SHOT_A, on: '1' })],
    ['no shotId', form({ promptKey: KEY, on: '1' })],
    ['no on', form({ shotId: SHOT_A, promptKey: KEY })],
    ['on neither 1 nor 0', press({ on: 'yes' })],
    ['on as true', press({ on: 'true' })],
    ['on as 2', press({ on: '2' })],
    ['an empty on', press({ on: '' })],
    ['shotId not a uuid', press({ shotId: 'not-a-uuid' })],
    ['shotId with a path', press({ shotId: `${SHOT_A}/../x` })],
    ['a key outside the loaded set', press({ promptKey: 'hacker' })],
    ['a well-formed key outside the loaded set', press({ promptKey: 'not-in-the-file' })],
    ['a key in the wrong case', press({ promptKey: 'Tell-Me-More' })],
    ['a key with a trailing space', press({ promptKey: 'tell-me-more ' })],
    ['a malformed key', press({ promptKey: 'Bad Key' })],
    ['an oversized key', press({ promptKey: 'x'.repeat(10_000) })],
    ['empty key', press({ promptKey: '' })],
    ['a File as the key', (() => { const fd = press(); fd.set('promptKey', new File([KEY], KEY)); return fd })()],
    ['an unknown key when releasing', unpress({ promptKey: 'hacker' })],
  ])('%s answers invalid and makes no database call', async (_name, input) => {
    expect(await run(input)).toEqual({ status: 'invalid' })
    expect(db.calls).toEqual([])
    expect(revalidatePath).not.toHaveBeenCalled()
  })
})

describe('toggleReaction: authentication', () => {
  it.each([['pressing', press], ['releasing', unpress]])('answers unauthenticated when %s signed out, writes nothing, even though getSession holds a forged user', async (_n, make) => {
    db.reset(null)
    expect(await run(make())).toEqual({ status: 'unauthenticated' })
    expect(db.calls).toEqual([])
    expect(revalidatePath).not.toHaveBeenCalled()
  })
})
