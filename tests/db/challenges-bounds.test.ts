import { beforeAll, describe, expect, it } from 'vitest'
import { parsePromptRef } from '@/domains/challenges/domain/decks'
import {
  MAX_DECK_NAME_LENGTH, MAX_DECK_SLUG_LENGTH, MAX_DECKS_PER_OWNER, MAX_PROMPT_REF_LENGTH, MAX_PROMPT_TEXT_LENGTH,
  MAX_PROMPTS_PER_DECK, SPINS_PER_HOUR, SPUN_AT_MAX_FUTURE_MINUTES, SPUN_AT_MAX_PAST_DAYS, TIMER_MAX_HOURS,
} from '@/domains/challenges/domain/limits'
import { admin, makeUser, type TestUser } from './helpers'
import { adminRows, ownDeck, ownPrompt, spin } from './challenges-fixtures'
import { CHECK_VIOLATION, QUOTA_EXCEEDED } from './shots-fixtures'

// Contract between the database and challenges/domain/limits.ts (ADR 0030): each bound is accepted at the limit and
// rejected one past it. Red first: before the migration every insert answers PGRST205.
// All writes go through the owner's anon-key client; admin() only counts rows and deletes a user for the cascade.

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR
const iso = (ms: number) => new Date(ms).toISOString()
const count = async (table: string, column: string, value: string) =>
  (await admin().from(table).select('id', { count: 'exact', head: true }).eq(column, value)).count

describe('decks: bounds', () => {
  let u: TestUser
  beforeAll(async () => { u = await makeUser() })

  it(`accepts a ${MAX_DECK_NAME_LENGTH}-character name and rejects an empty or ${MAX_DECK_NAME_LENGTH + 1}-character one`, async () => {
    const ok = await u.client.from('decks').insert({ owner_id: u.id, name: 'x'.repeat(MAX_DECK_NAME_LENGTH), kind: 'prompt' })
    expect(ok.error).toBeNull()
    for (const name of ['', 'x'.repeat(MAX_DECK_NAME_LENGTH + 1)]) {
      expect((await u.client.from('decks').insert({ owner_id: u.id, name, kind: 'prompt' })).error?.code).toBe(CHECK_VIOLATION)
    }
  })

  it(`rejects renaming a deck to ${MAX_DECK_NAME_LENGTH + 1} characters`, async () => {
    const id = await ownDeck(u, 'Kept')
    const { error } = await u.client.from('decks').update({ name: 'x'.repeat(MAX_DECK_NAME_LENGTH + 1) }).eq('id', id)
    expect(error?.code).toBe(CHECK_VIOLATION)
    expect((await adminRows('decks', 'id', id))[0]?.name).toBe('Kept')
  })

  it('copied_from accepts a deck slug and rejects anything else', async () => {
    const insert = (copied_from: string) => u.client.from('decks').insert({ owner_id: u.id, name: 'Copy', kind: 'prompt', copied_from })
    expect((await insert('find-the-lesson-in-the-wild')).error).toBeNull()
    expect((await insert('x'.repeat(MAX_DECK_SLUG_LENGTH))).error).toBeNull()
    for (const bad of ['', 'Subjects', 'subjects/red', 'a--b', '-a', 'a-', '../x', 'x'.repeat(MAX_DECK_SLUG_LENGTH + 1)]) {
      expect((await insert(bad)).error?.code, bad).toBe(CHECK_VIOLATION)
    }
  })

  it(`accepts ${MAX_DECKS_PER_OWNER} decks per owner and rejects the ${MAX_DECKS_PER_OWNER + 1}st`, async () => {
    const v = await makeUser()
    const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ owner_id: v.id, name: `D${i}`, kind: 'prompt' }))
    expect((await v.client.from('decks').insert(rows(MAX_DECKS_PER_OWNER))).error).toBeNull()
    const over = await v.client.from('decks').insert(rows(1))
    expect(over.error?.code).toBe(QUOTA_EXCEEDED)
    expect(await count('decks', 'owner_id', v.id)).toBe(MAX_DECKS_PER_OWNER)
    const other = await makeUser()
    expect((await other.client.from('decks').insert({ owner_id: other.id, name: 'Free', kind: 'prompt' })).error).toBeNull()
  })
})

describe('prompts: bounds', () => {
  let u: TestUser
  let deck: string
  beforeAll(async () => {
    u = await makeUser()
    deck = await ownDeck(u)
  })

  it(`accepts ${MAX_PROMPT_TEXT_LENGTH}-character text and rejects empty or ${MAX_PROMPT_TEXT_LENGTH + 1}-character text`, async () => {
    expect((await u.client.from('prompts').insert({ deck_id: deck, text: 'x'.repeat(MAX_PROMPT_TEXT_LENGTH) })).error).toBeNull()
    for (const text of ['', 'x'.repeat(MAX_PROMPT_TEXT_LENGTH + 1)]) {
      expect((await u.client.from('prompts').insert({ deck_id: deck, text })).error?.code).toBe(CHECK_VIOLATION)
    }
  })

  it(`rejects editing a Prompt to ${MAX_PROMPT_TEXT_LENGTH + 1} characters`, async () => {
    const id = await ownPrompt(u, deck, 'Kept')
    const { error } = await u.client.from('prompts').update({ text: 'x'.repeat(MAX_PROMPT_TEXT_LENGTH + 1) }).eq('id', id)
    expect(error?.code).toBe(CHECK_VIOLATION)
    expect((await adminRows('prompts', 'id', id))[0]?.text).toBe('Kept')
  })

  it(`accepts ${MAX_PROMPTS_PER_DECK} Prompts per deck and rejects the ${MAX_PROMPTS_PER_DECK + 1}st`, async () => {
    const full = await ownDeck(u, 'Full')
    const rows = (n: number) => Array.from({ length: n }, (_, i) => ({ deck_id: full, text: `P${i}`, position: i }))
    expect((await u.client.from('prompts').insert(rows(MAX_PROMPTS_PER_DECK))).error).toBeNull()
    const over = await u.client.from('prompts').insert(rows(1))
    expect(over.error?.code).toBe(QUOTA_EXCEEDED)
    expect(await count('prompts', 'deck_id', full)).toBe(MAX_PROMPTS_PER_DECK)
    // The cap is per deck: another deck of the same owner still takes Prompts.
    expect((await u.client.from('prompts').insert({ deck_id: deck, text: 'Elsewhere' })).error).toBeNull()
  })
})

describe('spins: text and ref bounds', () => {
  let u: TestUser
  beforeAll(async () => { u = await makeUser() })
  const insert = (over: Record<string, unknown>) => u.client.from('spins').insert(spin(u, over))

  it(`accepts ${MAX_PROMPT_TEXT_LENGTH}-character snapshots and rejects empty or ${MAX_PROMPT_TEXT_LENGTH + 1}-character ones`, async () => {
    const max = 'x'.repeat(MAX_PROMPT_TEXT_LENGTH)
    const over = 'x'.repeat(MAX_PROMPT_TEXT_LENGTH + 1)
    expect((await insert({ prompt_text: max, modifier_ref: 'modifiers/x', modifier_text: max })).error).toBeNull()
    expect((await insert({ prompt_text: '' })).error?.code).toBe(CHECK_VIOLATION)
    expect((await insert({ prompt_text: over })).error?.code).toBe(CHECK_VIOLATION)
    expect((await insert({ modifier_ref: 'modifiers/x', modifier_text: '' })).error?.code).toBe(CHECK_VIOLATION)
    expect((await insert({ modifier_ref: 'modifiers/x', modifier_text: over })).error?.code).toBe(CHECK_VIOLATION)
  })

  it('rejects a modifier ref without its text, or text without its ref', async () => {
    expect((await insert({ modifier_ref: 'modifiers/x' })).error?.code).toBe(CHECK_VIOLATION)
    expect((await insert({ modifier_text: 'From below' })).error?.code).toBe(CHECK_VIOLATION)
  })

  // The database accepts exactly the refs parsePromptRef accepts (ADR 0030), up to MAX_PROMPT_REF_LENGTH.
  const uuid = '0b7a3c1e-9f2d-4e8a-b6c5-1d2e3f4a5b6c'
  const refs = [
    'subjects/red', 'find-the-lesson-in-the-wild/light--side-light', 'a/b', 'a1-b2/c3--d4-e5', uuid,
    '', 'subjects', 'subjects/', '/red', 'subjects/red/x', 'Subjects/red', 'subjects/Red', 'subjects/red--',
    'subjects/--red', 'subjects/red---x', 'sub--jects/red', '-subjects/red', 'subjects/red ', ' subjects/red',
    'subjects/red\n', `${uuid}/red`, uuid.toUpperCase(), `${uuid}x`, uuid.replaceAll('-', ''), 'subjects\\red',
  ]
  it.each(refs.map((r) => [JSON.stringify(r), r]))('prompt_ref %s is stored iff parsePromptRef accepts it', async (_n, ref) => {
    const { error } = await insert({ prompt_ref: ref })
    if (parsePromptRef(ref)) expect(error).toBeNull()
    else expect(error?.code).toBe(CHECK_VIOLATION)
  })

  it('modifier_ref follows the same format', async () => {
    expect((await insert({ modifier_ref: `${uuid}/red`, modifier_text: 'x' })).error?.code).toBe(CHECK_VIOLATION)
    expect((await insert({ modifier_ref: 'Modifiers/x', modifier_text: 'x' })).error?.code).toBe(CHECK_VIOLATION)
    expect((await insert({ modifier_ref: uuid, modifier_text: 'x' })).error).toBeNull()
  })

  it(`accepts a ${MAX_PROMPT_REF_LENGTH}-character ref and rejects a ${MAX_PROMPT_REF_LENGTH + 1}-character one`, async () => {
    const ref = (n: number) => `d/${'k'.repeat(n - 2)}`
    expect(parsePromptRef(ref(MAX_PROMPT_REF_LENGTH + 1))).not.toBeNull()
    expect((await insert({ prompt_ref: ref(MAX_PROMPT_REF_LENGTH) })).error).toBeNull()
    expect((await insert({ prompt_ref: ref(MAX_PROMPT_REF_LENGTH + 1) })).error?.code).toBe(CHECK_VIOLATION)
  })
})

describe('spins: time bounds', () => {
  let u: TestUser
  beforeAll(async () => { u = await makeUser() })
  const insert = (over: Record<string, unknown>) => u.client.from('spins').insert(spin(u, over))

  // A minute of margin on each side keeps the window tests independent of request latency.
  it(`accepts spun_at up to ${SPUN_AT_MAX_PAST_DAYS} days old and rejects ${SPUN_AT_MAX_PAST_DAYS + 1} days old`, async () => {
    expect((await insert({ spun_at: iso(Date.now() - SPUN_AT_MAX_PAST_DAYS * DAY + MIN) })).error).toBeNull()
    expect((await insert({ spun_at: iso(Date.now() - (SPUN_AT_MAX_PAST_DAYS + 1) * DAY) })).error?.code).toBe(CHECK_VIOLATION)
    expect((await insert({ spun_at: iso(Date.now() - SPUN_AT_MAX_PAST_DAYS * DAY - MIN) })).error?.code).toBe(CHECK_VIOLATION)
  })

  it(`accepts spun_at up to ${SPUN_AT_MAX_FUTURE_MINUTES} minutes ahead and rejects later`, async () => {
    expect((await insert({ spun_at: iso(Date.now() + (SPUN_AT_MAX_FUTURE_MINUTES - 1) * MIN) })).error).toBeNull()
    expect((await insert({ spun_at: iso(Date.now() + (SPUN_AT_MAX_FUTURE_MINUTES + 1) * MIN) })).error?.code).toBe(CHECK_VIOLATION)
  })

  it(`accepts a timer of exactly ${TIMER_MAX_HOURS} hours and rejects longer, equal or earlier ends`, async () => {
    const at = Date.now()
    const timer = (ends: number) => insert({ spun_at: iso(at), timer_ends_at: iso(ends) })
    expect((await timer(at + TIMER_MAX_HOURS * HOUR)).error).toBeNull()
    expect((await timer(at + 1000)).error).toBeNull()
    expect((await timer(at + TIMER_MAX_HOURS * HOUR + 1000)).error?.code).toBe(CHECK_VIOLATION)
    expect((await timer(at)).error?.code).toBe(CHECK_VIOLATION)
    expect((await timer(at - MIN)).error?.code).toBe(CHECK_VIOLATION)
  })
})

describe(`spins: ${SPINS_PER_HOUR} per owner per rolling hour`, () => {
  const rows = (u: TestUser, n: number) => Array.from({ length: n }, () => spin(u))

  it(`accepts ${SPINS_PER_HOUR} spins in an hour and rejects the ${SPINS_PER_HOUR + 1}st`, async () => {
    const u = await makeUser()
    expect((await u.client.from('spins').insert(rows(u, SPINS_PER_HOUR))).error).toBeNull()
    const over = await u.client.from('spins').insert(rows(u, 1))
    expect(over.error?.code).toBe(QUOTA_EXCEEDED)
    expect(await count('spins', 'owner_id', u.id)).toBe(SPINS_PER_HOUR)
    // One user's limit does not block another.
    const other = await makeUser()
    expect((await other.client.from('spins').insert(spin(other))).error).toBeNull()
  })

  it('counts by server time, so backdating spun_at does not escape the limit', async () => {
    const u = await makeUser()
    const old = rows(u, SPINS_PER_HOUR).map((r) => ({ ...r, spun_at: iso(Date.now() - 2 * DAY) }))
    expect((await u.client.from('spins').insert(old)).error).toBeNull()
    expect((await u.client.from('spins').insert(spin(u, { spun_at: iso(Date.now() - 3 * DAY) }))).error?.code).toBe(QUOTA_EXCEEDED)
  })

  // Pins the window length: the count covers one hour, not longer. created_at is server-set, so admin() backdates.
  it('does not count spins created more than an hour ago', async () => {
    const u = await makeUser()
    const old = rows(u, SPINS_PER_HOUR).map((r) => ({ ...r, created_at: iso(Date.now() - HOUR - 2 * MIN) }))
    expect((await admin().from('spins').insert(old)).error).toBeNull() // arrange: backdated, service role only
    expect(await count('spins', 'owner_id', u.id)).toBe(SPINS_PER_HOUR)
    expect((await u.client.from('spins').insert(spin(u))).error).toBeNull()
  })

  it(`rejects a single bulk insert of ${SPINS_PER_HOUR + 1} as a whole`, async () => {
    const u = await makeUser()
    expect((await u.client.from('spins').insert(rows(u, SPINS_PER_HOUR + 1))).error?.code).toBe(QUOTA_EXCEEDED)
    expect(await count('spins', 'owner_id', u.id)).toBe(0)
  })
})

describe('spins: idempotent insert (S4 sync retries)', () => {
  it('upserting the same spin id twice with ignoreDuplicates leaves one unchanged row and no error', async () => {
    const u = await makeUser()
    const row = spin(u)
    const first = await u.client.from('spins').upsert(row, { onConflict: 'id', ignoreDuplicates: true })
    expect(first.error).toBeNull()
    const again = await u.client.from('spins').upsert({ ...row, prompt_text: 'changed' }, { onConflict: 'id', ignoreDuplicates: true })
    expect(again.error).toBeNull()
    const { data } = await u.client.from('spins').select('id, prompt_text').eq('id', row.id)
    expect(data).toEqual([{ id: row.id, prompt_text: 'Something red' }])
  })

  it(`a retry of an already stored spin succeeds even at the hourly limit`, async () => {
    const u = await makeUser()
    const first = spin(u)
    const rows = [first, ...Array.from({ length: SPINS_PER_HOUR - 1 }, () => spin(u))]
    expect((await u.client.from('spins').insert(rows)).error).toBeNull()
    expect((await u.client.from('spins').upsert(first, { onConflict: 'id', ignoreDuplicates: true })).error).toBeNull()
    expect(await count('spins', 'owner_id', u.id)).toBe(SPINS_PER_HOUR)
  })
})

describe('cascades', () => {
  it('deleting a deck removes its Prompts and leaves spins that used them intact (snapshot)', async () => {
    const u = await makeUser()
    const deck = await ownDeck(u)
    const prompt = await ownPrompt(u, deck, 'Something round')
    const row = spin(u, { prompt_ref: prompt, prompt_text: 'Something round' })
    expect((await u.client.from('spins').insert(row)).error).toBeNull()
    expect((await u.client.from('decks').delete().eq('id', deck)).error).toBeNull()
    expect(await count('prompts', 'deck_id', deck)).toBe(0)
    const { data } = await u.client.from('spins').select('prompt_ref, prompt_text').eq('id', row.id)
    expect(data).toEqual([{ prompt_ref: prompt, prompt_text: 'Something round' }])
  })

  it("deleting the user removes the user's decks, Prompts and spins", async () => {
    const u = await makeUser()
    const deck = await ownDeck(u)
    await ownPrompt(u, deck)
    expect((await u.client.from('spins').insert(spin(u))).error).toBeNull()
    expect(await count('prompts', 'deck_id', deck)).toBe(1)
    expect((await admin().auth.admin.deleteUser(u.id)).error).toBeNull() // arrange
    expect(await count('decks', 'owner_id', u.id)).toBe(0)
    expect(await count('prompts', 'deck_id', deck)).toBe(0)
    expect(await count('spins', 'owner_id', u.id)).toBe(0)
  })
})
