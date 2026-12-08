import { describe, expect, it } from 'vitest'
import { parseUsername, toAuthEmail, usernameFromAuthEmail } from '@/domains/identity'

describe('parseUsername', () => {
  it.each([
    ['apostolis', 'apostolis'],
    ['Apostolis', 'apostolis'],
    ['APOSTOLIS', 'apostolis'],
    ['  apostolis  ', 'apostolis'],
    ['a_1', 'a_1'],
    ['___', '___'],
    ['abc', 'abc'],
    ['a'.repeat(20), 'a'.repeat(20)],
    ['A'.repeat(20), 'a'.repeat(20)],
  ])('accepts %j and normalises it to %j (trimmed, lower-cased)', (input, expected) => {
    expect(parseUsername(input)).toBe(expected)
  })

  it('treats two usernames that differ only by case as the same account name', () => {
    expect(parseUsername('Apostolis')).toBe(parseUsername('apostolis'))
  })

  it.each([
    ['too short (2)', 'ab'],
    ['too long (21)', 'a'.repeat(21)],
    ['empty', ''],
    ['only spaces', '   '],
    ['inner space', 'ab cd'],
    ['hyphen', 'ab-cd'],
    ['dot', 'ab.cd'],
    ['at sign (an email)', 'ab@cd.com'],
    ['slash', 'ab/cd'],
    ['inner newline', 'abc\ndef'],
    ['accented letter', 'josé'],
    ['Greek letter', 'αβγ'],
    ['emoji', 'ab\u{1F600}'],
    ['fullwidth letters', 'ａｂｃ'],
    // U+212A KELVIN SIGN lower-cases to ASCII "k": it must not squat on "kate".
    ['Kelvin sign that lower-cases to ascii', 'Kate'],
    // U+0130 lower-cases to "i" + combining dot, which is not in the whitelist.
    ['dotted capital I', 'İvan'],
    ['null byte', 'abc\u0000'],
  ])('rejects a username that is %s', (_label, input) => {
    expect(parseUsername(input)).toBeNull()
  })

  it.each([undefined, null, 123, true, {}, ['abc'], new File([], 'abc')])('rejects the non-string %j', (input) => {
    expect(parseUsername(input)).toBeNull()
  })
})

describe('toAuthEmail', () => {
  it('derives an address on the reserved .invalid TLD, which can never receive mail', () => {
    expect(toAuthEmail('apostolis')).toBe('apostolis@users.invalid')
  })

  it('maps different usernames to different addresses', () => {
    expect(toAuthEmail('abc')).not.toBe(toAuthEmail('abd'))
  })

  it('gives the same address for every spelling of a username once parsed', () => {
    const spellings = ['Apostolis', ' apostolis ', 'APOSTOLIS'].map((v) => parseUsername(v))
    for (const u of spellings) expect(u && toAuthEmail(u)).toBe('apostolis@users.invalid')
  })
})

describe('usernameFromAuthEmail', () => {
  it('round-trips toAuthEmail', () => {
    expect(usernameFromAuthEmail(toAuthEmail('apostolis'))).toBe('apostolis')
  })
  it.each([null, undefined, '', 'a@b.com', 'x@users.invalid', '@users.invalid', 'a b c@users.invalid'])(
    'returns null for %s',
    (email) => expect(usernameFromAuthEmail(email)).toBeNull(),
  )
})
