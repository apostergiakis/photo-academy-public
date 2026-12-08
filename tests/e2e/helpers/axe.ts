import AxeBuilder from '@axe-core/playwright'
import { expect, type Page } from '@playwright/test'

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']
// Cast: @axe-core/playwright resolves its own playwright-core, whose Page type differs nominally from ours.
type AxePage = ConstructorParameters<typeof AxeBuilder>[0]['page']

/** Fails with the axe violations (WCAG 2.2 AA) of the current page; `label` says which screen or state. */
export async function expectNoAxeViolations(page: Page, label?: string): Promise<void> {
  // A sheet that is still fading in blends its text with the page behind it, which axe reads as low contrast.
  await page.evaluate(() =>
    Promise.all(
      document
        .getAnimations()
        .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
        .map((a) => a.finished.catch(() => undefined)),
    ),
  )
  const { violations } = await new AxeBuilder({ page: page as unknown as AxePage }).withTags(TAGS).analyze()
  expect(violations, label).toEqual([])
}

/** Fails when the page scrolls sideways at the current viewport. */
export async function expectNoHorizontalScroll(page: Page, label?: string): Promise<void> {
  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)
  expect(fits, label).toBe(true)
}

/** axe and no sideways scroll on the current screen, in light then dark (scheme via `emulateMedia`; "System" follows it). */
export async function expectAccessibleInBothSchemes(page: Page, label: string): Promise<void> {
  await expect(page).toHaveTitle(/.+/, { timeout: 30_000 }) // Next streams <title> in after a client navigation
  // Colours transition on a scheme change; axe sampled mid-transition reads a blend (4.04:1 once), not the real pair.
  await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important }' })
  for (const scheme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: scheme })
    await expectNoAxeViolations(page, `${label} ${scheme}`)
    await expectNoHorizontalScroll(page, `${label} ${scheme}`)
  }
  await page.emulateMedia({ colorScheme: 'light' })
}
