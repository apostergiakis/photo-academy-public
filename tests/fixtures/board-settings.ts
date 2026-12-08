import type { BoardRule, BoardSettings } from '@/domains/challenges'

// Shared by tests/unit/challenges/board-settings.test.ts and B2's RLS test.
// B2 replays VALID_BOARD_SETTINGS (must be accepted) and INVALID_BOARD_SETTINGS (each must be rejected). Every
// INVALID entry is well-typed, so a typed column can hold it. Some of its rules are enforced by trigger or the
// create_board RPC rather than a CHECK (a CHECK cannot use now() or a subquery: ends_at, pool size, decks).
// INVALID_BOARD_INPUT is parse-only: wrong JSON types and non-integers never reach a typed column (a Postgres int
// cast would round 7.5), so B2 does not replay it.
// Dates are computed from `now`: B2 calls boardSettingsFixtures(its own now) to replay the 31-day boundaries.
// Plain data, camelCase; B2 maps to snake_case columns.

export type ValidFixture = { label: string; settings: BoardSettings }
export type InvalidFixture = { label: string; settings: BoardSettings; rule: BoardRule }

export const FIXTURE_NOW = new Date('2026-10-17T12:00:00.000Z')
const MS = { minute: 60_000, day: 86_400_000 }

const snap = { ref: 'colours/red', text: 'Something red' }
const extra = { ref: 'modifiers/from-low', text: 'Shoot from low down' }
const decks = (n: number) => Array.from({ length: n }, (_, i) => `deck-${i + 1}`)

const base: BoardSettings = {
  name: 'Sunday walk',
  template: 'plain',
  targetMode: 'same',
  assignMode: null,
  sharedTarget: snap,
  extraCredit: null,
  deckRefs: ['colours'],
  poolSize: 12,
  gridSize: null,
  shotsRequired: 3,
  timerMinutes: null,
  endsAt: null,
}
const mk = (over: Partial<BoardSettings>): BoardSettings => ({ ...base, ...over })
// Deliberately wrong types for shape checks; the validator takes unknown.
const bad = <T>(v: unknown) => v as T

const sep = { targetMode: 'separate', sharedTarget: null } as const
const grid = (gridSize: 3 | 5, poolSize: number) => ({ targetMode: 'grid', sharedTarget: null, gridSize, poolSize }) as const
const bingo = { template: 'bingo' } as const
const weekly = { template: 'weekly' } as const
const swapBoard = { template: 'blind_swap', ...sep, assignMode: 'swap' } as const

const validList = (inMs: (ms: number) => Date): ValidFixture[] => [
  { label: 'plain, same target', settings: mk({}) },
  { label: 'plain, separate, spin', settings: mk({ ...sep, assignMode: 'spin' }) },
  { label: 'plain, separate, creator', settings: mk({ ...sep, assignMode: 'creator' }) },
  { label: 'plain, separate, self', settings: mk({ ...sep, assignMode: 'self' }) },
  { label: 'weekly, same target', settings: mk({ ...weekly }) },
  { label: 'weekly, separate, spin', settings: mk({ ...weekly, ...sep, assignMode: 'spin' }) },
  { label: 'weekly, separate, creator', settings: mk({ ...weekly, ...sep, assignMode: 'creator' }) },
  { label: 'weekly, separate, self', settings: mk({ ...weekly, ...sep, assignMode: 'self' }) },
  { label: 'weekly, grid 3, pool 9', settings: mk({ ...weekly, ...grid(3, 9) }) },
  { label: 'weekly, grid 5, pool 25', settings: mk({ ...weekly, ...grid(5, 25) }) },
  { label: 'weekly with extra credit', settings: mk({ ...weekly, extraCredit: extra, endsAt: inMs(7 * MS.day) }) },
  { label: 'bingo 3, pool 9', settings: mk({ ...bingo, ...grid(3, 9) }) },
  { label: 'bingo 5, pool 25', settings: mk({ ...bingo, ...grid(5, 25) }) },
  { label: 'blind swap', settings: mk({ ...swapBoard }) },
  { label: 'timer 5 minutes', settings: mk({ timerMinutes: 5 }) },
  { label: 'timer 1440 minutes', settings: mk({ timerMinutes: 1440 }) },
  { label: 'endsAt exactly now + 31 days', settings: mk({ endsAt: inMs(31 * MS.day) }) },
  { label: 'endsAt 1 ms from now', settings: mk({ endsAt: inMs(1) }) },
  { label: 'shotsRequired 1', settings: mk({ shotsRequired: 1 }) },
  { label: 'shotsRequired 10', settings: mk({ shotsRequired: 10 }) },
  { label: '11 decks', settings: mk({ deckRefs: decks(11) }) },
  { label: '60-character name', settings: mk({ name: 'n'.repeat(60) }) },
  // MAX_DECK_REF_LENGTH (100): the boards.deck_refs CHECK caps every element.
  { label: '100-character deck ref', settings: mk({ deckRefs: ['d'.repeat(100)] }) },
]

const invalidList = (inMs: (ms: number) => Date): InvalidFixture[] => [
  // template_mode
  { label: 'bingo with same', settings: mk({ ...bingo }), rule: 'template_mode' },
  { label: 'bingo with separate', settings: mk({ ...bingo, ...sep, assignMode: 'spin' }), rule: 'template_mode' },
  { label: 'plain with grid', settings: mk({ ...grid(3, 9) }), rule: 'template_mode' },
  { label: 'blind swap with same', settings: mk({ template: 'blind_swap', assignMode: 'swap', sharedTarget: null, targetMode: 'same' }), rule: 'template_mode' },
  // assign_mode
  { label: 'swap on plain', settings: mk({ ...sep, assignMode: 'swap' }), rule: 'assign_mode' },
  { label: 'swap on weekly separate', settings: mk({ ...weekly, ...sep, assignMode: 'swap' }), rule: 'assign_mode' },
  { label: 'blind swap with spin', settings: mk({ ...swapBoard, assignMode: 'spin' }), rule: 'assign_mode' },
  { label: 'blind swap without assignMode', settings: mk({ ...swapBoard, assignMode: null }), rule: 'assign_mode' },
  { label: 'assignMode set in same mode', settings: mk({ assignMode: 'spin' }), rule: 'assign_mode' },
  { label: 'separate without assignMode', settings: mk({ ...sep }), rule: 'assign_mode' },
  { label: 'forged assignMode', settings: mk({ ...sep, assignMode: bad('hacker') }), rule: 'assign_mode' },
  // shared_target
  { label: 'shared target in separate mode', settings: mk({ ...sep, assignMode: 'spin', sharedTarget: snap }), rule: 'shared_target' },
  { label: 'same without shared target', settings: mk({ sharedTarget: null }), rule: 'shared_target' },
  { label: 'shared target with empty text', settings: mk({ sharedTarget: { ref: 'colours/red', text: '  ' } }), rule: 'shared_target' },
  { label: 'shared target with overlong text', settings: mk({ sharedTarget: { ref: 'colours/red', text: 't'.repeat(121) } }), rule: 'shared_target' },
  { label: 'shared target with overlong ref', settings: mk({ sharedTarget: { ref: 'r'.repeat(201), text: 'Red' } }), rule: 'shared_target' },
  // extra_credit
  { label: 'extra credit on plain', settings: mk({ extraCredit: extra }), rule: 'extra_credit' },
  { label: 'extra credit on bingo', settings: mk({ ...bingo, ...grid(3, 9), extraCredit: extra }), rule: 'extra_credit' },
  { label: 'extra credit on blind swap', settings: mk({ ...swapBoard, extraCredit: extra }), rule: 'extra_credit' },
  // grid_size
  { label: 'grid size 4', settings: mk({ ...weekly, ...grid(3, 25), gridSize: bad(4) }), rule: 'grid_size' },
  { label: 'grid without gridSize', settings: mk({ ...weekly, ...grid(3, 25), gridSize: null }), rule: 'grid_size' },
  { label: 'gridSize set outside grid', settings: mk({ gridSize: 3 }), rule: 'grid_size' },
  { label: 'gridSize set on separate', settings: mk({ ...sep, assignMode: 'spin', gridSize: 5 }), rule: 'grid_size' },
  // pool_too_small
  { label: 'bingo 3 with pool 8', settings: mk({ ...bingo, ...grid(3, 8) }), rule: 'pool_too_small' },
  { label: 'bingo 5 with pool 24', settings: mk({ ...bingo, ...grid(5, 24) }), rule: 'pool_too_small' },
  { label: 'weekly grid 5 with pool 9', settings: mk({ ...weekly, ...grid(5, 9) }), rule: 'pool_too_small' },
  // timer
  { label: 'timer 0', settings: mk({ timerMinutes: 0 }), rule: 'timer' },
  { label: 'timer 4', settings: mk({ timerMinutes: 4 }), rule: 'timer' },
  { label: 'timer 1441', settings: mk({ timerMinutes: 1441 }), rule: 'timer' },
  { label: 'timer 25 h (1500)', settings: mk({ timerMinutes: 1500 }), rule: 'timer' },
  // ends_at
  { label: 'endsAt = now', settings: mk({ endsAt: inMs(0) }), rule: 'ends_at' },
  { label: 'endsAt in the past', settings: mk({ endsAt: inMs(-MS.day) }), rule: 'ends_at' },
  { label: 'endsAt now + 31 days + 1 ms', settings: mk({ endsAt: inMs(31 * MS.day + 1) }), rule: 'ends_at' },
  // name
  { label: 'empty name', settings: mk({ name: '' }), rule: 'name' },
  { label: 'whitespace name', settings: mk({ name: '   ' }), rule: 'name' },
  { label: '61-character name', settings: mk({ name: 'n'.repeat(61) }), rule: 'name' },
  // decks
  { label: 'no decks', settings: mk({ deckRefs: [] }), rule: 'decks' },
  { label: '12 decks', settings: mk({ deckRefs: decks(12) }), rule: 'decks' },
  { label: 'duplicate deck', settings: mk({ deckRefs: ['colours', 'colours'] }), rule: 'decks' },
  { label: 'empty deck ref', settings: mk({ deckRefs: [''] }), rule: 'decks' },
  { label: '101-character deck ref', settings: mk({ deckRefs: ['d'.repeat(101)] }), rule: 'decks' },
  // pool_size
  { label: 'poolSize 0', settings: mk({ poolSize: 0 }), rule: 'pool_size' },
  // shots_required
  { label: 'shotsRequired 0', settings: mk({ shotsRequired: 0 }), rule: 'shots_required' },
  { label: 'shotsRequired 11', settings: mk({ shotsRequired: 11 }), rule: 'shots_required' },
]
const inputList = (): InvalidFixture[] => [
  { label: 'timer 7.5', settings: mk({ timerMinutes: 7.5 }), rule: 'timer' },
  { label: 'timer as string', settings: mk({ timerMinutes: bad('30') }), rule: 'timer' },
  { label: 'endsAt not a date', settings: mk({ endsAt: bad('next tuesday') }), rule: 'ends_at' },
  { label: 'name as number', settings: mk({ name: bad(7) }), rule: 'name' },
  { label: 'decks as string', settings: mk({ deckRefs: bad('colours') }), rule: 'decks' },
  { label: 'poolSize 1.5', settings: mk({ poolSize: 1.5 }), rule: 'pool_size' },
  { label: 'shotsRequired 2.5', settings: mk({ shotsRequired: 2.5 }), rule: 'shots_required' },
]

/** Every fixture list with dates relative to `now`. */
export function boardSettingsFixtures(now: Date) {
  const inMs = (ms: number) => new Date(now.getTime() + ms)
  return { valid: validList(inMs), invalid: invalidList(inMs), invalidInput: inputList() }
}

const defaults = boardSettingsFixtures(FIXTURE_NOW)
export const VALID_BOARD_SETTINGS = defaults.valid
export const INVALID_BOARD_SETTINGS = defaults.invalid
export const INVALID_BOARD_INPUT = defaults.invalidInput
