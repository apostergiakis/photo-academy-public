import { join } from 'node:path'
import { beforeAll, describe, expect, it } from 'vitest'
import { formatPromptRef, loadBuiltinDecks, type Deck } from '@/domains/challenges'
import { loadCatalog } from '@/domains/learning'
import { makeUser, type TestUser } from './helpers'
import { spin } from './challenges-fixtures'

// DL-0018 seam (the L3 slug bug): spins store built-in Prompt refs and decks store the slug they were copied from.
// These insert the REAL built-in refs as the owner through the anon-key client; admin() is not used.

let a: TestUser
let decks: Deck[]

const longest = (xs: string[]) => xs.reduce((m, s) => (s.length > m.length ? s : m))
const refsOf = (pick: (d: Deck) => boolean, keyFilter: (k: string) => boolean = () => true) =>
  decks.filter(pick).flatMap((d) => d.prompts.filter((p) => keyFilter(p.key)).map((p) => formatPromptRef({ kind: 'builtin', deck: d.slug, key: p.key })))

beforeAll(async () => {
  a = await makeUser()
  const root = join(process.cwd(), 'content')
  decks = await loadBuiltinDecks((await loadCatalog(root)).lessons, root)
  expect(decks.length).toBeGreaterThan(0)
}, 30_000)

async function spinAndReadBack(over: Record<string, unknown>) {
  const row = spin(a, over)
  expect((await a.client.from('spins').insert(row)).error).toBeNull()
  const { data, error } = await a.client.from('spins').select('prompt_ref, modifier_ref').eq('id', row.id)
  expect(error).toBeNull()
  expect(data).toEqual([{ prompt_ref: row.prompt_ref, modifier_ref: over.modifier_ref ?? null }])
}

describe('spins accept real built-in Prompt refs', () => {
  it('the longest built-in Prompt ref', () => spinAndReadBack({ prompt_ref: longest(refsOf((d) => d.kind === 'prompt')) }))

  it('the longest generated lesson Prompt ref (`--` key)', () =>
    spinAndReadBack({ prompt_ref: longest(refsOf((d) => d.kind === 'prompt', (k) => k.includes('--'))) }))

  it('the longest built-in modifier ref', () =>
    spinAndReadBack({ modifier_ref: longest(refsOf((d) => d.kind === 'modifier')), modifier_text: 'From a low angle' }))
})

describe('decks accept a real built-in deck slug as copied_from', () => {
  it('the longest built-in deck slug', async () => {
    const copied_from = longest(decks.map((d) => d.slug))
    const ins = await a.client.from('decks').insert({ owner_id: a.id, name: 'Copy', kind: 'prompt', copied_from }).select('id').single()
    expect(ins.error).toBeNull()
    const { data } = await a.client.from('decks').select('copied_from').eq('id', ins.data?.id)
    expect(data).toEqual([{ copied_from }])
  })
})
