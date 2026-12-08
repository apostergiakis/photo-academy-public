import { describe, expect, it } from 'vitest'
import { passwordProblem } from '@/domains/identity'

describe('passwordProblem', () => {
  it.each([10, 11, 40, 72])('accepts a password of %i characters', (n) => {
    expect(passwordProblem('p'.repeat(n))).toBeNull()
  })

  it('rejects 9 characters as too short', () => {
    expect(passwordProblem('p'.repeat(9))).toBe('too_short')
  })

  it('rejects 73 characters as too long', () => {
    expect(passwordProblem('p'.repeat(73))).toBe('too_long')
  })

  it('rejects a very long password without hanging', () => {
    expect(passwordProblem('p'.repeat(100_000))).toBe('too_long')
  })

  it.each([[''], [undefined], [null]])('reports %j as empty', (value) => {
    expect(passwordProblem(value)).toBe('empty')
  })

  it('limits UTF-8 bytes, not characters (bcrypt): 30 euro signs are 30 characters but 90 bytes', () => {
    expect(passwordProblem('\u20ac'.repeat(30))).toBe('too_long')
  })

  it('accepts exactly 72 bytes of multi-byte characters (24 euro signs)', () => {
    expect(passwordProblem('\u20ac'.repeat(24))).toBeNull()
  })

  it('rejects 73 bytes of mixed characters', () => {
    expect(passwordProblem('\u20ac'.repeat(24) + 'a')).toBe('too_long')
  })

  it('still counts characters for the minimum: 5 euro signs are 15 bytes but 5 characters', () => {
    expect(passwordProblem('\u20ac'.repeat(5))).toBe('too_short')
  })

  it('does not trim: spaces count towards the length', () => {
    expect(passwordProblem(' abcdefgh ')).toBeNull() // 10 characters with the spaces
    expect(passwordProblem('abcdefghi ')).toBeNull()
    expect(passwordProblem('abcdefghi')).toBe('too_short')
  })

  it('does not treat a whitespace-only password as empty', () => {
    expect(passwordProblem(' '.repeat(10))).toBeNull()
  })

  it.each([123456789012, true, {}, ['abcdefghijkl']])('rejects the non-string %j', (value) => {
    expect(passwordProblem(value)).not.toBeNull()
  })
})
