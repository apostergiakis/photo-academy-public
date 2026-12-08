import { describe, expect, it } from 'vitest'
import { parseGearChoice } from '@/domains/identity'

// parseGearChoice(input: unknown, allowed: readonly string[]): { ok: true; slug: string | null } | { ok: false }
// N1 contract: ok with the slug only when it is a well-formed Gear profile slug AND one of `allowed` (the slugs
// loaded from content/gear). The literal 'none' (Show all lessons) is ok with slug null, whatever `allowed` holds.
// Everything else is { ok: false }; empty, missing and malformed values are never treated as null. The format check
// stands on its own, so a malformed slug is rejected even if `allowed` holds it.
const KNOWN = ['nikon-z30', 'phone'] as const
const REJECTED = { ok: false }

describe('parseGearChoice', () => {
  it.each(KNOWN)('accepts the known Gear profile slug %j', (slug) => {
    expect(parseGearChoice(slug, KNOWN)).toEqual({ ok: true, slug })
  })

  it('rejects a well-formed slug that is not a known Gear profile', () => {
    expect(parseGearChoice('canon-r50', KNOWN)).toEqual(REJECTED)
  })

  it('rejects everything when no Gear profiles are loaded', () => {
    expect(parseGearChoice('phone', [])).toEqual(REJECTED)
  })

  it.each(['Nikon Z30', 'NIKON-Z30', 'Phone', ' phone', 'phone ', '../x', '', '-phone', 'nikon--z30', 'nikon_z30'])(
    'rejects the malformed slug %j',
    (slug) => {
      expect(parseGearChoice(slug, KNOWN)).toEqual(REJECTED)
    },
  )

  it('rejects a malformed slug even when the allowlist contains it', () => {
    expect(parseGearChoice('Nikon Z30', ['Nikon Z30'])).toEqual(REJECTED)
    expect(parseGearChoice('../x', ['../x'])).toEqual(REJECTED)
  })

  it('rejects an oversized string', () => {
    const long = 'a'.repeat(10_000)
    expect(parseGearChoice(long, [long])).toEqual(REJECTED)
  })

  it.each(['constructor', '__proto__', 'toString', 'hasOwnProperty'])(
    'rejects the object-prototype key %j',
    (slug) => {
      expect(parseGearChoice(slug, KNOWN)).toEqual(REJECTED)
    },
  )

  it.each([
    ['undefined', undefined],
    ['null', null],
    ['a number', 1],
    ['an array holding a known slug', ['phone']],
    ['an object holding a known slug', { slug: 'phone' }],
    ['a File-like object', new Blob(['phone'])],
  ])('rejects %s', (_label, input) => {
    expect(parseGearChoice(input, KNOWN)).toEqual(REJECTED)
  })
})

describe('parseGearChoice: none (Show all lessons)', () => {
  it("accepts the literal 'none' as a clear: ok with slug null", () => {
    expect(parseGearChoice('none', KNOWN)).toEqual({ ok: true, slug: null })
  })

  it("accepts 'none' even when no Gear profiles are loaded", () => {
    expect(parseGearChoice('none', [])).toEqual({ ok: true, slug: null })
  })

  it.each(['', 'NONE', 'None', 'none ', ' none', 'nonee', 'null', 'undefined', 'no-gear'])(
    'rejects %j, which is not the exact literal none and not a known slug',
    (value) => {
      expect(parseGearChoice(value, KNOWN)).toEqual(REJECTED)
    },
  )

  it.each([
    ['undefined', undefined],
    ['null', null],
    ['a number', 0],
    ['an array holding none', ['none']],
    ['an object holding none', { slug: 'none' }],
    ['a Blob', new Blob(['none'])],
  ])('rejects %s (a missing or non-string field is never a clear)', (_label, input) => {
    expect(parseGearChoice(input, KNOWN)).toEqual(REJECTED)
  })
})
