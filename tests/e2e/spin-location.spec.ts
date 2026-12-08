import { expect, test, type BrowserContext, type Page } from '@playwright/test'
import { expectAccessibleInBothSchemes } from './helpers/axe'
import { openSpin, shootThis, spinUntilLanded, spyOnGeolocation, sunCard } from './helpers/spin'
import { createUser } from './helpers/user'

// Exact location privacy (PRD 4 criterion, ADR 0009, DL-0005): a device position is rounded to 0.1 degree, kept in
// component memory and never stored, logged, put in a URL or sent. Needs no R2 bucket, so CI runs it.
test.use({ actionTimeout: 45_000, launchOptions: { args: ['--disable-dev-shm-usage'] } }) // the e2e container's /dev/shm is 64 MB; a renderer can crash on it under load
test.setTimeout(360_000)

// A point in Sydney that is not on any list: raw -33.85612 / 151.21534, so the card rounds it to -33.9 / 151.2.
// The raw digits (five decimals) cannot occur by chance, and every rounding of them is a distinct string. The shorter
// strings "-33.9", "151.2", "33.9" are the fragile ones: they are checked too because they are the rounded value the
// card holds, and no request, header, console line, cookie or storage entry of this app contains those digits otherwise.
const LAT = -33.85612
const LON = 151.21534
const BANNED = [
  '-33.85612', '33.85612', '151.21534', // raw
  '33.856', '151.215', '33.86', '151.22', // raw at fewer decimals
  '-33.9', '33.9', '151.2', // rounded to 0.1 degree, as the card holds it
]
const leaks = (haystack: string) => BANNED.filter((s) => haystack.includes(s))

/** Records every request (URL, method, body, headers) and every console message of the context, for its whole life. */
function record(context: BrowserContext, page: Page) {
  const lines: string[] = []
  const pending: Promise<void>[] = []
  context.on('request', (req) => {
    // Recorded at once with the headers known now; allHeaders() adds the raw ones (cookie) but never settles for some
    // requests, so it is raced against a timer and must not be able to hang the test.
    lines.push(`request ${req.method()} ${req.url()} body=${req.postData() ?? ''} headers=${JSON.stringify(req.headers())}`)
    pending.push(
      Promise.race([req.allHeaders(), new Promise<null>((r) => setTimeout(() => r(null), 3_000))]).then(
        (raw) => void (raw && lines.push(`request-raw ${req.url()} headers=${JSON.stringify(raw)}`)),
        () => undefined,
      ),
    )
  })
  page.on('console', (m) => lines.push(`console.${m.type()} ${m.text()} @${m.location().url}`))
  page.on('pageerror', (e) => lines.push(`pageerror ${e.message}`))
  return async () => {
    await Promise.all(pending)
    return lines
  }
}

/** localStorage, sessionStorage, every IndexedDB database and store, and every Cache Storage entry URL, as one string. */
async function dumpBrowserStorage(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const once = <T,>(r: IDBRequest<T>) => new Promise<T>((res, rej) => ((r.onsuccess = () => res(r.result)), (r.onerror = () => rej(r.error))))
    const idb: Record<string, unknown> = {}
    for (const info of (await indexedDB.databases?.()) ?? []) {
      if (!info.name) continue
      const db = await once(indexedDB.open(info.name))
      const stores: Record<string, unknown> = {}
      for (const name of Array.from(db.objectStoreNames)) {
        const store = db.transaction(name, 'readonly').objectStore(name)
        stores[name] = { keys: await once(store.getAllKeys()), values: await once(store.getAll()) }
      }
      db.close()
      idb[info.name] = stores
    }
    const cacheNames = await caches.keys()
    const cacheEntries: Record<string, string[]> = {}
    for (const name of cacheNames) cacheEntries[name] = (await (await caches.open(name)).keys()).map((r) => r.url)
    return JSON.stringify({
      local: { ...localStorage },
      session: { ...sessionStorage },
      idb,
      cacheNames,
      cacheEntries,
      registrations: (await navigator.serviceWorker?.getRegistrations?.())?.map((r) => r.scope) ?? [],
    })
  })
}

/** Everything the browser holds or sent: storage, cookies and the recorded traffic. */
async function everything(page: Page, context: BrowserContext, lines: () => Promise<string[]>): Promise<string> {
  return [await dumpBrowserStorage(page), JSON.stringify(await context.cookies()), ...(await lines())].join('\n')
}

test.describe('exact location granted', () => {
  test.use({ timezoneId: 'Australia/Sydney', geolocation: { latitude: LAT, longitude: LON }, permissions: ['geolocation'] })

  test('inspection can see a coordinate in a URL, a body, a console line, storage or a cookie (positive control)', async ({ page, context }) => {
    const lines = record(context, page)
    await createUser(page)
    await page.goto('/spin')
    await page.evaluate(
      async ([lat, lon]) => {
        localStorage.setItem('control', `${lat},${lon}`)
        console.log(`control ${lat}`)
        await fetch(`/login?lat=${lat}`, { method: 'POST', body: `lon=${lon}`, headers: { 'content-type': 'text/plain' } }).catch(() => undefined)
      },
      [LAT, LON],
    )
    await context.addCookies([{ name: 'control', value: String(LON), url: page.url() }])
    const storage = await dumpBrowserStorage(page)
    expect(leaks(storage)).toContain('-33.85612')
    const traffic = (await lines()).join('\n')
    expect(leaks(traffic)).toEqual(expect.arrayContaining(['-33.85612', '151.21534'])) // URL, body and console line
    expect(leaks(JSON.stringify(await context.cookies()))).toContain('151.21534')
  })

  test('Use my exact location: times lose approx., a reload shows the zone result, and no coordinate is stored, logged, put in a URL or sent', async ({ page, context }) => {
    const lines = record(context, page)
    const geoCalls = await spyOnGeolocation(page)
    await createUser(page)
    await openSpin(page)
    const card = sunCard(page)
    await expect(card).toContainText("Approx. for Sydney (Australia), from your browser's timezone.")
    expect(await geoCalls(), 'nothing asks for the position until the button is pressed').toBe(0)

    // 17. Tap Use my exact location: times change and lose "approx."; nothing is saved.
    await page.getByRole('button', { name: 'Use my exact location' }).click()
    await expect(card).toContainText('For your location, rounded to about 10 km. Not saved. Times in Sydney (Australia) time.', { timeout: 30_000 })
    await expect(card).not.toContainText('approx.')
    await expect(page.getByRole('button', { name: 'Stop using my location' })).toBeVisible()
    expect(await geoCalls()).toBe(1)
    await expectAccessibleInBothSchemes(page, 'golden hour card: exact location in use')
    const whileActive = await everything(page, context, lines) // storage and traffic while the position is in memory

    // The position stays in memory only: a spin saved while it is active sends no coordinate (POST /api/spins).
    await spinUntilLanded(page)
    await shootThis(page)
    await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Spin', exact: true }).click()
    await expect(card).toBeVisible({ timeout: 60_000 })
    await expect(card).toContainText("Approx. for Sydney (Australia), from your browser's timezone.", { timeout: 30_000 }) // a new visit: the zone result

    // The reload shows the zone result again; the exact button is back.
    await page.reload()
    await expect(card).toContainText("Approx. for Sydney (Australia), from your browser's timezone.", { timeout: 60_000 })
    await expect(card).not.toContainText('rounded to about 10 km')
    await expect(page.getByRole('button', { name: 'Use my exact location' })).toBeVisible()

    const all = [whileActive, await everything(page, context, lines)].join('\n')
    const traffic = await lines()
    expect(traffic.some((l) => l.startsWith('request POST') && l.includes('/api/spins')), 'the spin save was recorded').toBe(true)
    expect(traffic.length, 'traffic was recorded').toBeGreaterThan(10)
    expect(leaks(all), 'a raw or rounded coordinate appears in requests, headers, console, storage, IndexedDB, Cache Storage or cookies').toEqual([])
    expect(leaks(await page.content()), 'the page markup').toEqual([])
  })
})

test.describe('exact location denied', () => {
  test.use({ timezoneId: 'Australia/Sydney', geolocation: { latitude: LAT, longitude: LON }, permissions: [] })

  test('a denied permission keeps the timezone result', async ({ page, context }) => {
    const lines = record(context, page)
    await createUser(page)
    await openSpin(page)
    const card = sunCard(page)
    const before = await card.getByRole('definition').allTextContents()
    await page.getByRole('button', { name: 'Use my exact location' }).click()
    await expect(card).toContainText('Location is blocked for this site, so the times use your timezone.', { timeout: 30_000 })
    await expect(card).toContainText("Approx. for Sydney (Australia), from your browser's timezone.")
    await expect(card).toContainText('approx.')
    expect(await card.getByRole('definition').allTextContents()).toEqual(before)
    await expect(page.getByRole('button', { name: 'Use my exact location' })).toBeVisible() // can ask again
    await expectAccessibleInBothSchemes(page, 'golden hour card: location denied')
    expect(leaks((await lines()).join('\n'))).toEqual([])
  })
})
