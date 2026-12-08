import { expect, test, type Page } from '@playwright/test'
import { expectAccessibleInBothSchemes } from '../helpers/axe'
import {
  closeInvite, configureBoardsSpec, createBoard, createUser, expectBoardNotFound, fillBoardName, inviteLinkPath, joinViaLink, memberCard, openMembers,
  openNewBoardForm, runId,
} from './helpers'

// Weekly extra credit (PRD 5, design B9): a creator may switch on extra credit on a Weekly board; the server draws one
// twist, every member reads it on the board page, a non-member reads nothing, and it never counts toward Shots each. The
// twist is display only, so this spec posts no Shot and needs no R2 bucket.
configureBoardsSpec({ needsR2: false })

const LABEL = 'Add extra credit (optional)'
const extraLine = (page: Page) => page.getByText('Extra credit (optional):', { exact: true })

/** The twist text on the board header line, with its label removed. */
async function twistOf(page: Page): Promise<string> {
  return (((await extraLine(page).locator('xpath=..').textContent()) ?? '').replace('Extra credit (optional):', '')).trim()
}

test('Weekly extra credit: set at create, read by every member, invisible to a non-member, never counted', async ({ page, browser }, testInfo) => {
  const withTwist = `Twist walk ${runId()}`
  const plainWeekly = `Plain week ${runId()}`
  const { members, close } = await openMembers(browser, testInfo, 2)
  const [ben, cleo] = members.map((m) => m.page) as [Page, Page]
  try {
    await createUser(page)

    // ---- The form: Weekly's card promises it, the switch is off by default, only Weekly has it, and it is not remembered
    await openNewBoardForm(page)
    await expect(page.getByRole('radio', { name: /^Weekly board.*7 days, optional extra credit\./ })).toBeChecked()
    const twist = page.getByRole('switch', { name: LABEL })
    await expect(twist).not.toBeChecked()
    await expect(twist).toHaveAccessibleDescription(/A hard twist is picked at random when you create the board\. Members can try it; it never counts toward shots each\./)
    await twist.check()
    await expect(twist).toBeChecked()
    await expectAccessibleInBothSchemes(page, 'New board form, extra credit on')
    await page.getByRole('radio', { name: /^Plain board/ }).check()
    await expect(page.getByRole('switch', { name: LABEL })).toHaveCount(0)
    await page.getByRole('radio', { name: /^Blind Swap/ }).check()
    await expect(page.getByRole('switch', { name: LABEL })).toHaveCount(0)
    await page.getByRole('radio', { name: /^Weekly board/ }).check()
    await expect(page.getByRole('switch', { name: LABEL })).not.toBeChecked() // back on Weekly it starts off again

    // ---- Create with extra credit on (the form is open: turn it on, name it, submit)
    await page.getByRole('switch', { name: LABEL }).check()
    await fillBoardName(page, withTwist)
    await page.getByRole('button', { name: 'Create and invite' }).click()
    await page.waitForURL(/\/boards\/[0-9a-f-]{36}\?invite/, { timeout: 90_000 })
    const invitePath = await inviteLinkPath(page)
    await closeInvite(page)
    const boardPath = new URL(page.url()).pathname

    // The creator reads the twist under the target, as one inline sentence.
    await expect(extraLine(page)).toBeVisible({ timeout: 30_000 })
    const text = await twistOf(page)
    expect(text.length, 'a twist was drawn').toBeGreaterThan(0)
    expect(text.length).toBeLessThanOrEqual(60)
    await expect(page.getByText('1 member · same target · 3 shots each')).toBeVisible()
    await expectAccessibleInBothSchemes(page, 'Board page with extra credit')

    // A member who joins reads the same twist; it adds nothing to shots each.
    await joinViaLink(ben, invitePath)
    await expect(extraLine(ben)).toBeVisible({ timeout: 30_000 })
    expect(await twistOf(ben)).toBe(text)
    await expect(memberCard(ben, 'You')).toContainText('0 of 3')
    await expect(ben.getByText('2 members · same target · 3 shots each')).toBeVisible()
    await expectAccessibleInBothSchemes(ben, 'Board page with extra credit, member')

    // A non-member reads nothing of it: no board, no twist, nothing in the page.
    await expectBoardNotFound(cleo, boardPath)
    await expect(extraLine(cleo)).toHaveCount(0)
    await expect(cleo.getByText(text, { exact: true })).toHaveCount(0)
    await cleo.goto('/boards')
    await expect(cleo.getByText(withTwist)).toHaveCount(0)

    // ---- A Weekly board created with the switch off has no extra credit line at all
    await createBoard(page, { name: plainWeekly })
    await closeInvite(page)
    await expect(page.getByRole('heading', { level: 1, name: plainWeekly })).toBeVisible()
    await expect(extraLine(page)).toHaveCount(0)
    await expectAccessibleInBothSchemes(page, 'Weekly board without extra credit')
  } finally {
    await close()
  }
})
