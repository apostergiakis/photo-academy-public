import { describe, expect, it } from 'vitest'
import { usernameAfterSend, type SendResult } from '@/domains/identity/domain/friends-page-model'

// Exhaustive: adding a SendResult without classifying it here is a type error.
const KEEPS: Record<SendResult, boolean> = {
  sent: false,
  accepted: false,
  already_friends: false,
  already_requested: false,
  not_found: true,
  self: true,
  limit_reached: true,
  unauthenticated: true,
  invalid_username: true,
  empty: true,
  offline: true,
  request_invalid: true,
  server_error: true,
}
const results = Object.keys(KEEPS) as SendResult[]

describe('usernameAfterSend (Add a friend input after Send request)', () => {
  it.each(results.filter((r) => KEEPS[r]))('keeps the typed username on error result %s', (result) => {
    expect(usernameAfterSend('Ben_99', result)).toBe('Ben_99')
  })

  it.each(results.filter((r) => !KEEPS[r]))('clears the input on status result %s', (result) => {
    expect(usernameAfterSend('ben_99', result)).toBe('')
  })

  it('keeps the raw text, not the normalised username, so the member can fix it', () => {
    expect(usernameAfterSend('  Ann@x ', 'invalid_username')).toBe('  Ann@x ')
  })

  it('keeps a whitespace-only entry on the empty result', () => {
    expect(usernameAfterSend('   ', 'empty')).toBe('   ')
  })
})
