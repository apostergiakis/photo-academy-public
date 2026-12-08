import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MAX_DECK_NAME_LENGTH, MAX_PROMPT_TEXT_LENGTH } from '@/domains/challenges/domain/limits'
import { db, OTHER_ID, USER_ID } from '../shots/support'

// Red first (S6): challenges/server/deck-actions.ts is a throwing stub. Every action is a public endpoint, so each
// one runs Zod first (no DB call on bad input), then getUser() (never the cookie session, which is forged here),
// then writes through the user's own client; access control stays in RLS, so another user's id matches 0 rows.
// copyBuiltinDeck is pinned separately in copy-deck.test.ts. Supabase is the recording stub from ../shots/support.
vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('../shots/support')).db.client() }))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), updateTag: vi.fn(), refresh: vi.fn() }))

const actions = await import('@/domains/challenges/server/deck-actions')
const { revalidatePath } = await import('next/cache')

const DECK = '33333333-3333-4333-8333-333333333333'
const PROMPT = '44444444-4444-4444-8444-444444444444'
const NEW_ID = '55555555-5555-4555-8555-555555555555'

type Out = { ok: boolean; error?: string; id?: string }
/** One row per action: a valid input, the one query it must send, the write's table.op key, and its success shape. */
const ACTIONS: {
  name: string
  run: (input: unknown) => Promise<Out>
  valid: Record<string, unknown>
  write: { table: string; op: string; payload: unknown; eq: [string, unknown] }
  returnsId: boolean
  /** Rows the write returns on success (update/delete use .select('id'); insert .select('id').single()). */
  rows: unknown[]
}[] = [
  {
    name: 'createDeck',
    run: actions.createDeck,
    valid: { name: 'Things in my neighbourhood', kind: 'prompt' },
    write: { table: 'decks', op: 'insert', payload: { owner_id: USER_ID, name: 'Things in my neighbourhood', kind: 'prompt' }, eq: ['', ''] },
    returnsId: true,
    rows: [{ id: NEW_ID }],
  },
  {
    name: 'renameDeck',
    run: actions.renameDeck,
    valid: { deckId: DECK, name: 'Renamed' },
    write: { table: 'decks', op: 'update', payload: { name: 'Renamed' }, eq: ['id', DECK] },
    returnsId: false,
    rows: [{ id: DECK }],
  },
  {
    name: 'deleteDeck',
    run: actions.deleteDeck,
    valid: { deckId: DECK },
    write: { table: 'decks', op: 'delete', payload: undefined, eq: ['id', DECK] },
    returnsId: false,
    rows: [{ id: DECK }],
  },
  {
    name: 'addPrompt',
    run: actions.addPrompt,
    valid: { deckId: DECK, text: 'A door with character' },
    write: { table: 'prompts', op: 'insert', payload: { deck_id: DECK, text: 'A door with character', position: 0 }, eq: ['', ''] },
    returnsId: true,
    rows: [{ id: NEW_ID }],
  },
  {
    name: 'editPrompt',
    run: actions.editPrompt,
    valid: { promptId: PROMPT, text: 'Edited text' },
    write: { table: 'prompts', op: 'update', payload: { text: 'Edited text' }, eq: ['id', PROMPT] },
    returnsId: false,
    rows: [{ id: PROMPT }],
  },
  {
    name: 'removePrompt',
    run: actions.removePrompt,
    valid: { promptId: PROMPT },
    write: { table: 'prompts', op: 'delete', payload: undefined, eq: ['id', PROMPT] },
    returnsId: false,
    rows: [{ id: PROMPT }],
  },
]
const byName = (name: string) => ACTIONS.find((a) => a.name === name)!

let logged: unknown[][]
beforeEach(() => {
  db.reset()
  vi.mocked(revalidatePath).mockClear()
  logged = []
  for (const m of ['error', 'warn', 'log', 'info'] as const) vi.spyOn(console, m).mockImplementation((...a) => void logged.push(a))
})
afterEach(() => vi.restoreAllMocks())

/** Arranges the success result of an action's write; addPrompt also reads the deck's current max position first. */
function arrange(a: (typeof ACTIONS)[number], opts: { maxPositions?: number[] } = {}) {
  db.results[`${a.write.table}.${a.write.op}`] = { rows: a.rows }
  if (a.name === 'addPrompt') db.results['prompts.select'] = { rows: (opts.maxPositions ?? []).map((position) => ({ position })) }
}
const writes = () => db.calls.filter((c) => c.op === 'insert' || c.op === 'update' || c.op === 'delete')
const failWith = (a: (typeof ACTIONS)[number], code: string, message = 'db message') => {
  arrange(a)
  db.results[`${a.write.table}.${a.write.op}`] = { error: { code, message } }
}

describe.each(ACTIONS)('$name', (a) => {
  it('sends the exact write for the signed-in user (owner from getUser, never input) and revalidates /spin', async () => {
    arrange(a)
    const out = await a.run(a.valid)
    expect(out).toEqual(a.returnsId ? { ok: true, id: NEW_ID } : { ok: true })
    const [w, ...rest] = writes()
    expect(rest).toEqual([])
    expect(w).toMatchObject({ table: a.write.table, op: a.write.op })
    if (a.write.payload !== undefined) expect(w?.payload).toEqual(a.write.payload)
    if (a.write.eq[0]) expect(w?.chain).toContainEqual(['eq', ...a.write.eq])
    expect(revalidatePath).toHaveBeenCalledTimes(1)
    expect(revalidatePath).toHaveBeenCalledWith('/spin', 'layout')
  })

  it('refuses a signed-out caller (the cookie session is forged) with no database call and no revalidate', async () => {
    db.user = null
    expect(await a.run(a.valid)).toEqual({ ok: false, error: 'unauthenticated' })
    expect(db.calls).toEqual([])
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('answers invalid for bad input even when signed out (Zod runs before getUser), with no database call', async () => {
    db.user = null
    expect(await a.run({})).toEqual({ ok: false, error: 'invalid' })
    expect(db.calls).toEqual([])
  })

  it.each([undefined, null, 42, 'deck', []])('rejects the non-object input %j as invalid with no database call', async (input) => {
    expect(await a.run(input)).toEqual({ ok: false, error: 'invalid' })
    expect(db.calls).toEqual([])
  })

  it.each([{ owner_id: OTHER_ID }, { is_admin: true }, { id: NEW_ID }, { position: 3 }])(
    'rejects the extra input key %j (strict schema) with no database call',
    async (extra) => {
      expect(await a.run({ ...a.valid, ...extra })).toEqual({ ok: false, error: 'invalid' })
      expect(db.calls).toEqual([])
    },
  )

  it.each([
    ['53400', 'limit_reached'],
    ['42501', 'not_found'],
    ['23514', 'invalid'],
    ['XX000', 'server_error'],
  ])('maps database errcode %s to %s and does not revalidate', async (code, expected) => {
    failWith(a, code)
    expect(await a.run(a.valid)).toEqual({ ok: false, error: expected })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('logs only the errcode for an unknown failure, never the database message or the learner’s text', async () => {
    failWith(a, 'XX000', 'secret row detail from postgres')
    await a.run(a.valid)
    expect(logged.flat().filter((x) => typeof x === 'object')).toEqual([{ code: 'XX000' }])
    const text = JSON.stringify(logged)
    expect(text).not.toContain('secret row detail')
    for (const v of Object.values(a.valid)) if (typeof v === 'string' && v.includes(' ')) expect(text).not.toContain(v)
  })

  it('never logs the database message or the learner’s text for an expected failure either', async () => {
    for (const code of ['53400', '42501', '23514']) {
      failWith(a, code, 'secret row detail from postgres')
      await a.run(a.valid)
    }
    expect(JSON.stringify(logged)).not.toContain('secret row detail')
  })
})

describe.each(ACTIONS.filter((a) => ['renameDeck', 'deleteDeck', 'editPrompt', 'removePrompt'].includes(a.name)))(
  '$name on a row the caller cannot see',
  (a) => {
    it('answers not_found when RLS lets the write match 0 rows (another user’s id) and does not revalidate', async () => {
      db.results[`${a.write.table}.${a.write.op}`] = { rows: [] }
      expect(await a.run({ ...a.valid, ...(a.name.endsWith('Deck') ? { deckId: OTHER_ID } : { promptId: OTHER_ID }) })).toEqual({
        ok: false,
        error: 'not_found',
      })
      expect(revalidatePath).not.toHaveBeenCalled()
    })

    it.each(['x', '', 123, null, '33333333-3333-4333-8333-33333333333', '../etc/passwd'])('rejects the non-uuid id %j with no database call', async (id) => {
      expect(await a.run({ ...a.valid, ...(a.name.endsWith('Deck') ? { deckId: id } : { promptId: id }) })).toEqual({ ok: false, error: 'invalid' })
      expect(db.calls).toEqual([])
    })

    it('rejects a missing id with no database call', async () => {
      const rest = Object.fromEntries(Object.entries(a.valid).filter(([k]) => k !== 'deckId' && k !== 'promptId'))
      expect(await a.run(rest)).toEqual({ ok: false, error: 'invalid' })
      expect(db.calls).toEqual([])
    })
  },
)

describe('deck name (createDeck, renameDeck)', () => {
  const run = (kind: 'create' | 'rename', name: unknown) =>
    kind === 'create' ? actions.createDeck({ name, kind: 'prompt' }) : actions.renameDeck({ deckId: DECK, name })
  const sent = () => (writes()[0]?.payload as { name?: string } | undefined)?.name
  const arrangeBoth = () => {
    arrange(byName('createDeck'))
    arrange(byName('renameDeck'))
  }

  describe.each(['create', 'rename'] as const)('%s', (kind) => {
    it(`accepts a name of exactly ${MAX_DECK_NAME_LENGTH} characters`, async () => {
      arrangeBoth()
      const name = 'n'.repeat(MAX_DECK_NAME_LENGTH)
      expect((await run(kind, name)).ok).toBe(true)
      expect(sent()).toBe(name)
    })

    it('trims the name before the limit check and before sending it', async () => {
      arrangeBoth()
      expect((await run(kind, `  ${'n'.repeat(MAX_DECK_NAME_LENGTH)}  `)).ok).toBe(true)
      expect(sent()).toBe('n'.repeat(MAX_DECK_NAME_LENGTH))
    })

    it.each([
      ['empty', ''],
      ['whitespace only', ' \t\n '],
      [`${MAX_DECK_NAME_LENGTH + 1} characters`, 'n'.repeat(MAX_DECK_NAME_LENGTH + 1)],
      ['a number', 42],
      ['null', null],
      ['missing', undefined],
      ['an array', ['a']],
    ])('rejects a name that is %s with no database call', async (_label, name) => {
      expect(await run(kind, name)).toEqual({ ok: false, error: 'invalid' })
      expect(db.calls).toEqual([])
    })
  })

  it('createDeck accepts both kinds and sends the kind as given', async () => {
    arrange(byName('createDeck'))
    for (const kind of ['prompt', 'modifier'] as const) {
      db.calls = []
      expect((await actions.createDeck({ name: 'Twists', kind })).ok).toBe(true)
      expect(writes()[0]?.payload).toEqual({ owner_id: USER_ID, name: 'Twists', kind })
    }
  })

  it.each(['hacker', 'Prompt', '', null, undefined, 1])('createDeck rejects the kind %j with no database call', async (kind) => {
    expect(await actions.createDeck({ name: 'Twists', kind })).toEqual({ ok: false, error: 'invalid' })
    expect(db.calls).toEqual([])
  })

  it('createDeck rejects a missing kind', async () => {
    expect(await actions.createDeck({ name: 'Twists' })).toEqual({ ok: false, error: 'invalid' })
    expect(db.calls).toEqual([])
  })
})

describe('prompt text (addPrompt, editPrompt)', () => {
  const run = (kind: 'add' | 'edit', text: unknown) =>
    kind === 'add' ? actions.addPrompt({ deckId: DECK, text }) : actions.editPrompt({ promptId: PROMPT, text })
  const sent = () => (writes()[0]?.payload as { text?: string } | undefined)?.text
  const arrangeBoth = () => {
    arrange(byName('addPrompt'))
    arrange(byName('editPrompt'))
  }

  describe.each(['add', 'edit'] as const)('%s', (kind) => {
    it(`accepts text of exactly ${MAX_PROMPT_TEXT_LENGTH} characters`, async () => {
      arrangeBoth()
      const text = 't'.repeat(MAX_PROMPT_TEXT_LENGTH)
      expect((await run(kind, text)).ok).toBe(true)
      expect(sent()).toBe(text)
    })

    it('trims the text before the limit check and before sending it', async () => {
      arrangeBoth()
      expect((await run(kind, `  ${'t'.repeat(MAX_PROMPT_TEXT_LENGTH)}\n`)).ok).toBe(true)
      expect(sent()).toBe('t'.repeat(MAX_PROMPT_TEXT_LENGTH))
    })

    it('stores markup as typed (rendered as text later), without escaping or stripping', async () => {
      arrangeBoth()
      await run(kind, '<b>bold</b> & "quoted"')
      expect(sent()).toBe('<b>bold</b> & "quoted"')
    })

    it.each([
      ['empty', ''],
      ['whitespace only', '   '],
      [`${MAX_PROMPT_TEXT_LENGTH + 1} characters`, 't'.repeat(MAX_PROMPT_TEXT_LENGTH + 1)],
      ['a number', 7],
      ['null', null],
      ['missing', undefined],
    ])('rejects text that is %s with no database call', async (_label, text) => {
      expect(await run(kind, text)).toEqual({ ok: false, error: 'invalid' })
      expect(db.calls).toEqual([])
    })
  })
})

describe('addPrompt position', () => {
  const add = byName('addPrompt')
  const sentPosition = () => (db.of('prompts', 'insert')[0]?.payload as { position: number }).position

  it('appends after the highest existing position (max + 1), reading the deck’s prompts for that deck id under RLS', async () => {
    arrange(add, { maxPositions: [7, 4, 2] })
    expect((await add.run(add.valid)).ok).toBe(true)
    expect(sentPosition()).toBe(8)
    const read = db.of('prompts', 'select')[0]
    expect(read?.chain).toContainEqual(['eq', 'deck_id', DECK])
    expect(db.calls.indexOf(read!)).toBeLessThan(db.calls.indexOf(db.of('prompts', 'insert')[0]!))
  })

  it('uses max + 1 even when positions have gaps from removed prompts', async () => {
    arrange(add, { maxPositions: [41, 3, 0] })
    await add.run(add.valid)
    expect(sentPosition()).toBe(42)
  })

  it('starts an empty deck at position 0', async () => {
    arrange(add, { maxPositions: [] })
    await add.run(add.valid)
    expect(sentPosition()).toBe(0)
  })

  it('starts a single-prompt deck at 1', async () => {
    arrange(add, { maxPositions: [0] })
    await add.run(add.valid)
    expect(sentPosition()).toBe(1)
  })

  it('reads and writes nothing for a signed-out caller', async () => {
    db.user = null
    await add.run(add.valid)
    expect(db.calls).toEqual([])
  })

  it('answers not_found when RLS denies the insert into another user’s deck (42501)', async () => {
    db.results['prompts.select'] = { rows: [] }
    db.results['prompts.insert'] = { error: { code: '42501', message: 'new row violates row-level security policy' } }
    expect(await add.run({ deckId: OTHER_ID, text: 'Sneaky' })).toEqual({ ok: false, error: 'not_found' })
    expect(revalidatePath).not.toHaveBeenCalled()
  })

  it('answers limit_reached when the deck already holds the maximum prompts (53400 from the trigger)', async () => {
    db.results['prompts.select'] = { rows: [{ position: 199 }] }
    db.results['prompts.insert'] = { error: { code: '53400', message: 'prompt limit exceeded' } }
    expect(await add.run(add.valid)).toEqual({ ok: false, error: 'limit_reached' })
  })
})

describe('createDeck owner', () => {
  it('uses the verified user id even when the cookie session names someone else', async () => {
    arrange(byName('createDeck'))
    await actions.createDeck({ name: 'Mine', kind: 'prompt' })
    const payload = db.of('decks', 'insert')[0]?.payload as { owner_id: string }
    expect(payload.owner_id).toBe(USER_ID)
    expect(payload.owner_id).not.toBe('forged-session-user')
  })

  it('answers limit_reached at the per-owner deck cap (53400)', async () => {
    db.results['decks.insert'] = { error: { code: '53400', message: 'deck limit exceeded' } }
    expect(await actions.createDeck({ name: 'One too many', kind: 'prompt' })).toEqual({ ok: false, error: 'limit_reached' })
  })
})
