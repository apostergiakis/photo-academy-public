import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../shots/support'

// S5 characterisation (passes on the existing code by design): `spinPrompts(ids)` names the spins a shot is linked to
// in the lightbox. Access control is RLS on the user client (tests/db/spins-rls.test.ts proves another user's spins
// come back empty); here: input handling, the one query, the error path.
vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('../shots/support')).db.client() }))

const { spinPrompts } = await import('@/domains/challenges/server/spins')

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`
const spinQueries = () => db.of('spins', 'select')

beforeEach(() => db.reset())

describe('spinPrompts: input', () => {
  it.each([
    [[]],
    [['not-a-uuid']],
    [[id(1), 'x']],
    [[id(1), "'; drop table spins;--"]],
    [Array.from({ length: 11 }, (_, i) => id(i + 1))],
    ['composition/follow-me'],
    [null],
    [undefined],
    [{ 0: id(1) }],
  ])('returns [] without querying for the input %j', async (input) => {
    expect(await spinPrompts(input as never)).toEqual([])
    expect(db.calls).toHaveLength(0)
  })
  it('accepts exactly ten ids (a shot has at most ten links)', async () => {
    const ids = Array.from({ length: 10 }, (_, i) => id(i + 1))
    db.results['spins.select'] = { rows: [] }
    await spinPrompts(ids)
    expect(spinQueries()[0]?.chain).toContainEqual(['in', 'id', ids])
  })
})

describe('spinPrompts: query and result', () => {
  it('makes one select on spins through the user client, by id, asking only for id and prompt_text', async () => {
    db.results['spins.select'] = { rows: [] }
    await spinPrompts([id(1), id(2)])
    expect(spinQueries()).toHaveLength(1)
    expect(db.calls).toHaveLength(1)
    expect(spinQueries()[0]?.chain).toContainEqual(['select', 'id, prompt_text'])
    expect(spinQueries()[0]?.chain).toContainEqual(['in', 'id', [id(1), id(2)]])
  })
  it('maps the rows RLS returned to { id, prompt }; an id it did not return is simply absent', async () => {
    db.results['spins.select'] = { rows: [{ id: id(1), prompt_text: 'Something red' }] } // id(2) is another user's
    expect(await spinPrompts([id(1), id(2)])).toEqual([{ id: id(1), prompt: 'Something red' }])
  })
  it('throws with the error code only when the read fails', async () => {
    db.results['spins.select'] = { error: { code: 'XX000', message: 'secret-db-text' } }
    const err = await spinPrompts([id(1)]).catch((e: unknown) => e)
    expect(err).toBeInstanceOf(Error)
    expect((err as Error).message).toContain('XX000')
    expect((err as Error).message).not.toContain('secret-db-text')
  })
})
