import { expect, test, type Locator } from '@playwright/test'
import { expectAccessibleInBothSchemes } from '../helpers/axe'
import {
  closeInvite, configureBoardsSpec, createBoard, createUser, expectBoardNotFound, hydrated, inviteLinkPath, joinViaLink, memberCard, openMembers, runId,
} from './helpers'

// Blind Swap (PRD 5, journey C4-C5, decisions G4 and G11): the creator starts the swap, each member spins a target for
// someone else, nobody gets their own spin, and nobody ever sees who spun theirs. The board never sets Shots, so this spec
// needs no R2 bucket.
configureBoardsSpec({ needsR2: false })

/** The target text on a member card, with the screen-reader prefix removed. */
const targetOf = async (card: Locator) => ((await card.getByText('Target:').locator('xpath=..').textContent()) ?? '').replace(/^\s*Target:\s*/, '').trim()

test('Blind Swap: members spin for each other, never for themselves, and never learn who spun theirs', async ({ page, browser }, testInfo) => {
  const name = `Swap walk ${runId()}`
  const { members, close } = await openMembers(browser, testInfo, 2)
  const [ben, cleo] = members.map((m) => m.page) as [typeof page, typeof page]
  const benName = members[0]!.user.username
  try {
    // ---- C4: Anna creates a Blind Swap board; before anyone joins, Start the swap is blocked with the reason
    const annaName = (await createUser(page)).username
    await createBoard(page, { name, template: 'Blind Swap' })
    const invitePath = await inviteLinkPath(page)
    await closeInvite(page)
    await expect(page.getByText('Blind Swap', { exact: false }).first()).toBeVisible()
    const start = page.getByRole('button', { name: 'Start the swap' })
    await expect(start).toHaveAttribute('aria-disabled', 'true')
    await expect(page.getByText('You need at least 2 members to start the swap.')).toBeVisible()
    await expectAccessibleInBothSchemes(page, 'Blind Swap, creator before anyone joined')

    // Ben joins: he is told the swap starts when the creator is ready, and has no target to see yet.
    await joinViaLink(ben, invitePath)
    await expect(ben.getByText("The swap starts when the board's creator is ready. Then you spin a target for another member.")).toBeVisible({ timeout: 30_000 })
    await expect(memberCard(ben, 'You')).toContainText('Waiting for the swap')
    await expect(ben.getByRole('button', { name: /^Spin a target for / })).toHaveCount(0)
    await expect(ben.getByRole('button', { name: 'Start the swap' })).toHaveCount(0) // only the creator starts it
    await expectAccessibleInBothSchemes(ben, 'Blind Swap, member waiting for the swap')

    // Anna starts the swap after a confirm that says joining closes (G11).
    await page.goto(new URL(page.url()).pathname)
    await expect(start).toBeVisible({ timeout: 30_000 })
    await expect(start).not.toHaveAttribute('aria-disabled', 'true')
    await page.waitForLoadState('networkidle')
    await hydrated(start)
    await start.click()
    await expect(page.getByText('2 members will swap. Nobody can join after this.')).toBeVisible()
    await page.getByRole('button', { name: 'Start now' }).click()
    await expect(page.getByRole('status').filter({ hasText: 'The swap has started.' })).toBeVisible({ timeout: 30_000 })

    // Before anyone spins: each member sees "Waiting for your target"; the recipient is named, who spun for you is not.
    await expect(page.getByRole('button', { name: `Spin a target for ${benName}` })).toBeVisible({ timeout: 30_000 })
    await expect(page.getByText(`${benName} won't see who spun it.`)).toBeVisible()
    await expect(memberCard(page, 'You')).toContainText('Waiting for your target')
    await expect(memberCard(page, 'You')).toContainText('Another member is spinning it.')
    await expect(memberCard(page, benName)).toContainText('No target yet')
    await expect(page.getByRole('link', { name: 'Invite', exact: true })).toHaveCount(0) // joining closed with the start
    await expectAccessibleInBothSchemes(page, 'Blind Swap, started, creator')

    await ben.goto(new URL(ben.url()).pathname)
    await expect(ben.getByRole('button', { name: `Spin a target for ${annaName}` })).toBeVisible({ timeout: 30_000 })
    await expect(ben.getByText(`${annaName} won't see who spun it.`)).toBeVisible()
    await expect(memberCard(ben, 'You')).toContainText('Waiting for your target')
    await expect(memberCard(ben, annaName)).toContainText('No target yet')
    await expectAccessibleInBothSchemes(ben, 'Blind Swap, started, member')

    // The swap locks the member list: the creator cannot remove, a member cannot leave (a spinner would be orphaned).
    await page.goto(`${new URL(page.url()).pathname}/members`)
    await expect(page.getByText(/^You can't remove members while the swap is running/)).toBeVisible({ timeout: 30_000 })
    await expect(page.getByRole('button', { name: `Remove ${benName}` })).toHaveAttribute('aria-disabled', 'true')
    await ben.getByRole('button', { name: 'Options' }).click()
    await expect(ben.getByRole('group', { name: 'Board options' }).getByRole('button', { name: 'Leave board' })).toHaveAttribute('aria-disabled', 'true')
    await expect(ben.getByText(/^You can't leave while the swap is running/)).toBeVisible()

    // ---- C5: Anna spins for Ben. Her own target is still waiting: she never receives her own spin.
    await page.goto(new URL(page.url()).pathname.replace(/\/members$/, ''))
    const spinForBen = page.getByRole('button', { name: `Spin a target for ${benName}` })
    await expect(spinForBen).toBeVisible({ timeout: 30_000 })
    await page.waitForLoadState('networkidle')
    await hydrated(spinForBen)
    await spinForBen.click()
    await expect(page.getByText(`You spun ${benName}'s target.`)).toBeVisible({ timeout: 60_000 })
    await expect(memberCard(page, 'You')).toContainText('Waiting for your target')
    await expect(memberCard(page, benName)).toContainText('you spun it')
    const forBen = await targetOf(memberCard(page, benName))
    expect(forBen).toBeTruthy()

    // Ben now has a target, and his own card does not say who spun it; Anna's card still has none.
    const benPath = new URL(ben.url()).pathname.replace(/\/members$/, '')
    await ben.goto(benPath)
    await expect(memberCard(ben, 'You')).toContainText('spun', { timeout: 30_000 })
    expect(await targetOf(memberCard(ben, 'You'))).toBe(forBen)
    await expect(memberCard(ben, 'You')).not.toContainText('you spun it')
    await expect(memberCard(ben, 'You')).not.toContainText(annaName)
    await expect(memberCard(ben, annaName)).toContainText('No target yet')
    await expect(ben.getByRole('button', { name: `Spin a target for ${annaName}` })).toBeVisible()

    // Ben spins for Anna.
    const spinForAnna = ben.getByRole('button', { name: `Spin a target for ${annaName}` })
    await ben.waitForLoadState('networkidle')
    await hydrated(spinForAnna)
    await spinForAnna.click()
    await expect(ben.getByText(`You spun ${annaName}'s target.`)).toBeVisible({ timeout: 60_000 })
    const forAnna = await targetOf(memberCard(ben, annaName))
    expect(forAnna).toBeTruthy()

    // Once assigned, both targets show in Members for both of them; neither card says who spun it.
    await page.goto(new URL(page.url()).pathname)
    await expect(memberCard(page, 'You')).toContainText('spun', { timeout: 30_000 })
    expect(await targetOf(memberCard(page, 'You'))).toBe(forAnna)
    expect(await targetOf(memberCard(page, benName))).toBe(forBen)
    await expect(memberCard(page, 'You')).not.toContainText(benName)
    await expect(memberCard(page, 'You')).not.toContainText('you spun it')
    await expect(page.getByText(/spun (it )?by|spun for you|spun your/i)).toHaveCount(0)
    await ben.goto(benPath)
    expect(await targetOf(memberCard(ben, 'You'))).toBe(forBen)
    expect(await targetOf(memberCard(ben, annaName))).toBe(forAnna)
    await expect(ben.getByText(/spun (it )?by|spun for you|spun your/i)).toHaveCount(0)
    await expect(ben.getByRole('button', { name: /^Spin a target for / })).toHaveCount(0) // each spun once; nothing left to spin
    await expectAccessibleInBothSchemes(page, 'Blind Swap, both targets assigned, creator')
    await expectAccessibleInBothSchemes(ben, 'Blind Swap, both targets assigned, member')

    // Cleo, who never joined: no board, no members page, and no target of either member anywhere she can open.
    const boardPath = new URL(page.url()).pathname
    await expectBoardNotFound(cleo, boardPath)
    await expectBoardNotFound(cleo, `${boardPath}/members`)
    await expect(cleo.getByText(forBen)).toHaveCount(0)
    await expect(cleo.getByText(forAnna)).toHaveCount(0)
    await cleo.goto('/boards')
    await expect(cleo.getByRole('link', { name })).toHaveCount(0)
  } finally {
    await close()
  }
})
