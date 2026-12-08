import { expect, type Page } from '@playwright/test'

export type TestUser = { username: string; password: string }

export const inviteCode = (): string => {
  const code = process.env.INVITE_CODE
  if (!code) throw new Error('INVITE_CODE is not set for the e2e run (never commit or print it)')
  return code
}

/** A username unique per call: `e2e_` + time (base 36) + 4 random chars; at most 16 chars, so within 3-20. */
export const newUsername = (): string =>
  `e2e_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6).padEnd(4, '0')}`

export const newPassword = (): string => `pw-${crypto.randomUUID()}`

/** Creates a user through the Create account form (ADR 0018) and waits for the redirect to /learn. */
export async function createUser(page: Page, opts: Partial<TestUser> = {}): Promise<TestUser> {
  const user = { username: opts.username ?? newUsername(), password: opts.password ?? newPassword() }
  await page.goto('/login?mode=create')
  await page.getByLabel('Username', { exact: true }).fill(user.username)
  await page.getByLabel('Password', { exact: true }).fill(user.password)
  await page.getByLabel('Invite code', { exact: true }).fill(inviteCode())
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page).toHaveURL(/\/learn$/, { timeout: 60_000 })
  return user
}
