import { describe, expect, it } from 'vitest'
import { shotKeys } from '@/domains/shots'

const owner = '11111111-1111-4111-8111-111111111111'
const shot = '22222222-2222-4222-8222-222222222222'

describe('shotKeys', () => {
  it('derives the full and thumb object keys from the owner and shot ids (ADR 0020)', () => {
    expect(shotKeys(owner, shot)).toEqual({ full: `u/${owner}/${shot}/full`, thumb: `u/${owner}/${shot}/thumb` })
  })

  it('is deterministic and differs per shot and per owner', () => {
    expect(shotKeys(owner, shot)).toEqual(shotKeys(owner, shot))
    expect(shotKeys(owner, shot).full).not.toBe(shotKeys(owner, '33333333-3333-4333-8333-333333333333').full)
    expect(shotKeys(owner, shot).full).not.toBe(shotKeys('33333333-3333-4333-8333-333333333333', shot).full)
  })

  it.each([
    ['empty owner', '', shot],
    ['empty shot', owner, ''],
    ['path traversal in owner', '../x', shot],
    ['path traversal in shot', owner, `${shot}/../../other`],
    ['slash in shot', owner, 'a/b'],
    ['non-uuid owner', 'not-a-uuid', shot],
    ['non-uuid shot', owner, 'not-a-uuid'],
    ['trailing whitespace', `${owner} `, shot],
  ])('rejects %s (a key is never built from free text)', (_n, o, s) => {
    expect(() => shotKeys(o, s)).toThrow()
  })
})
