import { expect, test, type Page } from '@playwright/test'
import { expectAccessibleInBothSchemes } from './helpers/axe'
import { createUser } from './helpers/user'

// Lesson visuals (PRD 3 closing E2E, ADR 0022): a table, a V4 diagram's accessible name, the V3 aperture demo by
// keyboard, and a credited photo, with axe in light and dark at both widths. Markup and copy are unit-tested; this
// holds what only a hydrated browser can check.
test.use({ actionTimeout: 8_000 })
test.setTimeout(120_000) // the dev server compiles each route on first use

const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })

test('Lesson visuals: table, diagram, aperture demo by keyboard, credited photo, axe in light and dark', async ({ page }) => {
  await createUser(page) // a new user shows all lessons, so the camera-only course is listed

  await page.goto('/learn/exposure-camera/aperture-and-dof')
  await expect(h1(page, 'Aperture and depth of field')).toBeVisible({ timeout: 30_000 })
  const main = page.getByRole('main')
  await expect(main.getByRole('table')).toContainText('f/2.8')
  await expect(main.getByRole('img', { name: /^Three lens openings side by side/ })).toBeVisible()

  // V3: reach the slider with Tab from the page start, then arrow keys move it and the announced value follows.
  const slider = main.getByRole('slider', { name: 'Aperture' })
  await expect(slider).toBeEnabled({ timeout: 30_000 }) // disabled until hydrated
  await expect(slider).toHaveAttribute('aria-valuetext', 'f/3.5')
  const explain = page.locator('[data-embed="aperture-dof"] [aria-live="polite"]')
  const before = await explain.innerText()
  await page.locator('body').focus()
  for (let i = 0; i < 80 && !(await slider.evaluate((el) => el === document.activeElement)); i++) {
    await page.keyboard.press('Tab')
  }
  await expect(slider).toBeFocused()
  expect(await slider.evaluate((el) => el.matches(':focus-visible'))).toBe(true)
  await page.keyboard.press('ArrowRight')
  await expect(slider).toHaveAttribute('aria-valuetext', 'f/4')
  await expect(explain).not.toHaveText(before)
  await page.keyboard.press('ArrowLeft')
  await expect(slider).toHaveAttribute('aria-valuetext', 'f/3.5')
  await expectAccessibleInBothSchemes(page, 'aperture lesson')

  // V1: a photo loads at its reserved size with the licence-derived credit line under it.
  await page.goto('/learn/exposure-camera/shutter-speed-and-motion')
  await expect(h1(page, 'Shutter speed and motion')).toBeVisible({ timeout: 30_000 })
  const figure = main.getByRole('figure').filter({ has: page.getByRole('img', { name: /^A narrow waterfall/ }) })
  await figure.scrollIntoViewIfNeeded()
  const photo = figure.getByRole('img')
  await expect.poll(() => photo.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true)
  await expect(figure).toContainText('Photo: Jason Zhang, Wikimedia Commons, CC0 1.0')
  await expect(figure.getByRole('link', { name: 'CC0 1.0' })).toHaveAttribute('href', /^https:\/\/creativecommons\.org\//)
  await expectAccessibleInBothSchemes(page, 'shutter lesson')
})
