import { expect, type BrowserContext, type Page, type Response } from '@playwright/test'
import { hydrated } from '../boards/helpers'

// Shared pieces of the Friends E2E (F5). Users come from the boards helpers (sign-up form with the invite code); every
// assertion is made as a signed-in browser user, never with the service-role client. Copy is from F2 design spec §5.

export const status = (page: Page) => page.locator('#friends-status')
export const formAlert = (page: Page) => page.locator('#friends-form-alert')
export const usernameInput = (page: Page) => page.getByRole('textbox', { name: 'Username' })
export const sendButton = (page: Page) => page.getByRole('button', { name: 'Send request' })
/** A list section by its h2 ("Requests", "Declined", "Friends", "Requested"); absent from the page when it has no rows. */
export const section = (page: Page, name: 'Requests' | 'Declined' | 'Friends' | 'Requested') => page.getByRole('region', { name, exact: true })
export const row = (page: Page, name: Parameters<typeof section>[1], username: string) =>
  section(page, name).getByRole('listitem').filter({ hasText: username })
/** The Friends nav link (sidebar at 1440 px, top bar below 1024 px; the other is display:none) by its accessible name. */
// The badge is a sibling of the label, so the browser computes "Friends , 1 request" (space before the comma).
// Screen readers read both the same; match either spelling instead of pinning the whitespace.
export const navLink = (page: Page, name: string) =>
  page.getByRole('link', { name: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/, /g, '\\s*,\\s*')}$`) })

/** Opens /friends and waits until the page has hydrated (before that a click is a native form post, which also works but reloads). */
export async function openFriends(page: Page) {
  await page.goto('/friends', { timeout: 90_000 })
  await expect(page.getByRole('heading', { level: 1, name: 'Friends' })).toBeVisible({ timeout: 90_000 })
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => undefined)
  await hydrated(sendButton(page))
}

/** Types into the Username field exactly as given and presses Send request. */
export async function sendRequest(page: Page, typed: string) {
  await usernameInput(page).fill(typed)
  await sendButton(page).click()
}

/** Anna sends, Ben accepts, both by clicking; leaves both pages on /friends. */
export async function befriend(anna: Page, ben: Page, annaName: string, benName: string) {
  await openFriends(anna)
  await sendRequest(anna, benName)
  await expect(status(anna)).toHaveText(`Request sent to ${benName}.`, { timeout: 30_000 })
  await openFriends(ben)
  await ben.getByRole('button', { name: `Accept ${annaName}` }).click()
  await expect(status(ben)).toHaveText(`You and ${annaName} are friends.`, { timeout: 30_000 })
}

/** The auth user id in this context's own Supabase session cookie (the signed-in user's own session; no service role). */
export async function ownUserId(context: BrowserContext): Promise<string> {
  const parts = (await context.cookies())
    .filter((c) => /^sb-.+-auth-token(\.\d+)?$/.test(c.name))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
  if (parts.length === 0) throw new Error('No Supabase session cookie in this context')
  const raw = decodeURIComponent(parts.map((c) => c.value).join('')).replace(/^base64-/, '')
  const json = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64url').toString('utf8')
  const id = (JSON.parse(json) as { user?: { id?: string } }).user?.id
  if (!id) throw new Error('Session cookie holds no user id')
  return id
}

/** Collects the text of every text/JSON/RSC response this page receives, from now until `done()`. */
export function recordBodies(page: Page) {
  const pending: Promise<void>[] = []
  const bodies: string[] = []
  const onResponse = (r: Response) => {
    if (!/text|json|x-component/.test(r.headers()['content-type'] ?? '')) return
    pending.push(r.text().then((t) => void bodies.push(t), () => undefined)) // a redirect or aborted body has no text
  }
  page.on('response', onResponse)
  return {
    done: async () => {
      await Promise.all(pending)
      page.off('response', onResponse)
      return bodies
    },
  }
}

/** Fails when `text` holds any of the ids (the label says whose page, so the id itself is never printed). */
export function expectNoIds(text: string, ids: string[], label: string) {
  expect(ids.filter((id) => text.includes(id)).length, `${label} contains another member's user id`).toBe(0)
}
