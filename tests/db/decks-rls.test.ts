import { beforeAll, describe, expect, it } from 'vitest'
import { anon, makeUser, type TestUser } from './helpers'
import { adminRows, ownDeck } from './challenges-fixtures'
import { CHECK_VIOLATION, PERMISSION_DENIED } from './shots-fixtures'

// Red first: before the migration PostgREST answers PGRST205 and every test fails.
// User decks are private to their owner (PRD 4). admin() only reads state back after a denial.

let a: TestUser
let b: TestUser
let deckOfA: string

const adminDeck = (id: string) => adminRows('decks', 'id', id)

beforeAll(async () => {
  a = await makeUser()
  b = await makeUser()
  deckOfA = await ownDeck(a, 'Reds')
})

describe('decks: owner', () => {
  it('the owner creates a deck and reads it back', async () => {
    const ins = await a.client
      .from('decks')
      .insert({ owner_id: a.id, name: 'Twists', kind: 'modifier', copied_from: 'modifiers' })
      .select('id')
      .single()
    expect(ins.error).toBeNull()
    const { data, error } = await a.client.from('decks').select('owner_id, name, kind, copied_from').eq('id', ins.data?.id)
    expect(error).toBeNull()
    expect(data).toEqual([{ owner_id: a.id, name: 'Twists', kind: 'modifier', copied_from: 'modifiers' }])
  })

  it('the owner renames their deck', async () => {
    const id = await ownDeck(a, 'Before')
    const { error } = await a.client.from('decks').update({ name: 'After' }).eq('id', id)
    expect(error).toBeNull()
    expect((await adminDeck(id))[0]?.name).toBe('After')
  })

  it('the owner deletes their deck', async () => {
    const id = await ownDeck(a)
    const { error } = await a.client.from('decks').delete().eq('id', id)
    expect(error).toBeNull()
    expect(await adminDeck(id)).toEqual([])
  })

  it('rejects an unknown kind', async () => {
    const { error } = await a.client.from('decks').insert({ owner_id: a.id, name: 'x', kind: 'board' })
    expect(error?.code).toBe(CHECK_VIOLATION)
  })
})

describe('decks: protected columns', () => {
  it.each([
    ['owner_id', () => ({ owner_id: b.id })],
    ['kind', () => ({ kind: 'modifier' })],
    ['copied_from', () => ({ copied_from: 'subjects' })],
    ['created_at', () => ({ created_at: '2020-01-01T00:00:00Z' })],
    ['id', () => ({ id: crypto.randomUUID() })],
  ])('the owner cannot update %s (column grant)', async (_col, patch) => {
    const before = await adminDeck(deckOfA)
    const { error } = await a.client.from('decks').update(patch()).eq('id', deckOfA)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await adminDeck(deckOfA)).toEqual(before)
  })

  it.each([
    ['id', { id: crypto.randomUUID() }],
    ['created_at', { created_at: '2020-01-01T00:00:00Z' }],
  ])('the owner cannot choose %s on insert (column grant)', async (_col, extra) => {
    const { error } = await a.client.from('decks').insert({ owner_id: a.id, name: 'x', kind: 'prompt', ...extra })
    expect(error?.code).toBe(PERMISSION_DENIED)
  })
})

describe('decks: another user', () => {
  it("reads none of the owner's decks", async () => {
    expect(await adminDeck(deckOfA)).toHaveLength(1)
    const byId = await b.client.from('decks').select('id').eq('id', deckOfA)
    expect(byId.error).toBeNull()
    expect(byId.data).toEqual([])
    const all = await b.client.from('decks').select('id')
    expect(all.error).toBeNull()
    expect(all.data?.map((r) => r.id)).not.toContain(deckOfA)
  })

  it('cannot create a deck owned by the owner (identity spoof)', async () => {
    const { error } = await b.client.from('decks').insert({ owner_id: a.id, name: 'Spoof', kind: 'prompt' })
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect((await a.client.from('decks').select('id').eq('name', 'Spoof')).data).toEqual([])
  })

  it("cannot rename the owner's deck", async () => {
    await b.client.from('decks').update({ name: 'pwned' }).eq('id', deckOfA)
    expect((await adminDeck(deckOfA))[0]?.name).toBe('Reds')
  })

  it("cannot delete the owner's deck", async () => {
    await b.client.from('decks').delete().eq('id', deckOfA)
    expect(await adminDeck(deckOfA)).toHaveLength(1)
  })

  it('still creates, reads and renames their own deck (the denials are the policy, not the query)', async () => {
    const id = await ownDeck(b, 'Mine')
    expect((await b.client.from('decks').update({ name: 'Still mine' }).eq('id', id)).error).toBeNull()
    expect((await b.client.from('decks').select('name').eq('id', id)).data).toEqual([{ name: 'Still mine' }])
  })
})

describe('decks: anonymous', () => {
  it('cannot select, insert, update or delete', async () => {
    const c = anon()
    expect((await c.from('decks').select('id')).error?.code).toBe(PERMISSION_DENIED)
    expect((await c.from('decks').insert({ owner_id: a.id, name: 'anon', kind: 'prompt' })).error?.code).toBe(PERMISSION_DENIED)
    expect((await c.from('decks').update({ name: 'anon' }).eq('id', deckOfA)).error?.code).toBe(PERMISSION_DENIED)
    expect((await c.from('decks').delete().eq('id', deckOfA)).error?.code).toBe(PERMISSION_DENIED)
    expect((await adminDeck(deckOfA))[0]?.name).toBe('Reds')
  })
})
