import { expect as baseExpect, test, type Page } from '@playwright/test'
import { expectNoAxeViolations, expectNoHorizontalScroll } from '../helpers/axe'
import { configureBoardsSpec, createUser, openMembers, tabTo } from '../boards/helpers'
import {
  befriend, expectNoIds, formAlert, navLink, openFriends, ownUserId, recordBodies, row, section, sendButton, sendRequest, status,
  usernameInput,
} from './helpers'

// Row moves land after a server refresh; the dev server is slow when other sessions share the machine.
const expect = baseExpect.configure({ timeout: 30_000 })

// Friends E2E, friend-request flows (PRD 5, F5; journey A2-A3, B2-B3, E2-E4). Real users through sign-up with the invite
// code, every assertion as a signed-in browser user. The `phone` and `laptop` projects run each test at 390 and 1440 px;
// the keyboard path runs at 1440 px only. No R2 needed. Board-invite flows (journey C and D) belong to a separate
// friends/board-invites.spec.ts once F4 lands.
configureBoardsSpec({ needsR2: false })

/** axe (WCAG 2.2 AA, light mode) and no sideways scroll on the Friends page in its current state. */
async function accessible(page: Page, label: string) {
  await expect(page).toHaveTitle('Friends · Photo Academy', { timeout: 30_000 })
  await expectNoAxeViolations(page, label)
  await expectNoHorizontalScroll(page, label)
}

test('Friends: send, accept, decline and undo, remove', async ({ page: anna, browser }, testInfo) => {
  const keyboard = testInfo.project.name === 'laptop'
  const { members, close } = await openMembers(browser, testInfo, 2)
  const [ben, cleo] = members.map((m) => m.page) as [typeof anna, typeof anna]
  try {
    const annaName = (await createUser(anna)).username
    const benName = members[0]!.user.username
    const cleoName = members[1]!.user.username

    // ---- A2: the empty state, then A3: " Ben "-style input is normalised
    await openFriends(anna)
    await expect(anna.getByText('No friends yet. Add a friend by their username. They need a Photo Academy account first; ask the owner for the invite code.')).toBeVisible()
    await expect(anna.getByText('Friends see your username and name on boards, nothing else. You can remove a friend at any time.')).toBeVisible()
    for (const name of ['Requests', 'Declined', 'Friends', 'Requested'] as const) await expect(section(anna, name)).toHaveCount(0)
    await accessible(anna, 'Friends, empty')

    const typed = ` ${benName.toUpperCase()} `
    if (keyboard) {
      await tabTo(anna, usernameInput(anna))
      await anna.keyboard.type(typed)
      await anna.keyboard.press('Tab')
      await expect(sendButton(anna)).toBeFocused()
      await anna.keyboard.press('Enter')
    } else {
      await sendRequest(anna, typed)
    }
    await expect(status(anna)).toHaveText(`Request sent to ${benName}.`, { timeout: 30_000 })
    await expect(usernameInput(anna)).toHaveValue('')
    await expect(row(anna, 'Requested', benName)).toHaveCount(1)
    await expect(section(anna, 'Friends')).toHaveCount(0)

    // An unknown username is refused and the typed text is kept.
    const missing = `e2e_none${Date.now().toString(36).slice(-6)}`
    await sendRequest(anna, missing)
    await expect(formAlert(anna)).toHaveText('No member with that username. Check the spelling.', { timeout: 30_000 })
    await expect(usernameInput(anna)).toHaveAttribute('aria-invalid', 'true')
    await expect(usernameInput(anna)).toHaveValue(missing)

    // ---- B2: Ben sees the badge, then the request
    await ben.goto('/learn')
    await expect(navLink(ben, 'Friends, 1 request')).toBeVisible({ timeout: 60_000 })
    await openFriends(ben)
    await expect(row(ben, 'Requests', annaName)).toHaveCount(1)

    // Cleo asks Ben too (for the decline path below): two requests, "Friends, 2 requests".
    await openFriends(cleo)
    await sendRequest(cleo, benName)
    await expect(status(cleo)).toHaveText(`Request sent to ${benName}.`, { timeout: 30_000 })
    await openFriends(ben)
    await expect(navLink(ben, 'Friends, 2 requests')).toBeVisible({ timeout: 60_000 })
    await expect(row(ben, 'Requests', cleoName)).toHaveCount(1)
    await accessible(ben, 'Friends, with requests')

    // ---- B3: Accept moves Anna to Friends and the badge drops to Cleo's request
    if (keyboard) {
      await tabTo(ben, ben.getByRole('button', { name: `Accept ${annaName}` }))
      await ben.keyboard.press('Enter')
    } else {
      await ben.getByRole('button', { name: `Accept ${annaName}` }).click()
    }
    await expect(status(ben)).toHaveText(`You and ${annaName} are friends.`, { timeout: 30_000 })
    await expect(row(ben, 'Friends', annaName)).toHaveCount(1)
    await expect(row(ben, 'Requests', annaName)).toHaveCount(0)
    await expect(navLink(ben, 'Friends, 1 request')).toBeVisible({ timeout: 30_000 })

    // Anna, on her next navigation: Ben under Friends, "Requested" gone.
    await openFriends(anna)
    await expect(row(anna, 'Friends', benName)).toHaveCount(1)
    await expect(section(anna, 'Requested')).toHaveCount(0)

    // ---- E2 (G4): Ben declines Cleo; Cleo is not told
    await ben.getByRole('button', { name: `Decline ${cleoName}` }).click()
    await expect(status(ben)).toHaveText(`You declined ${cleoName}'s request. Undo it under Declined.`, { timeout: 30_000 })
    await expect(row(ben, 'Declined', cleoName)).toHaveCount(1)
    await expect(section(ben, 'Requests')).toHaveCount(0)
    await expect(navLink(ben, 'Friends')).toBeVisible({ timeout: 30_000 }) // badge cleared
    await accessible(ben, 'Friends, with friends and declined')

    await openFriends(cleo)
    await expect(row(cleo, 'Requested', benName)).toHaveCount(1)
    await expect(section(cleo, 'Declined')).toHaveCount(0)
    await accessible(cleo, 'Friends, requested')
    await sendRequest(cleo, benName) // sending again changes nothing, and says so without hinting at the decline
    await expect(status(cleo)).toHaveText(`You already sent ${benName} a request.`, { timeout: 30_000 })
    await expect(row(cleo, 'Requested', benName)).toHaveCount(1)
    await openFriends(ben)
    await expect(section(ben, 'Requests')).toHaveCount(0)
    await expect(row(ben, 'Declined', cleoName)).toHaveCount(1)

    // Undo puts it back under Requests; Accept makes them friends.
    await ben.getByRole('button', { name: `Undo decline for ${cleoName}` }).click()
    await expect(status(ben)).toHaveText(`${cleoName}'s request is back under Requests.`, { timeout: 30_000 })
    await expect(row(ben, 'Requests', cleoName)).toHaveCount(1)
    await expect(section(ben, 'Declined')).toHaveCount(0)
    await expect(navLink(ben, 'Friends, 1 request')).toBeVisible({ timeout: 30_000 })
    await ben.getByRole('button', { name: `Accept ${cleoName}` }).click()
    await expect(status(ben)).toHaveText(`You and ${cleoName} are friends.`, { timeout: 30_000 })
    await expect(row(ben, 'Friends', cleoName)).toHaveCount(1)
    await openFriends(cleo)
    await expect(row(cleo, 'Friends', benName)).toHaveCount(1)
    await expect(section(cleo, 'Requested')).toHaveCount(0)

    // ---- E3: Anna removes Ben (confirm); he leaves both lists, Cleo stays
    await openFriends(anna)
    await anna.getByRole('button', { name: `Remove ${benName}`, exact: true }).click()
    await expect(anna.getByText(`Remove ${benName} as a friend? You can send a new request later. Boards you share don't change.`)).toBeVisible()
    await expect(anna.getByRole('button', { name: 'Cancel' })).toBeFocused()
    await anna.getByRole('button', { name: `Remove friend ${benName}` }).click()
    await expect(status(anna)).toHaveText(`You and ${benName} are no longer friends.`, { timeout: 30_000 })
    await expect(section(anna, 'Friends')).toHaveCount(0)
    await openFriends(ben)
    await expect(row(ben, 'Friends', annaName)).toHaveCount(0)
    await expect(row(ben, 'Friends', cleoName)).toHaveCount(1)
  } finally {
    await close()
  }
})

test('Friends: a stranger sees nothing, and no user id reaches any client', async ({ page: anna, browser }, testInfo) => {
  const { members, close } = await openMembers(browser, testInfo, 2)
  const [ben, dan] = members.map((m) => m.page) as [typeof anna, typeof anna]
  try {
    const annaName = (await createUser(anna)).username
    const benName = members[0]!.user.username
    const ids = { anna: await ownUserId(anna.context()), ben: await ownUserId(ben.context()), dan: await ownUserId(dan.context()) }

    const annaWatch = recordBodies(anna)
    const benWatch = recordBodies(ben)
    const danWatch = recordBodies(dan)
    await befriend(anna, ben, annaName, benName)
    await openFriends(anna)
    await expect(row(anna, 'Friends', benName)).toHaveCount(1)
    await anna.goto('/me')
    await anna.goto('/learn')

    // Dan, who is nobody's friend: the empty state, no badge, nothing of Anna or Ben.
    await openFriends(dan)
    await expect(dan.getByText('No friends yet. Add a friend by their username.', { exact: false })).toBeVisible()
    for (const name of ['Requests', 'Declined', 'Friends', 'Requested'] as const) await expect(section(dan, name)).toHaveCount(0)
    await expect(dan.getByText(annaName)).toHaveCount(0)
    await expect(dan.getByText(benName)).toHaveCount(0)
    await expect(navLink(dan, 'Friends')).toBeVisible()
    await accessible(dan, 'Friends, a stranger')
    await dan.goto('/me')
    await dan.goto('/learn')

    // No member's auth user id is in anyone's page, RSC payload or network response (own id included: nothing needs it).
    const pages = [
      { who: 'Anna', page: anna, bodies: await annaWatch.done(), others: [ids.ben, ids.dan] },
      { who: 'Ben', page: ben, bodies: await benWatch.done(), others: [ids.anna, ids.dan] },
      { who: 'Dan', page: dan, bodies: await danWatch.done(), others: [ids.anna, ids.ben] },
    ]
    for (const { who, page, bodies, others } of pages) {
      await page.goto('/friends')
      await expect(page.getByRole('heading', { level: 1, name: 'Friends' })).toBeVisible({ timeout: 60_000 })
      expectNoIds(await page.content(), others, `${who}'s Friends page`)
      expectNoIds(bodies.join('\n'), others, `${who}'s network responses`)
      expect(bodies.length, `${who}: some responses were recorded`).toBeGreaterThan(0)
    }

    // A signed-out visitor is sent to sign-in and sees no Friend.
    const visitorCtx = await browser.newContext({ ...testInfo.project.use })
    try {
      const visitor = await visitorCtx.newPage()
      await visitor.goto('/friends', { timeout: 90_000 })
      await expect(visitor).toHaveURL(/\/login/, { timeout: 30_000 })
      await expect(visitor.getByText(annaName)).toHaveCount(0)
    } finally {
      await visitorCtx.close()
    }
  } finally {
    await close()
  }
})
