import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, test, type Page } from '@playwright/test'
import { expectAccessibleInBothSchemes } from '../helpers/axe'
import {
  closeInvite, configureBoardsSpec, createBoard, createUser, expectShotGone, inviteLinkPath, jpegs, shotBy, joinViaLink, openMembers, openSheetVia, postFromSheet,
  postToBoard, runId, shotGone, sheet, wall, wallShotPaths,
} from './helpers'

// Guess the Technique (PRD 5, design B8, DL-0047): another member's board Shot that carries technique tags hides its camera
// settings until the viewer guesses once; then right or wrong and the answer show. Nothing shows on the owner's own Shots, on
// Shots without tags, or to anyone outside the board, and the owner never learns that someone guessed. Needs R2, so local only (G5).
configureBoardsSpec()

const GPS_FIXTURE = fileURLToPath(new URL('../../fixtures/shots/gps.jpg', import.meta.url)) // a camera Shot: f/1.8, 1/250 s, ISO 200, 35 mm
const CAPSTONE = '/learn/genres/assignments/portrait-capstone' // covers the Portrait lesson, in the Genres course
const guessRegion = (page: Page) => page.getByRole('region', { name: 'Guess the technique' })
const SETTINGS = /f\/1\.8|1\/250|Nikkor/

test('Guess the Technique: hidden settings until one guess, then the verdict; never on own or untagged Shots, never to outsiders', async ({ page, browser }, testInfo) => {
  const name = `Genre walk ${runId()}` // no "guess" in the name, so a text search for the word finds only the feature
  const { members, close } = await openMembers(browser, testInfo, 3)
  const [ben, cleo, dan] = members.map((m) => m.page) as [Page, Page, Page]
  const benName = members[0]!.user.username
  try {
    // ---- Board with Anna (creator), Ben (poster) and Dan (a second guesser); Cleo never joins
    await createUser(page)
    const { id } = await createBoard(page, { name })
    const invitePath = await inviteLinkPath(page)
    await closeInvite(page)
    await joinViaLink(ben, invitePath)
    await joinViaLink(dan, invitePath)

    // ---- Ben's Shot with a Technique tag on the board. The sheet posts one destination per Shot, so the board link is added to
    // the capstone post's confirm request (the same call the app makes), exactly as a Shot that is on both would arrive.
    let confirmStatus = 0
    await ben.route('**/api/uploads/confirm', async (route) => {
      const body = route.request().postDataJSON() as { links: unknown[] }
      const res = await route.fetch({ postData: JSON.stringify({ ...body, links: [...body.links, { boardId: id }] }) })
      confirmStatus = res.status()
      await route.fulfill({ response: res })
    })
    await ben.goto(CAPSTONE, { timeout: 90_000 })
    await expect(ben.getByRole('heading', { level: 1, name: 'Portrait in three' })).toBeVisible({ timeout: 90_000 })
    await ben.waitForLoadState('networkidle')
    await openSheetVia(ben, ben.getByRole('link', { name: /^Add shot \d+ of 3/ }).first())
    await sheet(ben).getByRole('group', { name: 'Technique (optional)' }).getByText('Portrait', { exact: true }).click()
    await expect(sheet(ben).getByRole('checkbox', { name: 'Portrait' })).toBeChecked()
    await postFromSheet(ben, [{ name: 'gps.jpg', mimeType: 'image/jpeg', buffer: readFileSync(GPS_FIXTURE) }])
    expect(confirmStatus, 'confirm with a capstone link (tagged) and the board link').toBe(200)
    await ben.unroute('**/api/uploads/confirm')
    await ben.goto(`/boards/${id}?view=members#wall`)
    await expect(wall(ben).locator('a[href^="/shots/"]')).toHaveCount(1, { timeout: 30_000 })
    const [taggedPath] = await wallShotPaths(ben)
    expect(taggedPath).toBeTruthy()
    // ... and a plain board Shot with no tags at all.
    await postToBoard(ben, name, await jpegs(ben, 1, 4))
    await ben.goto(`/boards/${id}?view=members#wall`)
    await expect(wall(ben).locator('a[href^="/shots/"]')).toHaveCount(2, { timeout: 30_000 })
    const untaggedPath = (await wallShotPaths(ben)).find((p) => p !== taggedPath)
    expect(untaggedPath).toBeTruthy()

    // Anna's wall: Ben's two Shots.
    await page.goto(`/boards/${id}?view=members#wall`)
    await expect(wall(page).getByRole('link', { name: shotBy(benName) })).toHaveCount(2, { timeout: 30_000 })

    // ---- Anna opens the tagged Shot from the wall: guess first, settings hidden
    await wall(page).locator(`a[href^="${taggedPath}"]`).click()
    await expect(guessRegion(page)).toBeVisible({ timeout: 30_000 })
    await expect(guessRegion(page)).toContainText('One guess. Only you see it. Camera settings show after you guess.')
    await expect(guessRegion(page).getByRole('radio')).toHaveCount(10) // the ten lessons of Genres
    await expect(guessRegion(page).getByRole('radio', { name: 'Portrait', exact: true })).toBeVisible()
    await expect(page.getByRole('term')).toHaveCount(0)
    await expect(page.getByText(SETTINGS)).toHaveCount(0)
    const url = page.url()
    const html = await (await page.request.get(url)).text()
    expect(html, 'no camera setting in the guess-open page').not.toMatch(SETTINGS)
    await expect(guessRegion(page).getByRole('link')).toHaveCount(0) // no answer link before the guess
    await expectAccessibleInBothSchemes(page, 'Lightbox, guess open')

    // Submit with nothing picked: a message, and focus moves to the first radio.
    await page.waitForLoadState('networkidle')
    await guessRegion(page).getByRole('button', { name: 'Submit guess' }).click()
    await expect(guessRegion(page).getByRole('alert')).toHaveText('Pick a technique first.')
    await expect(guessRegion(page).getByRole('radio').first()).toBeFocused()

    // A wrong guess: Not this time, the guess, the answer as a link; the settings come back; no second guess.
    await guessRegion(page).getByRole('radio', { name: 'Street ethics' }).check()
    await guessRegion(page).getByRole('button', { name: 'Submit guess' }).click()
    await expect(guessRegion(page).getByText('Not this time.')).toBeVisible({ timeout: 30_000 })
    await expect(guessRegion(page)).toContainText('Your guess: Street ethics')
    await expect(guessRegion(page).getByRole('link', { name: 'Portrait' })).toHaveAttribute('href', '/learn/genres/portrait')
    await expect(guessRegion(page).getByRole('heading', { name: 'Guess the technique' })).toBeFocused()
    await expect(guessRegion(page).getByRole('radio')).toHaveCount(0)
    await expect(guessRegion(page).getByRole('button', { name: 'Submit guess' })).toHaveCount(0)
    await expect(page.getByRole('term').first()).toBeVisible()
    await expect(page.getByText('f/1.8')).toBeVisible()
    await expectAccessibleInBothSchemes(page, 'Lightbox, guess revealed')
    await page.goto(url) // a reload shows the stored verdict straight away
    await expect(guessRegion(page).getByText('Not this time.')).toBeVisible({ timeout: 30_000 })
    await expect(guessRegion(page).getByRole('radio')).toHaveCount(0)

    // ---- Dan guesses right on the same Shot: his guess is his own, not Anna's
    await dan.goto(`/boards/${id}?view=members#wall`)
    await dan.locator(`a[href^="${taggedPath}"]`).click()
    await expect(guessRegion(dan)).toBeVisible({ timeout: 30_000 })
    await expect(guessRegion(dan).getByRole('radio')).toHaveCount(10) // Anna's guess did not open or close anything for him
    await expect(dan.getByRole('term')).toHaveCount(0)
    await dan.waitForLoadState('networkidle')
    await guessRegion(dan).getByRole('radio', { name: 'Portrait', exact: true }).check()
    await guessRegion(dan).getByRole('button', { name: 'Submit guess' }).click()
    await expect(guessRegion(dan).getByText('Right.')).toBeVisible({ timeout: 30_000 })
    await expect(guessRegion(dan)).toContainText('Your guess: Portrait')
    await expect(guessRegion(dan).getByRole('link', { name: 'Portrait' })).toBeVisible()
    await expect(dan.getByText('f/1.8')).toBeVisible()

    // ---- Ben, the owner: no Guess on his own tagged Shot, settings visible, and nothing says anyone guessed
    await ben.goto(`/boards/${id}?view=members#wall`)
    await ben.locator(`a[href^="${taggedPath}"]`).click()
    await expect(ben.getByText('f/1.8')).toBeVisible({ timeout: 30_000 })
    await expect(ben.getByRole('heading', { name: 'Guess the technique' })).toHaveCount(0)
    expect(await ben.getByText(/guess/i).allTextContents(), 'nothing on the owner\'s lightbox mentions a guess').toEqual([]) // no Guess control, no verdict, no sign that anyone guessed
    await expectAccessibleInBothSchemes(ben, 'Lightbox, owner of a tagged Shot')
    await ben.goto(`/boards/${id}?view=members#wall`)
    expect(await ben.getByText(/guess/i).allTextContents(), 'not on the wall either').toEqual([])

    // ---- Untagged Shot: no Guess for another member
    await page.goto(`/boards/${id}?view=members#wall`)
    await wall(page).locator(`a[href^="${untaggedPath}"]`).click()
    await expect(page.getByText(`Shot by ${benName}`, { exact: true })).toBeVisible({ timeout: 30_000 })
    await expect(guessRegion(page)).toHaveCount(0)
    await expect(page.getByRole('heading', { name: 'Guess the technique' })).toHaveCount(0)

    // ---- A non-member cannot open the tagged Shot, with or without the board context: no Guess, no settings
    await expectShotGone(cleo, taggedPath!, [name])
    await expectShotGone(cleo, `${taggedPath}?from=board:${id}`)
    await expect(cleo.getByRole('heading', { name: 'Guess the technique' })).toHaveCount(0)
    await expect(cleo.getByText(SETTINGS)).toHaveCount(0)
    await expect(shotGone(cleo)).toBeVisible()
  } finally {
    await close()
  }
})
