import { expect, test } from '@playwright/test'
import { expectAccessibleInBothSchemes } from '../helpers/axe'
import {
  boardIdOf, closeInvite, configureBoardsSpec, createBoard, createUser, destinationOptions, expectBoardNotFound, expectShotGone, inviteLinkPath,
  jpegs, shotBy, joinViaLink, openMembers, postToBoard, runId, sharedTarget, wall, wallShotPaths, wallTab,
} from './helpers'

// Two-board isolation (PRD 5, journey D2, ADR 0009): Anna and Ben are on board A, Cleo and Dan on board B. A member of one
// sees nothing of the other, and a signed-out visitor sees neither. The boards use disjoint decks, so a target that leaks
// across boards cannot be mistaken for one that happens to be the same text. Needs R2 for the Shots, so local only (G5).
configureBoardsSpec()

test('Boards: two boards stay isolated, for members, non-members and signed-out visitors', async ({ page, browser }, testInfo) => {
  const alpha = `Alpha walk ${runId()}`
  const bravo = `Bravo walk ${runId()}`
  const { members, contexts, close } = await openMembers(browser, testInfo, 3)
  const [ben, cleo, dan] = members.map((m) => m.page) as [typeof page, typeof page, typeof page]
  const cleoName = members[1]!.user.username
  try {
    // ---- Board A: Anna (creator, Subjects only) and Ben, one Shot each
    await createUser(page)
    const a = await createBoard(page, { name: alpha, decks: ['Subjects'] })
    const alphaInvite = await inviteLinkPath(page)
    await closeInvite(page)
    const alphaTarget = await sharedTarget(page)
    expect(alphaTarget).toBeTruthy()
    await postToBoard(page, alpha, await jpegs(page, 1, 0))
    await joinViaLink(ben, alphaInvite)
    await postToBoard(ben, alpha, await jpegs(ben, 1, 1))

    // ---- Board B: Cleo (creator, Colours only) and Dan, one Shot each
    const b = await createBoard(cleo, { name: bravo, decks: ['Colours'] })
    const bravoInvite = await inviteLinkPath(cleo)
    await closeInvite(cleo)
    const bravoTarget = await sharedTarget(cleo)
    expect(bravoTarget).toBeTruthy()
    expect(bravoTarget).not.toBe(alphaTarget)
    await postToBoard(cleo, bravo, await jpegs(cleo, 1, 2))
    await joinViaLink(dan, bravoInvite)
    await postToBoard(dan, bravo, await jpegs(dan, 1, 3))

    // Each board's wall as its own members see it: two Shots.
    await page.goto(`/boards/${a.id}?view=members#wall`)
    await expect(wallTab(page, /^Members · 2$/)).toBeVisible({ timeout: 30_000 })
    const alphaShots = await wallShotPaths(page)
    expect(alphaShots).toHaveLength(2)
    await cleo.goto(`/boards/${b.id}?view=members#wall`)
    await expect(wallTab(cleo, /^Members · 2$/)).toBeVisible({ timeout: 30_000 })
    const bravoShots = await wallShotPaths(cleo)
    expect(bravoShots).toHaveLength(2)
    expect(alphaShots.filter((p) => bravoShots.includes(p))).toEqual([])

    // ---- A member of A (Ben) sees nothing of B
    await expectBoardNotFound(ben, `/boards/${b.id}`)
    await expectBoardNotFound(ben, `/boards/${b.id}/members`)
    for (const path of bravoShots) await expectShotGone(ben, path, [bravo, bravoTarget!])
    await ben.goto('/boards')
    await expect(ben.getByRole('link', { name: alpha })).toBeVisible({ timeout: 30_000 })
    await expect(ben.getByRole('link', { name: bravo })).toHaveCount(0)
    await expect(ben.getByText(bravo)).toHaveCount(0)
    await expect(ben.getByText(bravoTarget!)).toHaveCount(0)
    await expectAccessibleInBothSchemes(ben, 'Boards list of a member of one board')
    await ben.goto(`/boards/${a.id}?view=members#wall`)
    await expect(wallTab(ben, /^Members · 2$/)).toBeVisible({ timeout: 30_000 })
    expect((await wallShotPaths(ben)).sort()).toEqual([...alphaShots].sort()) // exactly A's two Shots
    await expect(ben.getByText(bravo)).toHaveCount(0)
    await expect(ben.getByText(bravoTarget!)).toHaveCount(0)
    expect(await ben.content()).not.toContain(b.id) // not even the other board's id reaches the page
    // The upload sheet offers A only (B3: destinations come from boards the user is in).
    const options = await destinationOptions(ben)
    expect(options).toContain(alpha)
    expect(options).not.toContain(bravo)

    // Anna, the creator of A, is no different.
    await expectBoardNotFound(page, `/boards/${b.id}`)
    for (const path of bravoShots) await expectShotGone(page, path)
    await page.goto('/boards')
    await expect(page.getByRole('link', { name: bravo })).toHaveCount(0)

    // ---- Non-members of A (Cleo, Dan): the board URL and a board Shot's lightbox URL show nothing
    for (const outsider of [cleo, dan]) {
      await expectBoardNotFound(outsider, `/boards/${a.id}`)
      await expectBoardNotFound(outsider, `/boards/${a.id}/members`)
      for (const path of alphaShots) await expectShotGone(outsider, path, [alpha, alphaTarget!])
      await outsider.goto('/boards')
      await expect(outsider.getByRole('link', { name: alpha })).toHaveCount(0)
      await expect(outsider.getByText(alpha)).toHaveCount(0)
    }
    // B's members still see their own board and Shots.
    await dan.goto(`/boards/${b.id}?view=members#wall`)
    await expect(wallTab(dan, /^Members · 2$/)).toBeVisible({ timeout: 30_000 })
    await expect(wall(dan).getByRole('link', { name: shotBy(cleoName) })).toHaveCount(1)
    await expect(dan.getByRole('heading', { level: 1, name: bravo })).toBeVisible()
    expect(boardIdOf(dan)).toBe(b.id)

    // ---- A signed-out visitor is sent to sign-in for the board and for the Shot: no board, no photo
    const anonymous = await browser.newContext({ ...testInfo.project.use })
    contexts.push(anonymous)
    const visitor = await anonymous.newPage()
    for (const path of [`/boards/${a.id}`, `/boards/${a.id}/members`, alphaShots[0]!]) {
      await visitor.goto(path, { timeout: 90_000 })
      await expect(visitor).toHaveURL(/\/login/, { timeout: 30_000 })
      await expect(visitor.getByText(alpha)).toHaveCount(0)
    }
  } finally {
    await close()
  }
})
