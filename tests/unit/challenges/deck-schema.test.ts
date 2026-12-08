import { describe, expect, it } from 'vitest'
import { buildLessonDeck, lessonPromptKey, parseDeckFile } from '@/domains/challenges/domain/decks'

const staticDeck = (over: Record<string, unknown> = {}) => ({
  title: 'Colours',
  kind: 'prompt',
  summary: 'Hunt for one colour.',
  prompts: [{ key: 'red', text: 'Find something red' }],
  ...over,
})
const lessonsDeck = (over: Record<string, unknown> = {}) => ({
  title: 'Find it',
  kind: 'prompt',
  summary: 'One per lesson.',
  source: 'lessons',
  ...over,
})

describe('parseDeckFile: static deck', () => {
  it('accepts a valid prompt deck and a modifier deck, with optional phoneText', () => {
    expect(parseDeckFile(staticDeck({ prompts: [{ key: 'red', text: 'Red', phoneText: 'Red on phone' }] }))).toBeTruthy()
    expect(parseDeckFile(staticDeck({ kind: 'modifier' }))).toBeTruthy()
  })
  const bad: [string, Record<string, unknown>][] = [
    ['bad kind', { kind: 'puzzle' }],
    ['duplicate key', { prompts: [{ key: 'red', text: 'a' }, { key: 'red', text: 'b' }] }],
    ['empty prompts', { prompts: [] }],
    ['prompt text over 120 chars', { prompts: [{ key: 'red', text: 'x'.repeat(121) }] }],
    ['phoneText over 120 chars', { prompts: [{ key: 'red', text: 'a', phoneText: 'x'.repeat(121) }] }],
    ['title over 60 chars', { title: 'x'.repeat(61) }],
    ['blank title', { title: '   ' }],
    ['summary over 160 chars', { summary: 'x'.repeat(161) }],
    ['uppercase key', { prompts: [{ key: 'Red', text: 'a' }] }],
    ['key with double hyphen', { prompts: [{ key: 'a--b', text: 'a' }] }],
    ['key with leading hyphen', { prompts: [{ key: '-a', text: 'a' }] }],
    ['key with a slash', { prompts: [{ key: 'a/b', text: 'a' }] }],
    ['unknown deck field', { extra: 1 }],
    ['unknown prompt field', { prompts: [{ key: 'red', text: 'a', extra: 1 }] }],
    ['more than 200 prompts', { prompts: Array.from({ length: 201 }, (_, i) => ({ key: `k${i}`, text: 'a' })) }],
  ]
  it.each(bad)('rejects %s', (_n, over) => {
    expect(() => parseDeckFile(staticDeck(over))).toThrow()
  })
  it('accepts exactly 200 prompts, title of 60 and text of 120 chars', () => {
    const prompts = Array.from({ length: 200 }, (_, i) => ({ key: `k${i}`, text: 'x'.repeat(120) }))
    expect(() => parseDeckFile(staticDeck({ prompts, title: 'x'.repeat(60) }))).not.toThrow()
  })
  it('names the duplicate key in the error', () => {
    expect(() => parseDeckFile(staticDeck({ prompts: [{ key: 'dup', text: 'a' }, { key: 'dup', text: 'b' }] }))).toThrow(/dup/)
  })
})

describe('parseDeckFile: lessons deck', () => {
  it('accepts source lessons with and without overrides', () => {
    expect(parseDeckFile(lessonsDeck())).toBeTruthy()
    expect(parseDeckFile(lessonsDeck({ overrides: { 'alpha/first': 'Spot it' } }))).toBeTruthy()
  })
  it.each<[string, Record<string, unknown>]>([
    ['a prompts field', { prompts: [{ key: 'a', text: 'a' }] }],
    ['kind modifier', { kind: 'modifier' }],
    ['override text over 120 chars', { overrides: { 'alpha/first': 'x'.repeat(121) } }],
    ['empty override text', { overrides: { 'alpha/first': '' } }],
    ['unknown field', { extra: 1 }],
    ['unknown source', { source: 'courses' }],
  ])('rejects %s', (_n, over) => {
    expect(() => parseDeckFile(lessonsDeck(over))).toThrow()
  })
})

describe('lessonPromptKey', () => {
  it('turns the lesson slug slash into a double hyphen', () => {
    expect(lessonPromptKey('composition/rule-of-thirds')).toBe('composition--rule-of-thirds')
  })
})

describe('buildLessonDeck', () => {
  const lessons = [
    { slug: 'alpha/first', title: 'First' },
    { slug: 'alpha/second', title: 'Second' },
    { slug: 'beta/solo', title: 'Solo' },
  ]
  const file = (overrides?: Record<string, string>) => {
    const f = parseDeckFile(lessonsDeck(overrides ? { overrides } : {}))
    if (!('source' in f)) throw new Error('fixture must be a lessons deck')
    return f
  }
  it('makes one prompt per lesson in order, with the default text and lessonSlug', () => {
    const deck = buildLessonDeck('find-it', file(), lessons)
    expect(deck.slug).toBe('find-it')
    expect(deck.kind).toBe('prompt')
    expect(deck.prompts).toEqual([
      { key: 'alpha--first', text: 'Find First in the wild', lessonSlug: 'alpha/first' },
      { key: 'alpha--second', text: 'Find Second in the wild', lessonSlug: 'alpha/second' },
      { key: 'beta--solo', text: 'Find Solo in the wild', lessonSlug: 'beta/solo' },
    ])
  })
  it('applies an override to only the named lesson', () => {
    const deck = buildLessonDeck('find-it', file({ 'alpha/second': 'Spot the second one' }), lessons)
    expect(deck.prompts.map((p) => p.text)).toEqual(['Find First in the wild', 'Spot the second one', 'Find Solo in the wild'])
  })
  it('throws naming the slug when an override names an unknown lesson', () => {
    expect(() => buildLessonDeck('find-it', file({ 'alpha/nope': 'x' }), lessons)).toThrow(/alpha\/nope/)
  })
})
