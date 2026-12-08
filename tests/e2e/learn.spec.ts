import { expect, test, type Locator, type Page } from '@playwright/test'
import { expectAccessibleInBothSchemes } from './helpers/axe'
import { createUser } from './helpers/user'

// Learn flow (PRD 2, ADR 0022): gear, Show all, read, tick, Previous/Next, bookmarks, Resume/Continue, plus axe in
// light and dark on every Learn screen the flow visits and one keyboard-only pass. R2 is not needed, so CI runs it.
// Copy and states are unit-tested; this holds what only a browser can check.
test.use({ actionTimeout: 8_000 })
test.setTimeout(150_000) // the dev server compiles each route and action on first use

const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })
const gear = (page: Page) => page.getByRole('region', { name: 'Gear' })
const primary = (page: Page) => page.getByRole('navigation', { name: 'Primary' })
const courseRow = (page: Page, title: string) => page.getByRole('listitem').filter({ has: page.getByRole('link', { name: title, exact: true }) })
const lessonCount = async (row: Locator) => Number(/(\d+) lessons?/.exec(await row.innerText())?.[1])

const expectAccessible = expectAccessibleInBothSchemes

/** Presses Tab until `target` has focus; fails when it is unreachable within `max` stops. */
async function tabTo(page: Page, target: Locator, max = 120) {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab')
    if (await target.evaluate((el) => el === document.activeElement)) return
  }
  throw new Error('not reachable by Tab')
}

/** On the Start Here course page: which of the camera-only and phone-only lessons show for the current gear. */
async function expectStartHereLessons(page: Page, shows: { camera: boolean; phone: boolean }) {
  await page.goto('/learn')
  await page.getByRole('link', { name: 'Start Here', exact: true }).click()
  await expect(h1(page, 'Start Here')).toBeVisible({ timeout: 30_000 })
  const lesson = (name: string) => page.getByRole('main').getByRole('link', { name, exact: true })
  await expect(lesson('Holding steady')).toBeVisible() // device: any shows for every gear
  await expect(lesson("Your camera's modes")).toHaveCount(shows.camera ? 1 : 0)
  await expect(lesson('Your camera app')).toHaveCount(shows.phone ? 1 : 0)
}

const focusVisible = (target: Locator) => target.evaluate((el) => el.matches(':focus-visible'))

test('Learn flow: gear, Show all, read, tick, Previous and Next, bookmark, Resume, axe in light and dark', async ({ page }) => {
  await createUser(page)
  await expect(h1(page, 'Learn')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText('Showing all lessons.')).toBeVisible()
  await expectAccessible(page, '/learn')

  // N1: a gear hides the other device's lessons; Show all on Me clears it and brings them back.
  await page.goto('/me')
  await page.waitForLoadState('networkidle') // hydrated, so a click runs the client action
  await gear(page).getByRole('button', { name: 'Phone', exact: true }).click()
  await expect(gear(page).getByRole('status')).toHaveText('Saved. Your gear is Phone.', { timeout: 30_000 })
  await page.goto('/learn')
  await expect(page.getByText('Showing lessons for Phone')).toBeVisible()
  await expectStartHereLessons(page, { camera: false, phone: true })
  await page.goto('/me')
  await page.waitForLoadState('networkidle')
  await gear(page).getByRole('button', { name: 'Nikon Z30', exact: true }).click()
  await expect(gear(page).getByRole('status')).toHaveText('Saved. Your gear is Nikon Z30.', { timeout: 30_000 })
  await expectStartHereLessons(page, { camera: true, phone: false })
  await page.goto('/me')
  await page.waitForLoadState('networkidle')
  await gear(page).getByRole('button', { name: 'Phone', exact: true }).click()
  await expect(gear(page).getByRole('status')).toHaveText('Saved. Your gear is Phone.', { timeout: 30_000 })
  await page.goto('/learn')
  const phoneCount = await lessonCount(courseRow(page, 'Start Here'))
  await page.getByRole('link', { name: 'Show all', exact: true }).click()
  await expect(page).toHaveURL(/\/me$/)
  await page.waitForLoadState('networkidle')
  await gear(page).getByRole('button', { name: 'Show all lessons' }).click()
  await expect(gear(page).getByRole('status')).toHaveText('Saved. Showing all lessons, with no gear tips.', { timeout: 30_000 })
  await page.goto('/learn')
  await expect(page.getByText('Showing all lessons.')).toBeVisible()
  expect(await lessonCount(courseRow(page, 'Start Here'))).toBeGreaterThan(phoneCount)
  await expectStartHereLessons(page, { camera: true, phone: true })
  await page.goto('/learn')

  // Open lesson 1 and mark it read (L7).
  await page.getByRole('link', { name: 'Start Here', exact: true }).click()
  await expect(h1(page, 'Start Here')).toBeVisible({ timeout: 30_000 })
  await expectAccessible(page, 'course')
  await page.getByRole('link', { name: 'Holding steady', exact: true }).click()
  await expect(h1(page, 'Holding steady')).toBeVisible({ timeout: 30_000 })
  await page.waitForLoadState('networkidle')
  await expectAccessible(page, 'lesson')
  await page.getByRole('button', { name: 'Mark as read' }).click()
  await expect(page.getByRole('button', { name: 'Read', exact: true })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Mark as read' })).toHaveCount(0)

  // N3: bookmark toggles with aria-pressed.
  const bookmark = page.getByRole('button', { name: 'Bookmark' })
  await expect(bookmark).toHaveAttribute('aria-pressed', 'false', { timeout: 30_000 })
  await bookmark.click()
  await expect(bookmark).toHaveAttribute('aria-pressed', 'true', { timeout: 30_000 })

  // N2: Next goes to lesson 2 (camera-only, so it shows because gear is cleared), Previous comes back.
  const pager = page.getByRole('navigation', { name: 'Previous and next' })
  await pager.getByRole('link', { name: /next lesson.*Your camera's modes/i }).click()
  await expect(h1(page, "Your camera's modes")).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('button', { name: 'Mark as read' })).toBeVisible() // lesson 2 is still unread
  await page.getByRole('navigation', { name: 'Previous and next' }).getByRole('link', { name: /Previous lesson.*Holding steady/ }).click()
  await expect(h1(page, 'Holding steady')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('button', { name: 'Read', exact: true })).toBeVisible() // the read state persisted
  await expect(page.getByRole('button', { name: 'Mark as read' })).toHaveCount(0)
  await expect(page.getByRole('button', { name: 'Bookmark' })).toHaveAttribute('aria-pressed', 'true', { timeout: 30_000 })

  // The course page shows the tick next to the read lesson.
  await page.getByRole('main').getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Start Here' }).click()
  const row = (title: string) => page.getByRole('listitem').filter({ has: page.getByRole('link', { name: title, exact: true }) }).first()
  await expect(row('Holding steady')).toContainText(/Read(?![a-z])/)
  await expect(row("Your camera's modes")).not.toContainText(/Read(?![a-z])/) // an unread row has no tick

  // Learn home: Resume asks to practise lesson 1's open drill (U2), the Bookmarks section lists lesson 1, Continue offers a next assignment.
  await page.goto('/learn')
  await expect(page.getByRole('link', { name: 'Practise Statue mode before moving on' })).toBeVisible()
  const bookmarks = page.getByRole('region', { name: 'Bookmarks' })
  await expect(bookmarks.getByRole('link', { name: 'Holding steady' })).toBeVisible()
  await expect(page.getByRole('region', { name: 'Continue' }).getByRole('link', { name: /^Open / })).toBeVisible()

  // Un-bookmark from the lesson: the section disappears.
  await bookmarks.getByRole('link', { name: 'Holding steady' }).click()
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: 'Bookmark' }).click()
  await expect(page.getByRole('button', { name: 'Bookmark' })).toHaveAttribute('aria-pressed', 'false', { timeout: 30_000 })
  await page.goto('/learn')
  await expect(h1(page, 'Learn')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('link', { name: 'Practise Statue mode before moving on' })).toBeVisible() // rendered, so the count below is real
  await expect(page.getByRole('region', { name: 'Bookmarks' })).toHaveCount(0)

  // Assignment brief (Follow me) and My shots empty state: axe in both schemes.
  await page.getByRole('link', { name: 'Composition', exact: true }).click()
  await page.getByRole('link', { name: 'Follow me', exact: true }).click()
  await expect(h1(page, 'Follow me')).toBeVisible({ timeout: 30_000 })
  await expectAccessible(page, 'assignment brief')
  await primary(page).getByRole('link', { name: 'My shots' }).click()
  await expect(h1(page, 'My shots')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText('No shots yet.')).toBeVisible()
  await expectAccessible(page, '/shots empty')
})

test('keyboard: Mark as read, Bookmark, Next, Previous and Show all work with keys only and keep a visible focus', async ({ page }) => {
  await createUser(page)
  await page.goto('/me')
  await page.waitForLoadState('networkidle')
  const showAll = gear(page).getByRole('button', { name: 'Show all lessons' })
  await gear(page).getByRole('button', { name: 'Phone', exact: true }).focus()
  await tabTo(page, showAll)
  expect(await focusVisible(showAll)).toBe(true)
  await page.keyboard.press('Enter')
  await expect(gear(page).getByRole('status')).toHaveText('Saved. Showing all lessons, with no gear tips.', { timeout: 30_000 })
  await expect(showAll).toBeFocused() // focus is not lost after the action

  await page.goto('/learn')
  await page.getByRole('link', { name: 'Start Here', exact: true }).focus()
  await page.keyboard.press('Enter')
  await expect(h1(page, 'Start Here')).toBeVisible({ timeout: 30_000 })
  await page.getByRole('link', { name: 'Holding steady', exact: true }).focus()
  await page.keyboard.press('Enter')
  await expect(h1(page, 'Holding steady')).toBeVisible({ timeout: 30_000 })
  await page.waitForLoadState('networkidle')

  const read = page.getByRole('button', { name: /^(Mark as read|Read)$/ })
  const bookmark = page.getByRole('button', { name: 'Bookmark' })
  await page.keyboard.press('Tab') // from the page start
  await tabTo(page, bookmark)
  expect(await focusVisible(bookmark)).toBe(true)
  await page.keyboard.press('Enter')
  await expect(bookmark).toHaveAttribute('aria-pressed', 'true', { timeout: 30_000 })
  await expect(bookmark).toBeFocused()

  await tabTo(page, read)
  expect(await focusVisible(read)).toBe(true)
  await page.keyboard.press('Enter')
  await expect(read).toHaveText("Read", { timeout: 30_000 })
  await expect(read).toBeFocused()

  const pager = page.getByRole('navigation', { name: 'Previous and next' })
  const next = pager.getByRole('link', { name: /next lesson/i })
  await tabTo(page, next)
  expect(await focusVisible(next)).toBe(true)
  await page.keyboard.press('Enter')
  await expect(h1(page, "Your camera's modes")).toBeVisible({ timeout: 30_000 })
  const previous = page.getByRole('navigation', { name: 'Previous and next' }).getByRole('link', { name: /Previous lesson/ })
  await tabTo(page, previous)
  await page.keyboard.press('Enter')
  await expect(h1(page, 'Holding steady')).toBeVisible({ timeout: 30_000 })
})
