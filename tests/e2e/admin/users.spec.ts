import { expect as baseExpect, test, type Browser, type Page } from '@playwright/test'
import { expectNoAxeViolations, expectNoHorizontalScroll } from '../helpers/axe'
import { configureBoardsSpec, hydrated } from '../boards/helpers'
import { createUser, newPassword, newUsername } from '../helpers/user'

const expect = baseExpect.configure({ timeout: 30_000 })

// Admin E2E (PRD 8, subtask 4.5; journey 1-9). One serial journey per project width: the owner as admin manages one
// account the test itself creates, and deletes only that account. Every assertion is made in a signed-in or
// signed-out browser; the service role is never used (the admin flag is set through local Studio SQL, as in
// community.spec.ts). States and copy live in unit tests; this proves the real browser path.
configureBoardsSpec({ needsR2: false })

/** Makes one test user admin through the local Studio SQL endpoint (see community.spec.ts). */
async function makeAdmin(username: string) {
  if (!/^[a-z0-9_]{3,20}$/.test(username)) throw new Error('unexpected username shape')
  const query = `update public.profiles set is_admin = true where id = (select id from auth.users where email = '${username}@users.invalid') returning id`
  const bases = [process.env.E2E_PG_META_URL, 'http://host.docker.internal:54323', 'http://127.0.0.1:54323'].filter((b): b is string => !!b)
  for (const base of bases) {
    try {
      const res = await fetch(`${base}/api/platform/pg-meta/default/query`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ query }), signal: AbortSignal.timeout(10_000) })
      if (res.ok && ((await res.json()) as unknown[]).length === 1) return
    } catch {
      // try the next base
    }
  }
  throw new Error('Could not make the test user admin: the local Studio SQL endpoint (:54323) is unreachable. Set E2E_PG_META_URL.')
}

/** A fresh signed-out browser context (the "other person's phone"). */
async function freshPage(browser: Browser, page: Page): Promise<Page> {
  const context = await browser.newContext({ viewport: page.viewportSize() ?? undefined })
  return context.newPage()
}

async function submitSignIn(page: Page, username: string, password: string) {
  await page.goto('/login')
  await page.getByLabel('Username', { exact: true }).fill(username)
  await page.getByLabel('Password', { exact: true }).fill(password)
  const posted = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes('/login'))
  await page.getByRole('button', { name: 'Sign in' }).click()
  await posted
}

/** Signs in and expects to land on /learn. */
async function signInWorks(page: Page, username: string, password: string) {
  await submitSignIn(page, username, password)
  await expect(page).toHaveURL(/\/learn$/, { timeout: 60_000 })
}

/** Signs in and expects to be refused: still on /login, never on /learn. */
async function signInRefused(page: Page, username: string, password: string) {
  await submitSignIn(page, username, password)
  await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible()
  await expect(page).toHaveURL(/\/login/)
  await expect(page).not.toHaveURL(/\/learn/)
}

test('Admin users: manage, sign in as, reset, rename, disable, enable, delete, reset own password', async ({ page, browser }) => {
  const admin = await createUser(page)
  await makeAdmin(admin.username)
  const friendPage = await freshPage(browser, page)
  await createUser(friendPage)

  const pageStatus = page.locator('#admin-users-status')
  const row = (name: string) => page.getByRole('listitem', { name: new RegExp(`^${name}`) })
  const accountsHeading = page.getByRole('heading', { level: 2, name: 'Accounts' })

  // ---- 1-2: Me shows Manage users under Admin; the list loads; a non-admin gets the not-found page
  await page.goto('/me')
  await page.getByRole('region', { name: 'Admin' }).getByRole('link', { name: 'Manage users' }).click()
  await expect(page).toHaveURL(/\/admin\/users$/)
  await expect(page.getByRole('heading', { level: 1, name: 'Manage users' })).toBeVisible()
  await hydrated(page.getByRole('button', { name: 'Create account' }))
  await expect(row(admin.username)).toContainText('Admin')
  await expectNoAxeViolations(page, 'admin users')
  await expectNoHorizontalScroll(page, 'admin users')

  await friendPage.goto('/admin/users')
  await expect(friendPage.getByRole('heading', { level: 1, name: 'Page not found' })).toBeVisible()
  await friendPage.context().close()

  // ---- 3: create an account, then sign in as it elsewhere
  let name = newUsername()
  let password = newPassword()
  const create = page.getByRole('region', { name: 'Create account' })
  await create.getByRole('textbox', { name: 'Username' }).fill(name)
  await create.getByLabel('Password', { exact: true }).fill(password)
  await create.getByRole('button', { name: 'Create account' }).click()
  await expect(page.locator('#admin-create-status')).toContainText(`Account created for ${name}.`)
  await expect(row(name)).toContainText('Active')
  const other = await freshPage(browser, page)
  await signInWorks(other, name, password)
  await other.context().close()

  // ---- 4: reset the password; the old one fails, the new one works
  const oldPassword = password
  password = newPassword()
  await row(name).getByRole('button', { name: `Reset password for ${name}` }).click()
  await page.getByRole('form', { name: `Reset password for ${name}` }).getByLabel('New password').fill(password)
  await page.getByRole('button', { name: 'Set password', exact: true }).click()
  await expect(pageStatus).toContainText(`New password set for ${name}.`)
  const phone = await freshPage(browser, page)
  await signInRefused(phone, name, oldPassword)
  await signInWorks(phone, name, password)
  await phone.context().close()

  // ---- 5: rename; only the new username signs in
  const oldName = name
  name = newUsername()
  await row(oldName).getByRole('button', { name: `Rename ${oldName}` }).click()
  await page.getByRole('textbox', { name: 'New username' }).fill(name)
  await page.getByRole('button', { name: 'Save username', exact: true }).click()
  await expect(pageStatus).toContainText(`is now ${name}. Tell them their new username`)
  await expect(row(name)).toBeVisible()
  const renamed = await freshPage(browser, page)
  await signInRefused(renamed, oldName, password)
  await signInWorks(renamed, name, password)
  await renamed.context().close()

  // ---- 6: disable refuses sign-in, enable restores it
  await row(name).getByRole('button', { name: `Disable ${name}` }).click()
  await page.getByRole('button', { name: 'Disable account', exact: true }).click()
  await expect(pageStatus).toContainText('is disabled.')
  await expect(row(name)).toContainText('Disabled')
  const banned = await freshPage(browser, page)
  await signInRefused(banned, name, password)
  await row(name).getByRole('button', { name: `Enable ${name}` }).click()
  await expect(pageStatus).toContainText('is enabled.')
  await expect(row(name)).toContainText('Active')
  await signInWorks(banned, name, password)
  await banned.context().close()

  // ---- 8: the admin row has no Disable, Enable or Delete
  const adminRow = row(admin.username)
  await expect(adminRow.getByRole('button', { name: /^(Disable|Enable|Delete)/ })).toHaveCount(0)
  await expect(adminRow.getByText('Admin accounts cannot be disabled or deleted.')).toBeVisible()

  // ---- 7: delete the throwaway account (it has no uploads)
  const del = row(name).getByRole('button', { name: `Delete ${name}` })
  await del.click()
  const dialog = page.getByRole('dialog', { name: `Delete ${name}?` })
  const confirm = dialog.getByRole('button', { name: 'Delete account', exact: true })
  const field = dialog.getByRole('textbox', { name: `Type ${name} to confirm` })
  await expect(field).toBeFocused()
  await expect(confirm).toHaveAttribute('aria-disabled', 'true')
  await expect(dialog.getByText(/Boards? they created/)).toBeVisible()
  await field.fill(name.toUpperCase())
  await expect(confirm).toHaveAttribute('aria-disabled', 'true')
  await field.fill(name)
  await expect(confirm).not.toHaveAttribute('aria-disabled', 'true')
  await expectNoAxeViolations(page, 'delete dialog open')
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(del).toBeFocused()

  await del.click()
  await dialog.getByRole('textbox', { name: `Type ${name} to confirm` }).fill(name)
  await confirm.click()
  await expect(pageStatus).toContainText(`Deleted ${name}.`)
  await expect(accountsHeading).toBeFocused()
  await expect(row(name)).toHaveCount(0)
  const gone = await freshPage(browser, page)
  await signInRefused(gone, name, password)
  await gone.context().close()

  // ---- last: the admin resets their own password and is sent to /login; only the new one works
  const adminOld = admin.password
  const adminNew = newPassword()
  await adminRow.getByRole('button', { name: `Reset password for ${admin.username}` }).click()
  await page.getByRole('form', { name: `Reset password for ${admin.username}` }).getByLabel('New password').fill(adminNew)
  await page.getByRole('button', { name: 'Set password', exact: true }).click()
  await expect(page).toHaveURL(/\/login/, { timeout: 60_000 })
  await signInRefused(page, admin.username, adminOld)
  await signInWorks(page, admin.username, adminNew)
})
