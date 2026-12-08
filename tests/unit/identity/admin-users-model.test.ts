import { describe, expect, it } from 'vitest'
import {
  accountDateLabel,
  accountStatus,
  adminErrorField,
  adminFieldCheck,
  sortAccounts,
  successLine,
  type AdminAccount,
  type AdminActionState,
} from '@/domains/identity/domain/admin-accounts'

// A3 (4.3) pure helpers in identity/domain/admin-accounts.ts (spec §7, §9). Names are the spec's; return shapes pinned here:
//   accountStatus(account, now: Date): 'active' | 'disabled'   (disabled only when bannedUntil is set and later than now)
//   sortAccounts(accounts): AdminAccount[]                     (new array, username A-Z, null username last)
//   adminErrorField(state): 'username' | 'password' | null
//   successLine(state, rowUsername: string | null): string     (§5.3; '' for idle or error)
//   accountDateLabel(iso): string                              ("17 October 2026", en-GB, UTC)
const acc = (username: string | null, over: Partial<AdminAccount> = {}): AdminAccount => ({
  userId: `id-${username}`, username, createdAt: '2026-10-01T00:00:00Z', lastSignInAt: null, bannedUntil: null, isAdmin: false, ...over,
})
const NOW = new Date('2026-10-19T12:00:00Z')
const err = (code: Extract<AdminActionState, { status: 'error' }>['code'], message: string): AdminActionState => ({ status: 'error', code, message })

describe('accountStatus', () => {
  it('is active with no ban or a ban in the past, disabled for a future ban', () => {
    expect(accountStatus(acc('a'), NOW)).toBe('active')
    expect(accountStatus(acc('a', { bannedUntil: '2026-10-18T00:00:00Z' }), NOW)).toBe('active')
    expect(accountStatus(acc('a', { bannedUntil: '2126-10-19T00:00:00Z' }), NOW)).toBe('disabled')
  })
})

describe('sortAccounts', () => {
  it('sorts usernames A-Z, null last, without mutating the input', () => {
    const input = [acc('zed'), acc(null), acc('apo'), acc('maria')]
    expect(sortAccounts(input).map((a) => a.username)).toEqual(['apo', 'maria', 'zed', null])
    expect(input.map((a) => a.username)).toEqual(['zed', null, 'apo', 'maria'])
  })
})

describe('adminErrorField', () => {
  it.each([
    [err('taken', 'That username is unavailable. Try another.'), 'username'],
    [err('invalid', 'Enter your username.'), 'username'],
    [err('invalid', 'Use 3 to 20 letters, numbers or underscores.'), 'username'],
    [err('invalid', 'Check the details and try again.'), null],
    [err('weak_password', 'Enter your password.'), 'password'],
    [err('weak_password', 'Use at least 10 characters.'), 'password'],
    [err('weak_password', 'Use 72 characters or fewer.'), 'password'],
    [err('admin_target', 'Admin accounts cannot be disabled or deleted.'), null],
    [err('not_found', 'That account no longer exists. Reload the list.'), null],
    [err('not_admin', 'Only an admin can do that.'), null],
    [err('rate_limited', 'Too many attempts. Wait a few minutes, then try again.'), null],
    [err('server_error', 'Something went wrong on our side. Try again in a minute.'), null],
    [{ status: 'idle' } as AdminActionState, null],
  ])('maps %j to %s', (state, field) => {
    expect(adminErrorField(state)).toBe(field)
  })
})

describe('successLine', () => {
  it('gives the spec 5.3 line per action', () => {
    expect(successLine({ status: 'done', action: 'created', username: 'maria' }, null)).toBe('Account created for maria. Send the username and password to them privately; the password isn\'t shown again.')
    expect(successLine({ status: 'done', action: 'reset' }, 'maria')).toBe('New password set for maria. Send it to them privately; their old password no longer works.')
    expect(successLine({ status: 'done', action: 'renamed', username: 'maria_k' }, 'maria')).toBe('maria is now maria_k. Tell them their new username; they sign in with it from now on.')
    expect(successLine({ status: 'done', action: 'disabled' }, 'nikos')).toBe("nikos is disabled. They can't sign in, and an open session ends within the hour.")
    expect(successLine({ status: 'done', action: 'enabled' }, 'nikos')).toBe('nikos is enabled. They can sign in again.')
  })

  it('is empty for idle and error, and never carries a password-shaped field', () => {
    expect(successLine({ status: 'idle' }, 'maria')).toBe('')
    expect(successLine(err('invalid', 'Check the details and try again.'), 'maria')).toBe('')
    const forged = { status: 'done', action: 'reset', password: 'hunter2hunter2' } as unknown as AdminActionState
    expect(successLine(forged, 'maria')).not.toContain('hunter2')
  })
})

describe('accountDateLabel', () => {
  it('formats day month year in UTC', () => {
    expect(accountDateLabel('2026-10-17T23:30:00Z')).toBe('17 October 2026')
  })
})

// adminFieldCheck(field, value): the client-side check; the exact field copy as an error state, or null when the value passes.
describe('adminFieldCheck', () => {
  const fail = (code: 'invalid' | 'weak_password', message: string) => ({ status: 'error', code, message })

  it('username: valid passes (capitals too), empty and blank are "Enter your username.", malformed is the 3-to-20 copy', () => {
    expect(adminFieldCheck('username', 'maria_k')).toBeNull()
    expect(adminFieldCheck('username', 'Maria')).toBeNull()
    expect(adminFieldCheck('username', '')).toEqual(fail('invalid', 'Enter your username.'))
    expect(adminFieldCheck('username', '   ')).toEqual(fail('invalid', 'Enter your username.'))
    expect(adminFieldCheck('username', undefined)).toEqual(fail('invalid', 'Enter your username.'))
    for (const bad of ['ab', 'a'.repeat(21), 'has space', 'émile', 'a@b.c']) {
      expect(adminFieldCheck('username', bad)).toEqual(fail('invalid', 'Use 3 to 20 letters, numbers or underscores.'))
    }
  })

  it('password: 10 to 72 characters passes; empty, short and long give their own copy', () => {
    expect(adminFieldCheck('password', 'x'.repeat(10))).toBeNull()
    expect(adminFieldCheck('password', 'x'.repeat(72))).toBeNull()
    expect(adminFieldCheck('password', '')).toEqual(fail('weak_password', 'Enter your password.'))
    expect(adminFieldCheck('password', null)).toEqual(fail('weak_password', 'Enter your password.'))
    expect(adminFieldCheck('password', 'x'.repeat(9))).toEqual(fail('weak_password', 'Use at least 10 characters.'))
    expect(adminFieldCheck('password', 'x'.repeat(73))).toEqual(fail('weak_password', 'Use 72 characters or fewer.'))
  })

  it('maps through adminErrorField to the field it belongs to', () => {
    expect(adminErrorField(adminFieldCheck('username', '')!)).toBe('username')
    expect(adminErrorField(adminFieldCheck('password', 'short')!)).toBe('password')
  })
})
