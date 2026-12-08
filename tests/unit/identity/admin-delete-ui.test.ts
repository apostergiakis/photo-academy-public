import { createElement, type ComponentProps } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { AdminActionState, DeleteAccountState } from '@/domains/identity/domain/admin-accounts'

// A4 (4.4) delete account UI, as the server renders it. Same method and limits as admin-users-ui.test.ts: renderToStaticMarkup with a TEST
// SEAM `initial`; clicks, focus moves, Escape, offline and the count request firing on open are verifier / 4.5 checks.
// Red first: ui/DeleteAccountDialog.tsx does not exist and AccountList has no Delete control or delete props.
//
// PINNED / CHOSEN CONTRACT (the lead pinned the names in the first group; the second group is chosen here because the spec leaves it open)
//   pinned:  DeleteAccountState and the copy live in identity/domain/admin-accounts.ts; field names posted: userId (hidden) + confirm (typed value).
//   chosen:  ui/DeleteAccountDialog.tsx (client) named export DeleteAccountDialog(props: {
//              account: { userId: string; username: string }; shotCount: number;
//              action: (prev: DeleteAccountState, formData: FormData) => Promise<DeleteAccountState>;
//              boardsCountAction: (userId: string) => Promise<{ status: 'loaded'; count: number } | { status: 'error' }>;
//              initial?: { boards?: { status: 'counting' } | { status: 'loaded'; count: number } | { status: 'failed' };
//                          typed?: string; pending?: boolean; state?: DeleteAccountState } })
//            Renders the <dialog> markup always (closed or not). Default initial boards state is counting.
//            AccountList gains props deleteAction and boardsCountAction (same types), and the seam initial.deleteOpen?: string (a userId)
//            which renders that row's dialog; with no deleteOpen no dialog is rendered. The element ids are the spec's.
const rowAction = async (): Promise<AdminActionState> => ({ status: 'idle' })
const deleteAction = async (): Promise<DeleteAccountState> => ({ status: 'idle' })
const boardsCountAction = async () => ({ status: 'error' as const })
const actions = { resetPassword: rowAction, renameAccount: rowAction, disableAccount: rowAction, enableAccount: rowAction }
const ADMIN = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'
const MARIA = '11111111-1111-4111-8111-111111111111'
const NIKOS = '22222222-2222-4222-8222-222222222222'
const NONE = '33333333-3333-4333-8333-333333333333'
const NOW = '2026-10-19T12:00:00Z'
const base = { createdAt: '2026-10-17T23:30:00Z', lastSignInAt: null, bannedUntil: null, isAdmin: false, shotCount: 0 }
const accounts = [
  { ...base, userId: NIKOS, username: 'nikos', bannedUntil: '2126-10-19T00:00:00Z', shotCount: 7 },
  { ...base, userId: MARIA, username: 'maria', shotCount: 3 },
  { ...base, userId: ADMIN, username: 'apo', isAdmin: true, shotCount: 12 },
  { ...base, userId: NONE, username: null },
]

const { AccountList } = await import('@/domains/identity/ui/AccountList')
const { DeleteAccountDialog } = await import('@/domains/identity/ui/DeleteAccountDialog')
type ListProps = ComponentProps<typeof AccountList>
const list = (initial?: Record<string, unknown>) =>
  renderToStaticMarkup(createElement(AccountList, { accounts, now: NOW, actions, deleteAction, boardsCountAction, initial } as unknown as ListProps))
type DialogInitial = NonNullable<ComponentProps<typeof DeleteAccountDialog>['initial']>
const dialog = (initial?: DialogInitial, over: { shotCount?: number; username?: string } = {}) =>
  renderToStaticMarkup(
    createElement(DeleteAccountDialog, {
      account: { userId: MARIA, username: over.username ?? 'maria' },
      shotCount: over.shotCount ?? 3,
      action: deleteAction,
      boardsCountAction,
      initial,
    }),
  )

const decode = (s: string) => s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
const strip = (html: string) => decode(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim()
const attr = (tag: string, name: string) => new RegExp(`\\s${name}(?:="([^"]*)")?(?=[\\s>/])`, 'i').exec(tag)?.[1] ?? (new RegExp(`\\s${name}(?=[\\s>/])`, 'i').test(tag) ? '' : null)
const tags = (html: string, name: string) => [...html.matchAll(new RegExp(`<${name}\\b[^>]*>`, 'g'))].map((m) => decode(m[0]))
const byId = (html: string, id: string) => {
  const m = new RegExp(`<(\\w+)\\b[^>]*\\bid="${id}"[^>]*>([\\s\\S]*?)</\\1>`).exec(html)
  return m ? strip(m[2] ?? '') : null
}
const buttons = (html: string) => [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].map((m) => ({ tag: `<button${decode(m[1] ?? '')}>`, text: strip(m[2] ?? '') }))
const buttonNames = (html: string) => buttons(html).map((b) => attr(b.tag, 'aria-label') ?? b.text)
const buttonNamed = (html: string, name: string) => buttons(html).find((b) => (attr(b.tag, 'aria-label') ?? b.text) === name)
const row = (html: string, id: string) => {
  const starts = [...html.matchAll(/<li\b[^>]*aria-labelledby=/g)].map((m) => m.index ?? 0)
  const slices = starts.map((at, i) => html.slice(at, starts[i + 1] ?? html.length))
  return slices.find((s) => s.includes(`id="account-${id}-name"`)) ?? ''
}
const confirmInput = (html: string) => tags(html, 'input').find((t) => attr(t, 'id') === `account-${MARIA}-delete-confirm`) ?? ''
const loaded = (count: number) => ({ boards: { status: 'loaded' as const, count } })
const err = (code: Extract<DeleteAccountState, { status: 'error' }>['code'], message: string): DeleteAccountState => ({ status: 'error', code, message })

describe('AccountList: the Delete control on the row', () => {
  it('gives an active member Delete last, after Disable, as a button that opens a dialog, named "Delete maria"', () => {
    const html = row(list(), MARIA)
    expect(buttonNames(html)).toEqual(['Reset password for maria', 'Rename maria', 'Disable maria', 'Delete maria'])
    const b = buttonNamed(html, 'Delete maria')!
    expect(b.text).toBe('Delete')
    expect(attr(b.tag, 'type')).toBe('button')
    expect(attr(b.tag, 'aria-haspopup')).toBe('dialog')
    expect(attr(b.tag, 'id')).toBe(`account-${MARIA}-delete`)
  })

  it('gives a disabled member Delete too, after Enable (disabling first is not required)', () => {
    expect(buttonNames(row(list(), NIKOS))).toEqual(['Reset password for nikos', 'Rename nikos', 'Enable nikos', 'Delete nikos'])
  })

  it('gives an admin row no Delete and the note "Admin accounts cannot be disabled or deleted."', () => {
    const html = row(list(), ADMIN)
    expect(buttonNames(html).some((n) => /^Delete/.test(n))).toBe(false)
    expect(strip(html)).toContain('Admin accounts cannot be disabled or deleted.')
  })

  it('gives a username-less row no Delete and the note "Rename this account before deleting it."; no other row shows it', () => {
    const html = list()
    expect(buttonNames(row(html, NONE)).some((n) => /^Delete/.test(n))).toBe(false)
    expect(strip(row(html, NONE))).toContain('Rename this account before deleting it.')
    for (const id of [MARIA, NIKOS, ADMIN]) expect(strip(row(html, id))).not.toContain('Rename this account before deleting it.')
    expect(buttonNames(row(html, NONE))).toEqual(expect.arrayContaining(['Rename this account']))
  })

  it('renders no dialog until one is chosen, and then exactly one, for the chosen row', () => {
    expect(list()).not.toMatch(/-delete-dialog/)
    const html = list({ deleteOpen: MARIA })
    expect(html.match(/id="account-[^"]+-delete-dialog"/g)).toEqual([`id="account-${MARIA}-delete-dialog"`])
  })
})

describe('DeleteAccountDialog: structure and what goes', () => {
  it('is a dialog named "Delete maria?" and described by the intro, the list and "This cannot be undone."', () => {
    const html = dialog()
    const tag = tags(html, 'dialog')[0]!
    expect(attr(tag, 'id')).toBe(`account-${MARIA}-delete-dialog`)
    expect(byId(html, attr(tag, 'aria-labelledby')!)).toBe('Delete maria?')
    expect(html).toMatch(/<h2\b[^>]*id="[^"]+"[^>]*>Delete maria\?<\/h2>/)
    const description = byId(html, attr(tag, 'aria-describedby')!)!
    expect(description).toContain('This removes the account and everything it owns:')
    expect(description).toContain('This cannot be undone.')
    expect(description).toContain('3 Shots, and every photo they uploaded')
  })

  it.each([
    [0, '0 Shots, and every photo they uploaded'],
    [1, '1 Shot, and every photo they uploaded'],
    [2000, '2,000 Shots, and every photo they uploaded'],
  ])('words %i Shots as "%s"', (n, line) => {
    expect(strip(dialog(undefined, { shotCount: n }))).toContain(line)
  })

  it.each([
    [0, '0 Boards they created.'],
    [1, '1 Board they created. It disappears for every member; members keep their own Shots.'],
    [2, '2 Boards they created. They disappear for every member; members keep their own Shots.'],
    [3000, '3,000 Boards they created. They disappear for every member; members keep their own Shots.'],
  ])('words %i Boards as "%s" once counted', (n, line) => {
    expect(strip(dialog(loaded(n)))).toContain(line)
  })

  it('has the typed-username field: labelled, off autocomplete, a hidden userId, and the name "confirm"', () => {
    const html = dialog()
    const input = confirmInput(html)
    expect(input).not.toBe('')
    const label = new RegExp(`<label\\b[^>]*for="account-${MARIA}-delete-confirm"[^>]*>([\\s\\S]*?)</label>`).exec(html)
    expect(strip(label?.[1] ?? '')).toBe('Type maria to confirm')
    expect(attr(input, 'name')).toBe('confirm')
    expect(attr(input, 'autocomplete')).toBe('off')
    expect(attr(input, 'autocapitalize')).toBe('none')
    expect(attr(input, 'autocorrect')).toBe('off')
    expect(attr(input, 'spellcheck')).toBe('false')
    const hidden = tags(html, 'input').find((t) => attr(t, 'name') === 'userId')!
    expect(attr(hidden, 'type')).toBe('hidden')
    expect(attr(hidden, 'value')).toBe(MARIA)
  })

  it('orders the buttons Cancel then Delete account (no Count again while counting or loaded)', () => {
    expect(buttonNames(dialog())).toEqual(['Cancel', 'Delete account'])
    expect(buttonNames(dialog(loaded(2)))).toEqual(['Cancel', 'Delete account'])
  })

  it('shows the visible text of no user id, no @users.invalid and no R2 key', () => {
    const text = strip(dialog(loaded(2), { shotCount: 3 }))
    expect(text).not.toContain(MARIA)
    expect(text).not.toContain('users.invalid')
    expect(text).not.toMatch(/\bu\/[0-9a-f-]{8}/)
  })
})

describe('DeleteAccountDialog: the Boards count states', () => {
  it('starts in Counting: a polite status "Counting their Boards…" and Delete account inactive, described by that text', () => {
    const html = dialog()
    const status = /<(\w+)\b[^>]*role="status"[^>]*>([\s\S]*?)<\/\1>/.exec(html)
    expect(strip(status?.[2] ?? '')).toContain('Counting their Boards…')
    const confirm = buttonNamed(html, 'Delete account')!
    expect(attr(confirm.tag, 'aria-disabled')).toBe('true')
    expect(byId(html, attr(confirm.tag, 'aria-describedby')!)).toBe('Counting their Boards…')
    expect(strip(html)).not.toMatch(/\d+ Boards? they created/)
  })

  it('shows the failure in a status, offers Count again, and keeps Delete account inactive', () => {
    const html = dialog({ boards: { status: 'failed' }, typed: 'maria' })
    expect(strip(html)).toContain("Couldn't count their Boards.")
    expect(buttonNames(html)).toEqual(['Count again', 'Cancel', 'Delete account'])
    const confirm = buttonNamed(html, 'Delete account')!
    expect(attr(confirm.tag, 'aria-disabled')).toBe('true')
    expect(byId(html, attr(confirm.tag, 'aria-describedby')!)).toBe("Couldn't count their Boards.")
  })

  it('keeps Delete account inactive with "Type the username to enable Delete account." when counted but the field is empty', () => {
    const confirm = buttonNamed(dialog(loaded(2)), 'Delete account')!
    expect(attr(confirm.tag, 'aria-disabled')).toBe('true')
    expect(byId(dialog(loaded(2)), attr(confirm.tag, 'aria-describedby')!)).toBe('Type the username to enable Delete account.')
  })

  it.each([['Maria'], ['mari'], ['maria2'], ['nikos']])('keeps Delete account inactive for the typed value %j (case-sensitive, exact)', (typed) => {
    expect(attr(buttonNamed(dialog({ ...loaded(2), typed }), 'Delete account')!.tag, 'aria-disabled')).toBe('true')
  })

  it('activates Delete account only when the typed value is exactly the username: no aria-disabled, no description', () => {
    const html = dialog({ ...loaded(2), typed: 'maria' })
    const confirm = buttonNamed(html, 'Delete account')!
    expect(attr(confirm.tag, 'aria-disabled')).not.toBe('true')
    expect(attr(confirm.tag, 'aria-describedby')).toBeNull()
    expect(attr(confirm.tag, 'type')).toBe('submit')
    expect(attr(confirmInput(html), 'value')).toBe('maria')
  })

  it('keeps Delete account inactive while counting even if the username is typed', () => {
    expect(attr(buttonNamed(dialog({ boards: { status: 'counting' }, typed: 'maria' }), 'Delete account')!.tag, 'aria-disabled')).toBe('true')
  })
})

describe('DeleteAccountDialog: pending, errors', () => {
  it('while pending: "Deleting…" aria-disabled, Cancel aria-disabled, dialog aria-busy, input readOnly, the pending line in a status', () => {
    const html = dialog({ ...loaded(2), typed: 'maria', pending: true })
    expect(attr(tags(html, 'dialog')[0]!, 'aria-busy')).toBe('true')
    expect(attr(buttonNamed(html, 'Deleting…')!.tag, 'aria-disabled')).toBe('true')
    expect(attr(buttonNamed(html, 'Cancel')!.tag, 'aria-disabled')).toBe('true')
    expect(attr(confirmInput(html), 'readonly')).not.toBeNull()
    expect(strip(html)).toContain("Deleting maria's photos, then the account. A large account can take a minute; keep this page open.")
  })

  it('keeps an always-present empty alert line (role alert, tabIndex -1) with the spec id', () => {
    const html = dialog(loaded(2))
    const alert = tags(html, 'p').concat(tags(html, 'div')).find((t) => attr(t, 'role') === 'alert')!
    expect(alert).toBeDefined()
    expect(attr(alert, 'tabindex')).toBe('-1')
    expect(attr(alert, 'id')).toBe(`account-${MARIA}-delete-alert`)
    expect(byId(html, `account-${MARIA}-delete-alert`)).toBe('')
  })

  it.each([
    ['not_admin', 'Only an admin can do that.'],
    ['invalid', 'Check the details and try again.'],
    ['admin_target', 'Admin accounts cannot be disabled or deleted.'],
    ['not_found', 'That account no longer exists. Reload the list.'],
    ['r2_error', "Couldn't delete all the photos. The account is still here and is now disabled; try again."],
    ['r2_unavailable', "Couldn't delete all the photos. The account is still here and is now disabled; try again."],
    ['server_error', 'Something went wrong on our side. Try again in a minute.'],
    ['recent_upload', 'This account is now disabled. It started an upload in the last 11 minutes, so try again in 11 minutes.'],
  ] as const)('shows the %s message verbatim in the alert line, keeps the typed value and leaves the buttons active', (code, message) => {
    const html = dialog({ ...loaded(2), typed: 'maria', state: err(code, message) })
    expect(byId(html, `account-${MARIA}-delete-alert`)).toBe(message)
    expect(attr(confirmInput(html), 'value')).toBe('maria')
    expect(attr(buttonNamed(html, 'Delete account')!.tag, 'aria-disabled')).not.toBe('true')
    expect(attr(buttonNamed(html, 'Cancel')!.tag, 'aria-disabled')).not.toBe('true')
  })

  it('shows a server mismatch as the field error (aria-invalid, described), not in the alert line', () => {
    const message = "That doesn't match the username. Type it exactly as shown."
    const html = dialog({ ...loaded(2), typed: 'maria', state: err('mismatch', message) })
    const input = confirmInput(html)
    expect(attr(input, 'aria-invalid')).toBe('true')
    const described = attr(input, 'aria-describedby')!.split(' ').map((id) => byId(html, id)).join(' ')
    expect(described).toContain(message)
    expect(byId(html, `account-${MARIA}-delete-alert`)).toBe('')
  })

  it('has no aria-invalid on the field at rest', () => {
    expect(attr(confirmInput(dialog(loaded(2))), 'aria-invalid')).not.toBe('true')
  })
})
