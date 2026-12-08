import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'
import { expectAccessibleInBothSchemes } from './helpers/axe'
import { createUser } from './helpers/user'

// Shots flow (PRD 2, ADR 0022): post the Follow me drill through the upload sheet, wall, My shots, delete, stripped
// metadata, wall isolation, unsigned URL, offline queue. Needs the R2 dev bucket, so it is local only (G5): the
// check is for the file's existence; its contents are never read.
test.skip(!existsSync(fileURLToPath(new URL('../../.env.r2.local', import.meta.url))), 'R2 dev bucket not configured (G5: local only)')
test.use({ actionTimeout: 15_000 })
test.setTimeout(240_000) // R2 round trips plus first-use dev compiles

type Upload = { name: string; mimeType: string; buffer: Buffer }
const GPS_FIXTURE = fileURLToPath(new URL('../fixtures/shots/gps.jpg', import.meta.url))

const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })
const frames = (page: Page) => page.getByRole('list', { name: 'Shot frames' })
const sheet = (page: Page) => page.getByRole('dialog', { name: 'Post shots' })

/** n distinct plain JPEGs drawn in the browser (no EXIF), so no real photo is needed. */
async function jpegs(page: Page, n: number): Promise<Upload[]> {
  const encoded = await page.evaluate(async (count) => {
    const out: string[] = []
    for (let i = 0; i < count; i++) {
      const c = document.createElement('canvas')
      c.width = 320
      c.height = 240
      const g = c.getContext('2d')!
      g.fillStyle = `hsl(${(i * 67) % 360} 60% 50%)`
      g.fillRect(0, 0, 320, 240)
      g.fillStyle = '#fff'
      g.fillRect(20 + i * 40, 20, 60, 60)
      const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.8))
      if (!blob) throw new Error('canvas cannot encode JPEG')
      const bytes = new Uint8Array(await blob.arrayBuffer())
      out.push(btoa(String.fromCharCode(...bytes)))
    }
    return out
  }, n)
  return encoded.map((b64, i) => ({ name: `e2e-${i + 1}.jpg`, mimeType: 'image/jpeg', buffer: Buffer.from(b64, 'base64') }))
}

async function openDrill(page: Page) {
  await page.goto('/learn')
  await page.getByRole('link', { name: 'Composition', exact: true }).click()
  await page.getByRole('link', { name: 'Follow me', exact: true }).click()
  await expect(h1(page, 'Follow me')).toBeVisible({ timeout: 30_000 })
  await page.waitForLoadState('networkidle')
}

/** Opens the sheet from the first empty frame and picks the files; leaves the Post button to the caller. */
async function pick(page: Page, files: Upload[]) {
  await page.getByRole('link', { name: /^Add shot 1 of 5/ }).click()
  await expect(sheet(page)).toBeVisible()
  await page.getByLabel('Choose photos').setInputFiles(files)
  await expect(sheet(page).getByRole('button', { name: `Post ${files.length} ${files.length === 1 ? 'shot' : 'shots'}` })).toBeEnabled({ timeout: 60_000 })
}

async function postAll(page: Page, files: Upload[], whileOpen?: () => Promise<void>) {
  await pick(page, files)
  await whileOpen?.()
  await sheet(page).getByRole('button', { name: `Post ${files.length} ${files.length === 1 ? 'shot' : 'shots'}` }).click()
  await expect(sheet(page).getByText('Posted', { exact: true })).toHaveCount(files.length, { timeout: 120_000 })
  await sheet(page).getByRole('button', { name: 'Close' }).click()
  await expect(sheet(page)).toBeHidden({ timeout: 30_000 })
}

const imageUrls = (page: Page) => frames(page).getByRole('img').evaluateAll((els) => els.map((e) => (e as HTMLImageElement).src))

test('Shots flow: post the Follow me drill, Completed, wall and My shots, delete one, completion stays; stored images are metadata-free', async ({ page }) => {
  await createUser(page)
  await openDrill(page)
  // Before: the fixture really carries an EXIF block and GPS data, so the stripped checks below are a before/after.
  const gpsBuffer = readFileSync(GPS_FIXTURE)
  expect(gpsBuffer.includes('Exif')).toBe(true)
  expect(gpsBuffer.includes(Buffer.from([0x25, 0x88]))).toBe(true) // the GPSInfo IFD pointer (tag 0x8825, little-endian)
  const files = [...(await jpegs(page, 4)), { name: 'gps.jpg', mimeType: 'image/jpeg', buffer: gpsBuffer }]
  await postAll(page, files, () => expectAccessibleInBothSchemes(page, 'upload sheet'))

  await page.reload()
  await expect(h1(page, 'Follow me')).toBeVisible()
  await expect(page.getByText(/5 of 5 shots.*Completed/)).toBeVisible()
  await expect(frames(page).getByRole('img')).toHaveCount(5)
  await expectAccessibleInBothSchemes(page, 'populated wall')

  // The stored thumbs (and one full image) carry no EXIF block and so no GPS (ADR 0006).
  await expect(frames(page).getByRole('img')).toHaveCount(5)
  const urls = await imageUrls(page)
  for (const url of urls) {
    const res = await page.request.get(url)
    expect(res.status()).toBe(200)
    const bytes = await res.body()
    expect([bytes[0], bytes[1]]).toEqual([0xff, 0xd8])
    expect(bytes.includes('Exif')).toBe(false)
  }
  await frames(page).getByRole('link', { name: /^Shot 1 of 5/ }).click()
  const full = page.getByRole('img', { name: /^Your shot/ })
  await expect(full).toBeVisible({ timeout: 30_000 })
  await expectAccessibleInBothSchemes(page, 'lightbox')
  const fullBytes = await (await page.request.get((await full.getAttribute('src')) ?? '')).body()
  expect(fullBytes.includes('Exif')).toBe(false)

  // Lightbox (ADR 0006): the GPS fixture shows exactly the whitelisted settings and no location; the others have none.
  await page.goto('/shots')
  await expect(page.getByRole('list', { name: 'Your shots' }).getByRole('link')).toHaveCount(5)
  const hrefs = await page.getByRole('list', { name: 'Your shots' }).getByRole('link').evaluateAll((els) => els.map((e) => (e as HTMLAnchorElement).href))
  expect(hrefs).toHaveLength(5)
  const main = page.getByRole('main')
  let withSettings = 0
  for (const href of hrefs) {
    await page.goto(href)
    await expect(main.getByRole('img', { name: /^Your shot/ })).toBeVisible({ timeout: 30_000 })
    const none = main.getByText('No camera settings were saved with this shot.')
    const aperture = main.getByRole('term').filter({ hasText: /^Aperture$/ })
    await expect(none.or(aperture)).toBeVisible() // the details have rendered before anything is counted
    if ((await none.count()) > 0) continue
    withSettings++
    const terms = await main.getByRole('term').allTextContents()
    const values = await main.getByRole('definition').allTextContents()
    expect(terms.map((t, i) => `${t}: ${values[i]}`)).toEqual(['Aperture: f/1.8', 'Shutter: 1/250 s', 'ISO: 200', 'Focal length: 35 mm', 'Lens: Nikkor Z DX 16-50'])
    await expect(main.getByText(/latitude|longitude|gps|48\.8|2\.3/i)).toHaveCount(0)
    // The word "location" may appear only in the sharing help ("Never your location."), never as a value.
    const mentions = await main.getByText(/location/i).allTextContents()
    expect(mentions.every((t) => t.includes('Never your location.'))).toBe(true)
  }
  expect(withSettings).toBe(1)

  // My shots lists all five; delete one behind the confirm step; the drill stays Completed.
  await page.goto('/shots')
  const mine = page.getByRole('list', { name: 'Your shots' })
  await expect(mine.getByRole('link')).toHaveCount(5)
  await mine.getByRole('link').first().click()
  await page.waitForLoadState('networkidle')
  await expect(page.getByRole('button', { name: 'Delete shot' })).toBeVisible({ timeout: 30_000 })
  await page.getByRole('button', { name: 'Delete shot' }).click()
  const confirm = page.getByRole('dialog', { name: 'Delete this shot?' })
  await expect(confirm).toBeVisible()
  await expectAccessibleInBothSchemes(page, 'delete confirm')
  await confirm.getByRole('button', { name: 'Delete shot' }).click()
  await expect(page).toHaveURL(/\/shots$/, { timeout: 30_000 })
  await expect(mine.getByRole('link')).toHaveCount(4)
  await openDrill(page)
  await expect(page.getByText(/4 of 5 shots.*Completed/)).toBeVisible()
  await expect(frames(page).getByRole('img')).toHaveCount(4)
})

test('Shots isolation: a second learner sees none of the first learner\'s shots and the unsigned object URL is refused', async ({ page, browser }, testInfo) => {
  await createUser(page)
  await openDrill(page)
  await postAll(page, await jpegs(page, 1))
  await page.reload()
  await expect(frames(page).getByRole('img')).toHaveCount(1)
  const [signed] = await imageUrls(page)
  expect(signed).toBeTruthy()
  expect((await page.request.get(signed ?? '')).status()).toBe(200) // the signed URL serves the object
  const unsigned = (signed ?? '').split('?')[0] ?? ''
  // R2 answers an unauthenticated GET with 400 or 403 depending on the request shape; either way the object is not served.
  expect([400, 403]).toContain((await page.request.get(unsigned)).status())

  const other = await browser.newContext({ ...testInfo.project.use })
  try {
    const second = await other.newPage()
    await createUser(second)
    await openDrill(second)
    await expect(second.getByRole('link', { name: /^Add shot 1 of 5/ })).toBeVisible() // the empty wall has rendered
    await expect(frames(second).getByRole('img')).toHaveCount(0)
    await second.goto('/shots')
    await expect(second.getByText('No shots yet.')).toBeVisible()
  } finally {
    await other.close()
  }
})

test('Shots offline: three shots queued offline are posted once after reconnecting, with no duplicates', async ({ page, context }) => {
  await createUser(page)
  await openDrill(page)
  await pick(page, await jpegs(page, 3))
  await context.setOffline(true)
  await sheet(page).getByRole('button', { name: 'Post 3 shots' }).click()
  await expect(sheet(page).getByText('Waiting for a connection')).toHaveCount(3)
  // Offline the navigation fails; that is allowed only while offline. The queue lives in IndexedDB either way.
  await page.reload().then(() => {}, (error: unknown) => {
    if (!/ERR_INTERNET_DISCONNECTED|net::ERR/.test(String(error))) throw error
  })
  await context.setOffline(false)
  await openDrill(page)

  // The wall is server-rendered, so reload until the queue has drained into three shots.
  await expect
    .poll(async () => (await page.reload(), frames(page).getByRole('img').count()), { timeout: 120_000, intervals: [3_000] })
    .toBe(3)
  // A duplicate flush would show up as a fourth shot: the wall must stay at exactly three over several spaced reloads.
  for (let i = 0; i < 4; i++) {
    await page.waitForTimeout(2_500)
    await page.reload()
    await expect(page.getByText('3 of 5 shots')).toBeVisible()
    await expect(frames(page).getByRole('img')).toHaveCount(3)
  }
})
