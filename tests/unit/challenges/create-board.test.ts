import { revalidatePath } from 'next/cache'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { toCreateBoardArgs } from '@/domains/challenges/domain/board-rpc'
import { parsePromptRef } from '@/domains/challenges/domain/decks'
import { loadBuiltinDecks } from '@/domains/challenges/server/builtin-decks'
import { FIXTURE_NOW, INVALID_BOARD_INPUT, INVALID_BOARD_SETTINGS, VALID_BOARD_SETTINGS } from '../../fixtures/board-settings'

// Red first (B4): challenges/server/create-board.ts ('use server') does not exist yet; only a throwing stub does.
// Contract pinned here (design spec B4 §3 and §4: the action returns a value and the client navigates; D1, D2, D3):
//   createBoardAction(input: unknown) -> { ok: true; boardId } | { ok: false; error: BoardError; rules?: BoardRule[] }
//   joinBoardAction(code: unknown) -> { ok: true; boardId } | { ok: false; error: BoardError }
//   regenerateBoardCodeAction(boardId: unknown) -> { ok: true; code } | { ok: false; error: BoardError }
// `input` is BoardSettings-shaped: `sharedTarget` is { ref } (any `text` is ignored), `poolSize` is optional and ignored,
// `endsAt` is a Date or an ISO string. Validation failures return error 'invalid' with the failing B1 `rules`.
// The Supabase client is a recorder with canned RPC results; the deck catalog is stubbed. No service-role client.
const rpc = vi.hoisted(() => ({
  user: null as { id: string } | null,
  calls: [] as { fn: string; args: unknown }[],
  result: { data: null, error: null } as { data: unknown; error: { code: string; message: string } | null },
}))
vi.mock('@/lib/supabase/server', () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user: rpc.user }, error: null }) },
    rpc: async (fn: string, args: unknown) => {
      rpc.calls.push({ fn, args })
      return rpc.result
    },
  }),
}))
vi.mock('next/cache', () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn() }))
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error(`NEXT_REDIRECT ${to}`), { redirectTo: to })
  },
}))

// Server-side decks. Every prompt's text differs from anything a fixture or a form holds, so a stored text proves it
// came from here. Prompt counts: colours 3, single 1, every other prompt deck 2, modifiers 5 (never in the pool).
const catalog = vi.hoisted(() => {
  const textOf = (slug: string, key: string) => `Server text ${slug.slice(0, 12)} ${key}`
  const deck = (slug: string, keys: string[], kind: 'prompt' | 'modifier' = 'prompt') => ({
    slug, title: slug.slice(0, 20), kind, summary: 's', prompts: keys.map((key) => ({ key, text: textOf(slug, key), phoneText: `Phone ${textOf(slug, key)}` })),
  })
  const generated = [...Array.from({ length: 12 }, (_, i) => `deck-${i + 1}`), 'd'.repeat(100)]
  const decks = [
    deck('colours', ['red', 'blue', 'green']),
    deck('subjects', ['red', 'blue']),
    deck('textures', ['red', 'blue']),
    deck('single', ['only']),
    deck('modifiers', ['from-low', 'from-high', 'close', 'far', 'tilted'], 'modifier'),
    // Device-specific twists: also kind 'modifier', but extra credit must never draw from it (spec: DEFAULT_TWIST_DECKS = ['modifiers']).
    deck('focal-length-twists', ['wide', 'tele', 'normal'], 'modifier'),
    ...generated.map((slug) => deck(slug, ['red', 'blue'])),
  ]
  const size: Record<string, number> = Object.fromEntries(decks.map((d) => [d.slug, d.kind === 'prompt' ? d.prompts.length : 0]))
  return { decks, textOf, size }
})
vi.mock('@/domains/challenges/server/builtin-decks', () => ({ loadBuiltinDecks: vi.fn(async () => catalog.decks) }))
vi.mock('@/domains/learning/server/catalog', () => ({ loadCatalog: vi.fn(async () => ({ lessons: [] })) }))

const { createBoardAction, joinBoardAction, regenerateBoardCodeAction } = await import('@/domains/challenges/server/create-board')

const USER = '00000000-0000-4000-8000-000000000001'
const BOARD = '33333333-3333-4333-8333-333333333333'
const USER_PROMPT = '44444444-4444-4444-8444-444444444444'
const CODE = 'abcdef0123456789abcd'
const NEW_CODE = '0123456789abcdef0123'
const DAY = 86_400_000

const input = (over: Record<string, unknown> = {}): Record<string, unknown> => ({
  name: 'Sunday walk',
  template: 'weekly',
  targetMode: 'same',
  assignMode: null,
  sharedTarget: { ref: 'colours/red' },
  extraCredit: null,
  deckRefs: ['colours', 'subjects'],
  gridSize: null,
  shotsRequired: 3,
  timerMinutes: null,
  endsAt: new Date(FIXTURE_NOW.getTime() + 7 * DAY).toISOString(),
  ...over,
})
const created = () => rpc.calls.filter((c) => c.fn === 'create_board')
const settingsOf = () => (created()[0]?.args as { p_settings: Record<string, unknown> }).p_settings
const fails = (code: string, message = 'secret sql detail: relation boards') => {
  rpc.result = { data: null, error: { code, message } }
}
const succeeds = (data: unknown) => {
  rpc.result = { data, error: null }
}
const poolOf = (deckRefs: string[]) => deckRefs.reduce((n, slug) => n + (catalog.size[slug] ?? 0), 0)

let logged: unknown[][]
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(FIXTURE_NOW)
  rpc.user = { id: USER }
  rpc.calls = []
  succeeds(BOARD)
  vi.mocked(loadBuiltinDecks).mockReset().mockImplementation(async () => catalog.decks as never)
  logged = []
  for (const m of ['error', 'warn', 'log', 'info'] as const) vi.spyOn(console, m).mockImplementation((...a) => void logged.push(a))
})
afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('createBoardAction: authentication', () => {
  it('a signed-out caller gets unauthenticated and no RPC is made', async () => {
    rpc.user = null
    expect(await createBoardAction(input())).toEqual({ ok: false, error: 'unauthenticated' })
    expect(rpc.calls).toEqual([])
  })

  it('the same input from a signed-in user calls create_board once and returns the new id', async () => {
    expect(await createBoardAction(input())).toEqual({ ok: true, boardId: BOARD })
    expect(created()).toHaveLength(1)
    expect(rpc.calls).toHaveLength(1)
  })

  it('does not redirect: the client navigates to /boards/<id>?invite with the returned id', async () => {
    await expect(createBoardAction(input())).resolves.toEqual({ ok: true, boardId: BOARD })
  })
})

describe('createBoardAction: every B1 valid fixture that B4 supports (Weekly or Plain, same target)', () => {
  const supported = VALID_BOARD_SETTINGS.filter(
    ({ settings: s }) => (s.template === 'weekly' || s.template === 'plain') && s.targetMode === 'same' && s.extraCredit === null,
  ) // 'weekly with extra credit' carries a client snapshot; B9 never stores one (the client sends only `true | null`), see below

  it('covers the fixtures it should (guards the filter)', () => {
    expect(supported.map((f) => f.label)).toEqual(expect.arrayContaining(['plain, same target', 'weekly, same target', 'timer 5 minutes', '11 decks']))
    expect(supported.length).toBeGreaterThanOrEqual(10)
  })

  it.each(supported.map((f) => [f.label, f] as const))('%s is accepted and sent with the server pool_size and the server target text', async (_label, f) => {
    const s = f.settings
    const ref = `${s.deckRefs[0]}/red`
    // The form's text and pool size are deliberately wrong: neither may reach the RPC.
    const sent = { ...s, sharedTarget: { ref, text: 'forged by the form' }, poolSize: 999 }
    expect(await createBoardAction(sent)).toEqual({ ok: true, boardId: BOARD })
    expect(created()).toHaveLength(1)
    expect(created()[0]?.args).toEqual(
      toCreateBoardArgs({ ...s, poolSize: poolOf(s.deckRefs), sharedTarget: { ref, text: catalog.textOf(s.deckRefs[0]!, 'red') } }),
    )
  })
})

describe('createBoardAction: B1 invalid fixtures are rejected before the RPC (one schema, shared with the form)', () => {
  // The server owns these three, so a form value for them is ignored, not rejected (see the D1/D2 tests below).
  const ignoredByDesign = (f: { label: string; rule: string }) =>
    f.rule === 'pool_size' || ['same without shared target', 'shared target with empty text', 'shared target with overlong text'].includes(f.label)
  const rejected = [...INVALID_BOARD_SETTINGS, ...INVALID_BOARD_INPUT].filter((f) => !ignoredByDesign(f))

  it.each(rejected.map((f) => [f.label, f] as const))('%s is invalid and makes no RPC', async (_label, f) => {
    const r = await createBoardAction(f.settings)
    expect(r).toMatchObject({ ok: false, error: 'invalid' })
    expect(rpc.calls).toEqual([])
  })

  const b4Legal = rejected.filter((f) => (f.settings.template === 'weekly' || f.settings.template === 'plain') && f.settings.targetMode === 'same')

  it.each(b4Legal.map((f) => [f.label, f] as const))('%s reports the same B1 rule the form model uses', async (_label, f) => {
    const r = await createBoardAction(f.settings)
    expect(r).toMatchObject({ ok: false, error: 'invalid' })
    expect(r.ok ? [] : (r.rules ?? [])).toContain(f.rule)
  })
})

describe('createBoardAction: what the form may not decide (D1, D2)', () => {
  it('a forged target text is replaced by the server deck text', async () => {
    await createBoardAction(input({ sharedTarget: { ref: 'colours/red', text: '<img src=x onerror=alert(1)>' } }))
    expect(settingsOf()).toMatchObject({ shared_target_ref: 'colours/red', shared_target_text: catalog.textOf('colours', 'red') })
    expect(JSON.stringify(created()[0]?.args)).not.toContain('onerror')
  })

  it('stores the canonical text, not the phone text the spin may have shown', async () => {
    await createBoardAction(input({ sharedTarget: { ref: 'colours/red', text: `Phone ${catalog.textOf('colours', 'red')}` } }))
    expect(settingsOf().shared_target_text).toBe(catalog.textOf('colours', 'red'))
  })

  it('accepts a ref alone, with no text key at all', async () => {
    expect(await createBoardAction(input({ sharedTarget: { ref: 'subjects/blue' } }))).toEqual({ ok: true, boardId: BOARD })
    expect(settingsOf()).toMatchObject({ shared_target_ref: 'subjects/blue', shared_target_text: catalog.textOf('subjects', 'blue') })
  })

  it('accepts a ref from any chosen prompt deck', async () => {
    for (const ref of ['colours/green', 'subjects/red']) {
      rpc.calls = []
      expect(await createBoardAction(input({ sharedTarget: { ref } }))).toEqual({ ok: true, boardId: BOARD })
      expect(settingsOf().shared_target_ref).toBe(ref)
    }
  })

  it.each([
    ['a ref from a deck that was not chosen', 'textures/red'],
    ['an unknown key in a chosen deck', 'colours/purple'],
    ['an unknown deck', 'nowhere/red'],
    ['a modifier (twist) ref', 'modifiers/from-low'],
    ['a user Prompt uuid (built-in decks only)', USER_PROMPT],
    ['a ref with a different case', 'Colours/red'],
    ['a ref with a trailing space', 'colours/red '],
    ['a three-part ref', 'colours/red/extra'],
    ['an empty ref', ''],
    ['a 201-character ref', `colours/${'a'.repeat(193)}`],
  ])('rejects %s as invalid with the shared_target rule, and makes no RPC', async (_n, ref) => {
    expect(await createBoardAction(input({ sharedTarget: { ref } }))).toEqual({ ok: false, error: 'invalid', rules: ['shared_target'] })
    expect(rpc.calls).toEqual([])
  })

  it.each([
    ['a number', 5],
    ['an array', ['colours/red']],
    ['null inside the object', { ref: null }],
    ['an object ref', { ref: { deck: 'colours', key: 'red' } }],
  ])('rejects a sharedTarget that is %s', async (_n, sharedTarget) => {
    expect(await createBoardAction(input({ sharedTarget }))).toMatchObject({ ok: false, error: 'invalid' })
    expect(rpc.calls).toEqual([])
  })

  it('ignores a client poolSize of 1 and of 999 alike: pool_size is the server count over the chosen prompt decks', async () => {
    for (const poolSize of [1, 999, undefined]) {
      rpc.calls = []
      expect(await createBoardAction(input({ poolSize }))).toEqual({ ok: true, boardId: BOARD })
      expect(settingsOf().pool_size).toBe(5) // colours 3 + subjects 2
    }
  })

  it('counts each chosen prompt deck once: one deck gives its own size', async () => {
    await createBoardAction(input({ deckRefs: ['colours'], sharedTarget: { ref: 'colours/red' } }))
    expect(settingsOf().pool_size).toBe(3)
  })

  it.each([
    ['an unknown deck slug', ['nowhere']],
    ['a known deck beside an unknown one', ['colours', 'nowhere']],
    ['a deck slug with a different case', ['Colours']],
    ['a user deck uuid (built-in decks only)', [USER_PROMPT]],
  ])('rejects %s as invalid with the decks rule, and makes no RPC', async (_n, deckRefs) => {
    const r = await createBoardAction(input({ deckRefs, sharedTarget: null }))
    expect(r).toMatchObject({ ok: false, error: 'invalid' })
    expect(r.ok ? [] : (r.rules ?? [])).toContain('decks')
    expect(rpc.calls).toEqual([])
  })

  it('a twist deck alone leaves an empty prompt pool: invalid, no RPC', async () => {
    expect(await createBoardAction(input({ deckRefs: ['modifiers'], sharedTarget: null }))).toMatchObject({ ok: false, error: 'invalid' })
    expect(await createBoardAction(input({ deckRefs: ['modifiers'], sharedTarget: { ref: 'modifiers/close' } }))).toMatchObject({ ok: false, error: 'invalid' })
    expect(rpc.calls).toEqual([])
  })

  it('a ref from an unknown deck is rejected whatever text it carries', async () => {
    expect(await createBoardAction(input({ sharedTarget: { ref: 'nowhere/red', text: catalog.textOf('colours', 'red') } }))).toMatchObject({ ok: false, error: 'invalid' })
    expect(rpc.calls).toEqual([])
  })
})

describe('createBoardAction: no ref, so the server draws the target (D1)', () => {
  it.each([
    ['null', { sharedTarget: null }],
    ['an omitted key', (() => { const i = input(); delete i.sharedTarget; return i })()],
  ])('draws one from the chosen decks when sharedTarget is %s', async (_n, over) => {
    expect(await createBoardAction({ ...input(), ...over })).toEqual({ ok: true, boardId: BOARD })
    expect(settingsOf().shared_target_ref).toEqual(expect.any(String))
  })

  it('a single-Prompt deck draws that Prompt, with its server text', async () => {
    await createBoardAction(input({ deckRefs: ['single'], sharedTarget: null }))
    expect(settingsOf()).toMatchObject({ shared_target_ref: 'single/only', shared_target_text: catalog.textOf('single', 'only'), pool_size: 1 })
  })

  it('always draws from a chosen prompt deck and stores that Prompt\'s server text, never a twist', async () => {
    for (let i = 0; i < 25; i++) {
      rpc.calls = []
      await createBoardAction(input({ deckRefs: ['colours', 'textures'], sharedTarget: null }))
      const ref = settingsOf().shared_target_ref as string
      const parsed = parsePromptRef(ref)
      expect(parsed?.kind === 'builtin' && ['colours', 'textures'].includes(parsed.deck)).toBe(true)
      expect(settingsOf().shared_target_text).toBe(parsed?.kind === 'builtin' ? catalog.textOf(parsed.deck, parsed.key) : null)
    }
  })

  it('a draw is still subject to authentication', async () => {
    rpc.user = null
    expect(await createBoardAction(input({ sharedTarget: null }))).toEqual({ ok: false, error: 'unauthenticated' })
    expect(rpc.calls).toEqual([])
  })
})

// B5 superseded the B4 rule: separate targets and the Blind Swap template are accepted now (tests/unit/challenges/targets.test.ts);
// Bingo and grids stay out until B7. B9: extra credit is accepted only as the boolean `true` on Weekly (next describe); a
// client-sent snapshot (object, text) is still rejected.
describe('createBoardAction: Bingo, grids and a client-sent extra credit snapshot stay rejected', () => {
  const unsupported = VALID_BOARD_SETTINGS.filter(
    ({ settings: s }) => s.targetMode === 'grid' || s.template === 'bingo' || s.extraCredit !== null,
  )

  it('covers the grid, Bingo and extra credit snapshot fixtures (guards the filter)', () => {
    expect(unsupported.map((f) => f.label)).toEqual(
      expect.arrayContaining(['weekly, grid 3, pool 9', 'bingo 3, pool 9', 'weekly with extra credit']),
    )
  })

  it.each(unsupported.map((f) => [f.label, f] as const))('%s is valid for B1 but not creatable from the client, with no RPC', async (_label, f) => {
    expect(await createBoardAction(f.settings)).toMatchObject({ ok: false, error: 'invalid' })
    expect(rpc.calls).toEqual([])
  })

  it.each([
    ['bingo', { template: 'bingo', targetMode: 'grid', gridSize: 3, sharedTarget: null }],
    ['a forged template', { template: 'hacker' }],
    ['a forged targetMode', { targetMode: 'hacker' }],
    ['a forged assign mode', { targetMode: 'separate', assignMode: 'hacker', sharedTarget: null }],
    ['a grid on Plain', { template: 'plain', targetMode: 'grid', gridSize: 5, sharedTarget: null }],
  ])('rejects %s', async (_n, over) => {
    expect(await createBoardAction(input(over))).toMatchObject({ ok: false, error: 'invalid' })
    expect(rpc.calls).toEqual([])
  })

  it.each([
    ['a typed text', { ref: 'modifiers/from-low', text: 'Forged bonus text' }],
    ['a ref alone', { ref: 'modifiers/from-low' }],
  ])('rejects extra credit with %s: the server draws it (B9, D4), so a client snapshot is never stored', async (_n, extraCredit) => {
    const r = await createBoardAction(input({ extraCredit }))
    expect(r).toMatchObject({ ok: false, error: 'invalid' })
    expect(r.ok ? [] : (r.rules ?? [])).toContain('extra_credit')
    expect(rpc.calls).toEqual([])
  })

  it('sends no Bingo cells, whatever the caller adds', async () => {
    await createBoardAction({ ...input(), cells: [{ ref: 'colours/red', text: 'forged' }], p_cells: [{ ref: 'x', text: 'y' }] })
    expect(created()[0]?.args).toMatchObject({ p_cells: [] })
  })
})

// B9 (design spec B9 §4, §9; decided behaviour): the client sends `extraCredit: true | false | null`. On Weekly, `true` makes the
// SERVER draw one twist from the built-in decks of kind 'modifier' and store {ref, text} as extra_credit_ref / _text. Anything
// else is rejected with the extra_credit rule and nothing is created. Red first: create-board.ts still rejects every non-null value.
describe('createBoardAction: Weekly extra credit (B9)', () => {
  const MODIFIER_KEYS = ['from-low', 'from-high', 'close', 'far', 'tilted']
  const swap = { template: 'blind_swap', targetMode: 'separate', assignMode: 'swap', sharedTarget: null, endsAt: null }
  const without = (slug: string) => catalog.decks.filter((d) => d.slug !== slug)
  const rulesOf = (r: Awaited<ReturnType<typeof createBoardAction>>) => (r.ok ? [] : (r.rules ?? []))

  it('Weekly + true is accepted and stores a twist from the modifiers deck with the server text', async () => {
    expect(await createBoardAction(input({ extraCredit: true }))).toEqual({ ok: true, boardId: BOARD })
    expect(created()).toHaveLength(1)
    const ref = settingsOf().extra_credit_ref as string
    expect(ref).toMatch(/^modifiers\//)
    expect(MODIFIER_KEYS).toContain(ref.split('/')[1])
    expect(settingsOf().extra_credit_text).toBe(catalog.textOf('modifiers', ref.split('/')[1]!))
  })

  it('always draws a modifier, never a prompt deck, and keeps the ref and text a matching pair (25 draws)', async () => {
    for (let i = 0; i < 25; i++) {
      rpc.calls = []
      vi.spyOn(Math, 'random').mockReturnValue(i / 25) // sweeps the whole range, so a second modifier deck in the pool is always hit
      await createBoardAction(input({ extraCredit: true }))
      expect(settingsOf().extra_credit_ref as string).toMatch(/^modifiers\//) // never focal-length-twists
      const parsed = parsePromptRef(settingsOf().extra_credit_ref as string)
      expect(parsed?.kind === 'builtin' && parsed.deck === 'modifiers').toBe(true)
      expect(settingsOf().extra_credit_text).toBe(parsed?.kind === 'builtin' ? catalog.textOf(parsed.deck, parsed.key) : null)
    }
  })

  it('the twist does not enter the prompt pool or the shared target: pool_size stays the prompt decks, the target stays a prompt', async () => {
    await createBoardAction(input({ extraCredit: true, sharedTarget: { ref: 'colours/red' } }))
    expect(settingsOf()).toMatchObject({ pool_size: 5, shared_target_ref: 'colours/red', shared_target_text: catalog.textOf('colours', 'red') })
  })

  it('Weekly + Separate per member + true is accepted too', async () => {
    const r = await createBoardAction(input({ extraCredit: true, targetMode: 'separate', assignMode: 'spin', sharedTarget: null }))
    expect(r).toEqual({ ok: true, boardId: BOARD })
    expect(settingsOf().extra_credit_ref).toMatch(/^modifiers\//)
  })

  it.each([
    ['false', false],
    ['null', null],
  ])('Weekly + %s stores no extra credit', async (_n, extraCredit) => {
    expect(await createBoardAction(input({ extraCredit }))).toEqual({ ok: true, boardId: BOARD })
    expect(settingsOf()).toMatchObject({ extra_credit_ref: null, extra_credit_text: null })
  })

  it('Weekly + true is still subject to authentication and makes no RPC when signed out', async () => {
    rpc.user = null
    expect(await createBoardAction(input({ extraCredit: true }))).toEqual({ ok: false, error: 'unauthenticated' })
    expect(rpc.calls).toEqual([])
  })

  it('extra fields beside a true (a text, a ref, a snapshot) never reach the RPC', async () => {
    const r = await createBoardAction(input({ extraCredit: true, extraCreditText: 'Forged bonus', extraCreditRef: 'colours/red', extra_credit_text: 'Forged bonus' }))
    expect(r).toEqual({ ok: true, boardId: BOARD })
    expect(JSON.stringify(created()[0]?.args)).not.toContain('Forged bonus')
    expect(settingsOf().extra_credit_ref).toMatch(/^modifiers\//)
  })

  it.each([
    ['Plain', { template: 'plain', endsAt: null }],
    ['Blind Swap', swap],
  ])('%s + true is invalid with the extra_credit rule and creates nothing (B1)', async (_n, over) => {
    const r = await createBoardAction(input({ ...over, extraCredit: true }))
    expect(r).toMatchObject({ ok: false, error: 'invalid' })
    expect(rulesOf(r)).toContain('extra_credit')
    expect(rpc.calls).toEqual([])
  })

  it.each([
    ['Plain', { template: 'plain', endsAt: null }],
    ['Blind Swap', swap],
  ])('%s + false or null is accepted with no extra credit (the matching negative)', async (_n, over) => {
    for (const extraCredit of [false, null]) {
      rpc.calls = []
      expect(await createBoardAction(input({ ...over, extraCredit }))).toEqual({ ok: true, boardId: BOARD })
      expect(settingsOf()).toMatchObject({ extra_credit_ref: null, extra_credit_text: null })
    }
  })

  it.each([
    ['a string text', 'Shoot from ground level'],
    ['a { ref, text } object', { ref: 'modifiers/from-low', text: 'Shoot from ground level' }],
    ['a ref-only object', { ref: 'modifiers/from-low' }],
    ['the number 1', 1],
    ['the number 0', 0],
    ['the string "true"', 'true'],
    ['an empty string', ''],
    ['an array holding true', [true]],
    ['an empty object', {}],
    ['an omitted key', undefined],
  ])('rejects extra credit as %s with the extra_credit rule, and makes no RPC', async (_n, extraCredit) => {
    const r = await createBoardAction(input({ extraCredit }))
    expect(r).toMatchObject({ ok: false, error: 'invalid' })
    expect(rulesOf(r)).toContain('extra_credit')
    expect(rpc.calls).toEqual([])
  })

  it('no modifier deck at all is a server_error and creates nothing (spec open question 4: never drop the twist silently)', async () => {
    vi.mocked(loadBuiltinDecks).mockImplementation(async () => without('modifiers') as never)
    expect(await createBoardAction(input({ extraCredit: true }))).toEqual({ ok: false, error: 'server_error' })
    expect(rpc.calls).toEqual([])
  })

  it.each([
    ['Plain', { template: 'plain', endsAt: null }],
    ['Blind Swap', swap],
  ])('%s + true with no modifiers deck is still invalid (extra_credit), never a silent drop', async (_n, over) => {
    vi.mocked(loadBuiltinDecks).mockImplementation(async () => without('modifiers') as never)
    const r = await createBoardAction(input({ ...over, extraCredit: true }))
    expect(r).toMatchObject({ ok: false, error: 'invalid' })
    expect(rulesOf(r)).toContain('extra_credit')
    expect(rpc.calls).toEqual([])
  })

  it('when the only modifier deck is focal-length-twists, extra credit is a server_error and creates nothing', async () => {
    vi.mocked(loadBuiltinDecks).mockImplementation(async () => without('modifiers') as never)
    expect(catalog.decks.some((d) => d.slug === 'focal-length-twists' && d.kind === 'modifier')).toBe(true) // guards the arrangement
    expect(await createBoardAction(input({ extraCredit: true }))).toEqual({ ok: false, error: 'server_error' })
    expect(rpc.calls).toEqual([])
  })

  it('a modifier deck with no twists left is a server_error and creates nothing', async () => {
    const empty = catalog.decks.map((d) => (d.slug === 'modifiers' ? { ...d, prompts: [] } : d))
    vi.mocked(loadBuiltinDecks).mockImplementation(async () => empty as never)
    expect(await createBoardAction(input({ extraCredit: true }))).toEqual({ ok: false, error: 'server_error' })
    expect(rpc.calls).toEqual([])
  })

  it('without extra credit the same missing modifier deck changes nothing: the Board is created (the matching negative)', async () => {
    vi.mocked(loadBuiltinDecks).mockImplementation(async () => without('modifiers') as never)
    expect(await createBoardAction(input({ extraCredit: false }))).toEqual({ ok: true, boardId: BOARD })
    expect(settingsOf()).toMatchObject({ extra_credit_ref: null, extra_credit_text: null })
  })

  it('a failed draw leaks no deck text or path in the result or the logs', async () => {
    vi.mocked(loadBuiltinDecks).mockImplementation(async () => without('modifiers') as never)
    const r = await createBoardAction(input({ extraCredit: true }))
    expect(r).toEqual({ ok: false, error: 'server_error' })
    expect(JSON.stringify([r, logged])).not.toMatch(/Server text|decks\//)
  })

  it('a database error on a Weekly create with extra credit maps as usual and carries nothing else', async () => {
    fails('53400')
    expect(await createBoardAction(input({ extraCredit: true }))).toEqual({ ok: false, error: 'limit_reached' })
  })
})

describe('createBoardAction: input shape', () => {
  it.each([
    ['null', null],
    ['undefined', undefined],
    ['a string', 'Sunday walk'],
    ['a number', 7],
    ['an array', [input()]],
    ['an empty object', {}],
    ['a name that is a number', input({ name: 7 })],
    ['shotsRequired as a string', input({ shotsRequired: '3' })],
    ['timerMinutes as a string', input({ timerMinutes: '60' })],
    ['deckRefs as a string', input({ deckRefs: 'colours' })],
    ['an endsAt that is not a date', input({ endsAt: 'next tuesday' })],
    ['an endsAt without an offset', input({ endsAt: '2026-10-24T23:59:59' })],
    ['a 61-character name', input({ name: 'n'.repeat(61) })],
    ['a whitespace-only name', input({ name: '   ' })],
  ])('rejects %s and makes no RPC', async (_n, bad) => {
    expect(await createBoardAction(bad)).toMatchObject({ ok: false, error: 'invalid' })
    expect(rpc.calls).toEqual([])
  })

  it('a Date endsAt and the same instant as an ISO string give the same RPC call', async () => {
    const at = new Date(FIXTURE_NOW.getTime() + 7 * DAY)
    await createBoardAction(input({ endsAt: at }))
    const asDate = created()[0]?.args
    rpc.calls = []
    await createBoardAction(input({ endsAt: at.toISOString() }))
    expect(created()[0]?.args).toEqual(asDate)
    expect(settingsOf().ends_at).toBe(at.toISOString())
  })

  it('a Plain board with no end date sends ends_at null', async () => {
    await createBoardAction(input({ template: 'plain', endsAt: null }))
    expect(settingsOf()).toMatchObject({ template: 'plain', ends_at: null })
  })

  it('an end date over the 31-day bound is invalid with the ends_at rule', async () => {
    const r = await createBoardAction(input({ endsAt: new Date(FIXTURE_NOW.getTime() + 31 * DAY + 1).toISOString() }))
    expect(r).toEqual({ ok: false, error: 'invalid', rules: ['ends_at'] })
    expect(rpc.calls).toEqual([])
  })

  it('a missing name is invalid with the name rule', async () => {
    expect(await createBoardAction(input({ name: '' }))).toEqual({ ok: false, error: 'invalid', rules: ['name'] })
  })

  it('sends only the settings keys the RPC reads: extra input fields never reach it', async () => {
    await createBoardAction({ ...input(), is_admin: true, owner_id: '00000000-0000-4000-8000-000000000099', id: BOARD, created_at: '2020-01-01' })
    expect(Object.keys(settingsOf()).sort()).toEqual(
      [
        'name', 'template', 'target_mode', 'assign_mode', 'shared_target_ref', 'shared_target_text', 'extra_credit_ref', 'extra_credit_text',
        'deck_refs', 'pool_size', 'grid_size', 'shots_required', 'timer_minutes', 'ends_at',
      ].sort(),
    )
    expect(JSON.stringify(created()[0]?.args)).not.toContain('00000000-0000-4000-8000-000000000099')
  })

  it('validates before it authenticates: bad input from a signed-out caller is invalid, and still makes no RPC', async () => {
    rpc.user = null
    expect(await createBoardAction(input({ name: '' }))).toMatchObject({ ok: false })
    expect(rpc.calls).toEqual([])
  })
})

describe('createBoardAction: RPC errors', () => {
  it.each([
    ['53400 (open-board limit)', '53400', 'limit_reached'],
    ['42501 (RLS or grant)', '42501', 'forbidden'],
    ['23514 (CHECK)', '23514', 'invalid'],
    ['23505 (unique)', '23505', 'invalid'],
    ['XX000 (anything else)', 'XX000', 'server_error'],
    ['08006 (connection)', '08006', 'server_error'],
  ])('maps %s to %s and carries nothing else', async (_n, code, error) => {
    fails(code)
    expect(await createBoardAction(input())).toEqual({ ok: false, error })
  })

  it('leaks no database message in the result or in the logs', async () => {
    fails('XX000', 'secret sql detail: relation boards')
    const r = await createBoardAction(input())
    expect(JSON.stringify(r)).not.toContain('secret sql detail')
    expect(JSON.stringify(logged)).not.toContain('secret sql detail')
  })

  it('does not log the board name or the target text', async () => {
    fails('XX000')
    await createBoardAction(input({ name: 'Private walk name' }))
    expect(JSON.stringify(logged)).not.toMatch(/Private walk name|Server text/)
  })

  it('a deck catalog that cannot be read is a server_error and makes no RPC', async () => {
    vi.mocked(loadBuiltinDecks).mockRejectedValue(new Error('Invalid deck decks/x.yml: secret path'))
    const r = await createBoardAction(input())
    expect(r).toEqual({ ok: false, error: 'server_error' })
    expect(rpc.calls).toEqual([])
    expect(JSON.stringify(r)).not.toContain('secret path')
  })

  it('success returns the id the RPC returned, and only that', async () => {
    succeeds('55555555-5555-4555-8555-555555555555')
    expect(await createBoardAction(input())).toEqual({ ok: true, boardId: '55555555-5555-4555-8555-555555555555' })
  })
})

describe('joinBoardAction', () => {
  it('joins with the code and returns the Board id (the client opens /boards/<id>)', async () => {
    expect(await joinBoardAction(CODE)).toEqual({ ok: true, boardId: BOARD })
    expect(rpc.calls).toEqual([{ fn: 'join_board', args: { p_code: CODE } }])
  })

  it('a signed-out caller gets unauthenticated and no RPC', async () => {
    rpc.user = null
    expect(await joinBoardAction(CODE)).toEqual({ ok: false, error: 'unauthenticated' })
    expect(rpc.calls).toEqual([])
  })

  it.each([
    ['not a string', 5],
    ['null', null],
    ['an array', [CODE]],
    ['19 hex characters', CODE.slice(1)],
    ['21 hex characters', `${CODE}0`],
    ['upper case', CODE.toUpperCase()],
    ['a trailing newline', `${CODE}\n`],
    ['a path, not a code', `/boards/join/${CODE}`],
    ['an empty string', ''],
  ])('a code that is %s fails like any wrong code, with no RPC', async (_n, code) => {
    expect(await joinBoardAction(code)).toEqual({ ok: false, error: 'board_code_invalid' })
    expect(rpc.calls).toEqual([])
  })

  it('a wrong, regenerated, closed or full code (P0001 board_code_invalid) is board_code_invalid', async () => {
    fails('P0001', 'board_code_invalid')
    expect(await joinBoardAction(CODE)).toEqual({ ok: false, error: 'board_code_invalid' })
  })

  it.each([
    ['42501', 'forbidden'],
    ['XX000', 'server_error'],
  ])('maps %s to %s', async (code, error) => {
    fails(code)
    expect(await joinBoardAction(CODE)).toEqual({ ok: false, error })
  })

  it('never logs or returns the code or a database message (DL-0045)', async () => {
    fails('XX000', `secret sql detail ${CODE}`)
    const r = await joinBoardAction(CODE)
    expect(JSON.stringify([r, logged])).not.toMatch(new RegExp(`${CODE}|secret sql detail`))
  })

  it('joining again as a member is ok (idempotent): both calls return the id', async () => {
    expect(await joinBoardAction(CODE)).toEqual({ ok: true, boardId: BOARD })
    expect(await joinBoardAction(CODE)).toEqual({ ok: true, boardId: BOARD })
  })
})

describe('regenerateBoardCodeAction', () => {
  it('returns the new code for a Board id the owner passes', async () => {
    succeeds(NEW_CODE)
    expect(await regenerateBoardCodeAction(BOARD)).toEqual({ ok: true, code: NEW_CODE })
    expect(rpc.calls).toEqual([{ fn: 'regenerate_board_code', args: { p_board_id: BOARD } }])
  })

  it.each([
    ['not a uuid', 'abc'],
    ['an empty string', ''],
    ['a number', 7],
    ['null', null],
    ['an array holding a uuid', [BOARD]],
    ['a uuid with a suffix', `${BOARD}x`],
    ['a join code', CODE],
  ])('rejects an id that is %s as invalid, with no RPC', async (_n, id) => {
    expect(await regenerateBoardCodeAction(id)).toEqual({ ok: false, error: 'invalid' })
    expect(rpc.calls).toEqual([])
  })

  it('a signed-out caller gets unauthenticated and no RPC', async () => {
    rpc.user = null
    expect(await regenerateBoardCodeAction(BOARD)).toEqual({ ok: false, error: 'unauthenticated' })
    expect(rpc.calls).toEqual([])
  })

  it('a caller who is not the owner (42501) gets forbidden', async () => {
    fails('42501')
    expect(await regenerateBoardCodeAction(BOARD)).toEqual({ ok: false, error: 'forbidden' })
  })

  it('maps an unexpected error to server_error without the new or old code in the logs', async () => {
    fails('XX000', `secret ${CODE}`)
    expect(await regenerateBoardCodeAction(BOARD)).toEqual({ ok: false, error: 'server_error' })
    expect(JSON.stringify(logged)).not.toMatch(new RegExp(`${CODE}|secret`))
  })
})

// The upload sheet's destinations are built in the (app) layout, so a Board that was just created or joined shows up there
// only if the layout is revalidated (found by the B10 E2E).
describe('board destinations in the upload sheet', () => {
  beforeEach(() => vi.mocked(revalidatePath).mockClear())

  it('createBoardAction revalidates the (app) layout after a Board is created', async () => {
    await createBoardAction(input())
    expect(revalidatePath).toHaveBeenCalledWith('/', 'layout')
  })

  it('joinBoardAction revalidates the (app) layout after a join', async () => {
    await joinBoardAction(CODE)
    expect(revalidatePath).toHaveBeenCalledWith('/', 'layout')
  })

  it('a failed create or join revalidates nothing', async () => {
    fails('XX000')
    await createBoardAction(input())
    await joinBoardAction(CODE)
    expect(revalidatePath).not.toHaveBeenCalled()
  })
})
