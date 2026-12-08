import { expect, test, type Page } from '@playwright/test'
import { expectAccessibleInBothSchemes } from '../helpers/axe'
import {
  closeInvite, configureBoardsSpec, createBoard, createUser, expectBoardNotFound, inviteLinkPath, jpegs, joinViaLink, openMembers, openNewBoardForm, openSheetVia,
  postFromSheet, runId, sheet, wall,
} from './helpers'

// Photo Bingo (PRD 5, journey C1-C3, design B7): Ben marks cells by posting a Shot to each prompt, a row says "Line!", nine
// cells say "Full card", and Anna's own card never changes. Needs R2 for the Shots, so local only (G5).
configureBoardsSpec()

/** The viewer's own card section (an outer region and a scroller share the name; the outer one comes first). */
const ownCard = (page: Page) => page.getByRole('region', { name: 'Your card' }).first()
const cells = (page: Page) => page.getByRole('list', { name: 'Your card, 3 by 3' }).getByRole('listitem')

test('Photo Bingo: Ben marks cells to a Line! and a Full card, and Anna\'s card stays unmarked', async ({ page, browser }, testInfo) => {
  const name = `Bingo walk ${runId()}`
  const { members, close } = await openMembers(browser, testInfo, 2)
  const [ben, cleo] = members.map((m) => m.page) as [Page, Page]
  const benName = members[0]!.user.username
  try {
    // ---- C1: Anna creates a 3 x 3 Photo Bingo board; the card is a grid of 9 prompts
    await createUser(page)
    await openNewBoardForm(page)
    await page.getByRole('radio', { name: /^Photo Bingo/ }).check()
    await expect(page.getByRole('radio', { name: /^3 × 3/ })).toBeChecked()
    await expect(page.getByRole('radio', { name: /^5 × 5/ })).toBeAttached()
    await expect(page.getByRole('button', { name: 'Spin', exact: true })).toHaveCount(0) // a card has no shared target to spin
    await expectAccessibleInBothSchemes(page, 'New board form, Photo Bingo')
    await createBoard(page, { name, template: 'Photo Bingo' })
    const invitePath = await inviteLinkPath(page)
    await closeInvite(page)
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
    await expect(ownCard(page).getByRole('heading', { level: 2, name: 'Your card' })).toBeVisible()
    await expect(cells(page)).toHaveCount(9)
    await expect(ownCard(page)).toContainText('0 of 9 marked')
    await expect(ownCard(page)).toContainText('Tap a prompt to post a shot for it.')
    await expect(page.getByRole('link', { name: `Post shot to ${name}` })).toHaveCount(0) // a card posts from a prompt, so the Shot marks it
    await expectAccessibleInBothSchemes(page, 'Bingo board, empty card')

    await joinViaLink(ben, invitePath)
    await expect(cells(ben)).toHaveCount(9, { timeout: 30_000 })
    await expectAccessibleInBothSchemes(ben, 'Bingo board, member view')

    // ---- C2: Ben taps a cell and posts to it; the cell shows his thumbnail
    const mark = async (index: number) => {
      await ben.waitForLoadState('networkidle')
      const link = cells(ben).nth(index).getByRole('link')
      await expect(link).toHaveAccessibleName(/, post a shot$/)
      await openSheetVia(ben, link)
      await expect(sheet(ben).getByLabel('Posting to')).toHaveValue(/^board:/)
      await postFromSheet(ben, await jpegs(ben, 1, index))
      await expect(cells(ben).nth(index).getByRole('link')).toHaveAccessibleName(/, marked$/, { timeout: 30_000 })
    }
    await mark(0)
    await expect(cells(ben).nth(0).locator('img')).toHaveCount(1)
    await expect(ownCard(ben)).toContainText('1 of 9 marked')

    // Anna's card does not show Ben's Shot as marked for her.
    await page.goto(new URL(page.url()).pathname)
    await expect(ownCard(page)).toContainText('0 of 9 marked', { timeout: 30_000 })
    await expect(ownCard(page).getByRole('link', { name: /, marked$/ })).toHaveCount(0)

    // ---- C3: two cells are no line; the third in the row says Line!
    await mark(1)
    await expect(ownCard(ben).getByText('Line!', { exact: true })).toHaveCount(0)
    await mark(2)
    await expect(ownCard(ben).getByText('Line!', { exact: true })).toBeVisible({ timeout: 30_000 })
    await expect(ownCard(ben)).toContainText('3 of 9 marked · Row 1')
    await expectAccessibleInBothSchemes(ben, 'Bingo board with a line')

    // Anna's card is unchanged; on the wall she sees Ben's progress, not his lines named, and her own group says 0.
    await page.goto(new URL(page.url()).pathname)
    await expect(ownCard(page)).toContainText('0 of 9 marked', { timeout: 30_000 })
    await expect(ownCard(page).getByText('Line!')).toHaveCount(0)
    await expect(ownCard(page).getByRole('link', { name: /, marked$/ })).toHaveCount(0)
    await expect(wall(page).getByRole('list', { name: `${benName}'s card` })).toBeVisible()
    await expect(wall(page).getByText('3 of 9 marked · Line!', { exact: true })).toBeVisible()
    await expect(wall(page).getByText('0 of 9 marked', { exact: true })).toBeVisible()
    await expect(wall(page).getByText('Full card')).toHaveCount(0)

    // Nine cells: Full card, and Anna's card is still unchanged.
    for (const i of [3, 4, 5, 6, 7, 8]) await mark(i)
    await expect(ownCard(ben).getByText('Full card', { exact: true })).toBeVisible({ timeout: 30_000 })
    await expect(ownCard(ben)).toContainText('9 of 9 marked')
    await expect(ownCard(ben)).toContainText('Every prompt is marked.')
    await page.goto(new URL(page.url()).pathname)
    await expect(wall(page).getByText('9 of 9 marked · Full card', { exact: true })).toBeVisible({ timeout: 30_000 })
    await expect(ownCard(page)).toContainText('0 of 9 marked')
    await expect(ownCard(page).getByRole('link', { name: /, marked$/ })).toHaveCount(0)
    await expectAccessibleInBothSchemes(page, 'Bingo board, Anna with Ben at a full card')

    // Cleo never joined: nothing of the card, or of Ben's marks, reaches her.
    await expectBoardNotFound(cleo, new URL(page.url()).pathname)
  } finally {
    await close()
  }
})
