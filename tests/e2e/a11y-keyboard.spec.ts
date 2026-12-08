import { expect, test, type Locator, type Page } from '@playwright/test'
import { expectNoAxeViolations, expectNoHorizontalScroll } from './helpers/axe'
import { createUser, inviteCode, newPassword, newUsername } from './helpers/user'

// Browser-only checks (ADR 0022): axe, no sideways scroll and the keyboard path on every Foundation screen, at the
// two config projects (phone 390, laptop 1440). Touch-target sizes are the verifier's manual check.
test.use({ actionTimeout: 4_000 })

const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })
const primary = (page: Page) => page.getByRole('navigation', { name: 'Primary' })
const NAV = ['Learn', 'Spin', 'Boards', 'My shots'] as const
const isLaptop = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024
const username = (page: Page) => page.getByLabel('Username', { exact: true })
const password = (page: Page) => page.getByLabel('Password', { exact: true })
const invite = (page: Page) => page.getByLabel('Invite code', { exact: true })

test('logged-out screens have no axe violations and no horizontal scroll', async ({ page }) => {
  await page.goto('/login')
  await expect(h1(page, 'Sign in')).toBeVisible()
  await expectNoAxeViolations(page, '/login')
  await expectNoHorizontalScroll(page, '/login')

  // Error state: submitting empty fields marks them invalid and names the errors.
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByText('Enter your username.')).toBeVisible()
  await expectNoAxeViolations(page, '/login with field errors')

  await page.goto('/login?mode=create')
  await expect(h1(page, 'Create account')).toBeVisible()
  await expectNoAxeViolations(page, '/login?mode=create')
  await expectNoHorizontalScroll(page, '/login?mode=create')
  await page.getByRole('button', { name: 'Create account' }).click()
  await expect(page.getByText('Enter the invite code.')).toBeVisible()
  await expectNoAxeViolations(page, 'create account with field errors')

  await page.goto('/offline')
  await expect(h1(page, "You're offline")).toBeVisible()
  await expectNoAxeViolations(page, '/offline')
  await expectNoHorizontalScroll(page, '/offline')
})

test('signed-in screens have no axe violations and no horizontal scroll; unknown paths 404 inside the shell', async ({ page }) => {
  const user = await createUser(page)
  await page.goto('/')
  await expect(page).toHaveURL(/\/learn$/)
  for (const [path, name] of [['/learn', 'Learn'], ['/spin', 'Spin'], ['/boards', 'Boards'], ['/shots', 'My shots']] as const) {
    await page.goto(path)
    await expect(h1(page, name)).toBeVisible()
    await expectNoAxeViolations(page, path)
    await expectNoHorizontalScroll(page, path)
  }
  await page.goto('/me')
  await expect(h1(page, user.username)).toBeVisible()
  await expectNoAxeViolations(page, '/me')
  await expectNoHorizontalScroll(page, '/me')

  const res = await page.goto('/nope')
  expect(res?.status()).toBe(404)
  await expect(h1(page, 'Page not found')).toBeVisible()
  await expect(primary(page)).toBeVisible()
  await expectNoAxeViolations(page, '/nope')
  await expectNoHorizontalScroll(page, '/nope')
})

test('keyboard: the login form creates an account in focus order Username, Password, Show, Invite code, Create account', async ({ page }) => {
  await page.goto('/login?mode=create')
  await page.keyboard.press('Tab')
  await expect(username(page)).toBeFocused()
  await page.keyboard.type(newUsername())
  await page.keyboard.press('Tab')
  await expect(password(page)).toBeFocused()
  await page.keyboard.type(newPassword())
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Show password' })).toBeFocused()
  await page.keyboard.press('Tab')
  await expect(invite(page)).toBeFocused()
  await page.keyboard.type(inviteCode())
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Create account' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page).toHaveURL(/\/learn$/, { timeout: 20_000 })
})

test('keyboard: Skip to content, then every nav item in visual order, with the Post shots link; Skip focuses main', async ({ page }) => {
  const user = await createUser(page)
  await page.goto('/spin') // no links in main, so Tab goes straight from the top bar to the tab bar
  const nav: Locator[] = NAV.map((n) => primary(page).getByRole('link', { name: n }))
  const meLink = page.getByRole('link', { name: `Me, ${user.username}` })
  const post = page.getByRole('link', { name: 'Post shots', exact: true })
  const upNext = page.getByRole('region', { name: 'Up next' }).getByRole('link')
  // Phone: Friends, Notifications, Me, Learn, Spin, camera, Boards, My shots. Laptop: nav (with Friends and
  // Notifications), Post shots, the Up next card, Me.
  if (isLaptop(page)) await expect(upNext).toBeVisible({ timeout: 30_000 }) // it streams in; Tab before that skips it
  // Phone: main sits between the top bar and the tab bar in the DOM, and /spin's main now has controls (S5, S9), so
  // the tab bar is checked as its own run, entered at its first link.
  // Friends (F2, G8): a sidebar item after Boards on the laptop; an icon button before Me in the phone top bar.
  const friends = page.getByRole('link', { name: /^Friends\b/ })
  // Notifications (N4): a sidebar item after Friends on the laptop; a bell between Friends and Me in the phone top bar.
  const notifications = page.getByRole('link', { name: /^Notifications\b/ })
  const laptopNav = [
    nav[0]!,
    nav[1]!,
    nav[2]!,
    primary(page).getByRole('link', { name: /^Friends\b/ }),
    primary(page).getByRole('link', { name: /^Notifications\b/ }),
    nav[3]!,
  ]
  const order = isLaptop(page) ? [...laptopNav, post, upNext, meLink] : [friends.first(), notifications.first(), meLink]
  await page.keyboard.press('Tab')
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused()
  for (const next of order) {
    await page.keyboard.press('Tab')
    await expect(next).toBeFocused()
  }
  if (!isLaptop(page)) {
    await nav[0]!.focus()
    for (const next of [nav[1]!, post, nav[2]!, nav[3]!]) {
      await page.keyboard.press('Tab')
      await expect(next).toBeFocused()
    }
  }
  await page.goto('/learn')
  await page.keyboard.press('Tab')
  await page.keyboard.press('Enter')
  await expect(page.getByRole('main')).toBeFocused()
})

test('keyboard: on Me, Tab runs Nikon Z30, Phone, Show all lessons, System, Light, Dark, Ink, Vermilion, Cobalt, Share by default, Log out; Enter saves', async ({ page }) => {
  await createUser(page)
  await page.goto('/me')
  await page.waitForLoadState('networkidle') // hydrated, so Enter runs the client action
  const gear = page.getByRole('region', { name: 'Gear' })
  const appearance = page.getByRole('region', { name: 'Appearance' })
  await gear.getByRole('button', { name: 'Nikon Z30', exact: true }).focus()
  await page.keyboard.press('Tab')
  await expect(gear.getByRole('button', { name: 'Phone', exact: true })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(gear.getByRole('status')).toHaveText('Saved. Your gear is Phone.')
  const order = [
    gear.getByRole('button', { name: 'Show all lessons' }),
    appearance.getByRole('group', { name: 'Light or dark' }).getByRole('button', { name: 'System', exact: true }),
    appearance.getByRole('group', { name: 'Light or dark' }).getByRole('button', { name: 'Light', exact: true }),
    appearance.getByRole('group', { name: 'Light or dark' }).getByRole('button', { name: 'Dark', exact: true }),
    appearance.getByRole('group', { name: 'Accent' }).getByRole('button', { name: 'Ink', exact: true }),
    appearance.getByRole('group', { name: 'Accent' }).getByRole('button', { name: 'Vermilion', exact: true }),
    appearance.getByRole('group', { name: 'Accent' }).getByRole('button', { name: 'Cobalt', exact: true }),
    // E2 (#89): the Sharing switch; a new user has no shared shots, so no "Show them" link follows it.
    page.getByRole('switch', { name: 'Share assignment shots by default' }),
    page.getByRole('button', { name: 'Log out' }),
  ]
  for (const next of order) {
    await page.keyboard.press('Tab')
    await expect(next).toBeFocused()
  }
  await order[3]!.focus()
  await page.keyboard.press('Enter')
  await expect(appearance.getByRole('status')).toHaveText('Saved. Dark mode is on.')
  await expect(page.locator('html')).toHaveAttribute('data-scheme', 'dark')
})
