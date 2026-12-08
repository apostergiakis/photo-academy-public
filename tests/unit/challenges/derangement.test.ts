import { describe, expect, it } from 'vitest'
import { derangement } from '@/domains/challenges/domain/boards'

// Red first: challenges/domain/boards.ts does not exist yet.
const mulberry32 = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
const ids = (n: number) => Array.from({ length: n }, (_, i) => `member-${i + 1}`)

function expectBlindSwap(memberIds: string[], random: () => number, note: string) {
  const pairs = derangement(memberIds, random)
  expect(pairs.map((p) => p.spinner), note).toEqual(memberIds)
  expect([...pairs.map((p) => p.recipient)].sort(), note).toEqual([...memberIds].sort())
  for (const p of pairs) expect(p.recipient, note).not.toBe(p.spinner)
}

describe('derangement: Blind Swap pairing', () => {
  it('property: for 2 to 12 members and 200 seeds nobody spins for themselves and every member is a recipient once', () => {
    for (let n = 2; n <= 12; n++) {
      for (let seed = 1; seed <= 200; seed++) expectBlindSwap(ids(n), mulberry32(seed), `n=${n} seed=${seed}`)
    }
  })

  it('swaps two members exactly', () => {
    expect(derangement(['a', 'b'], mulberry32(1))).toEqual([
      { spinner: 'a', recipient: 'b' },
      { spinner: 'b', recipient: 'a' },
    ])
  })

  it('pairs three members as a cycle', () => {
    const pairs = derangement(['a', 'b', 'c'], mulberry32(7))
    expect(pairs).toHaveLength(3)
    expectBlindSwap(['a', 'b', 'c'], mulberry32(7), 'n=3')
  })

  it('pairs the 12-member maximum', () => {
    expectBlindSwap(ids(12), mulberry32(42), 'n=12')
  })

  it.each([0, 0.5, 0.9999999999, 1])('stays a valid pairing when random() always returns %s', (value) => {
    for (const n of [2, 3, 5, 12]) expectBlindSwap(ids(n), () => value, `n=${n} value=${value}`)
  })

  it('does not mutate the input', () => {
    const input = ids(5)
    derangement(input, mulberry32(3))
    expect(input).toEqual(ids(5))
  })

  it('throws RangeError for 0 or 1 members', () => {
    expect(() => derangement([], mulberry32(1))).toThrow(RangeError)
    expect(() => derangement(['a'], mulberry32(1))).toThrow(RangeError)
  })

  it('throws RangeError for duplicate member ids', () => {
    expect(() => derangement(['a', 'b', 'a'], mulberry32(1))).toThrow(RangeError)
  })
})
