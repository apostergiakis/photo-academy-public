import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { expectAccessibleInBothSchemes } from './helpers/axe'
import { jpegs, withExifTime } from './helpers/jpeg'
import { createUser } from './helpers/user'

// Progress flow (PRD 7, ADR 0022): pair two shots, a self-critique, rhythm, a year ago + Reshoot, and a second
// learner who sees none of it. Needs the R2 dev bucket, so it is local only (G5), like shots.spec.ts.
test.skip(!existsSync(fileURLToPath(new URL('../../.env.r2.local', import.meta.url))), 'R2 dev bucket not configured (G5: local only)')
test.use({ actionTimeout: 45_000 }) // the dev server compiles each route on first use
test.setTimeout(480_000) // R2 round trips plus first-use dev compiles

const sheet = (page: Page) => page.getByRole('dialog', { name: /^(Post shots|Reshoot)$/ })
const yourShots = (page: Page) => page.getByRole('list', { name: 'Your shots' })
const CRITIQUE = 'Crop tighter and wait for the light.'

/**
 * The same JPEG with EXIF DateTimeOriginal exactly one year before today (UTC, noon), so the shot lands in "A year ago"
 * without a service-role seed. 29 Feb maps to 28 Feb, as in year-ago.ts.
 */
function withYearAgoExif(jpeg: Buffer): Buffer {
  const now = new Date()
  const feb29 = now.getUTCMonth() === 1 && now.getUTCDate() === 29
  return withExifTime(jpeg, new Date(Date.UTC(now.getUTCFullYear() - 1, now.getUTCMonth(), feb29 ? 28 : now.getUTCDate(), 12)))
}

async function openDrill(page: Page) {
  await page.goto('/learn')
  await page.getByRole('link', { name: 'Composition', exact: true }).click()
  await page.getByRole('link', { name: 'Follow me', exact: true }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Follow me' })).toBeVisible({ timeout: 30_000 })
  await page.waitForLoadState('networkidle')
}

/** Clicks a link that opens the sheet; a click before hydration is lost on a loaded dev server, so retry until it opens. */
async function openSheetVia(page: Page, link: Locator) {
  await expect(async () => {
    await link.click()
    await expect(sheet(page)).toBeVisible({ timeout: 10_000 })
  }).toPass({ timeout: 90_000 })
}

/** Posts through the open sheet and closes it once every row says Posted. */
async function postAndClose(page: Page, button: string, rows: number) {
  await sheet(page).getByRole('button', { name: button }).click()
  await expect(sheet(page).getByText('Posted', { exact: true })).toHaveCount(rows, { timeout: 120_000 })
  await sheet(page).getByRole('button', { name: 'Close' }).click()
  await expect(sheet(page)).toBeHidden({ timeout: 30_000 })
}

test('Progress flow: pair two shots, self-critique, rhythm, a year ago and Reshoot; a second learner sees none of it', async ({ page, browser }, testInfo) => {
  const thisYear = String(new Date().getUTCFullYear())
  await createUser(page)
  await openDrill(page)

  // 2. Two ordinary shots plus one whose EXIF puts it a year ago, all posted to the Follow me drill.
  const [a, b, c] = await jpegs(page, 3)
  const yearAgo = { ...c!, name: 'year-ago.jpg', buffer: withYearAgoExif(c!.buffer) }
  await openSheetVia(page, page.getByRole('link', { name: /^Add shot 1 of 5/ }))
  await page.getByLabel('Choose photos').setInputFiles([a!, b!, yearAgo])
  await expect(sheet(page).getByRole('button', { name: 'Post 3 shots' })).toBeEnabled({ timeout: 60_000 })
  await postAndClose(page, 'Post 3 shots', 3)

  // 3. Pair the two current-year shots from the lightbox.
  await page.goto('/shots')
  await expect(yourShots(page).getByRole('link')).toHaveCount(3, { timeout: 30_000 })
  await yourShots(page).getByRole('link', { name: new RegExp(thisYear) }).first().click()
  await expect(page.getByRole('region', { name: 'Before and after' })).toBeVisible({ timeout: 30_000 })
  await page.getByRole('link', { name: 'Pair with…' }).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Pair with…' })).toBeVisible({ timeout: 30_000 })
  await page.waitForLoadState('networkidle')
  await yourShots(page).getByRole('button', { name: new RegExp(`^Pair with .*${thisYear}`) }).click()
  await expect(page).toHaveURL(/\/shots\/[0-9a-f-]+#pairs$/, { timeout: 30_000 })
  const shotUrl = page.url().split('#')[0]! // the paired shot's lightbox, for the second learner below
  await expect(page.getByRole('list', { name: 'Paired shots' }).getByRole('listitem')).toHaveCount(1)

  // 4. Self-critique: write, save, reload, still there. axe runs with the editor open.
  await page.waitForLoadState('networkidle')
  await page.getByLabel('What would I change?').fill(CRITIQUE)
  await expectAccessibleInBothSchemes(page, 'lightbox with the self-critique editor')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByText(CRITIQUE)).toBeVisible({ timeout: 30_000 })
  await page.reload()
  await expect(page.getByText(CRITIQUE)).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('button', { name: 'Edit self-critique' })).toBeVisible()

  // 5 + 6. My shots: the pair, rhythm and the year-ago card.
  await page.goto('/shots')
  await expect(page.getByText('1 of the last 4 weeks')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('list', { name: 'Your pairs' }).getByRole('listitem')).toHaveCount(1)
  const card = page.getByRole('list', { name: 'Shots from a year ago' })
  await expect(page.getByRole('heading', { level: 2, name: 'A year ago' })).toBeVisible()
  await expect(card.getByRole('listitem')).toHaveCount(1)
  await expectAccessibleInBothSchemes(page, 'My shots with pairs, rhythm and A year ago')

  // Reshoot from the card: the sheet takes one photo and pairs it with the year-ago shot.
  await page.waitForLoadState('networkidle')
  await openSheetVia(page, card.getByRole('link', { name: /^Reshoot / }))
  await expect(sheet(page).locator('#upload-reshoot-context')).toContainText(/^Pairs with your shot from /, { timeout: 30_000 })
  await page.getByLabel('Choose a photo').setInputFiles((await jpegs(page, 1))[0]!)
  await expect(sheet(page).getByRole('button', { name: 'Post reshoot' })).toBeEnabled({ timeout: 60_000 })
  await postAndClose(page, 'Post reshoot', 1)

  await page.goto('/shots')
  await expect(page.getByRole('list', { name: 'Your pairs' }).getByRole('listitem')).toHaveCount(2, { timeout: 30_000 })
  await expect(page.getByRole('list', { name: 'Your pairs' }).getByRole('link', { name: /^Before, / })).toHaveCount(2)
  await expect(page.getByRole('list', { name: 'Your pairs' }).getByRole('link', { name: /^After, / })).toHaveCount(2)
  await expect(page.getByRole('heading', { level: 2, name: 'A year ago' })).toHaveCount(0) // G6: already a "before"

  // 8. A second learner opens the first learner's paired, self-critiqued shot: gone, and none of the progress.
  const other = await browser.newContext({ ...testInfo.project.use })
  try {
    const second = await other.newPage()
    await createUser(second)
    await second.goto(shotUrl)
    await expect(second.getByRole('heading', { level: 1, name: 'This shot is no longer shared' })).toBeVisible({ timeout: 30_000 })
    await expect(second.getByRole('img')).toHaveCount(0)
    await expect(second.getByText(CRITIQUE)).toHaveCount(0)
    await expect(second.getByRole('heading', { name: /Before and after|Self-critique/ })).toHaveCount(0)
    await second.goto('/shots')
    await expect(second.getByText('No shots yet.')).toBeVisible({ timeout: 30_000 })
    await expect(second.getByRole('list', { name: 'Your pairs' })).toHaveCount(0)
    await expect(second.getByRole('heading', { name: /Before and after|A year ago/ })).toHaveCount(0)
  } finally {
    await other.close()
  }
})
