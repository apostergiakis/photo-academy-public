import { beforeAll, describe, expect, it } from 'vitest'
import { anon, makeUser, type TestUser } from './helpers'
import { adminRows, ownDeck, ownPrompt } from './challenges-fixtures'
import { PERMISSION_DENIED } from './shots-fixtures'

// Red first: before the migration PostgREST answers PGRST205 and every test fails.
// Prompts have no owner_id: every policy goes through the owning deck. admin() only reads state back.

let a: TestUser
let b: TestUser
let deckOfA: string
let deckOfB: string
let promptOfA: string

const adminPrompt = (id: string) => adminRows('prompts', 'id', id)

beforeAll(async () => {
  a = await makeUser()
  b = await makeUser()
  deckOfA = await ownDeck(a)
  deckOfB = await ownDeck(b)
  promptOfA = await ownPrompt(a, deckOfA, 'Something red')
})

describe('prompts: owner of the deck', () => {
  it('adds a Prompt with a position and reads it back', async () => {
    const ins = await a.client.from('prompts').insert({ deck_id: deckOfA, text: 'A long shadow', position: 3 }).select('id').single()
    expect(ins.error).toBeNull()
    const { data, error } = await a.client.from('prompts').select('deck_id, text, position').eq('id', ins.data?.id)
    expect(error).toBeNull()
    expect(data).toEqual([{ deck_id: deckOfA, text: 'A long shadow', position: 3 }])
  })

  it('edits the text and position of a Prompt', async () => {
    const id = await ownPrompt(a, deckOfA)
    const { error } = await a.client.from('prompts').update({ text: 'Edited', position: 7 }).eq('id', id)
    expect(error).toBeNull()
    expect(await adminPrompt(id)).toMatchObject([{ text: 'Edited', position: 7 }])
  })

  it('removes a Prompt', async () => {
    const id = await ownPrompt(a, deckOfA)
    expect((await a.client.from('prompts').delete().eq('id', id)).error).toBeNull()
    expect(await adminPrompt(id)).toEqual([])
  })
})

describe('prompts: protected columns', () => {
  it.each([
    ['deck_id', () => ({ deck_id: deckOfB })],
    ['id', () => ({ id: crypto.randomUUID() })],
    ['created_at', () => ({ created_at: '2020-01-01T00:00:00Z' })],
  ])('the owner cannot update %s (column grant: a Prompt never moves decks)', async (_col, patch) => {
    const before = await adminPrompt(promptOfA)
    const { error } = await a.client.from('prompts').update(patch()).eq('id', promptOfA)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await adminPrompt(promptOfA)).toEqual(before)
  })

  it('the owner cannot choose id on insert (column grant)', async () => {
    const { error } = await a.client.from('prompts').insert({ id: crypto.randomUUID(), deck_id: deckOfA, text: 'x' })
    expect(error?.code).toBe(PERMISSION_DENIED)
  })
})

describe('prompts: another user', () => {
  it("reads none of the owner's Prompts", async () => {
    expect(await adminPrompt(promptOfA)).toHaveLength(1)
    const byId = await b.client.from('prompts').select('id').eq('id', promptOfA)
    expect(byId.error).toBeNull()
    expect(byId.data).toEqual([])
    const byDeck = await b.client.from('prompts').select('id').eq('deck_id', deckOfA)
    expect(byDeck.data).toEqual([])
    const all = await b.client.from('prompts').select('id')
    expect(all.data?.map((r) => r.id)).not.toContain(promptOfA)
  })

  it("cannot add a Prompt to the owner's deck", async () => {
    const { error } = await b.client.from('prompts').insert({ deck_id: deckOfA, text: 'Injected' })
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await adminRows('prompts', 'deck_id', deckOfA)).not.toContainEqual(expect.objectContaining({ text: 'Injected' }))
  })

  it("cannot edit the text or position of the owner's Prompt", async () => {
    const before = await adminPrompt(promptOfA)
    await b.client.from('prompts').update({ text: 'pwned' }).eq('id', promptOfA)
    await b.client.from('prompts').update({ position: 999 }).eq('id', promptOfA)
    expect(await adminPrompt(promptOfA)).toEqual(before)
  })

  it("cannot remove the owner's Prompt", async () => {
    await b.client.from('prompts').delete().eq('id', promptOfA)
    await b.client.from('prompts').delete().eq('deck_id', deckOfA)
    expect(await adminPrompt(promptOfA)).toHaveLength(1)
  })

  it('still adds, edits and reads Prompts in their own deck (the denials are the policy, not the query)', async () => {
    const id = await ownPrompt(b, deckOfB)
    expect((await b.client.from('prompts').update({ position: 2 }).eq('id', id)).error).toBeNull()
    expect((await b.client.from('prompts').select('position').eq('id', id)).data).toEqual([{ position: 2 }])
  })
})

describe('prompts: anonymous', () => {
  it('cannot select, insert, update or delete', async () => {
    const c = anon()
    const before = await adminPrompt(promptOfA)
    expect((await c.from('prompts').select('id')).error?.code).toBe(PERMISSION_DENIED)
    expect((await c.from('prompts').insert({ deck_id: deckOfA, text: 'anon' })).error?.code).toBe(PERMISSION_DENIED)
    expect((await c.from('prompts').update({ text: 'anon' }).eq('id', promptOfA)).error?.code).toBe(PERMISSION_DENIED)
    expect((await c.from('prompts').delete().eq('id', promptOfA)).error?.code).toBe(PERMISSION_DENIED)
    expect(await adminPrompt(promptOfA)).toEqual(before)
  })
})
