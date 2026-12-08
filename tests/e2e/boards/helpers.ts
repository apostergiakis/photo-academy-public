import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, test, type Browser, type BrowserContext, type Locator, type Page, type TestInfo } from '@playwright/test'
import { createUser as signUp, type TestUser } from '../helpers/user'

// Shared pieces of the Boards E2E (PRD 5, B10). Specs in this folder import from here; each new describe (Guess the
// Technique, weekly extra credit) can reuse them without changes. Every user is created through the sign-up form with
// the invite code, and every assertion is made as a signed-in browser user: no service-role client anywhere.

export type Upload = { name: string; mimeType: string; buffer: Buffer }
export type Member = { page: Page; user: TestUser }

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const R2_ENV = fileURLToPath(new URL('../../../.env.r2.local', import.meta.url))

/**
 * Per-spec setup: board Shots need the R2 dev bucket, so a spec that posts is local only (G5), like community.spec.ts.
 * The dev server compiles each route on first use and several signed-in contexts with thumbnails can fill the
 * container's 64 MB /dev/shm, hence the longer timeouts and --disable-dev-shm-usage.
 */
export function configureBoardsSpec({ needsR2 = true }: { needsR2?: boolean } = {}) {
  if (needsR2) test.skip(!existsSync(R2_ENV), 'R2 dev bucket not configured (G5: local only)')
  test.use({ actionTimeout: 45_000, launchOptions: { args: ['--disable-dev-shm-usage'] } })
  test.setTimeout(900_000)
}

/** A short per-run suffix so board names stay unique in the shared local database. */
export const runId = (): string => Date.now().toString(36).slice(-5) + Math.random().toString(36).slice(2, 4)

// ---- Locators (roles and names from the B4, B6 and B7 design specs)

export const sheet = (page: Page) => page.getByRole('dialog', { name: 'Post shots' })
export const inviteDialog = (page: Page) => page.getByRole('dialog', { name: 'Invite friends' })
/** The "Board shots" section: the wall's tabs and thumbnails. */
export const wall = (page: Page) => page.getByRole('region', { name: 'Board shots' })
export const wallTab = (page: Page, label: string | RegExp) => page.getByRole('navigation', { name: 'Shots' }).getByRole('link', { name: label })
/** A member's card in the Targets / Members section, by its name heading ("You", or a co-member's username). */
// Usernames are [a-z0-9_], so they are safe to put in a RegExp unescaped.
export const shotBy = (username: string) => new RegExp(`^Shot by ${username}, `)
export const memberCard = (page: Page, name: string) =>
  page.getByRole('listitem').filter({ has: page.getByRole('heading', { level: 3, name, exact: true }) })
const notFoundHeading = (page: Page) => page.getByRole('heading', { level: 1, name: 'Board not found' })
export const shotGone = (page: Page) => page.getByRole('heading', { level: 1, name: 'This shot is no longer shared' })

// ---- Users and contexts

/** Creates a user, retrying once: the first sign-up compiles its route on a loaded dev server and can outlast the helper's 20 s. */
export async function createUser(page: Page): Promise<TestUser> {
  try {
    return await signUp(page)
  } catch {
    return await signUp(page)
  }
}

/** n extra signed-in members, each in their own browser context (so their cookies never mix); `close` in a finally. */
export async function openMembers(browser: Browser, testInfo: TestInfo, n: number) {
  const contexts: BrowserContext[] = []
  const members: Member[] = []
  for (let i = 0; i < n; i++) {
    const ctx = await browser.newContext({ ...testInfo.project.use })
    contexts.push(ctx)
    const page = await ctx.newPage()
    const user = await createUser(page)
    await page.goto('about:blank') // an idle signed-in page holds a renderer; the session cookie is all the member needs until they act
    members.push({ page, user })
  }
  return { members, contexts, close: async () => void (await Promise.all(contexts.map((c) => c.close().catch(() => undefined)))) } // a crashed context is already gone
}

/** Signs in on /login (the page the proxy sent a signed-out visitor to); the caller asserts where it lands. */
export async function signIn(page: Page, user: TestUser) {
  await page.getByLabel('Username', { exact: true }).fill(user.username)
  await page.getByLabel('Password', { exact: true }).fill(user.password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
}

// ---- Hydration, keyboard and sheet plumbing (the same loaded-dev-server workarounds as community.spec.ts)

/** Waits until React has hydrated the element: a click before that is a plain navigation or form post on a loaded dev server. */
export async function hydrated(el: Locator) {
  await expect.poll(() => el.evaluate((n) => Object.keys(n).some((k) => k.startsWith('__reactProps'))), { timeout: 90_000 }).toBe(true)
}

/** Tabs from the current focus until `target` is focused (fails after `max` presses), then checks the focus ring is drawn. */
export async function tabTo(page: Page, target: Locator, max = 80) {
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

/** n distinct plain JPEGs drawn in the browser (no EXIF, so the app files them as phone shots), as in community.spec.ts. */
export async function jpegs(page: Page, n: number, seed = 0): Promise<Upload[]> {
  const encoded = await page.evaluate(
    async ({ count, offset }) => {
      const out: string[] = []
      for (let i = 0; i < count; i++) {
        const c = document.createElement('canvas')
        c.width = 320
        c.height = 240
        const g = c.getContext('2d')!
        g.fillStyle = `hsl(${((i + offset) * 67) % 360} 60% 50%)`
        g.fillRect(0, 0, 320, 240)
        g.fillStyle = '#fff'
        g.fillRect(20 + ((i + offset) % 6) * 40, 20, 60, 60)
        const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/jpeg', 0.8))
        if (!blob) throw new Error('canvas cannot encode JPEG')
        out.push(btoa(String.fromCharCode(...new Uint8Array(await blob.arrayBuffer()))))
      }
      return out
    },
    { count: n, offset: seed },
  )
  return encoded.map((b64, i) => ({ name: `e2e-${seed + i + 1}.jpg`, mimeType: 'image/jpeg', buffer: Buffer.from(b64, 'base64') }))
}

/** Clicks a link that opens the sheet; a click before hydration is lost on a loaded dev server, so retry until it opens. */
export async function openSheetVia(page: Page, link: Locator) {
  await expect(async () => {
    await link.click()
    await expect(sheet(page)).toBeVisible({ timeout: 10_000 })
  }).toPass({ timeout: 90_000 })
}

/** Leaves the sheet by loading the page without `?post`: closing it by button is the upload subtask's test. */
export async function closeSheet(page: Page) {
  await page.goto(new URL(page.url()).pathname)
  await expect(sheet(page)).toBeHidden({ timeout: 30_000 })
}

/** In the open sheet: choose the files, post them, wait until every row says Posted, then close the sheet and let the page settle. */
export async function postFromSheet(page: Page, files: Upload[]) {
  await page.getByLabel('Choose photos').setInputFiles(files)
  const label = `Post ${files.length} ${files.length === 1 ? 'shot' : 'shots'}`
  await expect(sheet(page).getByRole('button', { name: label })).toBeEnabled({ timeout: 60_000 })
  await sheet(page).getByRole('button', { name: label }).click()
  await expect(sheet(page).getByText('Posted', { exact: true })).toHaveCount(files.length, { timeout: 120_000 })
  await closeSheet(page)
  await page.waitForLoadState('networkidle')
}

// ---- Board actions as a user performs them

export type NewBoard = {
  name: string
  /** Weekly board is the form's default. */
  template?: 'Weekly board' | 'Plain board' | 'Photo Bingo' | 'Blind Swap'
  /** Prompt decks to keep chosen (the form starts with Subjects and Colours). */
  decks?: ('Subjects' | 'Colours' | 'Textures')[]
}

/** Opens New board and waits until the form is hydrated; the form remounts once when it learns the device time zone. */
export async function openNewBoardForm(page: Page) {
  await page.goto('/boards/new', { timeout: 90_000 })
  await expect(page.getByRole('heading', { level: 1, name: 'New board' })).toBeVisible({ timeout: 90_000 })
  await page.waitForLoadState('networkidle')
  await hydrated(page.getByRole('button', { name: 'Create and invite' }))
}

export async function fillBoardName(page: Page, name: string) {
  const field = page.getByLabel('Name', { exact: true })
  await expect(async () => {
    await field.fill(name)
    await expect(field).toHaveValue(name)
  }).toPass({ timeout: 30_000 })
}

/** Creates a board through the form and returns once the board page (with its Invite sheet) has opened. */
export async function createBoard(page: Page, board: NewBoard): Promise<{ id: string }> {
  await openNewBoardForm(page)
  if (board.template && board.template !== 'Weekly board') await page.getByRole('radio', { name: new RegExp(`^${board.template}`) }).check()
  await fillBoardName(page, board.name)
  if (board.decks) {
    await page.getByRole('button', { name: 'Change decks' }).click()
    const picker = page.getByRole('group', { name: 'Prompt decks' })
    const all = ['Subjects', 'Colours', 'Textures'] as const
    // Choose first, then drop, so the list is never empty (which would clear the target).
    for (const title of all.filter((t) => board.decks?.includes(t))) await picker.getByRole('checkbox', { name: new RegExp(`^${title}`) }).check()
    for (const title of all.filter((t) => !board.decks?.includes(t))) await picker.getByRole('checkbox', { name: new RegExp(`^${title}`) }).uncheck()
    await page.getByRole('button', { name: 'Done' }).click()
  }
  await page.getByRole('button', { name: 'Create and invite' }).click()
  await page.waitForURL(new RegExp(`/boards/${UUID}\\?invite`), { timeout: 90_000 })
  await expect(inviteDialog(page)).toBeVisible({ timeout: 30_000 })
  return { id: boardIdOf(page) }
}

/** The board id in the current /boards/<id> URL. */
export function boardIdOf(page: Page): string {
  const id = new RegExp(`/boards/(${UUID})(?:[/?#]|$)`).exec(page.url())?.[1]
  if (!id) throw new Error(`Not on a board page: ${new URL(page.url()).pathname}`)
  return id
}

/** The /boards/join/<code> path shown in the open Invite sheet (the invite link, as Anna would share it). */
export async function inviteLinkPath(page: Page): Promise<string> {
  const text = (await inviteDialog(page).locator('#invite-url').innerText()).trim()
  const path = /\/boards\/join\/\S+$/.exec(text)?.[0]
  if (!path) throw new Error('The Invite sheet shows no /boards/join/<code> link')
  return path
}

/** Closes the Invite sheet with its Close button, or with Escape (keyboard pass), and waits for `?invite` to leave the URL. */
export async function closeInvite(page: Page, how: 'button' | 'escape' = 'button') {
  if (how === 'escape') await page.keyboard.press('Escape')
  else await inviteDialog(page).getByRole('button', { name: 'Close', exact: true }).click()
  await expect(inviteDialog(page)).toBeHidden()
  await expect(page).not.toHaveURL(/invite/, { timeout: 30_000 })
}

/** Opens an invite link as a signed-in member and joins; returns the board id. */
export async function joinViaLink(page: Page, path: string, how: 'click' | 'keyboard' = 'click'): Promise<string> {
  await page.goto(path, { timeout: 90_000 })
  const join = page.getByRole('button', { name: 'Join board' })
  await expect(join).toBeVisible({ timeout: 90_000 })
  await page.waitForLoadState('networkidle')
  await hydrated(join)
  if (how === 'keyboard') {
    await tabTo(page, join)
    await page.keyboard.press('Enter')
  } else {
    await join.click()
  }
  await page.waitForURL(new RegExp(`/boards/${UUID}$`), { timeout: 90_000 })
  return boardIdOf(page)
}

/**
 * Posts from a board page through the camera button ("Post shots": tab bar on the phone, sidebar on the laptop), which pre-selects
 * this board from the path. The header's own Post shot link is laptop-only (hidden below the wide breakpoint).
 */
export async function postToBoard(page: Page, _boardName: string, files: Upload[]) {
  await page.waitForLoadState('networkidle')
  await openSheetVia(page, page.getByRole('link', { name: 'Post shots' }).first())
  await expect(sheet(page).getByLabel('Posting to')).toHaveValue(/^board:/, { timeout: 30_000 })
  await postFromSheet(page, files)
}

/** The /shots/<id> paths of every thumbnail on the board wall as this member sees it. */
export async function wallShotPaths(page: Page): Promise<string[]> {
  const hrefs = await wall(page).locator('a[href^="/shots/"]').evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).getAttribute('href') ?? ''))
  return hrefs.map((h) => h.split('?')[0] ?? '')
}

/** The shared target in the board header (screen-reader prefix removed); null on boards with no shared target. */
export async function sharedTarget(page: Page): Promise<string | null> {
  const prefix = page.getByText('Target:', { exact: true }).first()
  // The page may still be streaming in: wait for the target, and treat its absence after that as "no shared target".
  if (!(await prefix.waitFor({ state: 'attached', timeout: 20_000 }).then(() => true, () => false))) return null
  return ((await prefix.locator('xpath=..').textContent()) ?? '').replace(/^\s*Target:\s*/, '').trim()
}

/** Loads a board URL a member must not reach: the "Board not found" page, with the HTTP status noted for the report. */
export async function expectBoardNotFound(page: Page, path: string) {
  const res = await page.goto(path, { timeout: 90_000 })
  await expect(notFoundHeading(page)).toBeVisible({ timeout: 30_000 })
  // Streaming can send 200 before notFound() renders, so the status is evidence, not an assertion.
  test.info().annotations.push({ type: 'not-found-status', description: `${path.replace(new RegExp(UUID, 'g'), '<id>')} -> ${res?.status()}` })
}

/** Loads a shot URL the viewer cannot read: the same generic "no longer shared" page as for an unknown id, and nothing of any board. */
export async function expectShotGone(page: Page, path: string, mustNotShow: string[] = []) {
  await page.goto(path, { timeout: 90_000 })
  await expect(shotGone(page)).toBeVisible({ timeout: 30_000 })
  await expect(page.getByRole('img', { name: /^(Your shot|Shot by)/ })).toHaveCount(0)
  for (const text of mustNotShow) await expect(page.getByText(text)).toHaveCount(0)
}

/** The destination options the upload sheet offers on the current page (open and close it again). */
export async function destinationOptions(page: Page): Promise<string[]> {
  await openSheetVia(page, page.getByRole('link', { name: 'Post shots' }).first())
  const options = await sheet(page).getByLabel('Posting to').locator('option').allTextContents()
  await closeSheet(page)
  return options
}
