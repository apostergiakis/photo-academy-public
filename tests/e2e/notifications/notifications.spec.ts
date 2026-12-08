import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect as baseExpect, test, type Page } from '@playwright/test'
import { expectAccessibleInBothSchemes, expectNoAxeViolations, expectNoHorizontalScroll } from '../helpers/axe'
import {
  boardIdOf, closeInvite, createBoard, createUser, hydrated, inviteDialog, inviteLinkPath, joinViaLink, jpegs, openMembers, postToBoard, runId, tabTo,
} from '../boards/helpers'
import { befriend, expectNoIds, ownUserId, recordBodies } from '../friends/helpers'
import { bell, emptyLine, list, markAllRead, openNotifications, pageStatus, path, pretendPermission, requestFriend, row, rowId, sentence } from './helpers'

// Notifications E2E (PRD 9, N5; Blueprint 261019b section 4.6; journey steps 3-8). Real users through sign-up with the invite code;
// every assertion is made as a signed-in browser user. The `phone` and `laptop` projects run each test at 390 and 1440 px, with axe
// (WCAG 2.2 AA, light and dark) on every screen the flow visits. Copy is from the N3 and N4 design specs.
//
// NOT OBSERVABLE HERE: whether a push was SENT. E2E has no push service, and no VAPID key is stored or created for it, so the tests
// assert the in-app rows (and that a mute does not stop them), never delivery. Dispatch is unit-tested (tests/unit/identity/dispatch.test.ts).
// The "On" state and the kind switches need a VAPID public key in the app AND in this process (NEXT_PUBLIC_VAPID_PUBLIC_KEY); without it
// those tests skip, and the real-device check is the owner's iPhone test (Blueprint N5, gate G1).
// Unit-covered, not repeated here: the unread-dot read failing (app-layout-notifications.test.ts: the layout is fail-soft, null hides the dot).
const expect = baseExpect.configure({ timeout: 30_000 })
test.use({ actionTimeout: 45_000, launchOptions: { args: ['--disable-dev-shm-usage'] } })
test.setTimeout(900_000)

const R2_ENV = fileURLToPath(new URL('../../../.env.r2.local', import.meta.url))
const HAS_VAPID = Boolean(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY)
const IPHONE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1'

async function openMe(page: Page) {
  await page.goto('/me', { timeout: 90_000 })
  await expect(page.getByRole('region', { name: 'Notifications', exact: true })).toBeVisible({ timeout: 90_000 })
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => undefined)
}
const notificationsBox = (page: Page) => page.getByRole('region', { name: 'Notifications', exact: true })

// ---------------------------------------------------------------------------------------------------------------------------------
// 1. Friend requests (journey 3, 4, 8)

test('Friend request: the dot, the row, the open route, Mark all read, and accepted rows (journey 3, 4, 8)', async ({ page: a, browser }, testInfo) => {
  const { members, close } = await openMembers(browser, testInfo, 1)
  const b = members[0]!.page
  try {
    const aName = (await createUser(a)).username
    const bName = members[0]!.user.username

    // A has nothing yet: empty state, no dot
    await openNotifications(a)
    await expect(emptyLine(a)).toBeVisible()
    await expect(a.getByRole('link', { name: 'Add a friend' })).toHaveAttribute('href', '/friends')
    await expect(a.getByRole('link', { name: 'Notification settings' })).toHaveAttribute('href', '/me#notifications')
    await expect(markAllRead(a)).toHaveCount(0)
    await expect(bell(a, false)).toBeVisible()
    await expectAccessibleInBothSchemes(a, 'Notifications, empty')

    // B sends a request
    await requestFriend(b, aName)

    // A: the dot, then the row, then no other member's id anywhere in the responses
    await a.goto('/learn', { timeout: 90_000 })
    await expect(bell(a, true)).toBeVisible({ timeout: 60_000 })
    const bodies = recordBodies(a)
    await openNotifications(a)
    await expect(row(a, sentence.friendRequest(bName), true)).toBeVisible()
    await expect(row(a, sentence.friendRequest(bName), true)).toHaveAttribute('href', /^\/notifications\/open\/[0-9a-f-]{36}$/)
    await expect(markAllRead(a)).toBeVisible()
    expectNoIds(((await bodies.done()).join('\n') + (await a.content())), [await ownUserId(members[0]!.page.context())], "A's notifications page")
    await expectAccessibleInBothSchemes(a, 'Notifications, one unread row')

    // Open: lands on /friends, the row is read, the dot is gone (it was the only unread row)
    await row(a, sentence.friendRequest(bName), true).click()
    await expect(a).toHaveURL(/\/friends$/, { timeout: 60_000 })
    await expect(a.getByRole('heading', { level: 1, name: 'Friends' })).toBeVisible()
    await expect(bell(a, false)).toBeVisible({ timeout: 30_000 })
    await openNotifications(a)
    await expect(row(a, sentence.friendRequest(bName), false)).toBeVisible()
    await expect(markAllRead(a)).toHaveCount(0)

    // A accepts: B gets a "friend_accepted" row and the dot; Mark all read clears both
    await a.goto('/friends', { timeout: 90_000 })
    await a.getByRole('button', { name: `Accept ${bName}` }).click()
    await expect(a.locator('#friends-status')).toHaveText(`You and ${bName} are friends.`, { timeout: 30_000 })
    await b.goto('/learn', { timeout: 90_000 })
    await expect(bell(b, true)).toBeVisible({ timeout: 60_000 })
    await openNotifications(b)
    await expect(row(b, sentence.friendAccepted(aName), true)).toBeVisible()
    await hydrated(markAllRead(b))
    await markAllRead(b).click()
    await expect(pageStatus(b)).toHaveText('All notifications marked read.', { timeout: 30_000 })
    await expect(markAllRead(b)).toHaveCount(0)
    await expect(b.getByRole('link', { name: /^Unread:/ })).toHaveCount(0)
    await expect(bell(b, false)).toBeVisible({ timeout: 30_000 })
    await expectAccessibleInBothSchemes(b, 'Notifications, all read')
  } finally {
    await close()
  }
})

test('A declined request raises nothing for the requester (silent decline, DL-0052)', async ({ page: a, browser }, testInfo) => {
  const { members, close } = await openMembers(browser, testInfo, 1)
  const b = members[0]!.page // the requester
  try {
    const aName = (await createUser(a)).username
    const bName = members[0]!.user.username
    await requestFriend(b, aName)
    await a.goto('/friends', { timeout: 90_000 })
    await a.getByRole('button', { name: `Decline ${bName}` }).click()
    await expect(a.getByRole('button', { name: `Decline ${bName}` })).toHaveCount(0, { timeout: 30_000 })

    await b.goto('/learn', { timeout: 90_000 })
    await expect(bell(b, false)).toBeVisible({ timeout: 60_000 })
    await openNotifications(b)
    await expect(emptyLine(b)).toBeVisible()
    await expect(list(b)).toHaveCount(0)
  } finally {
    await close()
  }
})

// ---------------------------------------------------------------------------------------------------------------------------------
// 2. Board invite (journey 5)

test('Board invite: the row names the Board, and opening it lands on /boards', async ({ page: a, browser }, testInfo) => {
  const { members, close } = await openMembers(browser, testInfo, 1)
  const b = members[0]!.page
  try {
    const aName = (await createUser(a)).username
    const bName = members[0]!.user.username
    const boardName = `Weekend Bingo ${runId()}`
    await befriend(a, b, aName, bName)
    await createBoard(a, { name: boardName })
    const dialog = inviteDialog(a)
    const invite = dialog.getByRole('button', { name: `Invite ${bName}`, exact: true })
    await hydrated(invite)
    await invite.click()
    await expect(dialog.getByRole('button', { name: `Invited ${bName}`, exact: true })).toBeDisabled({ timeout: 30_000 })

    await b.goto('/learn', { timeout: 90_000 })
    await expect(bell(b, true)).toBeVisible({ timeout: 60_000 })
    await openNotifications(b)
    await expect(row(b, sentence.boardInvite(aName, boardName), true)).toBeVisible()
    await expectAccessibleInBothSchemes(b, 'Notifications, board invite')
    await row(b, sentence.boardInvite(aName, boardName), true).click()
    await expect(b).toHaveURL(/\/boards$/, { timeout: 60_000 })
    await expect(b.getByRole('heading', { level: 1, name: 'Boards' })).toBeVisible()
    await expect(b.getByRole('region', { name: 'Invites', exact: true }).getByRole('listitem').filter({ hasText: boardName })).toHaveCount(1)
  } finally {
    await close()
  }
})

// ---------------------------------------------------------------------------------------------------------------------------------
// 2 and 3. Board Shots: co-members only, not the poster, not a non-member; two Shots inside 30 minutes give two rows; a mute keeps rows

test('Board Shots: rows for co-members only, one per Shot even inside 30 minutes, and a mute still lists them (journey 6, 7)', async ({ page: a, browser }, testInfo) => {
  test.skip(!existsSync(R2_ENV), 'Posting Shots needs the R2 dev bucket (.env.r2.local); local only (G5)')
  const { members, close } = await openMembers(browser, testInfo, 2)
  const b = members[0]!.page // joins and posts
  const c = members[1]!.page // never joins: a signed-in non-member
  try {
    await createUser(a)
    const bName = members[0]!.user.username
    const boardName = `Sunday walk ${runId()}`
    const { id } = await createBoard(a, { name: boardName })
    const link = await inviteLinkPath(a)
    await closeInvite(a)
    expect(boardIdOf(a)).toBe(id)
    await joinViaLink(b, link)

    // B posts two Shots in a row (well inside 30 minutes)
    await postToBoard(b, boardName, await jpegs(b, 1, 1))
    await postToBoard(b, boardName, await jpegs(b, 1, 2))

    // A (creator and member) has one row per Shot: the second is not pushed (batching) but is listed
    await a.goto('/learn', { timeout: 90_000 })
    await expect(bell(a, true)).toBeVisible({ timeout: 60_000 })
    await openNotifications(a)
    await expect(row(a, sentence.boardShot(bName, boardName), true)).toHaveCount(2, { timeout: 60_000 })
    await expectAccessibleInBothSchemes(a, 'Notifications, two Board shot rows')

    // The poster gets nothing about their own Shots; a non-member sees no Board rows at all
    await openNotifications(b)
    await expect(emptyLine(b)).toBeVisible() // joined by link, so no friend or invite rows either
    // scoped to main: a member's upload sheet lists their Boards in a hidden select
    await expect(b.getByRole('main').getByText(boardName)).toHaveCount(0)
    await openNotifications(c)
    await expect(emptyLine(c)).toBeVisible()
    await expect(c.getByRole('main').getByText(boardName)).toHaveCount(0)

    // A mutes the Board from its Options (journey 7), then B posts a third Shot: the row still arrives.
    // (Whether a push was suppressed is not observable without a push service; the mute is read by the dispatcher, unit-tested.)
    await a.goto(`/boards/${id}`, { timeout: 90_000 })
    await a.waitForLoadState('networkidle')
    const options = a.getByRole('button', { name: 'Options' })
    await hydrated(options)
    await options.click()
    const mute = a.getByRole('group', { name: 'Board options' }).getByRole('switch', { name: 'Mute notifications' })
    await expect(mute).toHaveAttribute('aria-checked', 'false')
    await hydrated(mute)
    await mute.click()
    await expect(mute).toHaveAttribute('aria-checked', 'true', { timeout: 30_000 })
    await expect(a.getByRole('group', { name: 'Board options' }).getByRole('status')).toHaveText('Saved. This Board is muted.', { timeout: 30_000 })
    await expectAccessibleInBothSchemes(a, 'Board page, muted')

    await b.goto(`/boards/${id}`, { timeout: 90_000 })
    await postToBoard(b, boardName, await jpegs(b, 1, 3))
    await openNotifications(a)
    await expect(row(a, sentence.boardShot(bName, boardName))).toHaveCount(3, { timeout: 60_000 })

    // Reload the Board page: the switch is still on (the mute is stored, not just shown)
    await a.goto(`/boards/${id}`, { timeout: 90_000 })
    await a.getByRole('button', { name: 'Options' }).click()
    await expect(a.getByRole('group', { name: 'Board options' }).getByRole('switch', { name: 'Mute notifications' })).toHaveAttribute('aria-checked', 'true')
  } finally {
    await close()
  }
})

// ---------------------------------------------------------------------------------------------------------------------------------
// 4. Me > Notifications (journey 1, 2)

test('Me: with permission granted the box is Off, never prompts on load, and Turn on says so without a key (journey 1)', async ({ page, context }) => {
  test.skip(HAS_VAPID, 'A VAPID key is set: Turn on would really subscribe; covered by the owner\'s iPhone test')
  // A headless Chromium context reports permission "denied" (the Blocked state, tested below) even after grantPermissions, so the
  // permission is stubbed as granted: permission `granted` with no subscription is the Off state of the spec.
  await pretendPermission(context, 'granted')
  await createUser(page)
  await openMe(page)
  const box = notificationsBox(page)
  await expect(box.getByText('Off for this device.')).toBeVisible({ timeout: 60_000 })
  await expect(box.getByRole('button', { name: 'Turn on notifications' })).toBeVisible()
  await expect(box.getByRole('group', { name: 'Send notifications for' })).toHaveCount(0)
  await expectAccessibleInBothSchemes(page, 'Me, Notifications off')

  // No VAPID key in this app: the click answers without subscribing, and the permission is unchanged
  await box.getByRole('button', { name: 'Turn on notifications' }).click()
  await expect(box.getByRole('alert').filter({ hasText: /\S/ })).toHaveText("Notifications aren't available yet. Try again later.", { timeout: 30_000 })
  expect(await page.evaluate(() => Notification.permission)).toBe('granted')
  await expect(box.getByText('Off for this device.')).toBeVisible()
})

test('Me: a browser that has denied notifications shows Blocked with how to allow them, and no button', async ({ page }) => {
  await createUser(page)
  // Headless Chromium denies by default; if a runner starts at "default" the Off state shows instead and this check does not apply.
  test.skip((await page.evaluate(() => Notification.permission)) !== 'denied', 'This browser context does not start with notifications denied')
  await openMe(page)
  const box = notificationsBox(page)
  await expect(box.getByText('Blocked on this device.')).toBeVisible({ timeout: 60_000 })
  await expect(box.getByText(/set Notifications to Allow, then come back here\./)).toBeVisible()
  await expect(box.getByRole('button')).toHaveCount(0)
  await expectAccessibleInBothSchemes(page, 'Me, Notifications blocked')
})

test('Me: an iPhone browser tab gets the Home Screen guide, not a Turn on button, and Hide steps is remembered (journey 1)', async ({ browser }, testInfo) => {
  const ctx = await browser.newContext({ ...testInfo.project.use, userAgent: IPHONE_UA, hasTouch: true })
  const page = await ctx.newPage()
  try {
    await createUser(page)
    await openMe(page)
    const box = notificationsBox(page)
    await expect(box.getByText('Add Photo Academy to your Home Screen to get notifications')).toBeVisible({ timeout: 60_000 })
    await expect(box.getByRole('list').getByRole('listitem')).toHaveCount(2)
    await expect(box.getByRole('button', { name: 'Turn on notifications' })).toHaveCount(0)
    await expect(box.getByRole('group', { name: 'Send notifications for' })).toHaveCount(0)
    await expectAccessibleInBothSchemes(page, 'Me, iOS Home Screen guide')

    await box.getByRole('button', { name: 'Hide steps' }).click()
    await expect(box.getByText('Notifications on iPhone and iPad need the Home Screen app.')).toBeVisible()
    await expect(box.getByRole('list')).toHaveCount(0)
    await expect(box.getByRole('button', { name: 'Show steps' })).toBeFocused() // focus moves to the button that replaced it

    await page.reload()
    await expect(notificationsBox(page).getByRole('button', { name: 'Show steps' })).toBeVisible({ timeout: 60_000 })
    await notificationsBox(page).getByRole('button', { name: 'Show steps' }).click()
    await expect(notificationsBox(page).getByRole('list').getByRole('listitem')).toHaveCount(2)
  } finally {
    await ctx.close()
  }
})

test('Me: install help appears when the browser offers an install prompt, calls prompt() once, and Not now is remembered', async ({ page, context }) => {
  await pretendPermission(context, 'granted') // so the device block is Off, not Blocked (the install help shows in both)
  await createUser(page)
  await openMe(page)
  const box = notificationsBox(page)
  await expect(box.getByText('Off for this device.')).toBeVisible({ timeout: 60_000 })
  await expect(box.getByRole('button', { name: 'Install app' })).toHaveCount(0) // no event yet: Firefox, Safari on a Mac, an installed app

  // A real beforeinstallprompt cannot be forced in a headless run; a synthetic event with the same shape is what the section listens for.
  const fire = () =>
    page.evaluate(() => {
      const w = window as unknown as { __prompts?: number }
      w.__prompts = 0
      const event = Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
        prompt: async () => void (w.__prompts = (w.__prompts ?? 0) + 1),
        userChoice: Promise.resolve({ outcome: 'dismissed' as const }),
      })
      window.dispatchEvent(event)
      return event.defaultPrevented
    })
  expect(await fire(), 'the mini-infobar is suppressed (preventDefault)').toBe(true)
  await expect(box.getByText('Install Photo Academy to open it from your home screen like an app.')).toBeVisible()
  await expectAccessibleInBothSchemes(page, 'Me, install help')
  await box.getByRole('button', { name: 'Install app' }).click()
  await expect(box.getByRole('status').filter({ hasText: /\S/ })).toHaveText("Not installed. You can install it later from your browser's menu.", { timeout: 30_000 })
  expect(await page.evaluate(() => (window as unknown as { __prompts?: number }).__prompts)).toBe(1)
  await expect(box.getByRole('button', { name: 'Install app' })).toHaveCount(0) // one use per event

  // Not now writes the key, and the help stays away on the next visit even with a new event
  await fire()
  await box.getByRole('button', { name: 'Not now' }).click()
  await expect(box.getByRole('button', { name: 'Install app' })).toHaveCount(0)
  expect(await page.evaluate(() => localStorage.getItem('pa-install-help-dismissed'))).toBe('1')
  await page.reload()
  await expect(notificationsBox(page).getByText('Off for this device.')).toBeVisible({ timeout: 60_000 })
  await fire()
  await expect(notificationsBox(page).getByRole('button', { name: 'Install app' })).toHaveCount(0)
})

test('Me: On state and the three kind switches persist (needs a VAPID key)', async ({ page, context }) => {
  test.skip(!HAS_VAPID, 'No NEXT_PUBLIC_VAPID_PUBLIC_KEY in this environment (none is created or stored for E2E): the owner\'s iPhone test covers the On state')
  await pretendPermission(context, 'granted')
  await createUser(page)
  await openMe(page)
  const box = notificationsBox(page)
  await box.getByRole('button', { name: 'Turn on notifications' }).click()
  await expect(box.getByText('On for this device.')).toBeVisible({ timeout: 60_000 })
  const group = box.getByRole('group', { name: 'Send notifications for' })
  for (const name of ['Friends', 'Board invites', 'Board shots']) await expect(group.getByRole('switch', { name })).toHaveAttribute('aria-checked', 'true')
  await group.getByRole('switch', { name: 'Board shots' }).click()
  await expect(group.getByRole('switch', { name: 'Board shots' })).toHaveAttribute('aria-checked', 'false')
  await expect(group.getByRole('status')).toHaveText('Saved. Board shots notifications are off.', { timeout: 30_000 })
  await page.reload()
  await expect(notificationsBox(page).getByRole('group', { name: 'Send notifications for' }).getByRole('switch', { name: 'Board shots' })).toHaveAttribute('aria-checked', 'false', { timeout: 60_000 })
  await expectAccessibleInBothSchemes(page, 'Me, Notifications on')

  // With JavaScript off the section stays the Checking skeleton (N3 spec section 4: the switch form shape is kept for parity, its
  // no-script path is not reachable), so there is nothing to post; not tested.
})

// ---------------------------------------------------------------------------------------------------------------------------------
// 6. The open route refuses everything but the caller's own row

test('Open route: another member\'s id, a non-uuid, a signed-out visitor and a ?next= are all handled without marking or leaking', async ({ page: a, browser }, testInfo) => {
  const { members, close } = await openMembers(browser, testInfo, 2)
  const b = members[0]!.page // sends the request, so A has one unread row
  const c = members[1]!.page // an unrelated signed-in member
  const anon = await browser.newContext({ ...testInfo.project.use })
  try {
    const aName = (await createUser(a)).username
    const bName = members[0]!.user.username
    await requestFriend(b, aName)
    await openNotifications(a)
    const unreadRow = row(a, sentence.friendRequest(bName), true)
    await expect(unreadRow).toBeVisible()
    const id = await rowId(a, sentence.friendRequest(bName))

    // another member's id: /notifications, and A's row is untouched
    await c.goto(`/notifications/open/${id}`, { timeout: 90_000 })
    expect(path(c)).toBe('/notifications')
    await expect(c.getByRole('heading', { level: 1, name: 'Notifications' })).toBeVisible()
    await expect(emptyLine(c)).toBeVisible()
    await openNotifications(a)
    await expect(unreadRow).toBeVisible() // still unread

    // not a uuid, and an open-redirect attempt on both a bad and a good id: never leaves the app, never uses the query
    await a.goto('/notifications/open/not-a-uuid', { timeout: 90_000 })
    expect(path(a)).toBe('/notifications')
    await a.goto('/notifications/open/not-a-uuid?next=https://evil.example', { timeout: 90_000 })
    expect(path(a)).toBe('/notifications')
    expect(new URL(a.url()).hostname).not.toContain('evil')
    await openNotifications(a)
    await expect(unreadRow).toBeVisible() // nothing above marked it

    // a signed-out visitor goes to /login (the proxy), and nothing is marked
    const anonPage = await anon.newPage()
    await anonPage.goto(`/notifications/open/${id}`, { timeout: 90_000 })
    expect(path(anonPage)).toBe('/login')
    await openNotifications(a)
    await expect(unreadRow).toBeVisible()

    // the owner's own id with a ?next= is ignored: it lands on the database's target, /friends, on this origin, and the row is read
    const origin = new URL(a.url()).origin
    await a.goto(`/notifications/open/${id}?next=https://evil.example`, { timeout: 90_000 })
    expect(path(a)).toBe('/friends')
    expect(new URL(a.url()).origin).toBe(origin)
    await openNotifications(a)
    await expect(row(a, sentence.friendRequest(bName), false)).toBeVisible()
  } finally {
    await anon.close()
    await close()
  }
})

// ---------------------------------------------------------------------------------------------------------------------------------
// Keyboard path (journey 3, no pointer)

test('Keyboard: Tab reaches a row on /notifications and Enter opens it, with a visible focus ring', async ({ page: a, browser }, testInfo) => {
  const { members, close } = await openMembers(browser, testInfo, 1)
  try {
    const aName = (await createUser(a)).username
    const bName = members[0]!.user.username
    await requestFriend(members[0]!.page, aName)
    await openNotifications(a)
    const link = row(a, sentence.friendRequest(bName), true)
    await expect(link).toBeVisible()
    await a.locator('h1').focus() // the page start: the h1 is the programmatic focus target
    await tabTo(a, markAllRead(a))
    await tabTo(a, link)
    await a.keyboard.press('Enter')
    await expect(a).toHaveURL(/\/friends$/, { timeout: 60_000 })
    await expectNoAxeViolations(a, 'Friends after opening a notification')
    await expectNoHorizontalScroll(a, 'Friends after opening a notification')
  } finally {
    await close()
  }
})
