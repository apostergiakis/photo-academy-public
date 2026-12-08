import { expect, type BrowserContext, type Page } from '@playwright/test'
import { hydrated } from '../boards/helpers'
import { navLink, openFriends, sendRequest, status as friendsStatus } from '../friends/helpers'

// Shared pieces of the Notifications E2E (PRD 9, N5). Users come from the boards helpers (sign-up form with the invite code); every
// assertion is made as a signed-in browser user, never with the service-role client. Copy is from the N3 and N4 design specs
// (section 5 and 9 of each).

const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The Notifications nav link (sidebar at 1440 px, top bar below 1024 px; the other is display:none): "Notifications" or "Notifications, unread". */
export const bell = (page: Page, unread: boolean) => navLink(page, unread ? 'Notifications, unread' : 'Notifications')

/** Opens /notifications and waits for the heading (the dev server compiles the route on first use). */
export async function openNotifications(page: Page) {
  await page.goto('/notifications', { timeout: 90_000 })
  await expect(page.getByRole('heading', { level: 1, name: 'Notifications' })).toBeVisible({ timeout: 90_000 })
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => undefined)
}

export const list = (page: Page) => page.getByRole('list', { name: 'Notifications' })
/** A row's link by its sentence; `unread` says whether its name starts "Unread:" (undefined: either). */
export const row = (page: Page, sentence: string, unread?: boolean) => {
  const prefix = unread === undefined ? '(?:Unread:\\s*)?' : unread ? 'Unread:\\s*' : ''
  return list(page).getByRole('link', { name: new RegExp(`^${prefix}${escape(sentence)}$`) })
}
export const markAllRead = (page: Page) => page.getByRole('button', { name: 'Mark all read' })
export const pageStatus = (page: Page) => page.getByRole('main').getByRole('status').first()
export const emptyLine = (page: Page) => page.getByText('Nothing here yet.', { exact: true })

/** The row id in a row link's href (/notifications/open/<uuid>), read from the link the user sees. */
export async function rowId(page: Page, sentence: string): Promise<string> {
  const href = (await row(page, sentence).first().getAttribute('href')) ?? ''
  const id = new RegExp(`^/notifications/open/(${UUID})$`).exec(href)?.[1]
  if (!id) throw new Error(`Row link has an unexpected href: ${href.replace(new RegExp(UUID, 'g'), '<id>')}`)
  return id
}

export const sentence = {
  friendRequest: (actor: string) => `${actor} sent you a friend request`,
  friendAccepted: (actor: string) => `${actor} accepted your friend request`,
  boardInvite: (actor: string, board: string) => `${actor} invited you to ${board}`,
  boardShot: (actor: string, board: string) => `${actor} posted a shot to ${board}`,
}

/** `from` sends a Friend request to `to` through the Add a friend form and waits for the confirmation. */
export async function requestFriend(from: Page, toName: string) {
  await openFriends(from)
  await sendRequest(from, toName)
  await expect(friendsStatus(from)).toHaveText(`Request sent to ${toName}.`, { timeout: 30_000 })
}

/** The pathname of the current URL (no query, so a leaked ?next= cannot hide in an assertion). */
export const path = (page: Page) => new URL(page.url()).pathname

/**
 * Makes Notification.permission read "granted" in every page of this context. Headless Chromium keeps reporting "denied" for
 * Notification.permission even after context.grantPermissions (permissions.query says "granted" but the Notification API does not),
 * so the Off state (permission granted, no subscription) cannot be reached by granting alone. This stubs the browser API the page
 * reads; no app code is touched. Call it before the first navigation.
 */
export async function pretendPermission(context: BrowserContext, value: 'granted' | 'default' | 'denied') {
  await context.addInitScript((v) => {
    Object.defineProperty(Notification, 'permission', { configurable: true, get: () => v })
  }, value)
}

export { hydrated }
