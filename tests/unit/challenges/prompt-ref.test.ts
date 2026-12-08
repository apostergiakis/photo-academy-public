import { describe, expect, it } from 'vitest'
import { formatPromptRef, parsePromptRef, type PromptRef } from '@/domains/challenges/domain/decks'

const UUID = '3f2b8c1e-9a4d-4e7b-8c55-0d1e2f3a4b5c'

describe('parsePromptRef: accepts', () => {
  it('reads <deck>/<key> as a builtin Prompt ref', () => {
    expect(parsePromptRef('colours/red')).toEqual({ kind: 'builtin', deck: 'colours', key: 'red' })
  })
  it('reads a generated lesson key with a double hyphen as builtin', () => {
    expect(parsePromptRef('find-the-lesson-in-the-wild/composition--rule-of-thirds')).toEqual({
      kind: 'builtin',
      deck: 'find-the-lesson-in-the-wild',
      key: 'composition--rule-of-thirds',
    })
  })
  it('reads a lowercase uuid as a user Prompt ref', () => {
    expect(parsePromptRef(UUID)).toEqual({ kind: 'user', id: UUID })
  })
})

describe('parsePromptRef: rejects', () => {
  it.each([
    '',
    ' ',
    'colours',
    'Colours/red',
    'colours/Red',
    'colours/',
    '/red',
    'a/b/c',
    'colours/red ',
    'colours/re d',
    'colours/--red',
    'colours/red--',
    'colours/a---b',
    'colours--x/red',
    '../x',
    'colours/../x',
    'not-a-uuid',
    UUID.toUpperCase(),
    UUID.replaceAll('-', ''),
    `${UUID}/red`,
    `${UUID}x`,
    `${UUID}\n`,
  ])('returns null for %j', (s) => {
    expect(parsePromptRef(s)).toBeNull()
  })
})

describe('formatPromptRef', () => {
  const refs: PromptRef[] = [
    { kind: 'builtin', deck: 'colours', key: 'red' },
    { kind: 'builtin', deck: 'find-the-lesson-in-the-wild', key: 'a--b-c' },
    { kind: 'user', id: UUID },
  ]
  it.each(refs)('round-trips %j', (ref) => {
    expect(parsePromptRef(formatPromptRef(ref))).toEqual(ref)
  })
  it('formats a builtin as <deck>/<key>', () => {
    expect(formatPromptRef({ kind: 'builtin', deck: 'colours', key: 'red' })).toBe('colours/red')
  })
})
