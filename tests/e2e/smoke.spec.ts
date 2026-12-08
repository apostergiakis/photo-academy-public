import { expect, test, type Page } from '@playwright/test'
import { expectNoAxeViolations } from './helpers/axe'
import { createUser } from './helpers/user'

// Foundation smoke flow (ADR 0022, Blueprint 4.9): sign up → shell → Me (gear, appearance) → reload → log out →
// sign in again. Runs at both widths. Copy, validation and error states are unit-tested; the other specs hold
// the checks only a browser can make.
test.use({ actionTimeout: 4_000 })

const me = (page: Page) => page.getByRole('main')
const gear = (page: Page) => page.getByRole('region', { name: 'Gear' })
const appearance = (page: Page) => page.getByRole('region', { name: 'Appearance' })
const html = (page: Page) => page.locator('html')
const scheme = (page: Page, name: 'System' | 'Light' | 'Dark') =>
  appearance(page).getByRole('group', { name: 'Light or dark' }).getByRole('button', { name, exact: true })
const accent = (page: Page, name: 'Ink' | 'Vermilion' | 'Cobalt') =>
  appearance(page).getByRole('group', { name: 'Accent' }).getByRole('button', { name, exact: true })

test('Foundation smoke: sign up, shell, gear, appearance, reload, log out, sign in again', async ({ page }) => {
  await page.goto('/login?mode=create')
  const user = await createUser(page)
  await expect(page.getByRole('heading', { level: 1, name: 'Learn' })).toBeVisible()

  const primary = page.getByRole('navigation', { name: 'Primary' })
  await primary.getByRole('link', { name: 'My shots' }).click()
  await expect(page).toHaveURL(/\/shots$/)
  await expect(page.getByRole('heading', { level: 1, name: 'My shots' })).toBeVisible()

  await page.getByRole('link', { name: `Me, ${user.username}` }).click()
  await expect(page).toHaveURL(/\/me$/)
  await page.waitForLoadState('networkidle') // hydrated, so a click runs the client action
  await expect(html(page)).toHaveAttribute('data-accent', 'ink')
  await expect(html(page)).toHaveAttribute('data-scheme', 'system')

  await gear(page).getByRole('button', { name: 'Phone', exact: true }).click()
  await expect(gear(page).getByRole('status')).toHaveText('Saved. Your gear is Phone.')

  await page.emulateMedia({ colorScheme: 'light' })
  await scheme(page, 'Light').click()
  await expect(html(page)).toHaveAttribute('data-scheme', 'light') // applied without a reload
  await expectNoAxeViolations(page, '/me light Ink')

  await scheme(page, 'Dark').click()
  await accent(page, 'Cobalt').click()
  await expect(appearance(page).getByRole('status')).toHaveText('Saved. Your accent is Cobalt.')
  await expect(html(page)).toHaveAttribute('data-scheme', 'dark')
  await expect(html(page)).toHaveAttribute('data-accent', 'cobalt')
  await expectNoAxeViolations(page, '/me dark Cobalt')

  await page.reload()
  await expect(html(page)).toHaveAttribute('data-scheme', 'dark')
  await expect(html(page)).toHaveAttribute('data-accent', 'cobalt')
  await expect(gear(page).getByRole('button', { name: 'Phone', exact: true })).toHaveAttribute('aria-pressed', 'true')

  await page.getByRole('button', { name: 'Log out' }).click()
  await expect(page).toHaveURL(/\/login/)
  await page.goto('/learn')
  await expect(page).toHaveURL(/\/login/) // the session is gone

  // The real sign-in path, with the upper-case spelling: the account, gear and theme are all still there.
  await page.getByLabel('Username', { exact: true }).fill(user.username.toUpperCase())
  await page.getByLabel('Password', { exact: true }).fill(user.password)
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page).toHaveURL(/\/learn$/, { timeout: 20_000 })
  await page.goto('/me')
  await expect(me(page).getByRole('heading', { level: 1, name: user.username })).toBeVisible()
  await expect(html(page)).toHaveAttribute('data-accent', 'cobalt')
  await expect(gear(page).getByRole('button', { name: 'Phone', exact: true })).toHaveAttribute('aria-pressed', 'true')
})
