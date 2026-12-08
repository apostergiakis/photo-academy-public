import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { loadBuiltinDecks } from '@/domains/challenges/server/builtin-decks'
// Direct import, like scripts/check-content.ts: the learning barrel pulls in UI.
import { loadCatalog } from '@/domains/learning/server/catalog'

const fixture = (scenario: string) => join(process.cwd(), 'tests/fixtures/decks', scenario)
const lessons = [
  { slug: 'alpha/first', title: 'First' },
  { slug: 'alpha/second', title: 'Second' },
  { slug: 'beta/solo', title: 'Solo' },
]

describe('loadBuiltinDecks: valid fixture decks', () => {
  it('loads every deck sorted by slug, prompts in file order', async () => {
    const decks = await loadBuiltinDecks(lessons, fixture('valid'))
    expect(decks.map((d) => d.slug)).toEqual(['colours', 'find-it', 'modifiers'])
    expect(decks[0]?.prompts.map((p) => p.key)).toEqual(['red', 'deep-blue'])
    expect(decks[0]?.prompts[0]?.phoneText).toBe('Find red with your phone')
    expect(decks[2]?.kind).toBe('modifier')
  })
  it('generates the lessons deck with one prompt per fixture lesson and applies overrides', async () => {
    const find = (await loadBuiltinDecks(lessons, fixture('valid'))).find((d) => d.slug === 'find-it')
    expect(find?.prompts).toHaveLength(lessons.length)
    expect(find?.prompts.map((p) => p.lessonSlug)).toEqual(lessons.map((l) => l.slug))
    expect(find?.prompts.map((p) => p.text)).toEqual(['Find First in the wild', 'Spot the second one', 'Find Solo in the wild'])
  })
})

describe('loadBuiltinDecks: failures name the file', () => {
  it.each([
    ['bad-kind', 'decks/colours.yml'],
    ['duplicate-key', 'decks/colours.yml'],
    ['empty-prompts', 'decks/colours.yml'],
    ['unknown-override', 'decks/find-it.yml'],
    ['non-yml', 'decks/notes.txt'],
    ['syntax-error', 'decks/colours.yml'],
    ['custom-tag', 'decks/colours.yml'],
    ['alias', 'decks/colours.yml'],
  ])('rejects %s', async (scenario, file) => {
    await expect(loadBuiltinDecks(lessons, fixture(scenario))).rejects.toThrow(file)
  })
  it('names the unknown lesson slug for a broken override', async () => {
    await expect(loadBuiltinDecks(lessons, fixture('unknown-override'))).rejects.toThrow(/alpha\/nope/)
  })
  it('names the duplicate key', async () => {
    await expect(loadBuiltinDecks(lessons, fixture('duplicate-key'))).rejects.toThrow(/red/)
  })
})

describe('loadBuiltinDecks: real content/ (contract: content and learning feed challenges)', () => {
  const root = join(process.cwd(), 'content')
  it('Find the Lesson in the Wild has exactly one prompt per catalog lesson', async () => {
    const catalog = await loadCatalog()
    const decks = await loadBuiltinDecks(catalog.lessons, root)
    const find = decks.find((d) => d.slug === 'find-the-lesson-in-the-wild')
    expect(find?.prompts.map((p) => p.lessonSlug)).toEqual(catalog.lessons.map((l) => l.slug))
  })
  it('ships the colours, subjects and modifiers decks, modifiers of kind modifier', async () => {
    const decks = await loadBuiltinDecks((await loadCatalog()).lessons, root)
    const by = new Map(decks.map((d) => [d.slug, d]))
    expect(by.get('colours')?.kind).toBe('prompt')
    expect(by.get('subjects')?.kind).toBe('prompt')
    expect(by.get('modifiers')?.kind).toBe('modifier')
  })
})
