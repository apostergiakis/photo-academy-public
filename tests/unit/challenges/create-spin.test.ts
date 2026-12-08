import { beforeEach, describe, expect, it, vi } from 'vitest'
import { spinBodySchema, toSpinRow } from '@/domains/challenges/domain/spin-body'
import { db, OTHER_ID, USER_ID } from '../shots/support'

// Red first: challenges/server/spins.ts, challenges/domain/spin-body.ts and src/app/api/spins/route.ts do not exist.
// Contract (S4): createSpin returns { ok: true; id } | { ok: false; error } with error one of unauthenticated |
// invalid | forbidden | unknown_prompt | rate_limited | server_error. The route maps them to 401 / 400 / 403 / 400 /
// 429 / 500, answers 200 { id } on success and 403 { error: 'forbidden' } for a cross-origin request.
// Supabase is the recording stub from tests/unit/shots/support.ts; the catalog is stubbed (S1 loads it from content/).
vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('../shots/support')).db.client() }))

const catalog = vi.hoisted(() => {
  const prompts = (deck: string, items: [string, string, string?, string?][]) =>
    items.map(([key, text, phoneText, lessonSlug]) => ({ key, text, ...(phoneText ? { phoneText } : {}), ...(lessonSlug ? { lessonSlug } : {}) }))
  return {
    decks: [
      { slug: 'subjects', title: 'Subjects', kind: 'prompt', summary: 's', prompts: prompts('subjects', [['red', 'Something red', 'Find red with your phone']]) },
      { slug: 'find-it', title: 'Find it', kind: 'prompt', summary: 's', prompts: prompts('find-it', [['alpha--first', 'Find First in the wild', undefined, 'alpha/first']]) },
      { slug: 'modifiers', title: 'Modifiers', kind: 'modifier', summary: 's', prompts: prompts('modifiers', [['from-low', 'From a low angle']]) },
    ],
  }
})
vi.mock('@/domains/challenges/server/builtin-decks', () => ({ loadBuiltinDecks: vi.fn(async () => catalog.decks) }))
// loadCatalog may be sync or async in the implementation: the stub is awaitable either way.
vi.mock('@/domains/learning/server/catalog', () => ({ loadCatalog: vi.fn(async () => ({ lessons: [{ slug: 'alpha/first', title: 'First' }] })) }))

const { createSpin, recentSpins, spinDetail } = await import('@/domains/challenges/server/spins')
const route = await import('@/app/api/spins/route')

const SPIN_ID = '33333333-3333-4333-8333-333333333333'
const USER_PROMPT = '44444444-4444-4444-8444-444444444444'
const body = (over: Record<string, unknown> = {}) => ({
  id: SPIN_ID,
  owner: USER_ID,
  promptRef: 'subjects/red',
  promptText: 'Something red',
  spunAt: new Date().toISOString(),
  ...over,
})
const twist = { modifierRef: 'modifiers/from-low', modifierText: 'From a low angle' }
const upserts = () => db.of('spins', 'upsert')

beforeEach(() => db.reset())

describe('createSpin: authentication, owner and input', () => {
  it('refuses without a verified user (getUser) and writes nothing', async () => {
    db.user = null
    expect(await createSpin(body())).toEqual({ ok: false, error: 'unauthenticated' })
    expect(upserts()).toHaveLength(0)
  })

  it('refuses a body whose owner is another user (DL-0019): forbidden, nothing written', async () => {
    expect(await createSpin(body({ owner: OTHER_ID }))).toEqual({ ok: false, error: 'forbidden' })
    expect(upserts()).toHaveLength(0)
  })

  it.each([
    ['null', null],
    ['not an object', 'spin'],
    ['id not a uuid', body({ id: 'x' })],
    ['promptRef over 200 characters', body({ promptRef: `subjects/${'a'.repeat(192)}` })],
    ['promptText whitespace only', body({ promptText: '   ' })],
    ['a half modifier pair', body({ modifierRef: 'modifiers/from-low' })],
    ['an extra key', body({ extra: 1 })],
    ['timer before the spin', body({ timerEndsAt: '2020-01-01T00:00:00Z' })],
  ])('rejects %s as invalid and writes nothing', async (_name, input) => {
    expect(await createSpin(input)).toEqual({ ok: false, error: 'invalid' })
    expect(upserts()).toHaveLength(0)
  })
})

describe('createSpin: built-in refs are checked against the catalog (no impersonating a built-in Prompt)', () => {
  it.each([
    ['an unknown key in a known deck', body({ promptRef: 'subjects/purple', promptText: 'Something purple' })],
    ['an unknown deck', body({ promptRef: 'nowhere/red' })],
    ['a text that does not match the ref', body({ promptText: 'Something blue' })],
    ['the text of another Prompt under this ref', body({ promptRef: 'find-it/alpha--first' })],
    ['an unknown modifier ref', body({ modifierRef: 'modifiers/nope', modifierText: 'From a low angle' })],
    ['a modifier text that does not match its ref', body({ ...twist, modifierText: 'From a high angle' })],
    ['a catalog text with different case', body({ promptText: 'something red' })],
  ])('rejects %s as unknown_prompt and writes nothing', async (_name, input) => {
    expect(await createSpin(input)).toEqual({ ok: false, error: 'unknown_prompt' })
    expect(upserts()).toHaveLength(0)
  })

  it('accepts the catalog text, the phoneText, a lesson Prompt and a built-in twist (positive twins)', async () => {
    for (const input of [
      body(),
      body({ promptText: 'Find red with your phone' }),
      body({ promptRef: 'find-it/alpha--first', promptText: 'Find First in the wild' }),
      body(twist),
    ]) {
      db.reset()
      expect(await createSpin(input)).toEqual({ ok: true, id: SPIN_ID })
      expect(upserts()).toHaveLength(1)
    }
  })

  it('accepts the text padded with spaces, because the schema trims it before the catalog comparison', async () => {
    expect(await createSpin(body({ promptText: '  Something red  ' }))).toEqual({ ok: true, id: SPIN_ID })
  })

  it('does not catalog-check a user Prompt (uuid ref): any own text is accepted', async () => {
    expect(await createSpin(body({ promptRef: USER_PROMPT, promptText: 'My own prompt' }))).toEqual({ ok: true, id: SPIN_ID })
    expect(await createSpin(body({ ...twist, modifierRef: USER_PROMPT, modifierText: 'My own twist' }))).toEqual({ ok: true, id: SPIN_ID })
  })
})

describe('createSpin: the write', () => {
  it('upserts exactly toSpinRow(body) into spins with onConflict id and ignoreDuplicates', async () => {
    const input = body({ ...twist, timerEndsAt: new Date(Date.now() + 15 * 60_000).toISOString() })
    expect(await createSpin(input)).toEqual({ ok: true, id: SPIN_ID })
    expect(upserts()).toHaveLength(1)
    expect(upserts()[0]?.payload).toEqual(toSpinRow(spinBodySchema.parse(input)))
    expect(upserts()[0]?.chain[0]).toEqual(['upsert', toSpinRow(spinBodySchema.parse(input)), { onConflict: 'id', ignoreDuplicates: true }])
  })

  it('the row names the verified user as owner_id', async () => {
    await createSpin(body())
    expect(upserts()[0]?.payload).toMatchObject({ id: SPIN_ID, owner_id: USER_ID })
  })

  it('repeating the same body is ok both times (an idempotent retry, one row on the server)', async () => {
    expect(await createSpin(body())).toEqual({ ok: true, id: SPIN_ID })
    expect(await createSpin(body())).toEqual({ ok: true, id: SPIN_ID })
    expect(upserts().map((c) => c.chain[0]?.[2])).toEqual(Array(2).fill({ onConflict: 'id', ignoreDuplicates: true }))
  })

  it.each([
    ['53400 (hourly limit)', '53400', 'rate_limited'],
    ['23514 (CHECK: bounds, never retry)', '23514', 'invalid'],
    ['42501 (RLS or grant)', '42501', 'forbidden'],
    ['08006 (connection)', '08006', 'server_error'],
    ['an error without a code', undefined, 'server_error'],
  ])('maps the DB error %s to %s and leaks no message', async (_name, code, error) => {
    db.results['spins.upsert'] = { error: { code, message: 'secret sql detail: relation spins' } }
    expect(await createSpin(body())).toEqual({ ok: false, error })
  })
})

// --- the route ---------------------------------------------------------------------------------------------------

const post = (opts: { origin?: string | null; body?: string } = {}) => {
  const origin = opts.origin === undefined ? 'http://localhost:3000' : opts.origin
  return new Request('http://localhost:3000/api/spins', {
    method: 'POST',
    headers: { host: 'localhost:3000', 'content-type': 'application/json', ...(origin ? { origin } : {}) },
    body: opts.body ?? JSON.stringify(body()),
  })
}

describe('POST /api/spins', () => {
  it.each(['https://evil.example', 'http://localhost:3001', 'null', 'not a url', null])(
    'a request with Origin %j is refused with 403 {error:"forbidden"} before any work',
    async (origin) => {
      const res = await route.POST(post({ origin }))
      expect(res.status).toBe(403)
      expect(await res.json()).toEqual({ error: 'forbidden' })
      expect(db.calls).toHaveLength(0)
    },
  )

  it('answers 403 before parsing a malformed body when the origin is foreign', async () => {
    const res = await route.POST(post({ origin: 'https://evil.example', body: '{not json' }))
    expect(res.status).toBe(403)
    expect(db.calls).toHaveLength(0)
  })

  it.each(['{not json', '', 'undefined'])('bad JSON %j answers 400 {error:"invalid"} and writes nothing', async (raw) => {
    const res = await route.POST(post({ body: raw }))
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'invalid' })
    expect(upserts()).toHaveLength(0)
  })

  it('answers 200 { id } on success, with no ok flag and no row echoed', async () => {
    const res = await route.POST(post())
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ id: SPIN_ID })
    expect(upserts()).toHaveLength(1)
  })

  it('a repeated POST with the same id answers 200 { id } again', async () => {
    expect((await route.POST(post())).status).toBe(200)
    const again = await route.POST(post())
    expect(again.status).toBe(200)
    expect(await again.json()).toEqual({ id: SPIN_ID })
  })

  it('maps unauthenticated to 401', async () => {
    db.user = null
    const res = await route.POST(post())
    expect([res.status, await res.json()]).toEqual([401, { error: 'unauthenticated' }])
  })

  it('maps a foreign owner to 403', async () => {
    const res = await route.POST(post({ body: JSON.stringify(body({ owner: OTHER_ID })) }))
    expect([res.status, await res.json()]).toEqual([403, { error: 'forbidden' }])
    expect(upserts()).toHaveLength(0)
  })

  it('maps an unknown built-in ref to 400 unknown_prompt', async () => {
    const res = await route.POST(post({ body: JSON.stringify(body({ promptText: 'Something blue' })) }))
    expect([res.status, await res.json()]).toEqual([400, { error: 'unknown_prompt' }])
  })

  it.each([
    ['53400', 429, 'rate_limited'],
    ['23514', 400, 'invalid'],
    ['42501', 403, 'forbidden'],
    ['XX000', 500, 'server_error'],
  ])('maps the DB error %s to %i %s with a generic body only', async (code, status, error) => {
    db.results['spins.upsert'] = { error: { code, message: 'secret sql detail' } }
    const res = await route.POST(post())
    expect([res.status, await res.json()]).toEqual([status, { error }])
  })

  // Contract pin: the route rejects whatever the shared schema rejects (one schema for the client and the route).
  it.each([
    ['id not a uuid', { id: 'x' }],
    ['promptRef over 200 characters', { promptRef: `subjects/${'a'.repeat(192)}` }],
    ['malformed promptRef', { promptRef: 'a/b/c' }],
    ['whitespace-only promptText', { promptText: '  ' }],
    ['promptText of 121 characters', { promptText: 'x'.repeat(121) }],
    ['a half modifier pair', { modifierText: 'From a low angle' }],
    ['timerEndsAt before spunAt', { timerEndsAt: '2020-01-01T00:00:00Z' }],
    ['timerEndsAt more than 24 h after spunAt', { timerEndsAt: new Date(Date.now() + 25 * 3_600_000).toISOString() }],
    ['a non-ISO spunAt', { spunAt: 'yesterday' }],
    ['an extra key', { created_at: '2020-01-01T00:00:00Z' }],
  ])('rejects %s with 400 invalid, exactly as the schema does', async (_name, over) => {
    const input = body(over)
    expect(spinBodySchema.safeParse(input).success).toBe(false)
    const res = await route.POST(post({ body: JSON.stringify(input) }))
    expect([res.status, await res.json()]).toEqual([400, { error: 'invalid' }])
    expect(upserts()).toHaveLength(0)
  })
})

// --- recentSpins and spinDetail (S4 rework: characterisation of the reads) ---------------------------------------------

describe('recentSpins', () => {
  const rows = [{ id: SPIN_ID, prompt_ref: 'subjects/red', prompt_text: 'Something red', modifier_ref: null, modifier_text: null, spun_at: '2026-10-17T10:00:00Z', timer_ends_at: null }]
  const read = () => db.of('spins', 'select')[0]

  it('returns the rows the user can read', async () => {
    db.results['spins.select'] = { rows }
    expect(await recentSpins()).toEqual(rows)
  })

  it('orders by spun_at, newest first, and limits to 20 by default', async () => {
    await recentSpins()
    expect(read()?.chain).toContainEqual(['order', 'spun_at', { ascending: false }])
    expect(read()?.chain).toContainEqual(['limit', 20])
  })

  it('applies the limit it is given', async () => {
    await recentSpins(5)
    expect(read()?.chain).toContainEqual(['limit', 5])
    expect(read()?.chain.filter(([m]) => m === 'limit')).toHaveLength(1)
  })

  it('reads the spins table with no owner filter of its own (RLS scopes it) and never selects owner_id', async () => {
    await recentSpins()
    expect(read()?.table).toBe('spins')
    expect(read()?.chain.some(([m]) => m === 'eq')).toBe(false)
    const columns = read()?.chain.find(([m]) => m === 'select')?.[1] as string
    expect(columns.split(',').map((c) => c.trim())).toEqual(
      expect.arrayContaining(['id', 'prompt_ref', 'prompt_text', 'modifier_ref', 'modifier_text', 'spun_at', 'timer_ends_at']),
    )
    expect(columns).not.toContain('owner_id')
  })

  it('throws when the read fails, so the page can show "Couldn\'t load your recent spins", without the DB message', async () => {
    db.results['spins.select'] = { error: { code: 'XX000', message: 'secret sql detail: relation spins' } }
    const err = await recentSpins().then(() => null, (e: Error) => e)
    expect(err).toBeInstanceOf(Error)
    expect(err?.message).not.toContain('secret sql detail')
  })
})

describe('spinDetail', () => {
  const row = { id: SPIN_ID, prompt_ref: 'subjects/red', prompt_text: 'Something red', modifier_ref: null, modifier_text: null, spun_at: '2026-10-17T10:00:00Z', timer_ends_at: null }
  const read = () => db.of('spins', 'select')[0]

  it('returns the row for the id', async () => {
    db.results['spins.select'] = { rows: [row] }
    expect(await spinDetail(SPIN_ID)).toEqual(row)
    expect(read()?.chain).toContainEqual(['eq', 'id', SPIN_ID])
  })

  it('returns null when there is no row (absent, or not the user\'s under RLS), not an error', async () => {
    db.results['spins.select'] = { rows: [] }
    expect(await spinDetail(SPIN_ID)).toBeNull()
  })

  it('never selects owner_id', async () => {
    await spinDetail(SPIN_ID)
    expect(read()?.chain.find(([m]) => m === 'select')?.[1] as string).not.toContain('owner_id')
  })

  it('throws when the read fails, without the DB message', async () => {
    db.results['spins.select'] = { error: { code: 'XX000', message: 'secret sql detail: relation spins' } }
    const err = await spinDetail(SPIN_ID).then(() => null, (e: Error) => e)
    expect(err).toBeInstanceOf(Error)
    expect(err?.message).not.toContain('secret sql detail')
  })
})
