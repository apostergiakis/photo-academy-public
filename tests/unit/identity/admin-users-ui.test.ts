import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { AdminActionState } from '@/domains/identity/domain/admin-accounts'
import { ReviewReportsLink } from '@/domains/shots/ui/ReviewReportsLink'
import UsersError from '@/app/(app)/admin/users/error'
import UsersLoading from '@/app/(app)/admin/users/loading'

// A3 (4.3) admin users UI, as the server renders it. The repo has NO DOM library (no jsdom, no Testing Library; adding one
// is a dependency change that needs the owner), so this follows admin-review-ui.test.ts: renderToStaticMarkup, with a TEST SEAM
// `initial` standing in for what a click or a server answer would produce. Clicks, focus moves, Escape, offline and "one panel
// at a time" on click are NOT provable here: the verifier checks them by hand (spec 4 and 9) and 4.5 covers the flow.
//
// PINNED CONTRACT (spec names; where the spec leaves a name open, this file chooses)
//   ui/AccountList.tsx (client) named export AccountList(props: {
//       accounts: (AdminAccount & { shotCount: number })[]     the page merges counts in (0 when absent)
//       now: string                                            ISO render time; Disabled = bannedUntil set and later than now
//       actions: { resetPassword, renameAccount, disableAccount, enableAccount }   each (prev, formData) => Promise<AdminActionState>
//       initial?: { open?: { userId, panel: 'reset' | 'rename' | 'disable' }          panel already open
//                   pending?: { userId, panel: 'reset' | 'rename' | 'disable' | 'enable' }   that submit in flight
//                   result?: { userId, rowUsername: string | null, state: AdminActionState } last action result }
//     Renders the page status line (#admin-users-status), the Accounts h2 and list, and the panels. It sorts (A-Z, null last).
//     Form fields posted: userId (hidden) plus password (reset) / username (rename).
//   ui/CreateAccountForm.tsx (client) named export CreateAccountForm({ action, initial? }: { action; initial?: { state?:
//       AdminActionState; pending?: boolean; username?: string } }). Posts username and password.
//   ui/ManageUsersLink.tsx (server) named export ManageUsersLink(), no props.
//   app/(app)/admin/users/{error,loading}.tsx default exports.
const action = async (): Promise<AdminActionState> => ({ status: 'idle' })
const actions = { resetPassword: action, renameAccount: action, disableAccount: action, enableAccount: action }
const ADMIN = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const MARIA = '11111111-1111-4111-8111-111111111111'
const NIKOS = '22222222-2222-4222-8222-222222222222'
const NONE = '33333333-3333-4333-8333-333333333333'
const NOW = '2026-10-19T12:00:00Z'
const base = { createdAt: '2026-10-17T23:30:00Z', lastSignInAt: null, bannedUntil: null, isAdmin: false, shotCount: 0 }
const accounts: ComponentProps<typeof import('@/domains/identity/ui/AccountList').AccountList>['accounts'] = [
  { ...base, userId: NIKOS, username: 'nikos', bannedUntil: '2126-10-19T00:00:00Z', shotCount: 7 },
  { ...base, userId: MARIA, username: 'maria', lastSignInAt: '2026-10-18T09:00:00Z', shotCount: 3 },
  { ...base, userId: ADMIN, username: 'apo', isAdmin: true, shotCount: 12 },
  { ...base, userId: NONE, username: null },
]

const { AccountList } = await import('@/domains/identity/ui/AccountList')
const { CreateAccountForm } = await import('@/domains/identity/ui/CreateAccountForm')
const { ManageUsersLink } = await import('@/domains/identity/ui/ManageUsersLink')
type ListProps = ComponentProps<typeof AccountList>
const list = (initial?: ListProps['initial'], rows = accounts) =>
  renderToStaticMarkup(createElement(AccountList, { accounts: rows, now: NOW, actions, initial }))
const create = (initial?: ComponentProps<typeof CreateAccountForm>['initial']) =>
  renderToStaticMarkup(createElement(CreateAccountForm, { action, initial }))

const decode = (s: string) => s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
const strip = (html: string) => decode(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()
const attr = (tag: string, name: string) => new RegExp(`\\s${name}(?:="([^"]*)")?(?=[\\s>/])`, 'i').exec(tag)?.[1] ?? (new RegExp(`\\s${name}(?=[\\s>/])`, 'i').test(tag) ? '' : null)
const tags = (html: string, name: string) => [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, 'g'))].map((m) => decode(m[0]))
const byId = (html: string, id: string) => {
  const m = new RegExp(`<(\\w+)\\b[^>]*\\bid="${id}"[^>]*>([\\s\\S]*?)</\\1>`).exec(html)
  return m ? strip(m[2] ?? '') : null
}
/** The button whose aria-label (or text, when it has none) is `name`: its opening tag and visible text. */
const button = (html: string, name: string) =>
  [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)]
    .map((m) => ({ tag: `<button${decode(m[1] ?? '')}>`, text: strip(m[2] ?? '') }))
    .find((b) => (attr(b.tag, 'aria-label') ?? b.text) === name)
const buttonNames = (html: string) => [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map((m) => attr(`<button${decode(m[1] ?? '')}>`, 'aria-label') ?? strip(m[2] ?? ''))
/** The <li aria-labelledby> row of one account. */
const row = (html: string, id: string) => {
  const starts = [...html.matchAll(/<li\b[^>]*aria-labelledby=/g)].map((m) => m.index ?? 0)
  const slices = starts.map((at, i) => html.slice(at, starts[i + 1] ?? html.length))
  return slices.find((s) => s.includes(`id="account-${id}-name"`)) ?? ''
}
const input = (html: string, id: string) => tags(html, 'input').find((t) => attr(t, 'id') === id) ?? ''
const inputByLabel = (html: string, label: string) => {
  const id = new RegExp(`<label\\b[^>]*for="([^"]+)"[^>]*>\\s*${label}\\s*</label>`).exec(html)?.[1]
  return { id: id ?? '', tag: id ? input(html, id) : '' }
}
const panelOf = (html: string, id: string) => new RegExp(`<form\\b[^>]*id="account-${id}-panel"[\\s\\S]*?</form>`).exec(html)?.[0] ?? ''
const err = (code: Extract<AdminActionState, { status: 'error' }>['code'], message: string): AdminActionState => ({ status: 'error', code, message })

describe('AccountList: structure and data', () => {
  it('has the Accounts h2, a status line that is empty at rest, and a list named by that heading', () => {
    const html = list()
    expect(byId(html, 'admin-accounts-heading')).toBe('Accounts')
    expect(html).toMatch(/<h2\b[^>]*id="admin-accounts-heading"/)
    expect(html).toMatch(/<ul\b[^>]*aria-labelledby="admin-accounts-heading"/)
    const status = /<p\b[^>]*id="admin-users-status"[^>]*>([\s\S]*?)<\/p>/.exec(html)
    expect(status).not.toBeNull()
    expect(attr(status![0], 'role')).toBe('status')
    expect(attr(status![0], 'aria-atomic')).toBe('true')
    expect(strip(status![1] ?? '')).toBe('')
  })

  it('lists one li per account, sorted by username A-Z with a null username last, each named by its h3', () => {
    const html = list()
    expect([...html.matchAll(/<li\b[^>]*aria-labelledby="account-([^"]+)-name"/g)].map((m) => m[1])).toEqual([ADMIN, MARIA, NIKOS, NONE])
    expect(html).toMatch(new RegExp(`<h3\\b[^>]*id="account-${MARIA}-name"`))
    expect(byId(row(html, MARIA), `account-${MARIA}-name`)).toBe('maria')
  })

  it('shows the Admin badge and a hidden ", admin" in the admin row name only', () => {
    const html = list()
    const adminName = byId(row(html, ADMIN), `account-${ADMIN}-name`)
    expect(adminName).toContain('apo')
    expect(adminName).toContain('Admin')
    expect(adminName).toMatch(/,\s*admin/)
    expect(strip(row(html, MARIA))).not.toMatch(/\bAdmin\b/)
  })

  it('shows Active or Disabled from bannedUntil against now (a past ban is Active)', () => {
    const html = list()
    expect(strip(row(html, MARIA))).toContain('Active')
    expect(strip(row(html, NIKOS))).toContain('Disabled')
    const past = list(undefined, [{ ...accounts[1]!, bannedUntil: '2026-10-01T00:00:00Z' }])
    expect(strip(row(past, MARIA))).toContain('Active')
    expect(strip(row(past, MARIA))).not.toContain('Disabled')
  })

  it('shows Joined as day month year, Last sign-in as a date or "Never", and Shots with 0 for none', () => {
    const html = list()
    const maria = strip(row(html, MARIA))
    expect(maria).toContain('Joined 17 October 2026')
    expect(maria).toContain('Last sign-in 18 October 2026')
    expect(maria).toMatch(/Shots 3\b/)
    const nikos = strip(row(html, NIKOS))
    expect(nikos).toContain('Last sign-in Never')
    expect(nikos).toMatch(/Shots 7\b/)
    expect(strip(row(html, NONE))).toMatch(/Shots 0\b/)
  })

  it('shows "Unknown username" for a null username and names its buttons "this account"', () => {
    const html = list()
    expect(strip(row(html, NONE))).toContain('Unknown username')
    expect(buttonNames(row(html, NONE))).toEqual(expect.arrayContaining(['Reset password for this account', 'Rename this account', 'Disable this account']))
  })

  it('never shows user ids or @users.invalid as text', () => {
    const text = strip(list())
    for (const id of [ADMIN, MARIA, NIKOS, NONE]) expect(text).not.toContain(id)
    expect(list()).not.toContain('users.invalid')
  })

  it('with no accounts shows the empty copy and no list', () => {
    const html = list(undefined, [])
    expect(strip(html)).toContain('No accounts yet.')
    expect(strip(html)).toContain('Create the first one below.')
    expect(html).not.toMatch(/<ul\b/)
  })
})

describe('AccountList: row buttons', () => {
  it('gives an active member Reset password, Rename and Disable, in that order, closed (aria-expanded=false, aria-controls the panel)', () => {
    const html = row(list(), MARIA)
    expect(buttonNames(html)).toEqual(['Reset password for maria', 'Rename maria', 'Disable maria'])
    for (const [name, id] of [['Reset password for maria', 'reset'], ['Rename maria', 'rename'], ['Disable maria', 'disable']] as const) {
      const b = button(html, name)!
      expect(attr(b.tag, 'aria-expanded')).toBe('false')
      expect(attr(b.tag, 'aria-controls')).toBe(`account-${MARIA}-panel`)
      expect(attr(b.tag, 'id')).toBe(`account-${MARIA}-${id}`)
      expect(attr(b.tag, 'type')).toBe('button')
    }
    expect(button(html, 'Reset password for maria')!.text).toBe('Reset password')
  })

  it('gives a disabled member Enable (one-button form, id -enable) and no Disable', () => {
    const html = row(list(), NIKOS)
    expect(buttonNames(html)).toEqual(['Reset password for nikos', 'Rename nikos', 'Enable nikos'])
    expect(attr(button(html, 'Enable nikos')!.tag, 'id')).toBe(`account-${NIKOS}-enable`)
    expect(html).not.toMatch(/Disable nikos/)
  })

  it('gives an admin row Reset password and Rename plus the note, and no Disable, Enable or Delete', () => {
    const html = row(list(), ADMIN)
    expect(buttonNames(html)).toEqual(['Reset password for apo', 'Rename apo'])
    expect(buttonNames(html).some((n) => /^(Disable|Enable|Delete)/.test(n))).toBe(false)
    expect(strip(html)).toContain('Admin accounts cannot be disabled or deleted.')
  })

  it('keeps an admin row free of Disable and Enable even when its ban is in the future', () => {
    const html = row(list(undefined, [{ ...accounts[2]!, bannedUntil: '2126-10-19T00:00:00Z' }]), ADMIN)
    expect(buttonNames(html).some((n) => /^(Disable|Enable)/.test(n))).toBe(false)
  })

  it('renders no panel while everything is closed', () => {
    expect(list()).not.toMatch(/id="account-[^"]+-panel"/)
  })
})

describe('AccountList: open panels', () => {
  it('opens Reset: form named by its title, hidden userId, New password field (password, new-password), hint, Set password then Cancel', () => {
    const html = list({ open: { userId: MARIA, panel: 'reset' } })
    const panel = panelOf(html, MARIA)
    expect(panel).not.toBe('')
    const form = tags(panel, 'form')[0]!
    const titleId = attr(form, 'aria-labelledby')!
    expect(byId(panel, titleId)).toBe('Reset password for maria')
    const hidden = tags(panel, 'input').find((t) => attr(t, 'name') === 'userId')!
    expect(attr(hidden, 'type')).toBe('hidden')
    expect(attr(hidden, 'value')).toBe(MARIA)
    const field = inputByLabel(panel, 'New password')
    expect(attr(field.tag, 'type')).toBe('password')
    expect(attr(field.tag, 'name')).toBe('password')
    expect(attr(field.tag, 'autocomplete')).toBe('new-password')
    expect(attr(field.tag, 'autocapitalize')).toBe('none')
    expect(byId(panel, attr(field.tag, 'aria-describedby')!)).toBe('At least 10 characters.')
    expect(buttonNames(panel)).toEqual(['Show password', 'Set password', 'Cancel'])
    expect(attr(button(html, 'Reset password for maria')!.tag, 'aria-expanded')).toBe('true')
  })

  it('opens Rename: field prefilled with the current username, off autocomplete, the rename hint, Save username then Cancel', () => {
    const html = list({ open: { userId: MARIA, panel: 'rename' } })
    const panel = panelOf(html, MARIA)
    expect(byId(panel, attr(tags(panel, 'form')[0]!, 'aria-labelledby')!)).toBe('Rename maria')
    const field = inputByLabel(panel, 'New username')
    expect(attr(field.tag, 'name')).toBe('username')
    expect(attr(field.tag, 'value')).toBe('maria')
    expect(attr(field.tag, 'autocomplete')).toBe('off')
    expect(attr(field.tag, 'autocapitalize')).toBe('none')
    expect(byId(panel, attr(field.tag, 'aria-describedby')!)).toBe('3 to 20 letters, numbers or underscores. They sign in with the new username.')
    expect(buttonNames(panel)).toEqual(['Save username', 'Cancel'])
  })

  it('opens Disable: titled "Disable nikos?", the confirm text describes Disable account, then Cancel; no field', () => {
    const html = list({ open: { userId: MARIA, panel: 'disable' } }, [{ ...accounts[1]!, username: 'nikos' }])
    const panel = panelOf(html, MARIA)
    expect(byId(panel, attr(tags(panel, 'form')[0]!, 'aria-labelledby')!)).toBe('Disable nikos?')
    expect(buttonNames(panel)).toEqual(['Disable account', 'Cancel'])
    const confirm = button(panel, 'Disable account')!
    expect(byId(panel, attr(confirm.tag, 'aria-describedby')!)).toBe(
      "They can't sign in until you enable the account again, and an open session ends within the hour. Their Shots and Boards stay.",
    )
    expect(tags(panel, 'input').filter((t) => attr(t, 'type') !== 'hidden')).toHaveLength(0)
  })

  it('opens one panel only: every other row has none and all toggles elsewhere stay aria-expanded=false', () => {
    const html = list({ open: { userId: MARIA, panel: 'rename' } })
    expect(html.match(/id="account-[^"]+-panel"/g)).toHaveLength(1)
    expect(attr(button(row(html, NIKOS), 'Rename nikos')!.tag, 'aria-expanded')).toBe('false')
    expect(attr(button(row(html, MARIA), 'Reset password for maria')!.tag, 'aria-expanded')).toBe('false')
  })

  it('keeps an always-present empty alert line (tabIndex -1) inside an open panel', () => {
    const panel = panelOf(list({ open: { userId: MARIA, panel: 'reset' } }), MARIA)
    const alert = tags(panel, 'p').concat(tags(panel, 'div')).find((t) => attr(t, 'role') === 'alert')!
    expect(alert).toBeDefined()
    expect(attr(alert, 'tabindex')).toBe('-1')
    expect(strip(/role="alert"[^>]*>([\s\S]*?)<\/(?:p|div)>/.exec(panel)?.[1] ?? '')).toBe('')
  })

  it('never reuses the Create account password input id inside an open Reset panel (ids stay unique)', () => {
    const resetId = inputByLabel(panelOf(list({ open: { userId: MARIA, panel: 'reset' } }), MARIA), 'New password').id
    const createId = inputByLabel(create(), 'Password').id
    expect(resetId).not.toBe('')
    expect(createId).not.toBe('')
    expect(resetId).not.toBe(createId)
  })
})

describe('AccountList: pending, results and errors', () => {
  it.each([
    ['reset', 'Setting…', 'Reset password for maria'],
    ['rename', 'Saving…', 'Rename maria'],
    ['disable', 'Disabling…', 'Disable maria'],
  ] as const)('while %s is pending: "%s" is aria-disabled, the form is aria-busy, inputs are readOnly, every toggle is aria-disabled', (panelName, label, toggle) => {
    const html = list({ open: { userId: MARIA, panel: panelName }, pending: { userId: MARIA, panel: panelName } })
    const panel = panelOf(html, MARIA)
    expect(attr(button(panel, label)!.tag, 'aria-disabled')).toBe('true')
    expect(attr(tags(panel, 'form')[0]!, 'aria-busy')).toBe('true')
    for (const t of tags(panel, 'input').filter((t) => attr(t, 'type') !== 'hidden' && attr(t, 'type') !== 'button')) expect(attr(t, 'readonly')).not.toBeNull()
    expect(attr(button(html, toggle)!.tag, 'aria-disabled')).toBe('true')
    expect(attr(button(row(html, NIKOS), 'Rename nikos')!.tag, 'aria-disabled')).toBe('true')
  })

  it('while Enable is pending the button reads "Enabling…" (aria-disabled) and every toggle on the page is aria-disabled', () => {
    const html = list({ pending: { userId: NIKOS, panel: 'enable' } })
    const b = button(row(html, NIKOS), 'Enabling…')!
    expect(attr(b.tag, 'aria-disabled')).toBe('true')
    expect(attr(button(row(html, MARIA), 'Disable maria')!.tag, 'aria-disabled')).toBe('true')
  })

  it.each([
    [{ status: 'done', action: 'reset' }, 'maria', 'New password set for maria. Send it to them privately; their old password no longer works.'],
    [{ status: 'done', action: 'renamed', username: 'maria_k' }, 'maria', 'maria is now maria_k. Tell them their new username; they sign in with it from now on.'],
    [{ status: 'done', action: 'disabled' }, 'nikos', "nikos is disabled. They can't sign in, and an open session ends within the hour."],
    [{ status: 'done', action: 'enabled' }, 'nikos', 'nikos is enabled. They can sign in again.'],
  ] as const)('announces %j in the page status line, with no panel open', (state, rowUsername, line) => {
    const html = list({ result: { userId: MARIA, rowUsername, state: state as AdminActionState } })
    expect(byId(html, 'admin-users-status')).toBe(line)
    expect(html).not.toMatch(/id="account-[^"]+-panel"/)
  })

  it('puts a weak_password error under the New password field (aria-invalid, described by it) and not in the alert line', () => {
    const html = list({ open: { userId: MARIA, panel: 'reset' }, result: { userId: MARIA, rowUsername: 'maria', state: err('weak_password', 'Use at least 10 characters.') } })
    const panel = panelOf(html, MARIA)
    const field = inputByLabel(panel, 'New password')
    expect(attr(field.tag, 'aria-invalid')).toBe('true')
    expect(byId(panel, attr(field.tag, 'aria-describedby')!)).toBe('Use at least 10 characters.')
    expect(strip(/role="alert"[^>]*>([\s\S]*?)<\/(?:p|div)>/.exec(panel)?.[1] ?? '')).toBe('')
  })

  it.each([
    [err('taken', 'That username is unavailable. Try another.')],
    [err('invalid', 'Use 3 to 20 letters, numbers or underscores.')],
  ])('puts %j under the New username field (aria-invalid)', (state) => {
    const panel = panelOf(list({ open: { userId: MARIA, panel: 'rename' }, result: { userId: MARIA, rowUsername: 'maria', state } }), MARIA)
    const field = inputByLabel(panel, 'New username')
    expect(attr(field.tag, 'aria-invalid')).toBe('true')
    expect(byId(panel, attr(field.tag, 'aria-describedby')!)).toBe(state.status === 'error' ? state.message : '')
  })

  it.each([
    [err('invalid', 'Check the details and try again.')],
    [err('not_admin', 'Only an admin can do that.')],
    [err('not_found', 'That account no longer exists. Reload the list.')],
    [err('admin_target', 'Admin accounts cannot be disabled or deleted.')],
    [err('rate_limited', 'Too many attempts. Wait a few minutes, then try again.')],
    [err('server_error', 'Something went wrong on our side. Try again in a minute.')],
  ])('shows form error %j verbatim in the open panel alert line, not under a field', (state) => {
    const panel = panelOf(list({ open: { userId: MARIA, panel: 'disable' }, result: { userId: MARIA, rowUsername: 'maria', state } }), MARIA)
    expect(strip(/role="alert"[^>]*>([\s\S]*?)<\/(?:p|div)>/.exec(panel)?.[1] ?? '')).toBe(state.status === 'error' ? state.message : '')
  })

  it('shows an Enable failure in a row alert under that row only, and no row alert otherwise', () => {
    const html = list({ result: { userId: NIKOS, rowUsername: 'nikos', state: err('server_error', 'Something went wrong on our side. Try again in a minute.') } })
    expect(strip(row(html, NIKOS))).toContain('Something went wrong on our side. Try again in a minute.')
    expect(row(html, NIKOS)).toMatch(/role="alert"/)
    expect(row(html, MARIA)).not.toMatch(/role="alert"/)
    expect(list()).not.toMatch(/role="alert"/)
  })

  it('never puts a submitted password in the markup', () => {
    const forged = { status: 'done', action: 'reset', password: 'hunter2hunter2' } as unknown as AdminActionState
    expect(list({ result: { userId: MARIA, rowUsername: 'maria', state: forged } })).not.toContain('hunter2')
  })
})

/** The element carrying `id`, tags included, so an icon inside it is visible. */
const rawById = (html: string, id: string) => new RegExp(`<(\\w+)\\b[^>]*\\bid="${id}"[^>]*>[\\s\\S]*?</\\1>`).exec(html)?.[0] ?? ''
const ICON = /<svg\b[^>]*aria-hidden="true"/

describe('rework 1: password field errors carry the AlertCircle icon (spec 2.3 and 6, not by colour alone)', () => {
  it('Reset panel: the password error element holds a decorative svg icon, as the username error does', () => {
    const state = err('weak_password', 'Use at least 10 characters.')
    const panel = panelOf(list({ open: { userId: MARIA, panel: 'reset' }, result: { userId: MARIA, rowUsername: 'maria', state } }), MARIA)
    const id = attr(inputByLabel(panel, 'New password').tag, 'aria-describedby')!
    expect(rawById(panel, id)).toMatch(ICON)
    expect(rawById(panel, id)).toContain('Use at least 10 characters.')
  })

  it('Create form: the password error element holds a decorative svg icon', () => {
    const html = create({ state: err('weak_password', 'Use at least 10 characters.'), username: 'maria' })
    const id = attr(inputByLabel(html, 'Password').tag, 'aria-describedby')!
    expect(rawById(html, id)).toMatch(ICON)
  })

  it('a password HINT (no error) has no icon', () => {
    const html = create()
    expect(rawById(html, attr(inputByLabel(html, 'Password').tag, 'aria-describedby')!)).not.toMatch(/<svg/)
  })

  it('reference: the username error already carries the icon (guards the selector)', () => {
    const html = create({ state: err('taken', 'That username is unavailable. Try another.'), username: 'maria' })
    expect(rawById(html, attr(inputByLabel(html, 'Username').tag, 'aria-describedby')!)).toMatch(ICON)
  })
})

describe('rework 1: an Enable error keeps its row alert while a panel is open on that row', () => {
  // SEAM ADDITION: result.kind = 'enable' says the error came from the Enable button (the panel's own errors have no kind).
  const withKind = (init: unknown) => init as ListProps['initial']
  const msg = 'Something went wrong on our side. Try again in a minute.'

  it('renders <id>-row-alert with the Enable error even with Reset open on the same disabled row', () => {
    const html = list(withKind({ open: { userId: NIKOS, panel: 'reset' }, result: { userId: NIKOS, rowUsername: 'nikos', kind: 'enable', state: err('server_error', msg) } }))
    const alert = rawById(html, `account-${NIKOS}-row-alert`)
    expect(strip(alert)).toBe(msg)
    expect(attr(/<\w+\b[^>]*>/.exec(alert)![0], 'role')).toBe('alert')
  })

  it('does not copy that Enable error into the open panel alert line', () => {
    const html = list(withKind({ open: { userId: NIKOS, panel: 'rename' }, result: { userId: NIKOS, rowUsername: 'nikos', kind: 'enable', state: err('server_error', msg) } }))
    expect(strip(/role="alert"[^>]*>([\s\S]*?)<\/(?:p|div)>/.exec(panelOf(html, NIKOS))?.[1] ?? '')).toBe('')
  })
})

describe('CreateAccountForm', () => {
  it('is a region named by its h2, with Username (hint, off autocomplete), Password (new-password) with Show, and Create account', () => {
    const html = create()
    expect(html).toMatch(/<section\b[^>]*aria-labelledby="admin-create-heading"/)
    expect(html).toMatch(/<h2\b[^>]*id="admin-create-heading"[^>]*>Create account<\/h2>/)
    const u = inputByLabel(html, 'Username')
    expect(attr(u.tag, 'name')).toBe('username')
    expect(attr(u.tag, 'autocomplete')).toBe('off')
    expect(attr(u.tag, 'autocapitalize')).toBe('none')
    expect(byId(html, attr(u.tag, 'aria-describedby')!)).toBe("3 to 20 letters, numbers or underscores. Capitals don't matter.")
    const p = inputByLabel(html, 'Password')
    expect(attr(p.tag, 'name')).toBe('password')
    expect(attr(p.tag, 'type')).toBe('password')
    expect(attr(p.tag, 'autocomplete')).toBe('new-password')
    expect(byId(html, attr(p.tag, 'aria-describedby')!)).toBe('At least 10 characters.')
    expect(buttonNames(html)).toEqual(['Show password', 'Create account'])
    expect(attr(button(html, 'Create account')!.tag, 'type')).toBe('submit')
  })

  it('has its own status and alert lines, always in the DOM and empty at rest', () => {
    const html = create()
    const status = /<p\b[^>]*id="admin-create-status"[^>]*>([\s\S]*?)<\/p>/.exec(html)!
    expect(attr(status[0], 'role')).toBe('status')
    expect(strip(status[1] ?? '')).toBe('')
    const alert = /<(?:p|div)\b[^>]*id="admin-create-alert"[^>]*>([\s\S]*?)<\/(?:p|div)>/.exec(html)!
    expect(attr(alert[0], 'role')).toBe('alert')
    expect(attr(alert[0], 'tabindex')).toBe('-1')
    expect(strip(alert[1] ?? '')).toBe('')
  })

  it('while pending reads "Creating…" (aria-disabled), the form is aria-busy and the inputs are readOnly', () => {
    const html = create({ pending: true })
    expect(attr(button(html, 'Creating…')!.tag, 'aria-disabled')).toBe('true')
    expect(attr(tags(html, 'form')[0]!, 'aria-busy')).toBe('true')
    expect(attr(inputByLabel(html, 'Username').tag, 'readonly')).not.toBeNull()
    expect(attr(inputByLabel(html, 'Password').tag, 'readonly')).not.toBeNull()
  })

  it('announces success in its status line and leaves both fields empty', () => {
    const html = create({ state: { status: 'done', action: 'created', username: 'maria' } })
    expect(byId(html, 'admin-create-status')).toBe("Account created for maria. Send the username and password to them privately; the password isn't shown again.")
    expect(attr(inputByLabel(html, 'Username').tag, 'value') || '').toBe('')
    expect(attr(inputByLabel(html, 'Password').tag, 'value') || '').toBe('')
  })

  it('puts taken under Username (aria-invalid), keeps the typed username and clears the password', () => {
    const html = create({ state: err('taken', 'That username is unavailable. Try another.'), username: 'maria' })
    const u = inputByLabel(html, 'Username')
    expect(attr(u.tag, 'aria-invalid')).toBe('true')
    expect(attr(u.tag, 'value')).toBe('maria')
    expect(byId(html, attr(u.tag, 'aria-describedby')!)).toBe('That username is unavailable. Try another.')
    expect(attr(inputByLabel(html, 'Password').tag, 'value') || '').toBe('')
  })

  it('puts weak_password under Password (aria-invalid)', () => {
    const html = create({ state: err('weak_password', 'Use at least 10 characters.'), username: 'maria' })
    const p = inputByLabel(html, 'Password')
    expect(attr(p.tag, 'aria-invalid')).toBe('true')
    expect(byId(html, attr(p.tag, 'aria-describedby')!)).toBe('Use at least 10 characters.')
  })

  it.each([
    [err('rate_limited', 'Too many attempts. Wait a few minutes, then try again.')],
    [err('not_admin', 'Only an admin can do that.')],
    [err('server_error', 'Something went wrong on our side. Try again in a minute.')],
    [err('invalid', 'Check the details and try again.')],
  ])('shows form error %j in its alert line', (state) => {
    const html = create({ state })
    expect(byId(html, 'admin-create-alert')).toBe(state.status === 'error' ? state.message : '')
    expect(attr(inputByLabel(html, 'Username').tag, 'aria-invalid')).toBeNull()
  })
})

describe('Me Admin box and error pages', () => {
  it('ManageUsersLink links "Manage users" to /admin/users', () => {
    const html = renderToStaticMarkup(createElement(ManageUsersLink))
    expect(/<a\b[^>]*href="\/admin\/users"[^>]*>[\s\S]*Manage users[\s\S]*<\/a>/.exec(html)).not.toBeNull()
  })

  it('ReviewReportsLink renders its children after the Review reports row, inside the Admin region', () => {
    const html = renderToStaticMarkup(createElement(ReviewReportsLink, { count: 1 }, createElement('a', { href: '/admin/users', id: 'kid' }, 'Manage users')))
    expect(html.indexOf('Review reports')).toBeGreaterThan(-1)
    expect(html.indexOf('id="kid"')).toBeGreaterThan(html.indexOf('Review reports'))
    expect(html.indexOf('</section>')).toBeGreaterThan(html.indexOf('id="kid"'))
  })

  it('ReviewReportsLink with no children is unchanged (no extra link)', () => {
    expect(renderToStaticMarkup(createElement(ReviewReportsLink, { count: 0 }))).not.toContain('Manage users')
  })

  it('error.tsx: "Couldn\'t load accounts", the one line, Try again and Back to Me; no error text', () => {
    const html = renderToStaticMarkup(createElement(UsersError, { error: new Error('permission denied for admin_accounts'), reset: vi.fn() }))
    expect(html).toMatch(/<h1\b[^>]*>Couldn(?:'|&#x27;|&apos;)t load accounts<\/h1>/)
    expect(strip(html)).toContain('Something went wrong loading the accounts. Try again, or go back to Me.')
    expect(button(html, 'Try again')).toBeDefined()
    expect(/<a\b[^>]*href="\/me"[^>]*>\s*Back to Me\s*<\/a>/.exec(html)).not.toBeNull()
    expect(html).not.toContain('permission denied')
  })

  it('loading.tsx renders a static skeleton with no spinner role and no text', () => {
    const html = renderToStaticMarkup(createElement(UsersLoading))
    expect(html.length).toBeGreaterThan(0)
    expect(html).not.toMatch(/role="progressbar"/)
    expect(strip(html)).toBe('')
  })
})
