import { expect as baseExpect, test, type Page } from '@playwright/test'
import { expectAccessibleInBothSchemes } from '../helpers/axe'
import { boardIdOf, configureBoardsSpec, createBoard, createUser, expectBoardNotFound, hydrated, inviteDialog, memberCard, openMembers, runId, tabTo } from '../boards/helpers'
import { befriend, expectNoIds, navLink, openFriends, ownUserId, recordBodies, status } from './helpers'

// Row moves land after a server refresh; the dev server is slow when other sessions share the machine.
const expect = baseExpect.configure({ timeout: 30_000 })

// Friends E2E, board-invite flows (PRD 5, F5; journey C1-C2, D2-D4, E1 keyboard). Real users through sign-up with the invite
// code, every assertion as a signed-in browser user. The `phone` and `laptop` projects run each test at 390 and 1440 px; the
// keyboard path through the Invite sheet runs at 1440 px only. Copy is from the F4 design spec §5. No R2 needed.
// Not covered here (unit-tested in F4): no Invite button on a closed or swap-started board (needs a Start the swap flow).
configureBoardsSpec({ needsR2: false })

const invitesRegion = (page: Page) => page.getByRole('region', { name: 'Invites', exact: true })
const invitesRow = (page: Page, board: string, from: string) => invitesRegion(page).getByRole('listitem').filter({ hasText: `${board} — from ${from}` })
const boardsStatus = (page: Page) => page.locator('#boards-status')

/** Opens /boards and waits for the heading; a Join button, when the page has invites, must be hydrated before it is pressed. */
async function openBoards(page: Page) {
  await page.goto('/boards', { timeout: 90_000 })
  await expect(page.getByRole('heading', { level: 1, name: 'Boards' })).toBeVisible({ timeout: 90_000 })
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => undefined)
}

/** In the open Invite sheet: press Invite on the friend's row (Enter on the laptop) and wait for "Invited" + Cancel. */
async function inviteFriend(page: Page, friend: string, keyboard: boolean) {
  const dialog = inviteDialog(page)
  const invite = dialog.getByRole('button', { name: `Invite ${friend}`, exact: true })
  const cancel = dialog.getByRole('button', { name: `Cancel invite for ${friend}`, exact: true })
  await expect(invite).toBeVisible({ timeout: 30_000 })
  await hydrated(invite)
  if (keyboard) {
    await expect(invite, 'the sheet opens with focus on the first Invite').toBeFocused()
    await page.keyboard.press('Enter')
  } else {
    await invite.click()
  }
  await expect(dialog.getByRole('button', { name: `Invited ${friend}`, exact: true })).toBeDisabled({ timeout: 30_000 })
  await expect(cancel).toBeVisible()
  await expect(dialog.getByRole('status')).toHaveText(`${friend} invited.`, { timeout: 30_000 })
  if (keyboard) await expect(cancel, 'focus moves to Cancel after Invite').toBeFocused()
}

test('Board invites: Anna invites Ben from the sheet; Ben joins, declines and meets a stale invite', async ({ page: anna, browser }, testInfo) => {
  const keyboard = testInfo.project.name === 'laptop'
  const { members, close } = await openMembers(browser, testInfo, 1)
  const ben = members[0]!.page
  try {
    const annaName = (await createUser(anna)).username
    const benName = members[0]!.user.username
    const [b1, b2, b3] = [1, 2, 3].map((n) => `Saturday walk ${n} ${runId()}`) as [string, string, string]
    await befriend(anna, ben, annaName, benName)

    // ---- C1-C2: the sheet leads with Invite friends, Ben's row, the help line, then the link block (G3)
    const board1 = await createBoard(anna, { name: b1 })
    const dialog = inviteDialog(anna)
    await expect(dialog.getByRole('heading', { level: 2, name: 'Invite friends' })).toBeVisible()
    await expect(dialog.getByRole('list', { name: 'Invite friends' }).getByRole('listitem')).toHaveCount(1)
    await expect(dialog.getByRole('listitem').filter({ hasText: benName })).toHaveCount(1)
    await expect(dialog.getByText('Friends you invite see the board name until they accept. Only members see the board.')).toBeVisible()
    await expect(dialog.getByRole('button', { name: `Invite ${benName}`, exact: true })).toHaveAccessibleDescription(
      'Friends you invite see the board name until they accept. Only members see the board.',
    )
    await expect(dialog.getByRole('heading', { level: 3, name: 'Or share the invite link' })).toBeVisible()
    await expect(dialog.getByRole('button', { name: 'Copy' })).toBeVisible() // G3: the link stays
    await inviteFriend(anna, benName, keyboard)
    await expectAccessibleInBothSchemes(anna, 'Invite sheet, friend invited')

    // ---- D1-D2: Ben's badge, then Invites above his boards with Join and Decline
    await ben.goto('/learn', { timeout: 90_000 })
    await expect(navLink(ben, 'Boards, 1 invite')).toBeVisible({ timeout: 60_000 })
    await openBoards(ben)
    await expect(invitesRow(ben, b1, annaName)).toHaveCount(1)
    await expect(ben.getByRole('heading', { level: 2, name: 'Your boards' })).toBeVisible()
    await expect(ben.getByRole('button', { name: `Join ${b1}`, exact: true })).toBeVisible()
    await expect(ben.getByRole('button', { name: `Decline invite to ${b1}`, exact: true })).toBeVisible()
    await expectAccessibleInBothSchemes(ben, 'Boards, with an invite')

    // Two more invites from Anna: newest first, "Boards, 3 invites".
    await createBoard(anna, { name: b2 })
    await inviteFriend(anna, benName, keyboard)
    await createBoard(anna, { name: b3 })
    await inviteFriend(anna, benName, keyboard)
    await openBoards(ben)
    await expect(navLink(ben, 'Boards, 3 invites')).toBeVisible({ timeout: 60_000 })
    await expect(invitesRegion(ben).getByRole('listitem')).toHaveCount(3)
    await expect(invitesRegion(ben).getByRole('listitem').first()).toContainText(b3)

    // ---- Decline: the row leaves, the status stays, the badge drops
    const decline = ben.getByRole('button', { name: `Decline invite to ${b2}`, exact: true })
    await hydrated(decline)
    await decline.click()
    await expect(boardsStatus(ben)).toHaveText(`Invite to ${b2} declined.`, { timeout: 30_000 })
    await expect(invitesRow(ben, b2, annaName)).toHaveCount(0)
    await expect(navLink(ben, 'Boards, 2 invites')).toBeVisible({ timeout: 30_000 })

    // ---- D3: Join opens the board; both see each other in Members
    const join = ben.getByRole('button', { name: `Join ${b1}`, exact: true })
    await hydrated(join)
    if (keyboard) {
      await tabTo(ben, join)
      await ben.keyboard.press('Enter')
    } else {
      await join.click()
    }
    await ben.waitForURL(new RegExp(`/boards/${board1.id}$`), { timeout: 90_000 })
    expect(boardIdOf(ben)).toBe(board1.id)
    await expect(ben.getByRole('heading', { level: 1, name: b1 })).toBeVisible({ timeout: 30_000 })
    await expect(ben.getByText('2 members · same target · 3 shots each')).toBeVisible()
    await expect(memberCard(ben, 'You')).toBeVisible()
    await expect(memberCard(ben, annaName)).toBeVisible()
    await anna.goto(`/boards/${board1.id}`, { timeout: 90_000 })
    await expect(anna.getByText('2 members · same target · 3 shots each')).toBeVisible({ timeout: 30_000 })
    await expect(memberCard(anna, 'You')).toBeVisible()
    await expectAccessibleInBothSchemes(ben, 'Board page, joined from an invite')

    // ---- D4: Ben's Boards page still lists Board 3; Anna removes Ben as a friend; Join says the invite is gone
    await openBoards(ben)
    await expect(invitesRow(ben, b3, annaName)).toHaveCount(1)
    await expect(ben.getByRole('link', { name: b1, exact: true })).toBeVisible() // joined board is under Your boards
    const staleJoin = ben.getByRole('button', { name: `Join ${b3}`, exact: true })
    await hydrated(staleJoin)
    await openFriends(anna)
    await anna.getByRole('button', { name: `Remove ${benName}`, exact: true }).click()
    await anna.getByRole('button', { name: `Remove friend ${benName}` }).click()
    await expect(status(anna)).toHaveText(`You and ${benName} are no longer friends.`, { timeout: 30_000 })
    await staleJoin.click()
    await expect(boardsStatus(ben)).toHaveText('This invite is no longer valid.', { timeout: 30_000 })
    await expect(invitesRegion(ben)).toHaveCount(0)
    await expect(ben.getByText(b3)).toHaveCount(0)
    await expect(ben.getByRole('heading', { level: 2, name: 'Your boards' })).toHaveCount(0)
    await expect(navLink(ben, 'Boards')).toBeVisible({ timeout: 30_000 }) // badge cleared
    await expect(ben).toHaveURL(/\/boards$/) // a stale Join does not navigate
  } finally {
    await close()
  }
})

test('Board invites: a stranger sees no invite or board name, and no user id reaches any client', async ({ page: anna, browser }, testInfo) => {
  const keyboard = testInfo.project.name === 'laptop'
  const { members, close } = await openMembers(browser, testInfo, 2)
  const [ben, cleo] = members.map((m) => m.page) as [typeof anna, typeof anna]
  try {
    const annaName = (await createUser(anna)).username
    const benName = members[0]!.user.username
    const name = `Private walk ${runId()}`
    const ids = { anna: await ownUserId(anna.context()), ben: await ownUserId(ben.context()), cleo: await ownUserId(cleo.context()) }
    const annaWatch = recordBodies(anna)
    const benWatch = recordBodies(ben)
    const cleoWatch = recordBodies(cleo)

    await befriend(anna, ben, annaName, benName)
    const board = await createBoard(anna, { name })
    await expect(inviteDialog(anna).getByRole('listitem')).toHaveCount(1) // only Ben is a friend: Cleo is not offered
    await inviteFriend(anna, benName, keyboard)
    expectNoIds(await anna.content(), [ids.ben, ids.cleo], "Anna's Invite sheet")

    // Ben, invited: the row, and no id in the markup.
    await openBoards(ben)
    await expect(invitesRow(ben, name, annaName)).toHaveCount(1)
    expectNoIds(await ben.content(), [ids.anna, ids.cleo], "Ben's Boards page")

    // Cleo, a stranger: no Invites, no board name, no badge; the board itself is "not found".
    await openBoards(cleo)
    await expect(invitesRegion(cleo)).toHaveCount(0)
    await expect(cleo.getByRole('heading', { level: 2, name: 'Your boards' })).toHaveCount(0)
    await expect(cleo.getByText(name)).toHaveCount(0)
    await expect(navLink(cleo, 'Boards')).toBeVisible()
    expectNoIds(await cleo.content(), [ids.anna, ids.ben], "Cleo's Boards page")
    await expectBoardNotFound(cleo, `/boards/${board.id}`)
    await expect(cleo.getByText(name)).toHaveCount(0)

    // Ben joins; the board page carries no other member's id either.
    const join = ben.getByRole('button', { name: `Join ${name}`, exact: true })
    await hydrated(join)
    await join.click()
    await ben.waitForURL(new RegExp(`/boards/${board.id}$`), { timeout: 90_000 })
    await expect(ben.getByRole('heading', { level: 1, name })).toBeVisible({ timeout: 30_000 })
    await expect(ben.getByText('2 members · same target · 3 shots each')).toBeVisible()
    expectNoIds(await ben.content(), [ids.anna, ids.cleo], "Ben's board page")
    await anna.goto(`/boards/${board.id}`, { timeout: 90_000 })
    await expect(anna.getByText('2 members · same target · 3 shots each')).toBeVisible({ timeout: 30_000 })
    // Not asserted on the creator's board page: a joined member is a co-member there, and the creator's remove control
    // (MemberList, B6) carries the member's id by design. Friends surfaces and the invitee's pages are checked above.
    expectNoIds(await anna.content(), [ids.cleo], "Anna's board page (outsider)")

    for (const { who, bodies, others } of [
      // Anna opens her board after Ben joined: the creator's remove control carries a member's id by design (B6).
      { who: 'Anna', bodies: await annaWatch.done(), others: [ids.cleo] },
      // Ben joined Anna's board: a co-member's id may reach him on that board's pages (Boards, ADR 0036); the outsider's never.
      { who: 'Ben', bodies: await benWatch.done(), others: [ids.cleo] },
      { who: 'Cleo', bodies: await cleoWatch.done(), others: [ids.anna, ids.ben] },
    ]) {
      expectNoIds(bodies.join('\n'), others, `${who}'s network responses`)
      expect(bodies.length, `${who}: some responses were recorded`).toBeGreaterThan(0)
    }
  } finally {
    await close()
  }
})
