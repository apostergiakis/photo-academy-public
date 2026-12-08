import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { expectAccessibleInBothSchemes } from './helpers/axe'
import { createUser as signUp, type TestUser } from './helpers/user'

// Community flow (PRD 6, ADR 0022): Anna shares, Ben finds, reacts and reports, Cleo is the bystander, and an admin
// restores. Needs the R2 dev bucket, so it is local only (G5), like shots.spec.ts and progress.spec.ts.
test.skip(!existsSync(fileURLToPath(new URL('../../.env.r2.local', import.meta.url))), 'R2 dev bucket not configured (G5: local only)')
// The dev server compiles each route on first use; --disable-dev-shm-usage keeps Chromium off the container's 64 MB /dev/shm,
// which three signed-in contexts with thumbnails can fill ("Target crashed") on a busy machine.
test.use({ actionTimeout: 45_000, launchOptions: { args: ['--disable-dev-shm-usage'] } })
test.setTimeout(900_000) // three learners, R2 round trips and first-use dev compiles

type Upload = { name: string; mimeType: string; buffer: Buffer }
const GPS_FIXTURE = fileURLToPath(new URL('../fixtures/shots/gps.jpg', import.meta.url))

const sheet = (page: Page) => page.getByRole('dialog', { name: 'Post shots' })
const frames = (page: Page) => page.getByRole('list', { name: 'Shot frames' })
const shotsSection = (page: Page) => page.getByRole('region', { name: 'Shots on this assignment' })
const strip = (page: Page) => page.getByRole('region', { name: 'Recently shared by friends' })
const reportDialog = (page: Page) => page.getByRole('dialog', { name: 'Report this shot?' })
const gone = (page: Page) => page.getByRole('heading', { level: 1, name: 'This shot is no longer shared' })
/** The link to one shot inside a region, by its /shots/<id> path: the local database is shared and keeps other runs' shared shots, so counts of everyone's shots are not stable. */
const shotLink = (within: Locator, path: string) => within.locator(`a[href^="${path}"]`)
/** The N in the Everyone tab's "Everyone · N" (the drill's shared shots, hidden ones left out). */
const everyoneN = async (page: Page) => Number(/(\d+)$/.exec((await shotsSection(page).getByRole('navigation', { name: 'Shots' }).getByRole('link', { name: /^Everyone/ }).innerText()).trim())?.[1])
const SUBTITLE = 'Friends with a Photo Academy account can see it. Location is always removed.'

/** n distinct plain JPEGs drawn in the browser (no EXIF, so the app files them as phone shots), as in progress.spec.ts. */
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
      out.push(btoa(String.fromCharCode(...new Uint8Array(await blob.arrayBuffer()))))
    }
    return out
  }, n)
  return encoded.map((b64, i) => ({ name: `e2e-${i + 1}.jpg`, mimeType: 'image/jpeg', buffer: Buffer.from(b64, 'base64') }))
}

/** Creates a user, retrying once: the first sign-up compiles its route on a loaded dev server and can outlast the helper's 20 s. */
async function createUser(page: Page): Promise<TestUser> {
  try {
    return await signUp(page)
  } catch {
    return await signUp(page)
  }
}

async function openDrill(page: Page): Promise<string> {
  await page.goto('/learn/composition/assignments/follow-me', { timeout: 90_000 })
  await expect(page.getByRole('heading', { level: 1, name: 'Follow me' })).toBeVisible({ timeout: 90_000 })
  await page.waitForLoadState('networkidle')
  return new URL(page.url()).pathname
}

/** Clicks a link that opens the sheet; a click before hydration is lost on a loaded dev server, so retry until it opens. */
async function openSheetVia(page: Page, link: Locator) {
  await expect(async () => {
    await link.click()
    await expect(sheet(page)).toBeVisible({ timeout: 10_000 })
  }).toPass({ timeout: 90_000 })
}

/** Waits until React has hydrated the element: a click before that is a native form post (no toast, no status) on a loaded dev server. */
async function hydrated(el: Locator) {
  await expect.poll(() => el.evaluate((n) => Object.keys(n).some((k) => k.startsWith('__reactProps'))), { timeout: 90_000 }).toBe(true)
}

/** Leaves the sheet by loading the page without `?post`: closing it by button is L5's test and needs a router round trip that stalls on a loaded dev server. */
async function closeSheet(page: Page) {
  await page.goto(new URL(page.url()).pathname)
  await expect(sheet(page)).toBeHidden({ timeout: 30_000 })
}

/** Posts through the sheet (Share to Everyone set as asked) and closes it once every row says Posted; reloads so the wall is fresh. */
async function post(page: Page, files: Upload[], share: boolean) {
  await openSheetVia(page, page.getByRole('link', { name: /^Add shot \d+ of 5/ }).first())
  await page.getByLabel('Choose photos').setInputFiles(files)
  const label = `Post ${files.length} ${files.length === 1 ? 'shot' : 'shots'}`
  await expect(sheet(page).getByRole('button', { name: label })).toBeEnabled({ timeout: 60_000 })
  const toggle = sheet(page).getByRole('switch', { name: 'Share to Everyone' })
  if (share) await toggle.check()
  else await expect(toggle).not.toBeChecked()
  await sheet(page).getByRole('button', { name: label }).click()
  await expect(sheet(page).getByText('Posted', { exact: true })).toHaveCount(files.length, { timeout: 120_000 })
  await closeSheet(page)
  await page.waitForLoadState('networkidle')
}

/** Makes one test user admin through the local Studio SQL endpoint (see the E6 record): no service-role key reaches this container. */
async function makeAdmin(username: string) {
  if (!/^[a-z0-9_]{3,20}$/.test(username)) throw new Error('unexpected username shape')
  const query = `update public.profiles set is_admin = true where id = (select id from auth.users where email = '${username}@users.invalid') returning id`
  const bases = [process.env.E2E_PG_META_URL, 'http://host.docker.internal:54323', 'http://127.0.0.1:54323'].filter((b): b is string => !!b)
  for (const base of bases) {
    try {
      const res = await fetch(`${base}/api/platform/pg-meta/default/query`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query }), signal: AbortSignal.timeout(10_000) })
      if (res.ok && ((await res.json()) as unknown[]).length === 1) return
    } catch {
      // try the next base
    }
  }
  throw new Error('Could not make the test user admin: the local Studio SQL endpoint (:54323) is unreachable. Set E2E_PG_META_URL.')
}

/** Tabs from the current focus until `target` is focused (fails after `max` presses), then checks the focus ring is drawn. */
async function tabTo(page: Page, target: Locator, max = 80) {
  for (let i = 0; i < max; i++) {
    await page.keyboard.press('Tab')
    if (await target.evaluate((el) => el === document.activeElement).catch(() => false)) {
      const ring = await target.evaluate((el) => {
        const s = getComputedStyle(el)
        return (s.outlineStyle !== 'none' && parseFloat(s.outlineWidth) > 0) || s.boxShadow !== 'none'
      })
      expect(ring, 'visible focus ring').toBe(true)
      return
    }
  }
  throw new Error(`Tab never reached the target in ${max} presses`)
}

/** No Exif block, no GPS tag name and no JPEG APP1 right after SOI in the bytes behind a signed URL. */
async function expectNoLocationBytes(page: Page, url: string) {
  const res = await page.request.get(url)
  expect(res.status()).toBe(200)
  const bytes = await res.body()
  expect([bytes[0], bytes[1]]).toEqual([0xff, 0xd8])
  expect([bytes[2], bytes[3]]).not.toEqual([0xff, 0xe1])
  expect(bytes.includes('Exif')).toBe(false)
  expect(bytes.includes('GPS')).toBe(false)
}

test('Community flow: Anna shares, Ben finds, reacts and reports, Cleo sees nothing, the admin restores', async ({ page, browser }, testInfo) => {
  const laptop = testInfo.project.name === 'laptop'
  const ctxB = await browser.newContext({ ...testInfo.project.use })
  const ctxC = await browser.newContext({ ...testInfo.project.use })
  try {
    const ben = await ctxB.newPage()
    const cleo = await ctxC.newPage()

    // ---- Part A: Anna posts two private shots and one shared shot (a camera shot with GPS in its EXIF)
    const anna = await createUser(page)
    const drill = await openDrill(page)
    const [p1, p2, p3] = await jpegs(page, 3)
    // Before: the fixture carries a GPS block, so the "no location" checks below are a before/after.
    const gpsBuffer = readFileSync(GPS_FIXTURE)
    expect(gpsBuffer.includes(Buffer.from([0x25, 0x88]))).toBe(true)

    await openSheetVia(page, page.getByRole('link', { name: /^Add shot 1 of 5/ }))
    await expect(sheet(page).getByRole('switch', { name: 'Share to Everyone' })).not.toBeChecked()
    await expect(sheet(page).getByRole('switch', { name: 'Share to Everyone' })).toHaveAccessibleDescription(SUBTITLE)
    await closeSheet(page)
    await post(page, [p1!, p2!], false)
    await expect(frames(page).getByRole('button', { name: 'Private. Share to Everyone' })).toHaveCount(2)

    // The badge is a toggle: share, read the toast, make it private again.
    const badge = frames(page).getByRole('button', { name: /^(Private|Shared)\./ }).first()
    await hydrated(badge)
    await badge.click()
    await expect(page.getByRole('status').filter({ hasText: "Shared. Friends see it on this assignment's Everyone tab." })).toBeVisible({ timeout: 120_000 }) // the first server action compiles on first use
    await expect(frames(page).getByRole('button', { name: 'Shared. Make private' })).toHaveCount(1)
    await badge.click()
    await expect(page.getByRole('status').filter({ hasText: 'Removed from Everyone. Anyone who has it open right now may still see it for up to an hour.' })).toBeVisible({ timeout: 120_000 })
    await expect(frames(page).getByRole('button', { name: 'Private. Share to Everyone' })).toHaveCount(2)

    await post(page, [{ name: 'gps.jpg', mimeType: 'image/jpeg', buffer: gpsBuffer }], true)
    await expect(frames(page).getByRole('img')).toHaveCount(3, { timeout: 30_000 })
    await expect(frames(page).getByRole('button', { name: 'Private. Share to Everyone' })).toHaveCount(2)
    await expect(frames(page).getByRole('button', { name: 'Shared. Make private' })).toHaveCount(1)

    // Me > Sharing: the default switch, its not-retroactive line, the count line and Show it.
    await page.goto('/me')
    await page.waitForLoadState('networkidle')
    const sharing = page.getByRole('region', { name: 'Sharing' })
    const defaultSwitch = sharing.getByRole('switch', { name: 'Share assignment shots by default' })
    await expect(defaultSwitch).toHaveAttribute('aria-checked', 'false')
    await hydrated(defaultSwitch)
    await defaultSwitch.click()
    await expect(sharing.getByRole('status')).toHaveText('Saved. Sharing by default is on.', { timeout: 30_000 })
    await expect(defaultSwitch).toHaveAccessibleDescription(/^On: Share to Everyone starts on when you post to an assignment\. Shots you already posted stay as they are\.$/)
    await expect(sharing).toContainText('1 shot shared')
    await expect(sharing).toContainText('Always removed from every shot.')
    await expectAccessibleInBothSchemes(page, 'Me sharing section')
    await sharing.getByRole('link', { name: 'Show it' }).click()
    await expect(page).toHaveURL(/\/shots\?shared=1$/, { timeout: 30_000 })
    await expect(page.getByRole('checkbox', { name: 'Shared only' })).toBeChecked()
    await expect(page.getByRole('list', { name: 'Your shots' }).getByRole('link')).toHaveCount(1)

    // Back on the drill, the sheet starts with the switch on (G8).
    await page.goto(drill)
    await page.waitForLoadState('networkidle')
    await openSheetVia(page, page.getByRole('link', { name: /^Add shot \d+ of 5/ }).first())
    await expect(sheet(page).getByRole('switch', { name: 'Share to Everyone' })).toBeChecked()
    await closeSheet(page)

    // The shared shot's lightbox for Anna: the share switch and what viewers see.
    await page.goto('/shots?shared=1')
    await page.getByRole('list', { name: 'Your shots' }).getByRole('link').first().click()
    const annaSwitch = page.getByRole('switch', { name: 'Share to Everyone' })
    await expect(annaSwitch).toHaveAttribute('aria-checked', 'true', { timeout: 30_000 })
    const shotPath = new URL(page.url()).pathname // /shots/<id>, Anna's shared camera shot
    await expect(annaSwitch).toHaveAccessibleDescription(/Friends see the photo and its camera settings \(aperture, shutter, ISO, focal length\)\. Never your location\./)

    // ---- Part B: Ben shares one shot of his own, then finds Anna's
    await createUser(ben)
    await openDrill(ben)
    await post(ben, [(await jpegs(ben, 1))[0]!], true)
    await expect(frames(ben).getByRole('button', { name: 'Shared. Make private' })).toHaveCount(1)
    const benPath = await frames(ben).getByRole('link').first().evaluate((a) => new URL((a as HTMLAnchorElement).href).pathname) // his own shared shot

    // The strip renders nothing when its read fails (E7), so a loaded dev server can need a reload.
    await expect(async () => {
      await ben.goto('/learn')
      await expect(strip(ben).getByRole('heading', { level: 2, name: 'Recently shared by friends' })).toBeVisible({ timeout: 15_000 })
    }).toPass({ timeout: 120_000 })
    await expect(shotLink(strip(ben), shotPath)).toHaveCount(1) // Anna's shot is there; his own is not
    await expect(shotLink(strip(ben), benPath)).toHaveCount(0)
    await expect(strip(ben).locator('figure').filter({ has: ben.locator(`a[href^="${shotPath}"]`) })).toContainText('Follow me')
    await expect(strip(ben)).not.toContainText(anna.username)
    await expect(ben.getByRole('heading', { level: 2 }).filter({ hasText: /Recently shared by friends|^Courses$/ }).first()).toHaveText('Recently shared by friends')
    await expectAccessibleInBothSchemes(ben, 'Learn home with Recently shared by friends')

    await shotLink(strip(ben), shotPath).click()
    await expect(ben.getByText('Shot by a member', { exact: true })).toBeVisible({ timeout: 30_000 })
    expect(new URL(ben.url()).pathname).toBe(shotPath)
    await ben.waitForLoadState('networkidle')
    const lightboxImg = ben.getByRole('img', { name: /^Shot by a member/ })
    await expect(lightboxImg).toBeVisible({ timeout: 30_000 })

    // Other-viewer lightbox: the whitelisted settings, chips and Report; nothing owner-only.
    const main = ben.getByRole('main')
    const terms = await main.getByRole('term').allTextContents()
    const values = await main.getByRole('definition').allTextContents()
    expect(terms.map((t, i) => `${t}: ${values[i]}`)).toEqual(['Aperture: f/1.8', 'Shutter: 1/250 s', 'ISO: 200', 'Focal length: 35 mm', 'Lens: Nikkor Z DX 16-50'])
    await expect(ben.getByRole('link', { name: 'Try this drill' })).toBeVisible()
    await expect(ben.getByRole('button', { name: 'Report' })).toBeVisible()
    const chips = ben.getByRole('region', { name: 'Leave feedback' })
    await expect(chips).toHaveAccessibleDescription('Only the photographer sees this, never with your name.')
    await expect(chips.getByRole('button')).toHaveCount(8)
    await expect(ben.getByRole('switch')).toHaveCount(0)
    await expect(ben.getByRole('button', { name: 'Delete shot' })).toHaveCount(0)
    await expect(ben.getByRole('list', { name: 'Self-check' })).toHaveCount(0)
    await expect(ben.getByText(anna.username)).toHaveCount(0)

    // GPS (ADR 0006): neither the served page nor the image bytes carry a location; Anna's fixture did.
    const html = await (await ben.request.get(ben.url())).text()
    expect(html).not.toMatch(/latitude|longitude|gpsinfo|\bgps\b/i)
    await expect(main.getByText(/latitude|longitude|location|gps|48\.8|2\.3/i)).toHaveCount(0)
    await expectNoLocationBytes(ben, (await lightboxImg.getAttribute('src')) ?? '')

    await expectAccessibleInBothSchemes(ben, 'other-viewer lightbox')

    // Ben reacts: pressed, retract, pressed again (Part B step 6).
    const greatLight = chips.getByRole('button', { name: 'Great light' })
    await hydrated(greatLight)
    await greatLight.click()
    await expect(chips.getByRole('button', { name: 'Great light', pressed: true })).toBeVisible({ timeout: 30_000 })
    await greatLight.click()
    await expect(chips.getByRole('button', { name: 'Great light', pressed: false })).toBeVisible({ timeout: 30_000 })
    await greatLight.click()
    await expect(chips.getByRole('button', { name: 'Great light', pressed: true })).toBeVisible({ timeout: 30_000 })
    await expect(chips.getByText(/\d/)).toHaveCount(0) // no counts

    // Back to the drill's Everyone tab: exactly Anna's shot, help line, caption; the device filter.
    await ben.getByRole('link', { name: /^Back to Follow me/ }).click()
    await expect(shotsSection(ben)).toBeVisible({ timeout: 30_000 })
    await ben.waitForLoadState('networkidle')
    const tabs = shotsSection(ben).getByRole('navigation', { name: 'Shots' })
    await expect(tabs.getByRole('link', { name: /^Everyone/ })).toHaveAttribute('aria-current', 'page')
    await expect(shotsSection(ben)).toContainText('Shared by friends. Your shots are under My shots.')
    await expect(shotLink(shotsSection(ben), shotPath)).toHaveCount(1, { timeout: 30_000 })
    await expect(shotLink(shotsSection(ben), benPath)).toHaveCount(0) // his own shot is not on Everyone
    await expect(shotsSection(ben).locator('figure').filter({ has: ben.locator(`a[href^="${shotPath}"]`) })).toContainText('f/1.8 · 1/250 s · 35 mm')
    await expect(shotsSection(ben)).not.toContainText(anna.username)
    const everyoneBefore = await everyoneN(ben)
    expect(everyoneBefore).toBeGreaterThanOrEqual(1)
    await expectNoLocationBytes(ben, (await shotLink(shotsSection(ben), shotPath).getByRole('img').getAttribute('src')) ?? '')
    await expectAccessibleInBothSchemes(ben, 'Everyone tab')

    const device = shotsSection(ben).getByRole('list', { name: 'Device' })
    if (laptop) {
      // Keyboard: the filter is reachable by Tab with a visible ring, and Enter applies it.
      await ben.goto(`${drill}?view=everyone#wall`)
      await ben.waitForLoadState('networkidle')
      await tabTo(ben, device.getByRole('link', { name: 'Phone' }))
      await ben.keyboard.press('Enter')
    } else {
      await device.getByRole('link', { name: 'Phone' }).click()
    }
    await expect(ben).toHaveURL(/device=phone/, { timeout: 30_000 })
    await expect(device.getByRole('link', { name: 'Phone' })).toHaveAttribute('aria-current', 'true')
    await expect(shotsSection(ben).getByRole('list', { name: 'Device' })).toBeVisible()
    await ben.waitForLoadState('networkidle')
    await expect(shotLink(shotsSection(ben), shotPath)).toHaveCount(0) // Anna's is a camera shot
    await device.getByRole('link', { name: 'Camera' }).click()
    await expect(ben).toHaveURL(/device=camera/, { timeout: 30_000 })
    await expect(shotLink(shotsSection(ben), shotPath)).toHaveCount(1, { timeout: 30_000 })
    await device.getByRole('link', { name: 'All' }).click()
    await expect(shotLink(shotsSection(ben), shotPath)).toHaveCount(1, { timeout: 30_000 })
    // His own shot is under My shots, not Everyone.
    await expect(async () => {
      await tabs.getByRole('link', { name: /^My shots/ }).click()
      await expect(ben).toHaveURL(/view=mine/, { timeout: 10_000 })
    }).toPass({ timeout: 90_000 })
    await expect(shotsSection(ben).getByRole('link', { name: /^Shot by a member, / })).toHaveCount(0)

    // ---- Part C: Anna sees the prompt with no name or count; Cleo sees nothing
    await page.goto('/shots?shared=1')
    await expect(page.getByRole('list', { name: 'Your shots' }).getByRole('link', { name: /\. Has feedback$/ })).toHaveCount(1, { timeout: 30_000 })
    await page.getByRole('list', { name: 'Your shots' }).getByRole('link').first().click()
    const feedback = page.getByRole('region', { name: 'Feedback on this shot' })
    await expect(feedback.getByRole('listitem')).toHaveText(['Great light'], { timeout: 30_000 })
    await expect(feedback).toContainText('Only you see feedback. Names are never shown.')
    await expect(feedback.getByText(/\d/)).toHaveCount(0)

    await createUser(cleo)
    await cleo.goto(shotPath)
    await expect(cleo.getByRole('region', { name: 'Leave feedback' })).toBeVisible({ timeout: 30_000 })
    await expect(cleo.getByRole('region', { name: 'Leave feedback' }).getByRole('button', { pressed: true })).toHaveCount(0)
    await expect(cleo.getByRole('region', { name: 'Feedback on this shot' })).toHaveCount(0)
    await expect(cleo.getByRole('link', { name: /Has feedback/ })).toHaveCount(0)

    // ---- Part D: Anna unshares from the thumbnail; Ben reloads and it is gone
    await page.goto(drill)
    await page.waitForLoadState('networkidle')
    await hydrated(frames(page).getByRole('button', { name: 'Shared. Make private' }))
    await frames(page).getByRole('button', { name: 'Shared. Make private' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'Removed from Everyone. Anyone who has it open right now may still see it for up to an hour.' })).toBeVisible({ timeout: 120_000 })
    await ben.goto(shotPath)
    await expect(gone(ben)).toBeVisible({ timeout: 30_000 })
    await ben.goto(`${drill}?view=everyone#wall`)
    await expect(shotsSection(ben)).toBeVisible({ timeout: 30_000 })
    await ben.waitForLoadState('networkidle')
    await expect(shotLink(shotsSection(ben), shotPath)).toHaveCount(0)
    expect(await everyoneN(ben)).toBe(everyoneBefore - 1)
    await ben.goto('/learn')
    await expect(ben.getByRole('heading', { level: 1 })).toBeVisible()
    await ben.waitForLoadState('networkidle')
    await expect(shotLink(strip(ben), shotPath)).toHaveCount(0)
    // Anna still has her feedback on the now-private shot.
    await page.goto(shotPath)
    await expect(page.getByRole('region', { name: 'Feedback on this shot' }).getByRole('listitem')).toHaveText(['Great light'], { timeout: 30_000 })

    // ---- Part E: Anna shares again; Ben reports it
    await page.goto(drill)
    await page.waitForLoadState('networkidle')
    // The shot Anna unshared is the one that links to shotPath; re-share through its lightbox switch.
    await page.goto(shotPath)
    const reShare = page.getByRole('switch', { name: 'Share to Everyone' })
    await expect(reShare).toHaveAttribute('aria-checked', 'false', { timeout: 30_000 })
    await page.waitForLoadState('networkidle')
    await hydrated(reShare)
    await reShare.click()
    await expect(reShare).toHaveAttribute('aria-checked', 'true', { timeout: 30_000 })

    await ben.goto(shotPath)
    await expect(ben.getByText('Shot by a member', { exact: true })).toBeVisible({ timeout: 30_000 })
    await ben.waitForLoadState('networkidle')
    const report = ben.getByRole('button', { name: 'Report' })
    if (laptop) {
      await ben.reload()
      await expect(report).toBeVisible({ timeout: 30_000 })
      await ben.waitForLoadState('networkidle')
      await tabTo(ben, report, 120)
      await ben.keyboard.press('Enter')
    } else {
      await hydrated(report)
      await report.click()
    }
    const dialog = reportDialog(ben)
    await expect(dialog).toBeVisible()
    await expect(dialog).toHaveAccessibleDescription("Only the admin sees reports. The photographer isn't told who reported.")
    const reasons = dialog.getByRole('group', { name: 'Why are you reporting it?' })
    await expect(reasons.getByRole('radio')).toHaveCount(4)
    await expect(reasons.getByRole('radio', { checked: true })).toHaveCount(0)
    await expect(reasons.getByRole('radio').first()).toBeFocused()
    await expectAccessibleInBothSchemes(ben, 'report dialog')
    // Escape closes the dialog and focus returns to the Report button.
    await ben.keyboard.press('Escape')
    await expect(dialog).toBeHidden()
    await expect(report).toBeFocused()
    await report.click()
    await dialog.getByRole('radio', { name: "It's offensive" }).check()
    // E3 §9 "Report done": the confirmation replaces the button and the photo stays; the Shot is gone on the next navigation.
    await dialog.getByRole('button', { name: 'Report shot' }).click()
    await expect(ben.getByRole('status').filter({ hasText: "Reported. It's hidden while an admin looks." })).toBeVisible({ timeout: 30_000 })
    await expect(gone(ben)).toBeHidden()

    // Gone for Ben and for Cleo, on the page and on Everyone.
    await ben.goto(shotPath)
    await expect(gone(ben)).toBeVisible({ timeout: 30_000 })
    await ben.goto(`${drill}?view=everyone#wall`)
    await expect(shotsSection(ben)).toBeVisible({ timeout: 30_000 })
    await ben.waitForLoadState('networkidle')
    await expect(shotLink(shotsSection(ben), shotPath)).toHaveCount(0)
    expect(await everyoneN(ben)).toBe(everyoneBefore - 1) // hidden shots are not counted
    await cleo.goto(shotPath)
    await expect(gone(cleo)).toBeVisible({ timeout: 30_000 })

    // Anna sees it as hidden, with only turning it off on offer.
    await page.goto(shotPath)
    const hiddenSwitch = page.getByRole('switch', { name: 'Share to Everyone' })
    await expect(hiddenSwitch).toHaveAttribute('aria-checked', 'true', { timeout: 30_000 })
    await expect(hiddenSwitch).toHaveAccessibleDescription(/Hidden from Everyone after a report\./)
    await expect(hiddenSwitch).toHaveAccessibleDescription(/You can keep it private or delete it\./)

    // ---- Admin review: Anna is promoted through the local Studio SQL endpoint, no service-role key in this container
    await makeAdmin(anna.username)
    await page.goto('/me')
    const review = page.getByRole('region', { name: 'Admin' }).getByRole('link', { name: 'Review reports (1)' })
    await expect(review).toBeVisible({ timeout: 30_000 })
    await review.click()
    await expect(page.getByRole('heading', { level: 1, name: 'Review reports' })).toBeVisible({ timeout: 30_000 })
    const row = page.getByRole('list', { name: 'Reported shots' }).getByRole('listitem', { name: /reports?$/ })
    await expect(row).toHaveCount(1)
    await expect(row.getByRole('heading', { level: 2, name: '1 report' })).toBeVisible()
    await expect(row.getByRole('list', { name: 'Reasons' })).toContainText("It's offensive · 1")
    await expect(page.getByRole('main').getByText(/e2e_[a-z0-9]+/)).toHaveCount(0) // no reporter (or any) username in the queue; the shell shows the admin's own
    await expect(row.getByRole('img', { name: /^Reported shot, first reported / })).toBeVisible({ timeout: 30_000 })
    await expectAccessibleInBothSchemes(page, 'admin report queue')
    await page.waitForLoadState('networkidle')
    await hydrated(row.getByRole('button', { name: 'Restore' }))
    await row.getByRole('button', { name: 'Restore' }).click()
    const restore = page.getByRole('dialog', { name: 'Restore this shot?' })
    await expect(restore).toHaveAccessibleDescription(/The photographer isn't told who reported\./)
    await restore.getByRole('button', { name: 'Restore shot' }).click()
    await expect(page.getByRole('status').filter({ hasText: "Shot restored. It's back on Everyone." })).toBeVisible({ timeout: 30_000 })
    await expect(row).toHaveCount(0)

    // Back for Ben (and Cleo).
    await ben.reload() // Ben is still on the wall: a goto to the same URL plus #wall is a hash change, not a load
    await expect(shotLink(shotsSection(ben), shotPath)).toHaveCount(1, { timeout: 30_000 })
    expect(await everyoneN(ben)).toBe(everyoneBefore)
    await ben.goto(shotPath)
    await expect(ben.getByText('Shot by a member', { exact: true })).toBeVisible({ timeout: 30_000 })
    await cleo.goto(shotPath)
    await expect(cleo.getByText('Shot by a member', { exact: true })).toBeVisible({ timeout: 30_000 })
  } finally {
    await ctxB.close()
    await ctxC.close()
  }
})
