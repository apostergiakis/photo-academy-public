import { describe, expect, it } from 'vitest'
import { isAuthorized } from '@/app/api/cron/keepalive/is-authorized'

const SECRET = 'cron-fixture-not-real-0000'

describe('isAuthorized (keep-alive cron bearer check)', () => {
  it('authorises the exact Bearer secret', () => {
    expect(isAuthorized(`Bearer ${SECRET}`, SECRET)).toBe(true)
  })

  it.each([
    ['a null header', null, SECRET],
    ['an empty header', '', SECRET],
    ['a wrong secret', 'Bearer wrong-secret-not-real-000', SECRET],
    ['a secret that is only a prefix', `Bearer ${SECRET.slice(0, -1)}`, SECRET],
    ['a secret with a suffix', `Bearer ${SECRET}x`, SECRET],
    ['no configured secret (undefined)', `Bearer ${SECRET}`, undefined],
    ['an empty configured secret', `Bearer ${SECRET}`, ''],
    ['an empty configured secret and an empty Bearer header', 'Bearer ', ''],
    ['the Basic scheme', `Basic ${SECRET}`, SECRET],
    ['the raw secret with no scheme', SECRET, SECRET],
    ['a lowercase bearer scheme', `bearer ${SECRET}`, SECRET],
    ['leading whitespace', ` Bearer ${SECRET}`, SECRET],
    ['trailing whitespace', `Bearer ${SECRET} `, SECRET],
    ['double space after the scheme', `Bearer  ${SECRET}`, SECRET],
    ['a trailing newline', `Bearer ${SECRET}\n`, SECRET],
  ])('rejects %s', (_label, header, secret) => {
    expect(isAuthorized(header, secret)).toBe(false)
  })
})
