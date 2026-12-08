import { describe, expect, it } from 'vitest'
import { safeEqual } from '@/lib/safe-equal'

describe('safeEqual', () => {
  it('is true for identical strings', () => {
    expect(safeEqual('0123456789abcdef', '0123456789abcdef')).toBe(true)
  })

  it('is true for two empty strings', () => {
    expect(safeEqual('', '')).toBe(true)
  })

  it('is true for identical multi-byte strings', () => {
    expect(safeEqual('héllo-\u{1F600}', 'héllo-\u{1F600}')).toBe(true)
  })

  it('is false when one character differs', () => {
    expect(safeEqual('0123456789abcdef', '0123456789abcdeg')).toBe(false)
  })

  it('is case sensitive', () => {
    expect(safeEqual('AbCdEf0123456789', 'abcdef0123456789')).toBe(false)
  })

  it.each([
    ['a prefix', '0123456789abcdef', '0123456789abcde'],
    ['an extension', '0123456789abcdef', '0123456789abcdef0'],
    ['empty vs non-empty', '', 'x'],
    ['non-empty vs empty', 'x', ''],
  ])('is false, without throwing, for %s (different lengths)', (_label, a, b) => {
    expect(() => safeEqual(a, b)).not.toThrow()
    expect(safeEqual(a, b)).toBe(false)
  })

  it('does not normalise Unicode: composed and decomposed forms differ', () => {
    expect(safeEqual('é', 'é')).toBe(false)
  })

  it('is symmetric', () => {
    expect(safeEqual('aaaaaaaaaaaaaaaa', 'aaaaaaaaaaaaaaab')).toBe(safeEqual('aaaaaaaaaaaaaaab', 'aaaaaaaaaaaaaaaa'))
  })
})
