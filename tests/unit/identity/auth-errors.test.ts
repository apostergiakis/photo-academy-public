import { describe, expect, it } from 'vitest'
import { signInErrorMessage, signUpErrorMessage } from '@/domains/identity'

const CREDENTIALS = 'Username or password is wrong. Check both and try again.'
const RATE = 'Too many attempts. Wait a few minutes, then try again.'
const SERVER = 'Something went wrong on our side. Try again in a minute.'
const UNAVAILABLE = 'That username is unavailable. Try another.'

describe('signInErrorMessage', () => {
  it('uses the one generic message for invalid credentials', () => {
    expect(signInErrorMessage({ status: 400, code: 'invalid_credentials' })).toBe(CREDENTIALS)
  })

  it('gives the same message whatever the account state, so usernames cannot be enumerated', () => {
    const messages = new Set([
      signInErrorMessage({ status: 400, code: 'invalid_credentials' }),
      signInErrorMessage({ status: 400 }),
      signInErrorMessage({ status: 400, code: 'user_not_found' }),
    ])
    expect(messages).toEqual(new Set([CREDENTIALS]))
  })

  it.each([
    [{ status: 429, code: 'over_request_rate_limit' }],
    [{ status: 429 }],
  ])('maps %j to the rate limited notice', (error) => {
    expect(signInErrorMessage(error)).toBe(RATE)
  })

  it.each([
    [{ status: 500 }],
    [{ status: 502, code: 'unexpected_failure' }],
    [{ status: 0 }],
    [{}],
    [null],
    [undefined],
  ])('maps %j to the server error notice', (error) => {
    expect(signInErrorMessage(error)).toBe(SERVER)
  })

  it('never says email, link or code', () => {
    for (const e of [{ status: 400 }, { status: 429 }, { status: 500 }]) {
      expect(signInErrorMessage(e)).not.toMatch(/e-?mail|link|code sent/i)
    }
  })
})

describe('signUpErrorMessage', () => {
  it.each([
    [{ status: 422, code: 'user_already_exists' }],
    [{ status: 400, code: 'user_already_exists' }],
    [{ status: 422, code: 'email_exists' }], // admin createUser duplicate (ADR 0019)
  ])('puts a taken username (%j) under the Username field with the unavailable copy', (error) => {
    expect(signUpErrorMessage(error)).toEqual({ target: 'username', message: UNAVAILABLE })
  })

  it.each([
    [{ status: 429, code: 'over_request_rate_limit' }],
    [{ status: 429 }],
  ])('maps %j to the rate limited notice', (error) => {
    expect(signUpErrorMessage(error)).toEqual({ target: 'notice', message: RATE })
  })

  it.each([[{ status: 500 }], [{ status: 422, code: 'email_provider_disabled' }], [{}], [null], [undefined]])(
    'maps %j to the server error notice, not a username error',
    (error) => {
      expect(signUpErrorMessage(error)).toEqual({ target: 'notice', message: SERVER })
    },
  )
})
