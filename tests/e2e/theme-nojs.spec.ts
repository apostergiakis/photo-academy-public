import { expect, test, type Locator, type Page } from '@playwright/test'
import { createUser } from './helpers/user'

// Browser-only checks (ADR 0022): the theme is in the server HTML (no flash, no inline script), System follows the
// OS, and the Me forms work without JavaScript. Attribute mapping and the allowlist are unit-tested
// (tests/unit/identity/theme.test.ts, update-appearance.test.ts, update-gear-profile.test.ts).
test.use({ actionTimeout: 4_000 })
test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'phone', 'viewport-independent; runs once')
})

const DARK_BG = 'rgb(17, 17, 17)'
const LIGHT_BG = 'rgb(255, 255, 255)'
const appearance = (page: Page) => page.getByRole('region', { name: 'Appearance' })
const gear = (page: Page) => page.getByRole('region', { name: 'Gear' })
const scheme = (page: Page, name: 'System' | 'Light' | 'Dark') =>
  appearance(page).getByRole('group', { name: 'Light or dark' }).getByRole('button', { name, exact: true })
const accent = (page: Page, name: 'Ink' | 'Vermilion' | 'Cobalt') =>
  appearance(page).getByRole('group', { name: 'Accent' }).getByRole('button', { name, exact: true })
const html = (page: Page) => page.locator('html')
const pageBg = (page: Page) => page.evaluate(() => getComputedStyle(document.documentElement).backgroundColor)
const gotoMe = async (page: Page) => {
  await page.goto('/me')
  await page.waitForLoadState('networkidle') // hydrated, so a click runs the client action
}

/** The server's raw HTML for `path`, fetched with the page's cookies; no JavaScript runs. */
async function rawHtml(page: Page, path: string): Promise<string> {
  const res = await page.request.get(path)
  expect(res.status()).toBe(200)
  return res.text()
}
const htmlTag = (body: string) => /<html\b[^>]*>/i.exec(body)?.[0] ?? ''
const themeColors = (body: string) =>
  [...body.matchAll(/<meta\b[^>]*name="theme-color"[^>]*>/gi)]
    .map((m) => /content="([^"]*)"/.exec(m[0])?.[1]?.toLowerCase())
    .sort()

test('the theme is in the server HTML from the first byte: no flash, no inline script, theme-color follows', async ({ page }) => {
  const visitor = htmlTag(await rawHtml(page, '/login'))
  expect(visitor).toContain('data-accent="ink"')
  expect(visitor).toContain('data-scheme="system"')
  expect(themeColors(await rawHtml(page, '/login'))).toEqual(['#111111', '#ffffff']) // System: both

  await createUser(page)
  await gotoMe(page)
  await scheme(page, 'Dark').click()
  await expect(appearance(page).getByRole('status')).toHaveText('Saved. Dark mode is on.')
  await accent(page, 'Cobalt').click()
  await expect(appearance(page).getByRole('status')).toHaveText('Saved. Your accent is Cobalt.')

  for (const path of ['/me', '/learn']) {
    const body = await rawHtml(page, path)
    expect(htmlTag(body), path).toContain('data-scheme="dark"')
    expect(htmlTag(body), path).toContain('data-accent="cobalt"')
    expect(themeColors(body), path).toEqual(['#111111'])
    // secure-coding X4: no inline script touches the theme.
    for (const [, js] of body.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)) {
      expect(js).not.toMatch(/documentElement|localStorage|matchMedia|setAttribute\(\s*\\?["']data-(scheme|accent)/)
    }
  }
})

test('System follows the OS scheme without a reload', async ({ page }) => {
  await createUser(page)
  await gotoMe(page)
  await expect(html(page)).toHaveAttribute('data-scheme', 'system')
  await page.emulateMedia({ colorScheme: 'dark' })
  await expect.poll(() => pageBg(page)).toBe(DARK_BG)
  await page.emulateMedia({ colorScheme: 'light' })
  await expect.poll(() => pageBg(page)).toBe(LIGHT_BG)
})

test('without JavaScript, picking a Gear profile, a mode or an accent is a form POST that saves it', async ({ browser, baseURL }) => {
  const withJs = await browser.newContext({ baseURL })
  await createUser(await withJs.newPage())
  const storageState = await withJs.storageState()
  await withJs.close()

  const noJs = await browser.newContext({ baseURL, storageState, javaScriptEnabled: false })
  const page = await noJs.newPage()
  const post = (click: () => Promise<void>) => Promise.all([page.waitForURL(/\/me$/), page.waitForLoadState('load'), click()])
  await page.goto('/me')

  await post(() => gear(page).getByRole('button', { name: 'Nikon Z30', exact: true }).click())
  await expect(gear(page).getByRole('button', { name: 'Nikon Z30', exact: true })).toHaveAttribute('aria-pressed', 'true')
  await expect(gear(page).getByRole('status')).toHaveText('Saved. Your gear is Nikon Z30.')

  // The Me page grew (Name on boards, Sharing): at phone height the fixed tab bar covers a button Playwright scrolls
  // to the bottom edge, so put the Appearance section at the top before each click.
  const clickInAppearance = async (button: Locator) => {
    await appearance(page).evaluate((el) => el.scrollIntoView({ block: 'start' }))
    await button.click()
  }
  await post(() => clickInAppearance(scheme(page, 'Dark')))
  await expect(html(page)).toHaveAttribute('data-scheme', 'dark')
  await post(() => clickInAppearance(accent(page, 'Vermilion')))
  await expect(html(page)).toHaveAttribute('data-accent', 'vermilion')
  await expect(scheme(page, 'Dark')).toHaveAttribute('aria-pressed', 'true')
  await noJs.close()
})
