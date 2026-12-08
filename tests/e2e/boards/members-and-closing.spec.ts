import { expect, test } from '@playwright/test'
import { expectAccessibleInBothSchemes } from '../helpers/axe'
import {
  configureBoardsSpec, createBoard, createUser, destinationOptions, expectBoardNotFound, hydrated, inviteLinkPath, closeInvite, jpegs, shotBy, joinViaLink,
  memberCard, openMembers, postToBoard, runId, wall, wallTab,
} from './helpers'

// Removal and closing (PRD 5, journey D3-D4, decision G3): Anna removes Ben and his board Shots leave the wall while they
// stay in his own archive; the old invite link stops working for him; then Anna closes the board, which stays readable to the
// member who is left but takes the Post shot control away. Needs R2 for the Shots, so local only (G5).
configureBoardsSpec()

test('Boards: removing a member 404s the board for them at once; closing keeps it readable with no posting', async ({ page, browser }, testInfo) => {
  const name = `Removal walk ${runId()}`
  const { members, close } = await openMembers(browser, testInfo, 2)
  const [ben, dan] = members.map((m) => m.page) as [typeof page, typeof page]
  const [benName, danName] = members.map((m) => m.user.username) as [string, string]
  try {
    const annaName = (await createUser(page)).username
    const { id } = await createBoard(page, { name })
    const invitePath = await inviteLinkPath(page)
    await closeInvite(page)
    // Ben joins first then Dan; everyone posts one Shot.
    await joinViaLink(ben, invitePath)
    await joinViaLink(dan, invitePath)
    await postToBoard(page, name, await jpegs(page, 1, 0))
    await postToBoard(ben, name, await jpegs(ben, 1, 1))
    await postToBoard(dan, name, await jpegs(dan, 1, 2))
    await page.goto(`/boards/${id}?view=members#wall`)
    await expect(wallTab(page, /^Members · 3$/)).toBeVisible({ timeout: 30_000 })
    await expect(wall(page).getByRole('link', { name: shotBy(benName) })).toHaveCount(1)

    // ---- Members page (Anna): every member with progress and a Remove control; a member sees no Remove
    await page.waitForLoadState('networkidle')
    await hydrated(page.getByRole('button', { name: 'Options' }))
    await page.getByRole('button', { name: 'Options' }).click()
    await page.getByRole('group', { name: 'Board options' }).getByRole('link', { name: 'Members' }).click()
    await expect(page).toHaveURL(new RegExp(`/boards/${id}/members$`), { timeout: 30_000 })
    await expect(page.getByRole('heading', { level: 1, name: 'Members' })).toBeVisible()
    await expect(page.getByText('3 members', { exact: true })).toBeVisible()
    await expect(page.getByText('Creator · 1 of 3')).toBeVisible()
    await expect(page.getByRole('button', { name: `Remove ${benName}` })).toBeVisible()
    await expect(page.getByRole('button', { name: `Remove ${danName}` })).toBeVisible()
    await expectAccessibleInBothSchemes(page, 'Members page')
    await dan.goto(`/boards/${id}/members`)
    await expect(dan.getByRole('heading', { level: 1, name: 'Members' })).toBeVisible({ timeout: 30_000 })
    await expect(dan.getByRole('button', { name: /^Remove / })).toHaveCount(0)

    // ---- D3: Anna removes Ben, after a confirm that says what happens
    await page.waitForLoadState('networkidle')
    await hydrated(page.getByRole('button', { name: `Remove ${benName}` }))
    await page.getByRole('button', { name: `Remove ${benName}` }).click()
    await expect(page.getByText(new RegExp(`^Remove ${benName}\\? Their shots leave this board and stay in their My shots\\.`))).toBeVisible()
    await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused()
    await page.getByRole('button', { name: 'Remove', exact: true }).click()
    await expect(page.getByRole('status').filter({ hasText: `${benName} removed. The invite link has changed.` })).toBeVisible({ timeout: 30_000 })
    await expect(page.getByText('2 members', { exact: true })).toBeVisible({ timeout: 30_000 })

    // Ben's reload 404s at once, for the board, its members page and Boards; his Shot stays in his own archive.
    await expectBoardNotFound(ben, `/boards/${id}`)
    await expectBoardNotFound(ben, `/boards/${id}/members`)
    await ben.goto('/boards')
    await expect(ben.getByText('Shoot the same challenge with friends. Only members see the shots.')).toBeVisible({ timeout: 30_000 })
    await expect(ben.getByRole('link', { name })).toHaveCount(0)
    await ben.goto('/shots')
    await expect(ben.getByRole('list', { name: 'Your shots' }).getByRole('link')).toHaveCount(1, { timeout: 30_000 })
    // The link that let him in changed with the removal: it is the generic invalid page now.
    await ben.goto(invitePath)
    await expect(ben.getByRole('heading', { level: 1, name: 'Invite link not working' })).toBeVisible({ timeout: 30_000 })
    await expect(ben.getByText(name)).toHaveCount(0)

    // Ben's Shot is gone from Anna's and Dan's walls.
    for (const viewer of [page, dan]) {
      await viewer.goto(`/boards/${id}?view=members#wall`)
      await expect(wallTab(viewer, /^Members · 2$/)).toBeVisible({ timeout: 30_000 })
      await expect(wall(viewer).locator('a[href^="/shots/"]')).toHaveCount(2)
    }
    await expect(wall(dan).getByRole('link', { name: shotBy(annaName) })).toHaveCount(1)

    // ---- D4: Anna closes the board
    await page.waitForLoadState('networkidle')
    await hydrated(page.getByRole('button', { name: 'Options' }))
    await page.getByRole('button', { name: 'Options' }).click()
    await page.getByRole('button', { name: 'Close board' }).click()
    await expect(page.getByText(`Close ${name}? Nobody can post to it after this. Members can still see every shot.`)).toBeVisible()
    await expect(page.getByRole('button', { name: 'Cancel' })).toBeFocused()
    await page.getByRole('button', { name: 'Close board' }).click()
    await expect(page.locator('#board-status')).toHaveText('Closed', { timeout: 30_000 })
    await expect(page.getByText('This board is closed. Members can still see every shot.')).toBeVisible()
    await expect(page.getByRole('link', { name: `Post shot to ${name}` })).toHaveCount(0)
    await expect(page.getByRole('link', { name: /^Add shot \d+ of 3$/ })).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Invite', exact: true })).toHaveCount(0)
    await expect(wall(page).getByRole('link', { name: /^Your shot, / })).toHaveCount(1) // still readable
    expect(await destinationOptions(page)).not.toContain(name) // the camera no longer offers a closed board, whatever the width
    await expectAccessibleInBothSchemes(page, 'Closed board')

    // Dan, still a member: the board reads fine, says Closed, offers no posting, and the destination list drops it.
    await dan.goto(`/boards/${id}?view=members`) // not the earlier ...#wall URL: a hash-only change would not reload the page
    await expect(dan.getByRole('heading', { level: 1, name })).toBeVisible({ timeout: 30_000 })
    await expect(dan.locator('#board-status')).toHaveText('Closed')
    await expect(dan.getByRole('link', { name: `Post shot to ${name}` })).toHaveCount(0)
    await expect(memberCard(dan, 'You')).toBeVisible()
    await expect(wall(dan).getByRole('link', { name: shotBy(annaName) })).toHaveCount(1)
    await dan.goto('/boards')
    await expect(dan.getByRole('listitem').filter({ has: dan.getByRole('link', { name }) })).toContainText('Closed', { timeout: 30_000 })
    await dan.goto('/learn')
    await expect(dan.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 30_000 })
    await dan.waitForLoadState('networkidle')
    expect(await destinationOptions(dan)).not.toContain(name)
  } finally {
    await close()
  }
})
