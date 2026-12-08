import { expect, test } from '@playwright/test'
import { expectAccessibleInBothSchemes } from '../helpers/axe'
import {
  boardIdOf, closeInvite, configureBoardsSpec, createBoard, createUser, fillBoardName, hydrated, inviteDialog, inviteLinkPath, jpegs, shotBy, joinViaLink,
  memberCard, openMembers, openNewBoardForm, openSheetVia, postFromSheet, runId, sharedTarget, sheet, tabTo, wall, wallTab,
} from './helpers'

// Boards, PRD criterion (PRD 5, ADR 0022): Anna creates a board, invites Ben, both post a Shot, and both see both on the
// board wall. Journey A1-A8, B3-B7 (design: phone first; the laptop pass repeats it with the keyboard for the form, the
// Invite sheet and Join). Needs the R2 dev bucket, so it is local only (G5).
configureBoardsSpec()

test('Boards: Anna creates a board, Ben joins from the invite link, and both see both Shots on the wall', async ({ page, browser }, testInfo) => {
  const laptop = testInfo.project.name === 'laptop'
  const name = `Saturday walk ${runId()}`
  const { members, close } = await openMembers(browser, testInfo, 1)
  const benName = members[0]!.user.username
  const ben = members[0]!.page
  try {
    // ---- A1: Boards, empty state
    const annaName = (await createUser(page)).username
    await page.goto('/boards')
    await expect(page.getByRole('heading', { level: 1, name: 'Boards' })).toBeVisible({ timeout: 90_000 })
    await expect(page.getByText('Shoot the same challenge with friends. Only members see the shots.')).toBeVisible()
    await expectAccessibleInBothSchemes(page, 'Boards empty')
    await page.getByRole('link', { name: 'New board' }).click()
    await expect(page).toHaveURL(/\/boards\/new$/, { timeout: 90_000 })

    // ---- A2-A3: template first, Weekly pre-selected, Same for everyone, Ends pre-filled, no timer
    await openNewBoardForm(page)
    const templates = page.getByRole('group', { name: 'Template' })
    await expect(templates.getByRole('radio')).toHaveCount(4)
    for (const t of ['Weekly board', 'Plain board', 'Photo Bingo', 'Blind Swap']) await expect(templates.getByRole('radio', { name: new RegExp(`^${t}`) })).toBeVisible()
    await expect(templates.getByRole('radio', { name: /^Weekly board/ })).toBeChecked()
    await expect(page.getByRole('radio', { name: /^Same for everyone/ })).toBeChecked()
    await expect(page.getByLabel('Ends', { exact: true })).toHaveValue(/^\d{4}-\d{2}-\d{2}$/)
    await expect(page.getByRole('radio', { name: 'Off' })).toBeChecked() // timer
    await expect(page.getByLabel('Shots each')).toHaveValue('3')
    await expectAccessibleInBothSchemes(page, 'New board form')

    // ---- A4: Separate per member offers three ways to set targets, then back to Same
    await page.getByRole('radio', { name: /^Separate per member/ }).check()
    const assign = page.getByRole('group', { name: 'How targets are set' })
    await expect(assign.getByRole('radio')).toHaveCount(3)
    await expect(assign.getByRole('radio', { name: 'Spin for each member, no repeats' })).toBeChecked()
    await expect(assign.getByRole('radio', { name: "I'll set each member's target" })).toBeAttached()
    await expect(assign.getByRole('radio', { name: 'Members spin their own on joining' })).toBeAttached()
    await page.getByRole('radio', { name: /^Same for everyone/ }).check()
    await expect(assign).toHaveCount(0)

    // ---- A5: spin the shared target, then Create and invite (keyboard on the laptop: name by Tab, submit by Enter)
    if (laptop) {
      await page.getByRole('link', { name: 'Boards' }).first().focus() // a known place before the form, so Tab order is deterministic
      await tabTo(page, page.getByLabel('Name', { exact: true }))
      await page.keyboard.type(name)
      await expect(page.getByLabel('Name', { exact: true })).toHaveValue(name)
    } else {
      await fillBoardName(page, name)
    }
    await page.getByRole('button', { name: 'Spin', exact: true }).click()
    await expect(page.getByRole('status').filter({ hasText: /^Your target: .+\.$/ })).toBeVisible({ timeout: 30_000 })
    if (laptop) {
      await tabTo(page, page.getByRole('button', { name: 'Create and invite' }), 40)
      await page.keyboard.press('Enter')
    } else {
      await page.getByRole('button', { name: 'Create and invite' }).click()
    }
    await page.waitForURL(/\/boards\/[0-9a-f-]{36}\?invite/, { timeout: 90_000 })
    const boardId = boardIdOf(page)

    // ---- A5-A6: the Invite sheet is a dialog with the link, Copy and the privacy line
    const invite = inviteDialog(page)
    await expect(invite).toBeVisible({ timeout: 30_000 })
    await expect(invite.getByText('Anyone with this link can join. Only members see the board.')).toBeVisible()
    await expect(invite.getByRole('button', { name: 'Copy' })).toBeVisible()
    const joinPath = await inviteLinkPath(page)
    expect(joinPath).toMatch(/^\/boards\/join\/\S+$/)
    await expectAccessibleInBothSchemes(page, 'Invite sheet')

    // The link carries no board name or Open Graph data for a signed-out viewer (A6).
    const signedOut = await browser.newContext({ ...testInfo.project.use })
    try {
      const html = await (await signedOut.request.get(joinPath)).text()
      expect(html).not.toContain(name)
      expect(html).not.toMatch(/property="og:/i)
    } finally {
      await signedOut.close()
    }

    // ---- A7: close the sheet (Escape on the laptop, returning focus to Invite); the header is complete
    if (laptop) {
      await closeInvite(page, 'escape')
      await expect(page.getByRole('link', { name: 'Invite', exact: true })).toBeFocused()
    } else {
      await closeInvite(page, 'button')
    }
    await expect(page.getByRole('heading', { level: 1, name })).toBeVisible()
    await expect(page.getByText('1 member · same target · 3 shots each')).toBeVisible()
    await expect(page.locator('#board-status')).toHaveText(/^Ends \w{3} \d{1,2} \w{3}$/)
    await expect(page.getByRole('link', { name: 'Invite', exact: true })).toBeVisible()
    // Post shot sits in the header on the laptop only; the phone posts from the tab bar's camera and the frame slots.
    if (laptop) await expect(page.getByRole('link', { name: `Post shot to ${name}` })).toBeVisible()
    else await expect(page.getByRole('link', { name: 'Post shots' }).first()).toBeVisible()
    const target = await sharedTarget(page)
    expect(target, 'the shared target the board picked').toBeTruthy()
    await expect(memberCard(page, 'You')).toBeVisible()
    await expect(page.getByRole('link', { name: 'Add shot 1 of 3' })).toBeVisible()
    await expectAccessibleInBothSchemes(page, 'Board page, no shots')
    if (laptop) {
      // Keyboard: the Invite link opens the dialog, focus lands inside it, Escape closes it and returns focus (D1).
      await page.goto(new URL(page.url()).pathname)
      await page.waitForLoadState('networkidle')
      await hydrated(page.getByRole('link', { name: 'Invite', exact: true }))
      await tabTo(page, page.getByRole('link', { name: 'Invite', exact: true }))
      await page.keyboard.press('Enter')
      await expect(inviteDialog(page)).toBeVisible({ timeout: 30_000 })
      await expect.poll(() => page.evaluate(() => document.activeElement?.closest('dialog') !== null)).toBe(true)
      await closeInvite(page, 'escape')
      await expect(page.getByRole('link', { name: 'Invite', exact: true })).toBeFocused()
    }

    // ---- A8: Post shot opens the sheet with this board selected, no share switch on, "Board members see this shot."
    await page.waitForLoadState('networkidle')
    await openSheetVia(page, laptop ? page.getByRole('link', { name: `Post shot to ${name}` }) : page.getByRole('link', { name: 'Post shots' }).first())
    await expect(sheet(page).getByLabel('Posting to')).toHaveValue(/^board:/, { timeout: 30_000 })
    await expect(sheet(page).getByText('Board members see this shot.')).toBeVisible()
    for (const s of await sheet(page).getByRole('switch', { name: 'Share to Everyone' }).all()) await expect(s).not.toBeChecked()
    await postFromSheet(page, await jpegs(page, 2, 0))
    await expect(wallTab(page, /^Members · 2$/)).toBeVisible({ timeout: 30_000 })
    await expect(memberCard(page, 'You')).toContainText('2 of 3')
    await expect(page.getByRole('link', { name: 'Add shot 3 of 3' })).toBeVisible()

    // ---- B3: Ben opens the link and sees the join page (the name appears only after sign-in)
    await ben.goto(joinPath, { timeout: 90_000 })
    await expect(ben.getByRole('heading', { level: 1, name: `Join ${name}?` })).toBeVisible({ timeout: 90_000 })
    await expect(ben.getByText("Members see each other's board shots and targets.")).toBeVisible()
    await expect(ben.getByRole('link', { name: 'Not now' })).toBeVisible()
    await expectAccessibleInBothSchemes(ben, 'Join page')

    // ---- B4: Join board lands on the board with the target, Anna in Members with her 2 of 3 and her Shots on the wall
    await joinViaLink(ben, joinPath, laptop ? 'keyboard' : 'click')
    await expect(ben.getByRole('heading', { level: 1, name })).toBeVisible({ timeout: 30_000 })
    expect(await sharedTarget(ben)).toBe(target)
    await expect(ben.getByText('2 members · same target · 3 shots each')).toBeVisible()
    await expect(memberCard(ben, annaName)).toContainText('2 of 3')
    await expect(memberCard(ben, 'You')).toContainText('0 of 3')
    await expect(wallTab(ben, /^Members · 2$/)).toBeVisible()
    await expect(wall(ben).getByRole('link', { name: shotBy(annaName) })).toHaveCount(2, { timeout: 30_000 })
    await expectAccessibleInBothSchemes(ben, 'Board page, member view')

    // ---- B5: My shots is empty with a way to post
    await wallTab(ben, /^My shots · 0$/).click()
    await expect(ben).toHaveURL(/view=mine/, { timeout: 30_000 })
    await expect(wall(ben).getByText('No shots yet. Post your first shot for this board.')).toBeVisible()
    await expect(wall(ben).getByRole('link', { name: 'Post your first shot' })).toBeVisible()

    // ---- B6: the Learn tab's camera button lists the board above the assignments (open boards first); Ben posts to it
    await ben.goto('/learn')
    await expect(ben.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 90_000 })
    await ben.waitForLoadState('networkidle')
    await openSheetVia(ben, ben.getByRole('link', { name: 'Post shots' }).first())
    const options = await sheet(ben).getByLabel('Posting to').locator('option').allTextContents()
    expect(options[0]).toMatch(/Choose a board/)
    expect(options[1]).toBe(name) // boards first, before any assignment
    expect(options.slice(2).some((o) => o.includes(' · '))).toBe(true) // assignments follow
    await sheet(ben).getByLabel('Posting to').selectOption({ label: name })
    await expect(sheet(ben).getByText('Board members see this shot.')).toBeVisible()
    await postFromSheet(ben, await jpegs(ben, 1, 7))

    // ---- Both see both: Anna sees her 2 and Ben's 1; Ben sees his 1 and Anna's 2 (the PRD 5 criterion)
    await page.goto(`/boards/${boardId}?view=members#wall`)
    await expect(wallTab(page, /^Members · 3$/)).toBeVisible({ timeout: 30_000 })
    await expect(wall(page).getByRole('link', { name: /^Your shot, / })).toHaveCount(2)
    await expect(wall(page).getByRole('link', { name: shotBy(benName) })).toHaveCount(1)
    await expect(page.getByText('2 members · same target · 3 shots each')).toBeVisible()
    await ben.goto(`/boards/${boardId}?view=members#wall`)
    await expect(wallTab(ben, /^Members · 3$/)).toBeVisible({ timeout: 30_000 })
    await expect(wall(ben).getByRole('link', { name: /^Your shot, / })).toHaveCount(1)
    await expect(wall(ben).getByRole('link', { name: shotBy(annaName) })).toHaveCount(2)
    await expect(memberCard(ben, 'You')).toContainText('1 of 3')
    await expectAccessibleInBothSchemes(ben, 'Board wall, both members posted')

    // ---- B7: Ben opens Anna's Shot: the lightbox names the board, has no share switch or self-critique, Back returns to the wall
    const boardPath = new URL(ben.url()).pathname
    await wall(ben).getByRole('link', { name: shotBy(annaName) }).first().click()
    await expect(ben.getByText(`Shot by ${annaName}`, { exact: true })).toBeVisible({ timeout: 30_000 })
    await expect(ben.getByRole('link', { name: `Back to ${name}` })).toBeVisible()
    await expect(ben.getByRole('switch')).toHaveCount(0)
    await expect(ben.getByRole('button', { name: 'Delete shot' })).toHaveCount(0)
    await expect(ben.getByRole('list', { name: 'Self-check' })).toHaveCount(0)
    await expectAccessibleInBothSchemes(ben, 'Board shot lightbox')
    await ben.getByRole('link', { name: `Back to ${name}` }).click()
    await expect(ben).toHaveURL(new RegExp(`${boardPath}(\\?.*)?(#.*)?$`), { timeout: 30_000 })
    await expect(wall(ben)).toBeVisible()

    // ---- B8: Boards lists the board with its meta (Ben: 2 members, ends, his target, 1 of 3); Anna's list shows it too
    await ben.goto('/boards')
    const row = ben.getByRole('listitem').filter({ has: ben.getByRole('link', { name }) })
    await expect(row).toBeVisible({ timeout: 30_000 })
    await expect(row).toContainText('2 members')
    await expect(row).toContainText(/Ends \w{3} \d{1,2} \w{3}/)
    await expect(row).toContainText(`your target: ${target}`)
    await expect(row).toContainText('1 of 3')
    await expectAccessibleInBothSchemes(ben, 'Boards list')
    await page.goto('/boards')
    await expect(page.getByRole('listitem').filter({ has: page.getByRole('link', { name }) })).toContainText('2 of 3')
    // Opening the row from the list lands on the board.
    await row.getByRole('link', { name }).click()
    await expect(ben.getByRole('heading', { level: 1, name })).toBeVisible({ timeout: 30_000 })
  } finally {
    await close()
  }
})

// Journey A8 and B6: the camera lists the board and starts on it as soon as the board exists, in the same session. The upload
// sheet's destinations come from the app layout, so create and join must refresh it: no page reload in between.
test('Boards: a board just created or joined is offered and selected by the camera without a page reload', async ({ page, browser }, testInfo) => {
  const name = `Camera walk ${runId()}`
  const { members, close } = await openMembers(browser, testInfo, 1)
  const ben = members[0]!.page
  try {
    await createUser(page)
    await createBoard(page, { name })
    const invitePath = await inviteLinkPath(page)
    await closeInvite(page)
    await openSheetVia(page, page.getByRole('link', { name: 'Post shots' }).first())
    await expect(sheet(page).getByLabel('Posting to'), 'creator: the board just created is offered and selected').toHaveValue(/^board:/, { timeout: 15_000 })

    await joinViaLink(ben, invitePath)
    await openSheetVia(ben, ben.getByRole('link', { name: 'Post shots' }).first())
    await expect(sheet(ben).getByLabel('Posting to'), 'joiner: the board just joined is offered and selected').toHaveValue(/^board:/, { timeout: 15_000 })
  } finally {
    await close()
  }
})
