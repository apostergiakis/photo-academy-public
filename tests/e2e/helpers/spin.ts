import { expect, type Locator, type Page } from '@playwright/test'

// Shared by the Spin specs (spin.spec.ts, spin-location.spec.ts, spin-shots.spec.ts). Names come from the S4 to S9
// design specs and SPIN_COPY / DECK_COPY / SUN_COPY.

export const spinHeading = (page: Page) => page.getByRole('heading', { level: 1, name: 'Spin a challenge' })
export const promptReel = (page: Page) => page.getByRole('group', { name: 'Prompt reel' })
export const twistReel = (page: Page) => page.getByRole('group', { name: 'Twist reel' })
export const sunCard = (page: Page) => page.getByRole('region', { name: 'Golden and blue hour' })
export const spinAgainButton = (page: Page) => page.getByRole('button', { name: 'Spin again', exact: true })
export const recentSpins = (page: Page) => page.getByRole('region', { name: 'Recent spins' })

/** Opens /spin and waits until the spinner and the sun card have hydrated (a click before hydration is lost on a loaded dev server). */
export async function openSpin(page: Page) {
  await page.goto('/spin')
  await expect(spinHeading(page)).toBeVisible({ timeout: 60_000 })
  await expect(page.getByRole('button', { name: 'Change timezone' })).toBeVisible({ timeout: 30_000 })
  await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => undefined) // a sync poll can keep the page busy; hydration is already shown
}

/** Presses Spin (or Spin again) until a prompt has landed and returns its text. */
export async function spinUntilLanded(page: Page): Promise<string> {
  await expect(async () => {
    await page.getByRole('button', { name: /^Spin( again)?$/ }).click()
    // A discrete click re-renders before it resolves, so "Spin again" and enabled means the reel has landed.
    await expect(spinAgainButton(page)).toBeVisible({ timeout: 8_000 })
    await expect(spinAgainButton(page)).not.toHaveAttribute('aria-disabled', 'true', { timeout: 8_000 })
  }).toPass({ timeout: 60_000 })
  await expect(promptReel(page).locator('p')).toHaveCount(1, { timeout: 15_000 })
  return (await promptReel(page).locator('p').innerText()).trim()
}

/** Spins until the landed prompt differs from `not` (the pool is large, so this takes one or two spins). */
export async function spinAgainUntilNew(page: Page, not: string): Promise<string> {
  for (let i = 0; i < 6; i++) {
    const text = await spinUntilLanded(page)
    if (text !== not) return text
  }
  throw new Error('six spins in a row landed the same prompt')
}

/** The text of the landed twist reel. */
export const twistText = async (page: Page) => (await twistReel(page).locator('p').innerText()).trim()

/** Ticks a timer chip. The radio is visually replaced by its label, so click the label by text. */
export async function chooseTimer(page: Page, label: 'Off' | '15 min' | '1 hour' | 'Today') {
  await page.getByRole('group', { name: 'Timer' }).getByText(label, { exact: true }).click()
  await expect(page.getByLabel(label, { exact: true })).toBeChecked()
}

/** Presses Shoot this and waits for the new spin's page; returns its id. */
export async function shootThis(page: Page): Promise<string> {
  await page.getByRole('button', { name: 'Shoot this', exact: true }).click()
  await expect(page).toHaveURL(/\/spin\/[0-9a-f-]{36}$/, { timeout: 60_000 })
  return page.url().split('/').pop()!
}

/** Counts calls to navigator.geolocation (get and watch) in this page; install before navigating. */
export async function spyOnGeolocation(page: Page): Promise<() => Promise<number>> {
  await page.addInitScript(() => {
    const w = window as unknown as { __geoCalls: number }
    w.__geoCalls = 0
    const geo = navigator.geolocation as unknown as Record<string, (...args: unknown[]) => unknown>
    for (const m of ['getCurrentPosition', 'watchPosition']) {
      const original = geo[m]!.bind(navigator.geolocation)
      geo[m] = (...args) => {
        w.__geoCalls++
        return original(...args)
      }
    }
  })
  return () => page.evaluate(() => (window as unknown as { __geoCalls: number }).__geoCalls)
}

/** The Evening/Morning window values shown on the sun card, in page order. */
export const sunValues = (card: Locator) => card.getByRole('definition').allTextContents()

/** Clicks until `expected` holds: a click before hydration is lost on a loaded dev server. */
export async function clickUntil(click: () => Promise<void>, expected: () => Promise<void>) {
  await expect(async () => {
    await click()
    await expected()
  }).toPass({ timeout: 90_000 })
}

/** Opens the deck picker (the Change decks disclosure). */
export const openDeckPicker = (page: Page) =>
  clickUntil(() => page.getByRole('button', { name: 'Change decks' }).click(), () => expect(page.getByRole('checkbox', { name: /^Subjects/ })).toBeVisible({ timeout: 5_000 }))

/** Closes the picker with its Done button (the sun card has its own Done). */
export const closeDeckPicker = (page: Page) => page.locator('#deck-picker').getByRole('button', { name: 'Done', exact: true }).click()
