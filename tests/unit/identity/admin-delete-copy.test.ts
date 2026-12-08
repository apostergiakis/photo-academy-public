import { describe, expect, it } from 'vitest'
import { ADMIN_ACCOUNT_COPY, ADMIN_USERS_COPY } from '@/domains/identity/domain/admin-accounts'
import * as domain from '@/domains/identity/domain/admin-accounts'

// 4.4 domain copy, spec A4 section 5. Red first: DELETE_ACCOUNT_COPY and the new strings do not exist yet.
// Pinned: DeleteAccountState and DELETE_ACCOUNT_COPY in identity/domain/admin-accounts.ts; key names inside DELETE_ACCOUNT_COPY are not
// pinned, so this file asserts the set of STRINGS it holds (every spec string present, every value a non-empty string).
const COPY = (domain as unknown as { DELETE_ACCOUNT_COPY?: Record<string, unknown> }).DELETE_ACCOUNT_COPY

describe('DELETE_ACCOUNT_COPY', () => {
  it('holds the A4 error strings and the Decisions-section R2 string, all non-empty', () => {
    expect(COPY).toBeDefined()
    const values = Object.values(COPY ?? {})
    for (const v of values) expect(typeof v === 'string' && v.length > 0).toBe(true)
    for (const s of [
      "That doesn't match the username. Type it exactly as shown.",
      'Admin accounts cannot be disabled or deleted.',
      'That account no longer exists. Reload the list.',
      "Couldn't delete all the photos. The account is still here and is now disabled; try again.",
      'Only an admin can do that.',
      'Check the details and try again.',
      'Something went wrong on our side. Try again in a minute.',
      'Something went wrong. The account is still here and is now disabled; try again.',
      'This account is now disabled. It started an upload in the last 11 minutes, so try again in 11 minutes.',
      'This account is now disabled. It started an upload in the last 11 minutes, so try again in 11 minutes.',
    ]) expect(values).toContain(s)
  })
})

describe('DELETE_ACCOUNT_COPY after the disable step', () => {
  it('has server_error_disabled and keeps the plain server_error copy distinct', () => {
    expect(COPY?.server_error_disabled).toBe('Something went wrong. The account is still here and is now disabled; try again.')
    if (COPY?.server_error !== undefined) expect(COPY.server_error).toBe('Something went wrong on our side. Try again in a minute.')
  })
})

describe('the changed A3 strings (spec A4 section 5.1)', () => {
  it('says admin accounts cannot be disabled or deleted, in the note and in the admin_target string', () => {
    expect(ADMIN_USERS_COPY.adminNote).toBe('Admin accounts cannot be disabled or deleted.')
    expect(ADMIN_ACCOUNT_COPY.admin_target).toBe('Admin accounts cannot be disabled or deleted.')
  })

  it('lists delete in the page lead', () => {
    expect(ADMIN_USERS_COPY.lead).toBe(
      'Create accounts, reset passwords, rename, disable and delete accounts. A password you set is never shown again, so send it to the person privately.',
    )
  })
})
