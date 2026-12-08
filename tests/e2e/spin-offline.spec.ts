import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { expectAccessibleInBothSchemes } from './helpers/axe'
import { openSpin, promptReel, recentSpins, spinHeading, spinUntilLanded } from './helpers/spin'
import { createUser } from './helpers/user'

// Offline Spin (S7, PRD 4 criterion, journey steps 15 and 16): the service worker serves the cached /offline page with a
// built-ins spinner, a spin made offline is queued on the device, and once online it syncs exactly once, only for the
// account that made it. Needs no R2 bucket, so CI runs it. Needs a production build (next build && next start, as CI
// serves): the dev server loads client chunks lazily, so the offline page cannot hydrate from the worker's cache there.
// Viewport-independent, so only the phone project runs it.
test.use({ actionTimeout: 45_000, launchOptions: { args: ['--disable-dev-shm-usage'] } })
test.setTimeout(420_000)
test.beforeEach(({}, info) => {
  test.skip(info.project.name !== 'phone', 'viewport-independent service worker flow; runs once')
})

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const SW_WAIT = 30_000

/** Registers the worker from the public login page and waits until it controls the page and has cached /offline. */
async function installServiceWorker(page: Page) {
  await page.goto('/login')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload() // a reload is always controlled, even when the worker does not claim clients
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller), { timeout: SW_WAIT }).toBe(true)
  await expect
    .poll(
      () =>
        page.evaluate(async () => {
          for (const name of await caches.keys()) {
            if ((await (await caches.open(name)).keys()).some((r) => new URL(r.url).pathname === '/offline')) return true
          }
          return false
        }),
      { timeout: SW_WAIT },
    )
    .toBe(true)
}

/** Every item still waiting in the device's spin queue (IndexedDB `photo-academy-spins`). */
const queuedSpinIds = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<string[]>((resolve, reject) => {
        const open = indexedDB.open('photo-academy-spins')
        open.onerror = () => reject(open.error)
        open.onsuccess = () => {
          const db = open.result
          if (!db.objectStoreNames.contains('queue')) return resolve([])
          const keys = db.transaction('queue', 'readonly').objectStore('queue').getAllKeys()
          keys.onsuccess = () => (db.close(), resolve(keys.result.map(String)))
          keys.onerror = () => reject(keys.error)
        }
      }),
  )

async function signIn(page: Page, user: { username: string; password: string }) {
  await page.goto('/login')
  await page.getByLabel('Username', { exact: true }).fill(user.username)
  await page.getByLabel('Password', { exact: true }).fill(user.password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page).toHaveURL(/\/learn$/, { timeout: 60_000 })
}

/** Signs the browser out without the app's logout button, so the device keeps the queue exactly as it was. */
const dropSession = async (context: BrowserContext, page: Page) => {
  await page.goto('about:blank')
  await context.clearCookies()
}

test('Offline: the cached /offline page spins a built-in deck, Shoot this queues it, and online it syncs once and only for its account', async ({ page, context }) => {
  await installServiceWorker(page)
  const first = await createUser(page)
  await openSpin(page) // an online open: the device learns who is signed in and caches nothing personal

  const posts: { status: number }[] = []
  page.on('response', (r) => {
    if (r.request().method() === 'POST' && new URL(r.url()).pathname === '/api/spins') posts.push({ status: r.status() })
  })

  // 15. Network off, a cold open: the worker answers with the cached /offline page, at the URL that was asked for.
  await context.setOffline(true)
  const offline = await context.newPage()
  await offline.goto('/spin')
  await expect(offline).toHaveURL(/\/spin$/)
  await expect(offline.getByRole('heading', { level: 1, name: "You're offline" })).toBeVisible({ timeout: SW_WAIT })
  const region = offline.getByRole('region', { name: 'Spin a challenge' })
  await expect(region).toBeVisible({ timeout: SW_WAIT })
  await expect(region).toContainText("Spin a built-in deck, then go shoot it. Your own decks appear when you're online.")
  await expect(offline.getByRole('region', { name: 'Recent spins' })).toHaveCount(0)
  await expect(offline.getByRole('region', { name: 'Active spin' })).toHaveCount(0)
  await expect(offline.getByRole('checkbox', { name: /^Subjects/ })).toHaveCount(0) // the picker is closed until asked for
  await expectAccessibleInBothSchemes(offline, 'offline page with the spinner')

  const prompt = await spinUntilLanded(offline)
  await expect(promptReel(offline)).toContainText('Prompt · Subjects, Colours')
  await offline.getByRole('button', { name: 'Shoot this', exact: true }).click()
  await expect(offline.getByRole('status').filter({ hasText: "Saved on this phone. Syncs when you're back online." })).toBeVisible()
  await expect(offline.getByRole('button', { name: 'Saved', exact: true })).toHaveAttribute('aria-disabled', 'true')
  await expect(offline).toHaveURL(/\/spin$/) // queued, not navigated
  await expect.poll(() => queuedSpinIds(offline), { timeout: 15_000 }).toHaveLength(1)
  const [spinId] = await queuedSpinIds(offline)
  expect(spinId).toMatch(/^[0-9a-f-]{36}$/)
  expect(posts, 'nothing is sent while offline').toEqual([])
  await offline.close()

  // Sync is for the verified account only: signed out and then signed in as someone else, the queue is left alone.
  await dropSession(context, page)
  await context.setOffline(false)
  const second = await createUser(page)
  expect(second.username).not.toBe(first.username)
  await openSpin(page)
  await expect(recentSpins(page).getByText(/^No spins yet\./)).toBeVisible()
  await page.waitForTimeout(8_000) // the sync triggers (online, visible) have run by now
  await expect(recentSpins(page).getByRole('link')).toHaveCount(0)
  expect(await queuedSpinIds(page), "the first learner's spin stays queued on this device").toEqual([spinId])
  expect(posts.filter((p) => p.status >= 200 && p.status < 300), "the second learner's page posted nothing").toEqual([])

  // The first learner signs back in: the spin syncs, and it shows once in Recent spins, also after a reload.
  await dropSession(context, page)
  await signIn(page, first)
  await openSpin(page)
  const row = recentSpins(page).getByRole('link', { name: new RegExp(`^${esc(prompt)}`) })
  await expect(async () => {
    await page.reload()
    await expect(row).toHaveCount(1, { timeout: 8_000 })
  }).toPass({ timeout: 90_000 })
  await expect.poll(() => queuedSpinIds(page), { timeout: 30_000 }).toEqual([])
  await page.reload()
  await expect(spinHeading(page)).toBeVisible({ timeout: 60_000 })
  await expect(recentSpins(page).getByRole('link')).toHaveCount(1)
  await expect(row).toHaveCount(1)
  expect(posts.filter((p) => p.status >= 200 && p.status < 300), 'one POST /api/spins answered for the spin').toHaveLength(1)
  await row.click()
  await expect(page).toHaveURL(new RegExp(`/spin/${spinId}$`), { timeout: 30_000 })
  await expect(page.getByRole('heading', { level: 1, name: prompt })).toBeVisible({ timeout: 30_000 })
})

test('Offline: the service worker cache holds the /offline page and public static files, nothing of the learner', async ({ page }) => {
  await installServiceWorker(page)
  const user = await createUser(page)
  await openSpin(page)
  const cached = await page.evaluate(async () => {
    const out: string[] = []
    for (const name of await caches.keys()) for (const r of await (await caches.open(name)).keys()) out.push(new URL(r.url).pathname)
    return out
  })
  expect(cached).toContain('/offline')
  for (const path of cached) expect(path === '/offline' || path.startsWith('/_next/static/'), path).toBe(true)
  expect(cached.join('\n')).not.toContain(user.username)
})
