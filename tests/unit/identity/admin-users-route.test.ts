import { isValidElement, type ReactElement, type ReactNode } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { beforeEach, describe, expect, it, vi } from 'vitest'

// A3 (4.3) glue, mirrors tests/unit/shots/admin-review-route.test.ts. Contract:
//   src/app/(app)/admin/users/page.tsx: async server component. isAdmin() false (or throws) -> notFound() and neither listAccounts()
//     nor adminShotCounts() is read. Admin -> Promise.all of both; EITHER { status: 'error' } -> the page THROWS (error.tsx renders),
//     never an empty list, never 0 counts for unknown ones. Success -> breadcrumbs "Me › Manage users", h1 "Manage users", the lead,
//     <AccountList accounts={listAccounts().accounts each + shotCount (0 when absent)} now={ISO string} actions={the four row
//     actions} /> and <CreateAccountForm action={createAccount} />. metadata.title "Manage users · Photo Academy".
//   src/app/(app)/me/page.tsx: ReviewReportsLink gets <ManageUsersLink /> as children, admins only.
const U1 = '11111111-1111-4111-8111-111111111111'
const U2 = '22222222-2222-4222-8222-222222222222'
const mocks = vi.hoisted(() => ({
  isAdmin: vi.fn(), listAccounts: vi.fn(), adminShotCounts: vi.fn(), openReportCount: vi.fn(),
  createAccount: vi.fn(), resetPassword: vi.fn(), renameAccount: vi.fn(), disableAccount: vi.fn(), enableAccount: vi.fn(),
}))

vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NEXT_NOT_FOUND') }, unstable_rethrow: () => {} }))
vi.mock('@/domains/identity', async (orig) => ({
  ...(await orig<typeof import('@/domains/identity')>()),
  isAdmin: mocks.isAdmin,
  listAccounts: mocks.listAccounts,
  createAccount: mocks.createAccount,
  resetPassword: mocks.resetPassword,
  renameAccount: mocks.renameAccount,
  disableAccount: mocks.disableAccount,
  enableAccount: mocks.enableAccount,
  currentUsername: async () => 'tester',
  currentGearProfile: async () => ({ status: 'loaded', slug: 'phone' }),
  loadGearProfiles: async () => [],
  currentAppearance: async () => ({ status: 'loaded', accent: 'ink', scheme: 'light' }),
  currentShareByDefault: async () => ({ status: 'loaded', on: true }),
  currentDisplayName: async () => ({ status: 'loaded', name: null }),
  incomingFriendRequestCount: async () => 0,
}))
vi.mock('@/domains/shots', async (orig) => ({
  ...(await orig<typeof import('@/domains/shots')>()),
  adminShotCounts: mocks.adminShotCounts,
  openReportCount: mocks.openReportCount,
  shotCount: async () => 3,
  sharedShotCount: async () => 1,
}))

const { default: UsersPage, metadata } = await import('@/app/(app)/admin/users/page')
const { default: MePage } = await import('@/app/(app)/me/page')

const strip = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim()
const account = (userId: string, username: string | null, over: Record<string, unknown> = {}) => ({
  userId, username, createdAt: '2026-10-17T10:00:00Z', lastSignInAt: null, bannedUntil: null, isAdmin: false, ...over,
})
function named(node: ReactNode, name: string, out: ReactElement<Record<string, unknown>>[] = []): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) node.forEach((n) => named(n, name, out))
  else if (isValidElement<Record<string, unknown>>(node)) {
    if (typeof node.type === 'function' && node.type.name === name) out.push(node)
    named(node.props.children as ReactNode, name, out)
  }
  return out
}

beforeEach(() => {
  mocks.isAdmin.mockReset().mockResolvedValue(true)
  mocks.listAccounts.mockReset().mockResolvedValue({ status: 'loaded', accounts: [account(U2, 'zed'), account(U1, 'apo', { isAdmin: true })] })
  mocks.adminShotCounts.mockReset().mockResolvedValue({ status: 'loaded', counts: { [U1]: 5 } })
  mocks.openReportCount.mockReset().mockResolvedValue(2)
})

describe('/admin/users page', () => {
  const render = async () => renderToStaticMarkup((await UsersPage()) as ReactElement)

  it('gives a non-admin or signed-out caller the 404 and reads nothing', async () => {
    mocks.isAdmin.mockResolvedValue(false)
    await expect(UsersPage()).rejects.toThrow('NEXT_NOT_FOUND')
    expect(mocks.listAccounts).not.toHaveBeenCalled()
    expect(mocks.adminShotCounts).not.toHaveBeenCalled()
  })

  it('fails closed when isAdmin itself fails: nothing is read or rendered', async () => {
    mocks.isAdmin.mockRejectedValue(new Error('boom'))
    await expect(UsersPage()).rejects.toThrow()
    expect(mocks.listAccounts).not.toHaveBeenCalled()
    expect(mocks.adminShotCounts).not.toHaveBeenCalled()
  })

  it('titles the page "Manage users · Photo Academy"', () => {
    expect((metadata as { title?: unknown } | undefined)?.title).toBe('Manage users · Photo Academy')
  })

  it('throws, so error.tsx renders, when listAccounts returns error (never an empty list)', async () => {
    mocks.listAccounts.mockResolvedValue({ status: 'error' })
    await expect(UsersPage()).rejects.toThrow()
  })

  it('throws when adminShotCounts returns error (never zero counts for unknown ones)', async () => {
    mocks.adminShotCounts.mockResolvedValue({ status: 'error' })
    await expect(UsersPage()).rejects.toThrow()
  })

  it('throws when either read rejects', async () => {
    mocks.adminShotCounts.mockRejectedValue(new Error('boom'))
    await expect(UsersPage()).rejects.toThrow()
  })

  it('reads both lists (in parallel) for an admin', async () => {
    await UsersPage()
    expect(mocks.listAccounts).toHaveBeenCalledTimes(1)
    expect(mocks.adminShotCounts).toHaveBeenCalledTimes(1)
  })

  it('renders the h1, the lead and "Me › Manage users" breadcrumbs with Me linking to /me', async () => {
    const html = await render()
    expect(html).toMatch(/<h1\b[^>]*>Manage users<\/h1>/)
    expect(strip(html)).toContain('Create accounts, reset passwords, rename, disable and delete accounts. A password you set is never shown again, so send it to the person privately.')
    const nav = /<nav\b[^>]*aria-label="Breadcrumb"[^>]*>([\s\S]*?)<\/nav>/.exec(html)?.[1] ?? ''
    expect(/<a\b[^>]*href="\/me"[^>]*>Me<\/a>/.exec(nav)).not.toBeNull()
    expect(strip(nav)).toContain('Manage users')
  })

  it('renders the rows merged with their counts (0 when the account is absent from the counts) and the Create account form', async () => {
    const html = await render()
    expect(html).toMatch(/<ul\b[^>]*aria-labelledby="admin-accounts-heading"/)
    const text = strip(html)
    expect(text).toMatch(/apo[\s\S]*Shots 5\b[\s\S]*zed[\s\S]*Shots 0\b/)
    expect(html).toMatch(/<h2\b[^>]*id="admin-create-heading"/)
  })

  it('hands AccountList the merged accounts and the four row actions, and CreateAccountForm createAccount', async () => {
    const tree = (await UsersPage()) as ReactElement
    const [listEl] = named(tree, 'AccountList')
    expect(listEl).toBeDefined()
    expect(listEl!.props.accounts).toEqual([
      { ...account(U2, 'zed'), shotCount: 0 },
      { ...account(U1, 'apo', { isAdmin: true }), shotCount: 5 },
    ])
    expect(typeof listEl!.props.now).toBe('string')
    expect(listEl!.props.actions).toEqual({
      resetPassword: mocks.resetPassword, renameAccount: mocks.renameAccount, disableAccount: mocks.disableAccount, enableAccount: mocks.enableAccount,
    })
    const [form] = named(tree, 'CreateAccountForm')
    expect(form!.props.action).toBe(mocks.createAccount)
  })
})

describe('/me page: Manage users link', () => {
  const tree = async () => (await MePage()) as ReactElement

  it('gives an admin the Manage users link as a child of the Admin box, after Review reports', async () => {
    const [box] = named(await tree(), 'ReviewReportsLink')
    expect(box).toBeDefined()
    expect(named(box!.props.children as ReactNode, 'ManageUsersLink')).toHaveLength(1)
    const html = renderToStaticMarkup(box!)
    expect(html).toMatch(/href="\/admin\/users"/)
    expect(html.indexOf('Review reports')).toBeLessThan(html.indexOf('Manage users'))
  })

  it('gives a non-admin nothing: no Admin box, no Manage users link', async () => {
    mocks.isAdmin.mockResolvedValue(false)
    expect(named(await tree(), 'ManageUsersLink')).toHaveLength(0)
    expect(named(await tree(), 'ReviewReportsLink')).toHaveLength(0)
  })

  it('treats a failing isAdmin as not admin (fail closed)', async () => {
    mocks.isAdmin.mockRejectedValue(new Error('boom'))
    expect(named(await tree(), 'ManageUsersLink')).toHaveLength(0)
  })
})
