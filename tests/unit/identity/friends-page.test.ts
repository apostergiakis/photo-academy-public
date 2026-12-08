import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import type { Friend } from '@/domains/identity/domain/friends'

// Red first (F2): the UI modules do not exist yet. Component tests with react-dom/server (no jsdom), like
// login-form-next.test.ts, so a file name must end .test.ts (vitest only includes tests/unit/**/*.test.ts) and JSX is
// written with createElement. States that need a click or a pending action (Sending…, row pending, Remove confirm, focus
// moves, offline) are not reachable in static markup; their strings and names are pinned in friends-page-model.test.ts
// (rowButtonName, removeConfirmText, FRIENDS_PAGE_COPY) and they are left to the verifier by hand and to F5.
//
// PINNED PROPS
//   src/domains/identity/ui/FriendsPage.tsx   named export FriendsPage({ rows }: { rows: Friend[] })  server component;
//     imports the four row/send actions from '../server/friend-actions' itself (mocked below).
//   src/domains/identity/ui/AddFriendForm.tsx named export AddFriendForm({ action }: { action: (prev: SendFriendState,
//     formData: FormData) => Promise<SendFriendState> })   client component, useActionState like DisplayNameField.
//   The page status region (<p role="status" id="friends-status">) belongs to FriendsPage's tree, always rendered and
//   empty at rest, after the Add a friend section and before the first list section. How the client pieces share it is
//   the implementer's call.
vi.mock('@/domains/identity/server/friend-actions', () => ({
  sendFriendRequestAction: vi.fn(),
  respondFriendRequestAction: vi.fn(),
  undoDeclineAction: vi.fn(),
  removeFriendAction: vi.fn(),
}))

const { FriendsPage } = await import('@/domains/identity/ui/FriendsPage')
const { AddFriendForm } = await import('@/domains/identity/ui/AddFriendForm')

const row = (username: string, state: Friend['state'], displayName: string | null = null, since = '2026-10-10T10:00:00.000Z'): Friend => ({
  username,
  displayName,
  state,
  since,
})
const page = (rows: Friend[]) => renderToStaticMarkup(createElement(FriendsPage, { rows }))
const addForm = () => renderToStaticMarkup(createElement(AddFriendForm, { action: async () => ({ status: 'idle' as const }) }))

const decode = (s: string) => s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
/** Text of markup with tags dropped and no separator inserted (so "Friends" + ", 2 requests" stays one name). */
const plain = (html: string) => decode(html.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim()
/** Opening tags of one element kind, with their inner HTML (non-nested kinds only: li, button, p, h1, h2, label). */
const els = (html: string, tag: string) =>
  [...html.matchAll(new RegExp(`<${tag}\\b([^>]*)>([\\s\\S]*?)</${tag}>`, 'g'))].map((m) => ({ attrs: m[1] ?? '', inner: m[2] ?? '' }))
const attr = (attrs: string, name: string) => {
  const m = new RegExp(`(?:^|\\s)${name}(?:="([^"]*)")?(?=\\s|/|$)`, 'i').exec(attrs)
  return m ? decode(m[1] ?? '') : null
}
const byId = (html: string, id: string) => {
  const m = new RegExp(`<(\\w+)\\b([^>]*\\sid="${id}"[^>]*)>([\\s\\S]*?)</\\1>`).exec(html)
  return m ? { tag: m[1]!, attrs: m[2]!, inner: m[3]! } : null
}
/** The <li> items of the <ul aria-labelledby=id>. */
const items = (html: string, headingId: string) => {
  const ul = new RegExp(`<ul\\b[^>]*aria-labelledby="${headingId}"[^>]*>([\\s\\S]*?)</ul>`).exec(html)?.[1] ?? ''
  return els(ul, 'li').map((li) => li.inner)
}
const forms = (html: string) => [...html.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/g)].map((m) => ({ attrs: m[1] ?? '', inner: m[2] ?? '' }))
const hiddenInputs = (html: string) =>
  [...html.matchAll(/<input\b([^>]*)>/g)]
    .map((m) => m[1] ?? '')
    .filter((a) => attr(a, 'type') === 'hidden' && !(attr(a, 'name') ?? '').startsWith('$ACTION'))
    .map((a) => [attr(a, 'name'), attr(a, 'value')])

const ALL = [
  row('ivy', 'incoming', 'Ivy', '2026-10-12T00:00:00.000Z'),
  row('dan', 'declined', 'Dan', '2026-10-11T00:00:00.000Z'),
  row('zed', 'friend', 'Zed Z', '2026-10-01T00:00:00.000Z'),
  row('amy', 'friend', null, '2026-10-05T00:00:00.000Z'),
  row('ben', 'requested', 'Ben', '2026-10-09T00:00:00.000Z'),
]
const EMPTY_LEAD = 'No friends yet. Add a friend by their username. They need a Photo Academy account first; ask the owner for the invite code.'
const HELP = 'Friends see your username and name on boards, nothing else. You can remove a friend at any time.'
const SECTION_IDS = ['friends-requests-heading', 'friends-declined-heading', 'friends-list-heading', 'friends-requested-heading']

describe('FriendsPage: empty', () => {
  const html = page([])

  it('has one h1 "Friends" that can take programmatic focus (tabindex -1)', () => {
    const h1 = els(html, 'h1')
    expect(h1).toHaveLength(1)
    expect(plain(h1[0]!.inner)).toBe('Friends')
    expect(attr(h1[0]!.attrs, 'tabindex')).toBe('-1')
  })

  it('shows the empty lead with the account and invite-code line (G5)', () => {
    expect(plain(html)).toContain(EMPTY_LEAD)
  })

  it('renders the Add a friend form and no list section', () => {
    expect(byId(html, 'friends-add-heading')).not.toBeNull()
    for (const id of SECTION_IDS) expect(byId(html, id)).toBeNull()
    expect(html).not.toContain('<ul')
  })

  it('puts the empty lead before the form', () => {
    expect(plain(html).indexOf(EMPTY_LEAD)).toBeLessThan(plain(html).indexOf('Add a friend'))
  })
})

describe('FriendsPage: with rows', () => {
  const html = page(ALL)

  it('drops the empty lead as soon as there is one row', () => {
    expect(plain(html)).not.toContain('No friends yet')
    expect(plain(page([row('dan', 'declined')]))).not.toContain('No friends yet')
  })

  it('renders the sections in the order Requests, Declined, Friends, Requested, after the form and the status region', () => {
    const at = (id: string) => html.indexOf(`id="${id}"`)
    const order = ['friends-add-heading', 'friends-status', ...SECTION_IDS].map(at)
    expect(order.every((i) => i >= 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
  })

  it('names each section: h2 text, section and list labelled by it', () => {
    const heading = (id: string, text: string) => {
      const h2 = byId(html, id)
      expect(h2?.tag).toBe('h2')
      expect(plain(h2!.inner)).toBe(text)
      expect(html).toMatch(new RegExp(`<section\\b[^>]*aria-labelledby="${id}"`))
      expect(html).toMatch(new RegExp(`<ul\\b[^>]*aria-labelledby="${id}"`))
    }
    heading('friends-requests-heading', 'Requests')
    heading('friends-declined-heading', 'Declined')
    heading('friends-list-heading', 'Friends')
    heading('friends-requested-heading', 'Requested')
  })

  it('has exactly one h1 and exactly one live status region and form alert, whatever the rows', () => {
    expect(els(html, 'h1')).toHaveLength(1)
    expect(html.match(/role="status"/g)).toHaveLength(1)
    expect(html.match(/role="alert"/g)).toHaveLength(1)
  })

  it('the page status region is empty at rest and atomic', () => {
    const status = byId(html, 'friends-status')
    expect(status?.tag).toBe('p')
    expect(attr(status!.attrs, 'role')).toBe('status')
    expect(attr(status!.attrs, 'aria-atomic')).toBe('true')
    expect(plain(status!.inner)).toBe('')
  })

  it('lists Friends A to Z, and Requests, Declined and Requested are single rows here', () => {
    expect(items(html, 'friends-list-heading').map((li) => plain(li).slice(0, 3))).toEqual(['amy', 'zed'])
    expect(items(html, 'friends-requests-heading')).toHaveLength(1)
    expect(items(html, 'friends-declined-heading')).toHaveLength(1)
    expect(items(html, 'friends-requested-heading')).toHaveLength(1)
  })

  it('lists Requests newest first', () => {
    const many = page([
      row('old', 'incoming', null, '2026-10-01T00:00:00.000Z'),
      row('new', 'incoming', null, '2026-10-15T00:00:00.000Z'),
      row('mid', 'incoming', null, '2026-10-08T00:00:00.000Z'),
    ])
    expect(items(many, 'friends-requests-heading').map((li) => plain(li).slice(0, 3))).toEqual(['new', 'mid', 'old'])
  })

  it('lists Requested A to Z, so a silent decline cannot re-order it, even if since ever moved', () => {
    const many = page([
      row('zed', 'requested', null, '2026-10-15T00:00:00.000Z'),
      row('amy', 'requested', null, '2026-10-01T00:00:00.000Z'),
      row('mia', 'requested', null, '2026-10-08T00:00:00.000Z'),
    ])
    expect(items(many, 'friends-requested-heading').map((li) => plain(li).slice(0, 3))).toEqual(['amy', 'mia', 'zed'])
  })

  it('shows "username · Display name" for incoming and friend rows, the username alone otherwise', () => {
    expect(plain(items(html, 'friends-requests-heading')[0]!)).toContain('ivy \u00b7 Ivy')
    expect(plain(items(html, 'friends-list-heading')[1]!)).toContain('zed \u00b7 Zed Z')
    expect(plain(items(html, 'friends-list-heading')[0]!)).not.toContain('\u00b7') // amy has no name
    for (const id of ['friends-declined-heading', 'friends-requested-heading']) {
      expect(plain(items(html, id)[0]!)).not.toContain('\u00b7')
    }
  })

  it('never renders the display name of a declined or requested row, even when one arrives', () => {
    expect(html).not.toContain('Dan')
    expect(html).not.toContain('Ben')
  })

  it('renders a display name as text, never as HTML', () => {
    const out = page([row('eve', 'friend', '<img src=x onerror=alert(1)>')])
    expect(out).not.toContain('<img')
    expect(out).toContain('&lt;img')
  })

  it('shows the Declined helper line only when there is a Declined section', () => {
    const help = byId(html, 'friends-declined-help')
    expect(plain(help!.inner)).toBe("They aren't told you declined. Undo puts a request back under Requests.")
    expect(byId(page([row('ivy', 'incoming')]), 'friends-declined-help')).toBeNull()
  })

  it('shows only the sections that have rows', () => {
    const onlyIncoming = page([row('ivy', 'incoming')])
    expect(byId(onlyIncoming, 'friends-requests-heading')).not.toBeNull()
    for (const id of SECTION_IDS.slice(1)) expect(byId(onlyIncoming, id)).toBeNull()
    expect(byId(onlyIncoming, 'friends-add-heading')).not.toBeNull() // the form is always there
  })
})

describe('FriendsPage: row buttons', () => {
  const html = page(ALL)
  const buttons = (headingId: string) => items(html, headingId).flatMap((li) => els(li, 'button'))
  const label = (b: { attrs: string }) => attr(b.attrs, 'aria-label')
  const text = (b: { inner: string }) => plain(b.inner)

  it('Requests rows have Accept and Decline, in that order, named for the person', () => {
    const b = buttons('friends-requests-heading')
    expect(b.map(text)).toEqual(['Accept', 'Decline'])
    expect(b.map(label)).toEqual(['Accept ivy', 'Decline ivy'])
  })

  it('Declined rows have Undo only', () => {
    const b = buttons('friends-declined-heading')
    expect(b.map(text)).toEqual(['Undo'])
    expect(b.map(label)).toEqual(['Undo decline for dan'])
  })

  it('Friends rows have Remove only (the confirm is not open at rest)', () => {
    const b = buttons('friends-list-heading')
    expect(b.map(text)).toEqual(['Remove', 'Remove'])
    expect(b.map(label)).toEqual(['Remove amy', 'Remove zed'])
    expect(html).not.toContain('Remove friend')
    expect(plain(html)).not.toContain('Boards you share')
  })

  it('Requested rows have Withdraw only', () => {
    const b = buttons('friends-requested-heading')
    expect(b.map(text)).toEqual(['Withdraw'])
    expect(b.map(label)).toEqual(['Withdraw request to ben'])
  })

  it('no row has a button of another kind (no Accept on a friend, no Withdraw on a request)', () => {
    expect(buttons('friends-list-heading').map(text)).not.toContain('Accept')
    expect(buttons('friends-requests-heading').map(text)).not.toContain('Withdraw')
    expect(buttons('friends-requested-heading').map(text)).not.toContain('Accept')
    expect(buttons('friends-declined-heading').map(text)).not.toContain('Decline')
  })

  it('every accessible name starts with its visible text (WCAG 2.5.3)', () => {
    for (const id of SECTION_IDS)
      for (const b of buttons(id)) expect(label(b)!.startsWith(text(b))).toBe(true)
  })

  it('every row button is a submit button of its own form (works before hydration)', () => {
    for (const id of SECTION_IDS)
      for (const li of items(html, id)) {
        const f = forms(li)
        expect(f.length).toBeGreaterThan(0)
        for (const form of f) {
          const btns = els(form.inner, 'button')
          expect(btns).toHaveLength(1)
          expect(attr(btns[0]!.attrs, 'type')).toBe('submit')
        }
      }
  })
})

describe('FriendsPage: privacy', () => {
  const html = page(ALL)
  const rowForms = (id: string) => items(html, id).flatMap((li) => forms(li))

  it('renders no uuid, no auth address and no since date', () => {
    expect(html).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/i)
    expect(html).not.toContain('@users.invalid')
    expect(html).not.toContain('2026-10')
    expect(html).not.toMatch(/\bid=\w*[0-9a-f]{8}-/i)
  })

  it('every row form carries the username as its only identifier, and nothing else but the accept choice', () => {
    for (const id of SECTION_IDS)
      for (const f of rowForms(id)) {
        const names = hiddenInputs(f.inner).map(([n]) => n)
        expect(names.filter((n) => n !== 'accept')).toEqual(['username'])
      }
  })

  it.each([
    ['friends-requests-heading', 'ivy'],
    ['friends-declined-heading', 'dan'],
    ['friends-requested-heading', 'ben'],
  ])('the %s form posts the hidden username %s', (id, username) => {
    const [f] = rowForms(id)
    expect(hiddenInputs(f!.inner)).toContainEqual(['username', username])
  })

  it('Accept posts accept=true and Decline posts accept=false, as separate forms', () => {
    const f = rowForms('friends-requests-heading')
    const accept = f.map((x) => ({ x, v: [...x.inner.matchAll(/<(?:input|button)\b([^>]*)>/g)].map((m) => [attr(m[1]!, 'name'), attr(m[1]!, 'value')]) }))
    expect(accept.some((a) => a.v.some(([n, v]) => n === 'accept' && v === 'true'))).toBe(true)
    expect(accept.some((a) => a.v.some(([n, v]) => n === 'accept' && v === 'false'))).toBe(true)
    // one form (or one button) per choice: never both values reachable from one submit
    for (const a of accept) expect(a.v.filter(([n]) => n === 'accept').length).toBe(1)
  })

  it('Undo, Remove and Withdraw forms have no accept field', () => {
    for (const id of ['friends-declined-heading', 'friends-list-heading', 'friends-requested-heading'])
      for (const f of rowForms(id)) expect(f.inner).not.toMatch(/name="accept"/)
  })
})

describe('FriendsPage: client props', () => {
  type El = { type?: { name?: string }; props?: { children?: unknown; rows?: unknown } }
  const propsOf = (node: unknown, name: string, out: unknown[] = []): unknown[] => {
    if (Array.isArray(node)) node.forEach((n) => propsOf(n, name, out))
    else if (typeof node === 'object' && node !== null) {
      const el = node as El
      if (el.type?.name === name) out.push(el.props?.rows)
      propsOf(el.props?.children, name, out)
    }
    return out
  }

  it('hands the row lists no `since` (extra layer behind the stable since from F1, so a decline can never leak through it)', () => {
    const lists = propsOf(FriendsPage({ rows: ALL }), 'FriendRows')
    expect(lists.length).toBe(4)
    for (const rows of lists) for (const r of rows as object[]) expect(r).not.toHaveProperty('since')
    expect(JSON.stringify(lists)).not.toContain('2026-10')
  })
})

describe('AddFriendForm', () => {
  const html = addForm()
  const input = () => /<input\b([^>]*)>/.exec(html)?.[1] ?? ''

  it('is a form in a region named Add a friend, labelled by its h2', () => {
    expect(html).toMatch(/<section\b[^>]*aria-labelledby="friends-add-heading"/)
    const h2 = byId(html, 'friends-add-heading')
    expect(h2?.tag).toBe('h2')
    expect(plain(h2!.inner)).toBe('Add a friend')
    expect(forms(html)[0]!.attrs).toContain('aria-labelledby="friends-add-heading"')
  })

  it('has a Username label tied to the input id', () => {
    const label = els(html, 'label')[0]!
    expect(plain(label.inner)).toBe('Username')
    expect(attr(label.attrs, 'for')).toBe('friends-username')
    expect(attr(input(), 'id')).toBe('friends-username')
  })

  it('the input posts `username` and is set up for a handle: no autofill, no auto-capitalise, no spellcheck, send key', () => {
    const a = input()
    expect(attr(a, 'name')).toBe('username')
    expect(attr(a, 'type')).toBe('text')
    expect(attr(a, 'autocomplete')).toBe('off')
    expect(attr(a, 'autocapitalize')).toBe('none')
    expect(attr(a, 'autocorrect')).toBe('off')
    expect(attr(a, 'spellcheck')).toBe('false')
    expect(attr(a, 'enterkeyhint')).toBe('send')
  })

  it('has no maxlength, so "ben " with a trailing space reaches parseUsername', () => {
    expect(attr(input(), 'maxlength')).toBeNull()
    expect(attr(input(), 'maxLength')).toBeNull()
  })

  it('is not invalid, read-only or disabled at rest, and the form is not busy', () => {
    const a = input()
    expect(attr(a, 'aria-invalid')).toBeNull()
    expect(attr(a, 'readonly')).toBeNull()
    expect(attr(a, 'disabled')).toBeNull()
    expect(forms(html)[0]!.attrs).not.toContain('aria-busy="true"')
  })

  it('is described by the help line, which says what a friend sees (G2)', () => {
    expect(attr(input(), 'aria-describedby')?.split(' ')).toContain('friends-username-help')
    expect(plain(byId(html, 'friends-username-help')!.inner)).toBe(HELP)
  })

  it('has one Send request submit button, not disabled at rest', () => {
    const b = els(html, 'button')
    expect(b).toHaveLength(1)
    expect(plain(b[0]!.inner)).toBe('Send request')
    expect(attr(b[0]!.attrs, 'type')).toBe('submit')
    expect(attr(b[0]!.attrs, 'aria-disabled')).toBeNull()
  })

  it('always has an empty form alert region (role=alert, id friends-form-alert) so a message is announced when it appears', () => {
    const alert = byId(html, 'friends-form-alert')
    expect(alert?.tag).toBe('p')
    expect(attr(alert!.attrs, 'role')).toBe('alert')
    expect(plain(alert!.inner)).toBe('')
  })

  it('carries no hidden field: the username input is the only identifier', () => {
    expect(hiddenInputs(html)).toEqual([])
    expect(html).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/i)
    expect(html).not.toContain('@users.invalid')
  })
})
