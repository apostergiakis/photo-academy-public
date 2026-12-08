import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { expectAccessibleInBothSchemes } from './helpers/axe'
import { jpegs, withExifTime, type Upload } from './helpers/jpeg'
import { chooseTimer, openSpin, recentSpins, shootThis, spinUntilLanded } from './helpers/spin'
import { createUser } from './helpers/user'

// Shots on a spin (PRD 4, ADR 0022): Spin -> Shoot this -> post 2 photos from the spin page -> both on the spin wall; a
// photo taken before the spin is labelled "outside time"; the upload destination list offers the spin; the lightbox
// names the spin and Back returns to the wall. Needs the R2 dev bucket, so it is local only (G5), like shots.spec.ts.
test.skip(!existsSync(fileURLToPath(new URL('../../.env.r2.local', import.meta.url))), 'R2 dev bucket not configured (G5: local only)')
test.use({ actionTimeout: 45_000, launchOptions: { args: ['--disable-dev-shm-usage'] } }) // the e2e container's /dev/shm is 64 MB; a renderer can crash on it under load // the dev server compiles each route on first use
test.setTimeout(480_000) // R2 round trips plus first-use dev compiles

const sheet = (page: Page) => page.getByRole('dialog', { name: 'Post shots' })
const wall = (page: Page) => page.getByRole('list', { name: 'Shots on this spin' })
const shotLinks = (page: Page) => wall(page).getByRole('link', { name: /^Shot \d+, / })
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Posts through the open sheet and closes it once every row says Posted. */
async function postAndClose(page: Page, files: Upload[]) {
  await page.getByLabel('Choose photos').setInputFiles(files)
  const post = sheet(page).getByRole('button', { name: `Post ${files.length} ${files.length === 1 ? 'shot' : 'shots'}` })
  await expect(post).toBeEnabled({ timeout: 60_000 })
  await post.click()
  await expect(sheet(page).getByText('Posted', { exact: true })).toHaveCount(files.length, { timeout: 120_000 })
  await sheet(page).getByRole('button', { name: 'Close' }).click()
  await expect(sheet(page)).toBeHidden({ timeout: 30_000 })
}

/** Clicks a link that opens the sheet; a click before hydration is lost on a loaded dev server, so retry until it opens. */
async function openSheetVia(page: Page, link: Locator) {
  await expect(async () => {
    await link.click()
    await expect(sheet(page)).toBeVisible({ timeout: 10_000 })
  }).toPass({ timeout: 90_000 })
}

test('Spin shots: Shoot this, post 2 photos to the spin, both on the spin wall; a photo from before the spin is outside time; the lightbox names the spin', async ({ page }) => {
  await createUser(page)
  await openSpin(page)
  const prompt = await spinUntilLanded(page)
  await chooseTimer(page, '1 hour')
  const id = await shootThis(page)
  await expect(page.getByRole('heading', { level: 1, name: prompt })).toBeVisible({ timeout: 30_000 })
  await page.waitForLoadState('networkidle')

  // 9. Post 2 photos from the spin page: the sheet opens with the spin pre-selected.
  const [a, b, early] = await jpegs(page, 3)
  await openSheetVia(page, page.getByRole('link', { name: 'Post shots to this spin' }))
  const destination = sheet(page).getByLabel('Posting to')
  await expect(destination.locator('option:checked')).toHaveText(new RegExp(`^${esc(prompt)} · Timer running$`))
  await expect(sheet(page).getByRole('group', { name: /^Technique/ })).toHaveCount(0) // a spin has no technique chips
  await expectAccessibleInBothSchemes(page, 'upload sheet with the spin pre-selected')
  await postAndClose(page, [a!, b!])
  await expect(shotLinks(page)).toHaveCount(2, { timeout: 60_000 })
  await expect(page.getByText(/^Outside time means/)).toHaveCount(0)
  await expect(page.getByText('No shots yet.')).toHaveCount(0)

  // 11. A photo whose EXIF time is a day before the spin started is labelled "outside time". It stays on the spin.
  const yesterday = new Date(Date.now() - 24 * 60 * 60 * 1000)
  const beforeSpin = { ...early!, name: 'before-the-spin.jpg', buffer: withExifTime(early!.buffer, yesterday) }
  await page.waitForLoadState('networkidle')
  await openSheetVia(page, page.getByRole('link', { name: 'Post shots to this spin' }))
  await postAndClose(page, [beforeSpin])
  await expect(shotLinks(page)).toHaveCount(3, { timeout: 60_000 })
  const flagged = wall(page).getByRole('link', { name: /, outside time$/ })
  await expect(flagged).toHaveCount(1)
  await expect(wall(page).getByText('Outside time', { exact: true })).toHaveCount(1)
  await expect(page.getByText(/^Outside time means the photo was taken before this spin or after its timer ended\./)).toBeVisible()
  await expectAccessibleInBothSchemes(page, 'spin page: three shots, one outside time')

  // 13. Tap a shot on the spin wall: the lightbox names the spin; Back returns to the spin wall.
  // Top-left corner: on a 114 px phone frame the share badge (44 px tall, as wide as its label) covers the centre of the frame.
  // Product bug, fixed in a separate follow-up PR (not S10); keep the corner click so this spec holds either way.
  await flagged.first().click({ position: { x: 8, y: 8 } })
  await expect(page.getByRole('img', { name: new RegExp(`^Your shot for Spin: ${esc(prompt)}, `) })).toBeVisible({ timeout: 30_000 })
  await expectAccessibleInBothSchemes(page, 'lightbox of a spin shot')
  const back = page.getByRole('link', { name: `Back to Spin: ${prompt}` })
  await expect(back).toBeVisible()
  await back.click()
  await expect(page).toHaveURL(new RegExp(`/spin/${id}(#.*)?$`), { timeout: 30_000 })
  await expect(shotLinks(page)).toHaveCount(3)

  // 19. The past spins list shows the count in the row name.
  await openSpin(page)
  await expect(recentSpins(page).getByRole('link', { name: new RegExp(`^${esc(prompt)}\\s?, 3 shots$`) })).toBeVisible({ timeout: 30_000 })
  await expectAccessibleInBothSchemes(page, 'spin: past spins with shots')

  // 10. From Learn, the camera button's destination list offers the active spin above the assignments.
  await page.goto('/learn')
  await page.waitForLoadState('networkidle')
  await openSheetVia(page, page.getByRole('link', { name: 'Post shots', exact: true }))
  const options = sheet(page).getByLabel('Posting to').locator('option')
  await expect(options.first()).toHaveText('Choose a spin or assignment')
  await expect(options.nth(1)).toHaveText(new RegExp(`^${esc(prompt)} · Timer running$`))
  await expect(sheet(page).getByLabel('Posting to').locator('option:checked')).toHaveText('Choose a spin or assignment') // not on a spin page: nothing pre-selected
  await sheet(page).getByRole('button', { name: 'Close' }).click()
  await expect(sheet(page)).toBeHidden({ timeout: 30_000 })
})
