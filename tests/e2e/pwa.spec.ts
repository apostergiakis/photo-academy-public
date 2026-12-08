import { expect, test, type Page } from '@playwright/test'
import { createUser } from './helpers/user'

// Browser-only PWA checks (ADR 0022): what the proxy matcher serves without cookies, and the service worker.
// Manifest fields are unit-tested (tests/unit/app/manifest.test.ts), the public-path rule in public-paths.test.ts.
test.use({ actionTimeout: 4_000 })
test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'phone', 'viewport-independent; runs once')
})

const heading = (page: Page) => page.getByRole('heading', { level: 1, name: "You're offline" })
const tryAgain = (page: Page) => page.getByRole('link', { name: 'Try again' })
const SW_WAIT = 20_000

/** Registers the service worker from the public login page and waits until it controls the page. */
async function installServiceWorker(page: Page) {
  await page.goto('/login')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload() // a reload is always controlled, even when the worker does not claim clients
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: SW_WAIT }).toBe(true)
}

test('install assets are served to a cookie-less visitor: manifest, service worker, icons, login head', async ({ request, page }) => {
  const manifest = await request.get('/manifest.webmanifest', { maxRedirects: 0 })
  expect(manifest.status()).toBe(200) // not a redirect to /login
  expect(manifest.headers()['content-type']).toMatch(/json/)
  expect(await manifest.json()).toMatchObject({ start_url: '/learn', display: 'standalone' })

  const sw = await request.get('/sw.js', { maxRedirects: 0 })
  expect(sw.status()).toBe(200)
  expect(sw.headers()['content-type']).toMatch(/javascript/)

  for (const [file, size] of [['icon-192.png', 192], ['icon-512.png', 512], ['icon-maskable-512.png', 512], ['apple-touch-icon.png', 180]] as const) {
    const res = await request.get(`/icons/${file}`, { maxRedirects: 0 })
    expect(res.status(), file).toBe(200)
    expect(res.headers()['content-type'], file).toBe('image/png')
    const png = await res.body()
    expect(png.subarray(1, 4).toString('ascii'), file).toBe('PNG')
    expect([png.readUInt32BE(16), png.readUInt32BE(20)], file).toEqual([size, size]) // IHDR width, height
  }

  await page.goto('/login')
  await expect(page.locator('head link[rel="manifest"]')).toHaveCount(1)
  await expect(page.locator('head link[rel="apple-touch-icon"]')).toHaveAttribute('href', '/icons/apple-touch-icon.png')
})

test('signed in and offline, a navigation keeps its URL, shows the offline page with nothing from cache, and Try again recovers', async ({ page, context }) => {
  await installServiceWorker(page)
  const user = await createUser(page)
  await context.setOffline(true)
  await page.goto('/learn')
  await expect(page).toHaveURL(/\/learn$/)
  await expect(heading(page)).toBeVisible({ timeout: SW_WAIT })
  await expect(page).toHaveTitle('Offline · Photo Academy')
  expect(await page.content()).not.toContain(user.username)

  await tryAgain(page).click() // still offline: the offline page again
  await expect(page).toHaveURL(/\/learn$/)
  await expect(heading(page)).toBeVisible({ timeout: SW_WAIT })

  await context.setOffline(false)
  await tryAgain(page).click()
  await expect(page.getByRole('heading', { level: 1, name: 'Learn' })).toBeVisible({ timeout: SW_WAIT })
  await expect(heading(page)).toHaveCount(0)
})

test('after logout an offline navigation to /learn shows the offline page and nothing personal', async ({ page, context, baseURL }) => {
  await installServiceWorker(page)
  const user = await createUser(page)
  await page.goto('/learn') // online and signed in, so a worker that cached authenticated HTML would have it now
  const res = await page.request.post('/auth/logout', { headers: { origin: baseURL! }, maxRedirects: 0 })
  expect(res.status()).toBe(303)

  await context.setOffline(true)
  await page.goto('/learn')
  await expect(heading(page)).toBeVisible({ timeout: SW_WAIT })
  expect(await page.content()).not.toContain(user.username)
})

test('a sign-in whose request cannot reach the server shows the offline notice and keeps the username', async ({ page }) => {
  await page.goto('/login')
  // Abort only the server action POST; the page itself loaded fine.
  await page.route('**/login*', (route) => (route.request().method() === 'POST' ? route.abort() : route.continue()))
  await page.getByLabel('Username', { exact: true }).fill('someone_here')
  await page.getByLabel('Password', { exact: true }).fill('not-a-real-password')
  await page.getByRole('button', { name: 'Sign in' }).click()
  await expect(page.getByRole('main').getByRole('alert')).toHaveText(/You're offline/)
  await expect(page.getByLabel('Username', { exact: true })).toHaveValue('someone_here')
  await expect(page.getByLabel('Password', { exact: true })).toHaveValue('')
})
