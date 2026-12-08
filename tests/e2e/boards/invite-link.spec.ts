import { expect, test } from '@playwright/test'
import { expectAccessibleInBothSchemes } from '../helpers/axe'
import { closeInvite, configureBoardsSpec, createBoard, createUser, hydrated, inviteDialog, inviteLinkPath, openMembers, runId, signIn } from './helpers'

// Invite links (PRD 5, journey A9-A10, B1-B3): the owner's menu offers Regenerate link behind a confirm, the old link and
// any wrong code say the same generic thing, and a signed-out friend comes back to the join page after signing in.
// Creating a board needs no R2, but the specs here share the folder's local-only setup for a stable run.
configureBoardsSpec({ needsR2: false })

const INVALID = "This invite link doesn't work any more. Ask for a new one."

test('Boards: a regenerated, wrong or garbled invite link says the same thing; sign-in returns to the join page', async ({ page, browser }, testInfo) => {
  const name = `Saturday walk ${runId()}`
  const { members, close } = await openMembers(browser, testInfo, 1)
  const ben = members[0]!
  try {
    await createUser(page)
    await createBoard(page, { name })
    const oldPath = await inviteLinkPath(page)
    await closeInvite(page)

    // ---- A9: the board's menu lists Invite link, Regenerate link, Members and Close board
    await page.waitForLoadState('networkidle')
    await hydrated(page.getByRole('button', { name: 'Options' }))
    await page.getByRole('button', { name: 'Options' }).click()
    const options = page.getByRole('group', { name: 'Board options' })
    for (const row of ['Invite link', 'Regenerate link', 'Members']) await expect(options.getByRole('link', { name: row })).toBeVisible()
    await expect(options.getByRole('button', { name: 'Close board' })).toBeVisible()
    await expectAccessibleInBothSchemes(page, 'Board options open')

    // ---- A10: Regenerate link asks first, with Cancel focused; confirming gives a different link
    await options.getByRole('link', { name: 'Regenerate link' }).click()
    const sheet = inviteDialog(page)
    await expect(sheet).toBeVisible({ timeout: 30_000 })
    await expect(sheet.getByText('The old link stops working. People already in stay in.')).toBeVisible()
    await expect(sheet.getByRole('button', { name: 'Cancel' })).toBeFocused()
    await expectAccessibleInBothSchemes(page, 'Regenerate confirm')
    await hydrated(sheet.getByRole('button', { name: 'Regenerate', exact: true }))
    await sheet.getByRole('button', { name: 'Regenerate', exact: true }).click()
    await expect(sheet.getByRole('status')).toHaveText('New invite link ready. The old link no longer works.', { timeout: 30_000 })
    const newPath = await inviteLinkPath(page)
    expect(newPath).not.toBe(oldPath)
    await closeInvite(page)

    // ---- B1: Ben, signed out, taps the OLD link: sign-in first, then the generic message (no board name, no hint it was a real code)
    await ben.page.context().clearCookies()
    await ben.page.goto(oldPath, { timeout: 90_000 })
    await expect(ben.page).toHaveURL(/\/login\?next=%2Fboards%2Fjoin%2F/, { timeout: 30_000 })
    await expect(ben.page.getByText('Sign in to join the board.')).toBeVisible()
    await signIn(ben.page, ben.user)
    await expect(ben.page).toHaveURL(new RegExp(`${oldPath}$`), { timeout: 60_000 })
    await expect(ben.page.getByRole('heading', { level: 1, name: 'Invite link not working' })).toBeVisible({ timeout: 30_000 })
    await expect(ben.page.getByText(INVALID)).toBeVisible()
    await expect(ben.page.getByText(name)).toHaveCount(0)
    await expect(ben.page.getByRole('link', { name: 'Go to Boards' })).toBeVisible()
    await expectAccessibleInBothSchemes(ben.page, 'Join invalid')

    // The same message for a code that never existed, and for one that is not even a code.
    for (const bad of ['/boards/join/00000000000000000000', '/boards/join/not-a-code']) {
      await ben.page.goto(bad, { timeout: 90_000 })
      await expect(ben.page.getByRole('heading', { level: 1, name: 'Invite link not working' })).toBeVisible({ timeout: 30_000 })
      await expect(ben.page.getByText(INVALID)).toBeVisible()
    }
    // Ben joined nothing: Boards is still empty for him.
    await ben.page.goto('/boards')
    await expect(ben.page.getByText('Shoot the same challenge with friends. Only members see the shots.')).toBeVisible({ timeout: 30_000 })

    // ---- B2: the NEW link, signed out: sign-in lands back on the join page (not Learn), which names the board only now
    await ben.page.context().clearCookies()
    await ben.page.goto(newPath, { timeout: 90_000 })
    await expect(ben.page).toHaveURL(/\/login\?next=/, { timeout: 30_000 })
    await signIn(ben.page, ben.user)
    await expect(ben.page).toHaveURL(new RegExp(`${newPath}$`), { timeout: 60_000 })
    await expect(ben.page.getByRole('heading', { level: 1, name: `Join ${name}?` })).toBeVisible({ timeout: 30_000 })
    await expect(ben.page.getByRole('button', { name: 'Join board' })).toBeVisible()
    await expectAccessibleInBothSchemes(ben.page, 'Join page after sign-in')

    // The sign-in `next` is an allowlist: anything but a join path is ignored, so sign-in lands on Learn.
    await ben.page.context().clearCookies()
    await ben.page.goto('/login?next=%2Fme', { timeout: 90_000 })
    await signIn(ben.page, ben.user)
    await expect(ben.page).toHaveURL(/\/learn$/, { timeout: 60_000 })
  } finally {
    await close()
  }
})

test('Boards: an invite link is useless to a non-creator: the Invite controls never reach a member', async ({ page, browser }, testInfo) => {
  const name = `Plain walk ${runId()}`
  const { members, close } = await openMembers(browser, testInfo, 1)
  const ben = members[0]!.page
  try {
    await createUser(page)
    await createBoard(page, { name })
    const path = await inviteLinkPath(page)
    await closeInvite(page)

    await ben.goto(path, { timeout: 90_000 })
    await ben.getByRole('button', { name: 'Join board' }).click({ timeout: 90_000 })
    await expect(ben.getByRole('heading', { level: 1, name })).toBeVisible({ timeout: 60_000 })
    // A member sees no Invite, Regenerate or Close; the invite sheet URL shows no link to them (only the creator can read the code).
    await expect(ben.getByRole('link', { name: 'Invite', exact: true })).toHaveCount(0)
    await ben.getByRole('button', { name: 'Options' }).click()
    const options = ben.getByRole('group', { name: 'Board options' })
    await expect(options.getByRole('link', { name: 'Regenerate link' })).toHaveCount(0)
    await expect(options.getByRole('link', { name: 'Invite link' })).toHaveCount(0)
    await expect(options.getByRole('button', { name: 'Close board' })).toHaveCount(0)
    await expect(options.getByRole('button', { name: 'Leave board' })).toBeVisible()
    await ben.goto(`${new URL(ben.url()).pathname}?invite`)
    await expect(ben.getByRole('heading', { level: 1, name })).toBeVisible({ timeout: 30_000 })
    await expect(inviteDialog(ben)).toHaveCount(0)
    expect(await ben.content()).not.toContain(path.split('/').pop() ?? '\0')
  } finally {
    await close()
  }
})
