import { describe, expect, it } from 'vitest'
import { escapeTarget, hashTargetId } from '@/domains/shots/domain/keyboard'

// L6 rework: the EscapeTo / FocusFromHash rules as pure functions (the repo has no DOM library).
const ID = '11111111-1111-4111-8111-111111111111'
const plain = { key: 'Escape', defaultPrevented: false, altKey: false, ctrlKey: false, metaKey: false, shiftKey: false }
const HREF = `/learn/composition/assignments/follow-me#shot-${ID}`

describe('escapeTarget', () => {
  it('returns the Back href for a plain Escape', () => {
    expect(escapeTarget(plain, HREF)).toBe(HREF)
    expect(escapeTarget(plain, `/shots#shot-${ID}`)).toBe(`/shots#shot-${ID}`)
  })
  it.each(['Enter', 'Esc', 'escape', 'Tab', ' ', ''])('ignores the key %j', (key) => {
    expect(escapeTarget({ ...plain, key }, HREF)).toBeNull()
  })
  it('ignores an Escape another handler already handled', () => {
    expect(escapeTarget({ ...plain, defaultPrevented: true }, HREF)).toBeNull()
  })
  it.each(['altKey', 'ctrlKey', 'metaKey', 'shiftKey'] as const)('ignores Escape while %s is held', (mod) => {
    expect(escapeTarget({ ...plain, [mod]: true }, HREF)).toBeNull()
  })
})

describe('hashTargetId', () => {
  it('accepts #shot-<uuid> and returns the element id without the #', () => {
    expect(hashTargetId(`#shot-${ID}`)).toBe(`shot-${ID}`)
  })
  it.each([
    [''],
    ['#'],
    ['#shot-'],
    ['#shot-not-a-uuid'],
    [`#shot-${ID}x`],
    [`#shot-${ID}/../x`],
    [`#shot-${ID}%20`],
    [`#shot-${ID}#shot-${ID}`],
    [`#x-${ID}`],
    ['#main'],
    [`shot-${ID}`],
    [`#shot-${ID}\n`],
    ["#shot-'\"><img src=x onerror=alert(1)>"],
  ])('returns null for %j', (hash) => {
    expect(hashTargetId(hash)).toBeNull()
  })
})

// B7 (design spec B7-bingo.md §4, §9): coming Back from the lightbox to a Bingo card focuses the marked cell, id `card-<shotId>`.
describe('hashTargetId: #card-<uuid> (Bingo card cells)', () => {
  it('accepts #card-<uuid> and returns the element id without the #', () => {
    expect(hashTargetId(`#card-${ID}`)).toBe(`card-${ID}`)
  })
  it('keeps accepting #shot-<uuid> (the two ids do not replace each other)', () => {
    expect(hashTargetId(`#shot-${ID}`)).toBe(`shot-${ID}`)
  })
  it.each([
    ['#card-'],
    ['#card-not-a-uuid'],
    [`#card-${ID}x`],
    [`#card-${ID}/../x`],
    [`#card-${ID}%20`],
    [`#card-${ID}#card-${ID}`],
    [`#card-${ID}\n`],
    [`#cards-${ID}`],
    [`#card${ID}`],
    [`card-${ID}`],
    [`#card_${ID}`],
    [`#card-shot-${ID}`],
    ["#card-'\"><img src=x onerror=alert(1)>"],
  ])('returns null for %j', (hash) => {
    expect(hashTargetId(hash)).toBeNull()
  })
})
