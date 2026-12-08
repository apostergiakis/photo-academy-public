import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

// Characterisation (B4 rework round 2, review M4): LoginForm and /login already carry the join path, so these pass on
// the current code by design. They pin what a mutation would silently lose: the hidden `next` field, the join lead
// (sign-in mode only, only with a valid next), the mode-switch link keeping `next` in both directions, and the page
// re-validating `next` with safeNext (secure-coding A4). The form is rendered on the server with react-dom/server, so no
// jsdom or testing library is needed; the server action is never called.
vi.mock('@/domains/identity/server/sign-in', () => ({ signIn: vi.fn() }))
vi.mock('@/domains/identity/server/sign-up', () => ({ signUp: vi.fn() }))

const { LoginForm } = await import('@/domains/identity/ui/LoginForm')
const { default: LoginPage } = await import('@/app/login/page')

const CODE = '0123456789abcdef0123'
const JOIN = `/boards/join/${CODE}`
const LEAD = 'Sign in to join the board.'
const action = async () => ({ username: '', fields: {}, notice: null })

const render = (mode: 'signin' | 'create', next?: string | null) =>
  renderToStaticMarkup(createElement(LoginForm, { mode, action, next }))
const hiddenNext = (html: string) => /<input[^>]*type="hidden"[^>]*name="next"[^>]*>/.exec(html)?.[0] ?? null
const switchHref = (html: string) => /<a [^>]*href="([^"]*)"/.exec(html)?.[1]?.replaceAll('&amp;', '&')

describe('LoginForm: join path', () => {
  it('sign-in with a join path carries it as a hidden next field', () => {
    expect(hiddenNext(render('signin', JOIN))).toContain(`value="${JOIN}"`)
  })
  it('create account with a join path carries it as a hidden next field', () => {
    expect(hiddenNext(render('create', JOIN))).toContain(`value="${JOIN}"`)
  })
  it.each([undefined, null])('without a join path (%s) there is no next field', (next) => {
    expect(hiddenNext(render('signin', next))).toBeNull()
    expect(hiddenNext(render('create', next))).toBeNull()
  })

  it('sign-in with a join path leads with "Sign in to join the board."', () => {
    expect(render('signin', JOIN)).toContain(LEAD)
  })
  it('sign-in without a join path keeps the welcome lead', () => {
    const html = render('signin', null)
    expect(html).toContain('Welcome back.')
    expect(html).not.toContain(LEAD)
  })
  it('create account with a join path keeps the invite-code lead, not the join lead', () => {
    const html = render('create', JOIN)
    expect(html).toContain('You need the invite code')
    expect(html).not.toContain(LEAD)
  })

  it('the sign-in to create-account link keeps next', () => {
    expect(switchHref(render('signin', JOIN))).toBe(`/login?mode=create&next=${encodeURIComponent(JOIN)}`)
  })
  it('the create-account to sign-in link keeps next and drops mode', () => {
    expect(switchHref(render('create', JOIN))).toBe(`/login?next=${encodeURIComponent(JOIN)}`)
  })
  it('without a join path the links are plain', () => {
    expect(switchHref(render('signin', null))).toBe('/login?mode=create')
    expect(switchHref(render('create', null))).toBe('/login')
  })
})

describe('/login page: next is re-validated', () => {
  type Props = { mode: 'signin' | 'create'; next: string | null }
  const pageProps = async (search: Record<string, string | string[] | undefined>) => {
    const tree = await LoginPage({ searchParams: Promise.resolve(search) })
    const found: Props[] = []
    const walk = (node: unknown): void => {
      if (Array.isArray(node)) return node.forEach(walk)
      if (typeof node !== 'object' || node === null || !('props' in node)) return
      const { props, type } = node as { props: Record<string, unknown>; type: unknown }
      if (type === LoginForm) found.push(props as unknown as Props)
      walk(props.children)
    }
    walk(tree)
    return found[0]
  }

  it('a join path in ?next= reaches the form', async () => {
    expect(await pageProps({ next: JOIN })).toMatchObject({ mode: 'signin', next: JOIN })
    expect(await pageProps({ mode: 'create', next: JOIN })).toMatchObject({ mode: 'create', next: JOIN })
  })
  it.each([
    'https://evil.example/x',
    '//evil.example',
    '/learn',
    `${JOIN}?x=1`,
    `${JOIN}/`,
    '/boards/join/NOTHEX',
    ['a', JOIN],
    undefined,
  ])('an off-allowlist ?next= (%j) never reaches the form', async (next) => {
    expect((await pageProps({ next }))?.next).toBeNull()
  })
})
