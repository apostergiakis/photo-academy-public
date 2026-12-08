import { expect, test, type Page } from '@playwright/test'
import { expectAccessibleInBothSchemes } from './helpers/axe'
import {
  chooseTimer, clickUntil, closeDeckPicker, openDeckPicker, openSpin, promptReel, recentSpins, shootThis, spinAgainUntilNew, spinHeading, spinUntilLanded, spyOnGeolocation,
  sunCard, sunValues, twistReel, twistText,
} from './helpers/spin'
import { createUser } from './helpers/user'

// Spin flows that need no R2 bucket (PRD 4, ADR 0022), so CI runs them: the learner journey (steps 1 to 8, 14, 21 to 25 of
// the Spin Blueprint section 3), own decks, two-user isolation, the golden/blue hour card. Posting shots to a spin is in
// spin-shots.spec.ts (R2, local only); the exact-location inspection is in spin-location.spec.ts.
test.use({ actionTimeout: 45_000, launchOptions: { args: ['--disable-dev-shm-usage'] } }) // the e2e container's /dev/shm is 64 MB; a renderer can crash on it under load // the dev server compiles each route on first use
test.setTimeout(360_000)

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const h1 = (page: Page, name: string) => page.getByRole('heading', { level: 1, name })

test('Spin journey: first visit, default decks, spin, Spin again, twist on/off/on, 15 min, Shoot this, pinned Resume, Time\'s up', async ({ page }) => {
  await createUser(page)
  await openSpin(page)

  // 1. First visit: one line explains a spin, no spins yet, Subjects and Colours are already chosen.
  await expect(page.getByText('A spin picks one thing for you to photograph. Tap Spin, then go out and shoot it.')).toBeVisible()
  await expect(recentSpins(page).getByText(/^No spins yet\./)).toBeVisible()
  await expect(promptReel(page)).toContainText('Prompt · Subjects, Colours')
  await expect(promptReel(page)).toContainText('Your prompt lands here')
  await expect(sunCard(page)).toBeVisible()

  // 3. The deck picker: built-in decks with a one-line summary; the defaults are ticked.
  const changeDecks = page.getByRole('button', { name: 'Change decks' })
  await openDeckPicker(page)
  await expect(page.getByRole('checkbox', { name: /^Subjects/ })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: /^Colours/ })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: /^Modifiers/ })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: /^Textures/ })).not.toBeChecked()
  await expect(page.getByRole('checkbox', { name: /^Colours/ })).toHaveAccessibleName(/Hunt for one colour/) // the summary is part of the name
  await expectAccessibleInBothSchemes(page, 'spin: deck picker open')
  await closeDeckPicker(page)
  await expect(changeDecks).toBeFocused()
  await expectAccessibleInBothSchemes(page, 'spin: first visit, idle')

  // 4 + 5. Spin lands on a prompt; Spin again lands on another.
  const first = await spinUntilLanded(page)
  const second = await spinAgainUntilNew(page, first)
  expect(second).not.toBe(first)
  await expect(page.getByRole('button', { name: 'Shoot this', exact: true })).toBeEnabled()

  // 6. Add a twist, remove it, add it again; the landed prompt never changes.
  await page.getByRole('button', { name: /^Add a twist/ }).click()
  await expect(twistReel(page).locator('p')).toHaveCount(1, { timeout: 15_000 })
  await expect(twistReel(page)).toContainText('Twist · Modifiers')
  await expect(twistReel(page).getByRole('button', { name: 'Remove twist' })).toBeVisible()
  const firstTwist = await twistText(page)
  expect(firstTwist.length).toBeGreaterThan(0)
  await page.getByRole('button', { name: 'Remove twist' }).click()
  await expect(twistReel(page)).toHaveCount(0)
  await expect(page.getByRole('button', { name: /^Add a twist/ })).toBeFocused() // focus follows the control that replaced it
  await page.getByRole('button', { name: /^Add a twist/ }).click()
  await expect(twistReel(page).locator('p')).toHaveCount(1, { timeout: 15_000 })
  const twist = await twistText(page)
  await expect(promptReel(page).locator('p')).toHaveText(second)

  // 7. 15 min, Shoot this: the spin page shows prompt, twist, countdown and the empty frame slot.
  await chooseTimer(page, '15 min')
  await expectAccessibleInBothSchemes(page, 'spin: prompt and twist landed, 15 min chosen')
  const id = await shootThis(page)
  await expect(h1(page, second)).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText(`Twist: ${twist}`, { exact: true })).toBeVisible()
  await expect(page.getByRole('timer')).toHaveText(/^(14:\d\d|15:00) left$/)
  await expect(page.getByText(/^Spun Today, \d\d:\d\d$/)).toBeVisible()
  await expect(page.getByText('No shots yet. Go shoot it, then post your shots here.')).toBeVisible()
  await expect(page.getByRole('link', { name: 'Post shots to this spin' })).toBeVisible()
  await expectAccessibleInBothSchemes(page, 'spin page: timed spin, empty wall')

  // 8. Leave for Learn, tap Spin: the active spin is pinned at the top with its countdown and Resume.
  await page.goto('/learn')
  await page.getByRole('link', { name: 'Spin', exact: true }).click()
  await expect(spinHeading(page)).toBeVisible({ timeout: 60_000 })
  const active = page.getByRole('region', { name: 'Active spin' })
  await expect(active.getByRole('heading', { level: 2, name: second })).toBeVisible({ timeout: 30_000 })
  await expect(active).toContainText(twist)
  await expect(active.getByRole('timer')).toHaveText(/ left$/)
  await expect(recentSpins(page).getByRole('link', { name: new RegExp(`^${esc(second)}`) })).toBeVisible()
  await expect(recentSpins(page).getByText(/^Today · 15 min$/)).toBeVisible()
  await expect(page.getByText('Pick decks, spin, go shoot.')).toBeVisible() // no longer the first-visit line
  await page.waitForLoadState('networkidle')

  // The pinned card and a fresh result on one screen.
  await spinUntilLanded(page)
  await expectAccessibleInBothSchemes(page, 'spin: active spin pinned with a result')

  // 12. Resume opens the spin; when the clock passes the timer's end the countdown reads "Time's up" and posting stays.
  await active.getByRole('link', { name: 'Resume' }).click()
  await expect(page).toHaveURL(new RegExp(`/spin/${id}$`), { timeout: 30_000 })
  await expect(page.getByRole('timer')).toHaveText(/ left$/)
  await page.clock.setFixedTime(new Date(Date.now() + 16 * 60_000)) // 15 min timer + 1; only the browser clock moves
  await expect(page.getByRole('timer')).toHaveText("Time's up", { timeout: 15_000 })
  await expect(page.getByRole('link', { name: 'Post shots to this spin' })).toBeVisible()
  await expectAccessibleInBothSchemes(page, "spin page: Time's up")
})

test.describe('reduced motion', () => {
  test.use({ contextOptions: { reducedMotion: 'reduce' } })

  test('Find the Lesson in the Wild: the prompt links to its lesson; the result lands without the reel', async ({ page }) => {
    await createUser(page)
    await openSpin(page)
    await openDeckPicker(page)
    await page.getByRole('checkbox', { name: /^Subjects/ }).uncheck()
    await page.getByRole('checkbox', { name: /^Colours/ }).uncheck()
    await expect(page.getByText('Twist decks only add a twist. Choose a prompt deck to spin.').first()).toBeVisible() // no prompt deck blocks Spin
    await page.getByRole('checkbox', { name: /^Find the Lesson in the Wild/ }).check()
    await closeDeckPicker(page)
    await expect(promptReel(page)).toContainText('Prompt · Find the Lesson in the Wild')

    const prompt = await spinUntilLanded(page)
    expect(prompt.length).toBeGreaterThan(0) // wording is generated or authored per lesson (G4); the link is the contract
    await expect(page.getByRole('status').filter({ hasText: `Your prompt: ${prompt}.` })).toHaveCount(1) // announced to screen readers
    const link = page.getByRole('link', { name: 'Open the lesson' })
    await expect(link).toHaveAttribute('href', /^\/learn\/[^/]+\/[^/]+$/)
    await link.click()
    await expect(page).toHaveURL(/\/learn\/[^/]+\/[^/]+$/, { timeout: 60_000 })
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible({ timeout: 30_000 })
  })
})

// Own decks (journey 21 to 23) and two-user isolation (25).
const NEIGHBOURHOOD = 'Things in my neighbourhood'
const THREE = ['A shop sign', 'Someone waiting', 'A very old wall']

/** Creates a prompt deck through the New deck form and adds `prompts`; ends on its editor. Returns the deck id. */
async function createDeckWith(page: Page, name: string, prompts: string[]): Promise<string> {
  await page.goto('/spin/decks')
  await expect(h1(page, 'Your decks')).toBeVisible({ timeout: 60_000 })
  await page.waitForLoadState('networkidle')
  await clickUntil(() => page.getByRole('button', { name: 'New deck' }).click(), () => expect(page.getByLabel('Deck name')).toBeVisible({ timeout: 5_000 }))
  await page.getByLabel('Deck name').fill(name)
  await page.getByRole('button', { name: 'Create deck' }).click()
  await expect(page).toHaveURL(/\/spin\/decks\/[0-9a-f-]{36}$/, { timeout: 60_000 })
  await expect(h1(page, name)).toBeVisible({ timeout: 30_000 })
  await page.waitForLoadState('networkidle')
  for (const [i, text] of prompts.entries()) {
    await page.getByLabel('New prompt').fill(text)
    await page.getByRole('button', { name: 'Add', exact: true }).click()
    await expect(page.getByRole('listitem').filter({ hasText: text })).toBeVisible({ timeout: 30_000 })
    await expect(page.getByText(`Prompt deck · ${i + 1} prompt${i === 0 ? '' : 's'}`)).toBeVisible({ timeout: 30_000 })
  }
  return page.url().split('/').pop()!
}

test('Own decks: create with prompts, spin from it, copy a built-in deck and edit the copy, delete keeps the past spin', async ({ page }) => {
  await createUser(page)

  // 21 + 22. Create "Things in my neighbourhood" with three prompts.
  await page.goto('/spin/decks')
  await expect(h1(page, 'Your decks')).toBeVisible({ timeout: 60_000 })
  await expect(page.getByText('No decks of your own yet.')).toBeVisible()
  await page.waitForLoadState('networkidle')
  await expectAccessibleInBothSchemes(page, 'decks: list, no own decks')
  await clickUntil(() => page.getByRole('button', { name: 'New deck' }).click(), () => expect(page.getByLabel('Deck name')).toBeVisible({ timeout: 5_000 }))
  await expectAccessibleInBothSchemes(page, 'decks: New deck form open')
  const deckId = await createDeckWith(page, NEIGHBOURHOOD, THREE)
  await expectAccessibleInBothSchemes(page, 'deck editor with three prompts')

  // 23. Spin from the new deck alone: its prompts come up in the reel, and a saved spin keeps the prompt.
  await openSpin(page)
  await openDeckPicker(page)
  const own = page.getByRole('checkbox', { name: new RegExp(`^${NEIGHBOURHOOD}`) })
  await expect(own).toHaveAccessibleName(/Your deck · 3 prompts/)
  await expect(own).not.toBeChecked()
  await page.getByRole('checkbox', { name: /^Subjects/ }).uncheck()
  await page.getByRole('checkbox', { name: /^Colours/ }).uncheck()
  await own.check()
  await closeDeckPicker(page)
  await expect(promptReel(page)).toContainText(`Prompt · ${NEIGHBOURHOOD}`)
  const drawn = [await spinUntilLanded(page)]
  drawn.push(await spinUntilLanded(page))
  for (const text of drawn) expect(THREE).toContain(text)
  const spunFromOwn = drawn[1]!
  await shootThis(page)
  await expect(h1(page, spunFromOwn)).toBeVisible({ timeout: 30_000 })

  // Copy the built-in Colours deck and edit one prompt of the copy; the built-in is unchanged.
  await page.goto('/spin/decks')
  await expect(h1(page, 'Your decks')).toBeVisible({ timeout: 60_000 })
  await page.waitForLoadState('networkidle')
  const builtin = page.getByRole('region', { name: 'Built-in decks' }).getByRole('listitem').filter({ hasText: /Hunt for one colour/ })
  const meta = (await builtin.getByText(/^Prompt deck · \d+ prompts$/).innerText()).trim()
  await expectAccessibleInBothSchemes(page, 'decks: list with an own deck')
  await clickUntil(() => page.getByRole('button', { name: 'Copy Colours', exact: true }).click(), () => expect(page).toHaveURL(/\/spin\/decks\/[0-9a-f-]{36}$/, { timeout: 5_000 }))
  await expect(h1(page, 'Colours')).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText(meta, { exact: true })).toBeVisible() // same prompts as the built-in
  await page.waitForLoadState('networkidle')
  await page.getByRole('button', { name: 'Edit Something red', exact: true }).click()
  await page.getByLabel('Edit Something red', { exact: true }).fill('Something vermilion')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.getByRole('listitem').filter({ hasText: 'Something vermilion' })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByText('Something red', { exact: true })).toHaveCount(0)

  await page.goto('/spin/decks')
  const ownList = page.getByRole('region', { name: 'Your decks' }).getByRole('listitem')
  await expect(ownList).toHaveCount(2, { timeout: 30_000 })
  await expect(ownList.filter({ hasText: NEIGHBOURHOOD })).toHaveCount(1)
  await expect(builtin.getByText(meta, { exact: true })).toBeVisible()

  // Delete the neighbourhood deck: the spin made from it stays readable.
  await page.goto(`/spin/decks/${deckId}`)
  await expect(h1(page, NEIGHBOURHOOD)).toBeVisible({ timeout: 60_000 })
  await page.waitForLoadState('networkidle')
  await clickUntil(() => page.getByRole('button', { name: 'Delete deck', exact: true }).click(), () => expect(page.getByRole('group').getByRole('button', { name: 'Delete deck', exact: true })).toBeVisible({ timeout: 5_000 }))
  await expectAccessibleInBothSchemes(page, 'deck editor: delete confirmation open')
  await page.getByRole('group').getByRole('button', { name: 'Delete deck', exact: true }).click()
  await expect(page).toHaveURL(/\/spin\/decks\?deleted=1$/, { timeout: 60_000 })
  await expect(page.getByRole('status').filter({ hasText: 'Deck deleted.' })).toBeVisible()
  await page.goto('/spin')
  await expect(recentSpins(page).getByRole('link', { name: new RegExp(`^${esc(spunFromOwn)}`) })).toBeVisible({ timeout: 60_000 })
  await page.getByRole('link', { name: new RegExp(`^${esc(spunFromOwn)}`) }).click()
  await expect(h1(page, spunFromOwn)).toBeVisible({ timeout: 30_000 })
})

test('A second learner sees none of the first learner\'s spins or decks', async ({ page, browser }, testInfo) => {
  await createUser(page)
  const deckId = await createDeckWith(page, 'Only for the first learner', ['A private prompt'])
  await openSpin(page)
  const prompt = await spinUntilLanded(page)
  const spinId = await shootThis(page)
  await expect(h1(page, prompt)).toBeVisible({ timeout: 30_000 })

  const other = await browser.newContext({ ...testInfo.project.use })
  try {
    const second = await other.newPage()
    await createUser(second)
    await openSpin(second)
    await expect(recentSpins(second).getByText(/^No spins yet\./)).toBeVisible()
    await expect(recentSpins(second).getByRole('link')).toHaveCount(0)
    await expect(second.getByRole('region', { name: 'Active spin' })).toHaveCount(0)
    await openDeckPicker(second)
    await expect(second.getByRole('checkbox', { name: /^Only for the first learner/ })).toHaveCount(0)

    await second.goto(`/spin/${spinId}`)
    await expect(h1(second, 'Spin not found')).toBeVisible({ timeout: 60_000 })
    await expect(second.getByText(prompt)).toHaveCount(0)
    await expectAccessibleInBothSchemes(second, 'spin not found')

    await second.goto(`/spin/decks/${deckId}`)
    await expect(h1(second, 'Deck not found')).toBeVisible({ timeout: 60_000 })
    await expect(second.getByText('A private prompt')).toHaveCount(0)
    await second.goto('/spin/decks')
    await expect(second.getByText('No decks of your own yet.')).toBeVisible({ timeout: 60_000 })
    await expect(second.getByText('Only for the first learner')).toHaveCount(0)
  } finally {
    await other.close()
  }
})

// Golden/blue hour card (S9). The browser zone is pinned so the result is deterministic.
test.describe('golden and blue hour card', () => {
  test.use({ timezoneId: 'Asia/Tokyo' })

  test('shows approx. times for the browser timezone with no location request, and keeps working with the network off', async ({ page, context }) => {
    const geoCalls = await spyOnGeolocation(page)
    await createUser(page)
    await openSpin(page)
    const card = sunCard(page)
    await expect(card).toContainText('approx.')
    await expect(card).toContainText("Approx. for Tokyo (Asia), from your browser's timezone.")
    const tokyo = await sunValues(card)
    expect(tokyo).toHaveLength(4)
    for (const v of tokyo) expect(v).toMatch(/^\d\d:\d\d–\d\d:\d\d$|^None today$/)
    expect(await geoCalls(), 'no permission prompt: the card never asks for the position on load').toBe(0)
    await expectAccessibleInBothSchemes(page, 'golden hour card: browser timezone result')

    // Network off: picking another zone still recomputes, and Save says it needs a connection.
    const requests: string[] = []
    page.on('request', (r) => requests.push(`${r.method()} ${r.url()}`))
    await context.setOffline(true)
    await page.getByRole('button', { name: 'Change timezone' }).click()
    await page.getByLabel('Timezone', { exact: true }).selectOption('America/Los_Angeles')
    await expect(card).toContainText('Times updated for Los Angeles (America).')
    await expect(card).toContainText('Approx. for Los Angeles (America), picked for this visit.')
    const la = await sunValues(card)
    expect(la).not.toEqual(tokyo)
    await expectAccessibleInBothSchemes(page, 'golden hour card: zone picker open, offline')
    await page.getByRole('button', { name: 'Save as my home zone' }).click()
    await expect(card.getByRole('alert')).toContainText("You're offline, so your home zone wasn't saved. Times still work.")
    expect(await sunValues(card)).toEqual(la) // the alert does not disturb the times
    expect(requests, 'the card made no network request while offline').toEqual([])
    await context.setOffline(false)
  })

  test('Change timezone, Save as my home zone, reload keeps it, Clear returns to the browser timezone', async ({ page }) => {
    await createUser(page)
    await openSpin(page)
    const card = sunCard(page)
    await page.getByRole('button', { name: 'Change timezone' }).click()
    await page.getByLabel('Timezone', { exact: true }).selectOption('America/New_York')
    await expect(card).toContainText('Approx. for New York (America), picked for this visit.')

    // A pick alone is for this visit: a reload forgets it.
    await page.reload()
    await expect(card).toContainText("from your browser's timezone", { timeout: 60_000 })

    await page.getByRole('button', { name: 'Change timezone' }).click()
    await page.getByLabel('Timezone', { exact: true }).selectOption('America/New_York')
    await page.getByRole('button', { name: 'Save as my home zone' }).click()
    await expect(card).toContainText('Saved. New York (America) is your home zone.', { timeout: 30_000 })
    await page.reload()
    await expect(card).toContainText('Approx. for New York (America), your home zone.', { timeout: 60_000 })

    await page.getByRole('button', { name: 'Change timezone' }).click()
    await page.getByRole('button', { name: 'Clear home zone' }).click()
    await expect(card).toContainText("Home zone cleared. Times follow your browser's timezone.", { timeout: 30_000 })
    await page.reload()
    await expect(card).toContainText("Approx. for Tokyo (Asia), from your browser's timezone.", { timeout: 60_000 })
  })
})
