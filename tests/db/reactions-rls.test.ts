import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { CHECK_VIOLATION, communityShot, expectNothingRead, PERMISSION_DENIED, UNIQUE_VIOLATION, uniqueSlug } from './shots-fixtures'

// E5 reactions (Blueprint 261016e). Red first: before the `reactions` migration there is no table, so every statement fails
// with a missing-relation error (PGRST205) instead of the result asserted here.
// Contract for the migration engineer:
//   public.reactions(shot_id uuid not null -> shots on delete cascade, reactor_id uuid not null default auth.uid() ->
//     auth.users on delete cascade, prompt_key text not null check (^[a-z0-9]+(-[a-z0-9]+)*$ and length <= 50),
//     created_at timestamptz not null default now(), primary key (shot_id, reactor_id, prompt_key)); RLS on.
//   select: the reactor reads own rows on shared, not hidden Shots; the Shot's owner reads every row on the own Shot.
//   insert with check: reactor_id = auth.uid() and the Shot is shared, not hidden and not own. delete: reactor_id = auth.uid().
//   Grants (revoke all first): select (shot_id, prompt_key), insert (shot_id, prompt_key), delete. Nothing on reactor_id or
//   created_at, no update, nothing to anon. The owner therefore never learns who reacted or when.
// Inserts never chain .select() (return=minimal). Access is asserted through anon-key clients; admin() arranges and reads
// the stored state back.
const SLUG = uniqueSlug('e5-reactions')
const KEY = 'sharp-eyes'
const KEY2 = 'tell-me-more'
const created: string[] = []
const mk = async (u: TestUser, shared = true) => {
  const id = await communityShot(u, { slug: SLUG, shared })
  created.push(id)
  return id
}
const react = (u: TestUser | null, shotId: string, key = KEY, extra: Record<string, unknown> = {}) =>
  (u ? u.client : anon()).from('reactions').insert({ shot_id: shotId, prompt_key: key, ...extra })
const seen = async (u: TestUser | null, shotId: string) => {
  const r = await (u ? u.client : anon()).from('reactions').select('shot_id, prompt_key').eq('shot_id', shotId).order('prompt_key')
  expect(r.error).toBeNull()
  return r.data
}
const stored = async (shotId: string) =>
  (await admin().from('reactions').select('shot_id, reactor_id, prompt_key').eq('shot_id', shotId).order('prompt_key')).data ?? []
/** Positive twin: B can react on a fresh shared Shot of A, so a refusal elsewhere is the policy and not a broken query. */
const twin = async () => expect((await react(b, await mk(a))).error).toBeNull()

let a: TestUser // owner of the Shots
let b: TestUser // reactor
let c: TestUser // other member

beforeAll(async () => {
  a = await makeUser()
  b = await makeUser()
  c = await makeUser()
})

afterAll(async () => {
  if (created.length) await admin().from('shots').delete().in('id', created) // reactions cascade
})

describe('reacting to a shared Shot', () => {
  it('B reacts to the shared Shot of A: the row is stored for B (reactor_id defaulted), with no returning', async () => {
    const id = await mk(a)
    const { error, data } = await react(b, id)
    expect(error).toBeNull()
    expect(data).toBeNull()
    expect(await stored(id)).toEqual([{ shot_id: id, reactor_id: b.id, prompt_key: KEY }])
  })

  it('A, the owner, reads the shot_id and prompt_key of the Reaction', async () => {
    const id = await mk(a)
    await react(b, id)
    expect(await seen(a, id)).toEqual([{ shot_id: id, prompt_key: KEY }])
  })

  it('B reads the own Reaction on the Everyone Shot', async () => {
    const id = await mk(a)
    await react(b, id)
    expect(await seen(b, id)).toEqual([{ shot_id: id, prompt_key: KEY }])
  })

  it('C, another member, reads nothing, while A and B read the row', async () => {
    const id = await mk(a)
    await react(b, id)
    expect(await seen(a, id)).toHaveLength(1) // positive twin
    expect(await seen(b, id)).toHaveLength(1)
    expect(await seen(c, id)).toEqual([])
  })

  it('a signed-out client reads nothing (42501 or [])', async () => {
    const id = await mk(a)
    await react(b, id)
    expectNothingRead(await anon().from('reactions').select('shot_id, prompt_key').eq('shot_id', id))
    expectNothingRead(await anon().from('reactions').select('prompt_key'))
  })

  it('C reacting to the same Shot does not show C Reaction to B, and B sees only own prompts', async () => {
    const id = await mk(a)
    await react(b, id, KEY)
    expect((await react(c, id, KEY2)).error).toBeNull()
    expect(await seen(b, id)).toEqual([{ shot_id: id, prompt_key: KEY }])
    expect(await seen(c, id)).toEqual([{ shot_id: id, prompt_key: KEY2 }])
    expect((await seen(a, id))?.map((r) => r.prompt_key)).toEqual([KEY, KEY2].sort())
  })

  it('a 50 character key in the format is accepted (the limit is inclusive)', async () => {
    const id = await mk(a)
    const key = `a${'b'.repeat(47)}-c`
    expect(key).toHaveLength(50)
    expect((await react(b, id, key)).error).toBeNull()
  })
})

describe('the owner and the reactor never read who reacted or when', () => {
  let id: string
  beforeAll(async () => {
    id = await mk(a)
    expect((await react(b, id)).error).toBeNull()
    expect(await seen(a, id)).toHaveLength(1) // prompt_key and shot_id are granted: the policy may use reactor_id without a grant on it
  })

  it.each(['reactor_id', 'created_at', 'shot_id, reactor_id', 'prompt_key, created_at', '*'])('A selecting %s is refused with 42501', async (cols) => {
    const r = await a.client.from('reactions').select(cols).eq('shot_id', id)
    expect(r.error?.code).toBe(PERMISSION_DENIED)
    expect(r.data).toBeNull()
  })

  it.each(['reactor_id', 'created_at', '*'])('B (the reactor) selecting %s is refused with 42501', async (cols) => {
    expect((await b.client.from('reactions').select(cols).eq('shot_id', id)).error?.code).toBe(PERMISSION_DENIED)
  })

  it.each(['reactor_id', 'created_at'])('C selecting %s gets 42501 or nothing, and a filter on %s is refused too', async (col) => {
    expectNothingRead(await c.client.from('reactions').select(col))
    // A filter reads the column as well: it must not become an oracle for who reacted.
    const probe = await a.client.from('reactions').select('prompt_key').eq(col, col === 'reactor_id' ? b.id : '2020-01-01T00:00:00Z')
    expect(probe.error?.code).toBe(PERMISSION_DENIED)
  })

  it.each(['reactor_id', 'created_at'])('A ordering by %s is refused with 42501: sort order must not leak who or when', async (col) => {
    const r = await a.client.from('reactions').select('prompt_key').eq('shot_id', id).order(col)
    expect(r.error?.code).toBe(PERMISSION_DENIED)
    expect(r.data).toBeNull()
  })

  it('anon selecting reactor_id is refused or empty', async () => {
    expectNothingRead(await anon().from('reactions').select('reactor_id'))
  })
})

describe('who may not react', () => {
  it('B cannot react to a private Shot (42501)', async () => {
    const id = await mk(a, false)
    await twin()
    expect((await react(b, id)).error?.code).toBe(PERMISSION_DENIED)
    expect(await stored(id)).toEqual([])
  })

  it('B cannot react to a hidden Shot (42501), even though it is still shared', async () => {
    const id = await mk(a)
    expect((await admin().from('shots').update({ is_hidden: true }).eq('id', id)).error).toBeNull() // arrange: what a report does
    await twin()
    expect((await react(b, id)).error?.code).toBe(PERMISSION_DENIED)
    expect(await stored(id)).toEqual([])
  })

  it('A cannot react to the own shared Shot (42501)', async () => {
    const id = await mk(a)
    await twin()
    expect((await react(a, id)).error?.code).toBe(PERMISSION_DENIED)
    expect(await stored(id)).toEqual([])
  })

  it('B cannot react after A unshares the Shot (42501)', async () => {
    const id = await mk(a)
    expect((await a.client.from('shots').update({ is_shared: false }).eq('id', id)).error).toBeNull()
    await twin()
    expect((await react(b, id)).error?.code).toBe(PERMISSION_DENIED)
    expect(await stored(id)).toEqual([])
  })

  it('a signed-out client cannot react (42501)', async () => {
    const id = await mk(a)
    await twin()
    expect((await react(null, id)).error?.code).toBe(PERMISSION_DENIED)
    expect(await stored(id)).toEqual([])
  })

  it('a Shot id that does not exist cannot be reacted to (42501)', async () => {
    await twin()
    expect((await react(b, crypto.randomUUID())).error?.code).toBe(PERMISSION_DENIED)
  })
})

describe('what a Reaction may carry', () => {
  it.each([
    ['a space and capitals', 'Bad Key'],
    ['51 characters', 'a'.repeat(51)],
    ['an empty string', ''],
    ['a leading dash', '-lead'],
    ['a trailing dash', 'trail-'],
    ['a double dash', 'double--dash'],
    ['upper case', 'UPPER'],
    ['an underscore', 'snake_case'],
    ['a trailing space', 'sharp-eyes '],
    ['a newline', 'sharp\neyes'],
    ['5,000 characters', 'x'.repeat(5000)],
  ])('a key with %s is refused with 23514 and stores nothing', async (_name, key) => {
    const id = await mk(a)
    await twin()
    expect((await react(b, id, key)).error?.code).toBe(CHECK_VIOLATION)
    expect(await stored(id)).toEqual([])
  })

  it('a missing or null prompt_key is refused', async () => {
    const id = await mk(a)
    await twin()
    expect((await b.client.from('reactions').insert({ shot_id: id })).error).not.toBeNull()
    expect((await b.client.from('reactions').insert({ shot_id: id, prompt_key: null })).error).not.toBeNull()
    expect(await stored(id)).toEqual([])
  })

  it('a forged reactor_id (another user) is refused with 42501, and so is naming oneself: the default is the only source', async () => {
    const id = await mk(a)
    await twin()
    expect((await react(b, id, KEY, { reactor_id: c.id })).error?.code).toBe(PERMISSION_DENIED)
    expect((await react(b, id, KEY, { reactor_id: b.id })).error?.code).toBe(PERMISSION_DENIED)
    expect(await stored(id)).toEqual([])
  })

  it('a reactor writing created_at on insert is refused with 42501', async () => {
    const id = await mk(a)
    await twin()
    expect((await react(b, id, KEY, { created_at: '2020-01-01T00:00:00Z' })).error?.code).toBe(PERMISSION_DENIED)
    expect(await stored(id)).toEqual([])
  })

  it('the same Reaction twice is a unique violation (23505) and one row stays; another prompt is fine', async () => {
    const id = await mk(a)
    expect((await react(b, id)).error).toBeNull()
    expect((await react(b, id)).error?.code).toBe(UNIQUE_VIOLATION)
    expect(await stored(id)).toHaveLength(1)
    expect((await react(b, id, KEY2)).error).toBeNull() // twin
    expect(await stored(id)).toHaveLength(2)
  })

  it('a reactor cannot update a Reaction: no update grant (42501), the row is unchanged', async () => {
    const id = await mk(a)
    await react(b, id)
    expect((await b.client.from('reactions').update({ prompt_key: KEY2 }).eq('shot_id', id)).error?.code).toBe(PERMISSION_DENIED)
    expect((await a.client.from('reactions').update({ prompt_key: KEY2 }).eq('shot_id', id)).error?.code).toBe(PERMISSION_DENIED)
    expect(await stored(id)).toEqual([{ shot_id: id, reactor_id: b.id, prompt_key: KEY }])
  })
})

describe('unsharing or hiding the Shot', () => {
  it('after A unshares, B reads nothing of the own Reaction while A still reads it; sharing again brings it back for B', async () => {
    const id = await mk(a)
    await react(b, id)
    expect(await seen(b, id)).toHaveLength(1) // positive twin
    expect((await a.client.from('shots').update({ is_shared: false }).eq('id', id)).error).toBeNull()
    expect(await seen(b, id)).toEqual([])
    expect(await seen(a, id)).toEqual([{ shot_id: id, prompt_key: KEY }])
    expect(await seen(c, id)).toEqual([])
    expect((await a.client.from('shots').update({ is_shared: true }).eq('id', id)).error).toBeNull()
    expect(await seen(b, id)).toHaveLength(1)
  })

  it('after the Shot is hidden, B reads nothing of the own Reaction while A still reads it', async () => {
    const id = await mk(a)
    await react(b, id)
    expect(await seen(b, id)).toHaveLength(1)
    expect((await admin().from('shots').update({ is_hidden: true }).eq('id', id)).error).toBeNull()
    expect(await seen(b, id)).toEqual([])
    expect(await seen(a, id)).toEqual([{ shot_id: id, prompt_key: KEY }])
    expect(await seen(c, id)).toEqual([])
  })

  it('A can still read the Reactions on the own Shot after the Shot is private again, and a Reaction on a private Shot is visible to nobody else', async () => {
    const id = await mk(a)
    await react(b, id)
    await react(c, id, KEY2)
    await a.client.from('shots').update({ is_shared: false }).eq('id', id)
    expect((await seen(a, id))?.map((r) => r.prompt_key)).toEqual([KEY, KEY2].sort())
    expect(await seen(b, id)).toEqual([])
    expect(await seen(c, id)).toEqual([])
  })
})

describe('retracting a Reaction', () => {
  it('B deletes the own Reaction: gone for A and B, the other prompt stays', async () => {
    const id = await mk(a)
    await react(b, id, KEY)
    await react(b, id, KEY2)
    expect(await seen(a, id)).toHaveLength(2) // positive twin
    const { error } = await b.client.from('reactions').delete().eq('shot_id', id).eq('prompt_key', KEY)
    expect(error).toBeNull()
    expect(await stored(id)).toEqual([{ shot_id: id, reactor_id: b.id, prompt_key: KEY2 }])
    expect(await seen(a, id)).toEqual([{ shot_id: id, prompt_key: KEY2 }])
  })

  it('after A unshares, B delete removes nothing (the row is invisible to B), without error; after re-share B can retract', async () => {
    const id = await mk(a)
    await react(b, id)
    await a.client.from('shots').update({ is_shared: false }).eq('id', id)
    expect((await b.client.from('reactions').delete().eq('shot_id', id).eq('prompt_key', KEY)).error).toBeNull()
    expect(await stored(id)).toEqual([{ shot_id: id, reactor_id: b.id, prompt_key: KEY }])
    expect(await seen(a, id)).toEqual([{ shot_id: id, prompt_key: KEY }])
    await a.client.from('shots').update({ is_shared: true }).eq('id', id)
    expect((await b.client.from('reactions').delete().eq('shot_id', id).eq('prompt_key', KEY)).error).toBeNull()
    expect(await stored(id)).toEqual([])
  })

  it('C cannot delete the Reaction of B (nothing deleted, A still reads it); nor can A, nor anon', async () => {
    const id = await mk(a)
    await react(b, id)
    expect((await b.client.from('reactions').select('prompt_key').eq('shot_id', id)).data).toHaveLength(1) // twin: the row exists
    for (const client of [c.client, a.client, anon()]) {
      const res = await client.from('reactions').delete().eq('shot_id', id).eq('prompt_key', KEY)
      if (res.error) expect(res.error.code).toBe(PERMISSION_DENIED)
    }
    expect(await seen(a, id)).toEqual([{ shot_id: id, prompt_key: KEY }])
    expect(await stored(id)).toEqual([{ shot_id: id, reactor_id: b.id, prompt_key: KEY }])
  })

  it('B cannot delete the Reaction of A on another Shot, with or without a shot filter', async () => {
    const other = await mk(c)
    expect((await react(a, other)).error).toBeNull()
    for (const q of [
      b.client.from('reactions').delete().eq('shot_id', other).eq('prompt_key', KEY),
      b.client.from('reactions').delete().eq('prompt_key', KEY),
    ]) {
      const res = await q
      if (res.error) expect(res.error.code).toBe(PERMISSION_DENIED)
    }
    expect(await stored(other)).toEqual([{ shot_id: other, reactor_id: a.id, prompt_key: KEY }])
  })

  it('B bulk-deleting by prompt_key removes only the own Reactions, not those of C on the same prompt', async () => {
    const id = await mk(a)
    await react(b, id)
    await react(c, id)
    expect((await b.client.from('reactions').delete().eq('prompt_key', KEY)).error).toBeNull()
    expect(await stored(id)).toEqual([{ shot_id: id, reactor_id: c.id, prompt_key: KEY }])
  })
})

describe('deleting the Shot', () => {
  it('removes its Reactions (cascade), so nothing dangles', async () => {
    const id = await mk(a)
    await react(b, id)
    expect(await stored(id)).toHaveLength(1)
    expect((await a.client.from('shots').delete().eq('id', id)).error).toBeNull()
    expect(await stored(id)).toEqual([])
  })
})
