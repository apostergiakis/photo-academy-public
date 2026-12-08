import { createElement, type ComponentType } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'

// Red first (F4): InviteSheet has no friends section yet (h2 reads "Invite link", no list, no h3).
// Initial server render only (no DOM, no effects, no jsdom in this repo), like board-page-ui.test.ts and friends-page.test.ts.
// Clicks, the pending labels (Inviting…, Cancelling…), row alerts, status lines and focus moves are not reachable in static
// markup: their strings and logic are pinned in board-invite-model.test.ts (inviteResultMessage, settleInviteCall,
// nextFocusAfterLeave) and the interaction is left to the verifier by hand and to F5's E2E.
//
// PINNED PROPS (src/domains/challenges/ui/InviteSheet.tsx, client component; B4/B6 props unchanged):
//   friends:      readonly { username; displayName: string | null; state: 'invitable' | 'invited' }[] | null
//                 (null = the route's board_invitable_friends read failed); required.
//   invite:       (boardId: unknown, username: unknown) => Promise<{ ok: true } | { ok: false; error: string }>
//   cancelInvite: same shape
//   The component sorts the rows A-Z itself (F3 orders them, the sheet does not rely on it).
// Markup contract (design spec F4 §2.1, §5, §6):
//   <dialog aria-labelledby="invite-title"> ... <h2 id="invite-title">Invite <em>friends</em></h2>
//   <ul aria-labelledby="invite-title"> of <li> rows; each row: the name (username, " · ", display name), then
//     invitable: one <form> with <input type=hidden name=username value=ben> and a button "Invite" named "Invite ben",
//                aria-describedby="invite-friends-help"
//     invited:   a native-disabled button "Invited" named "Invited ben", and one <form> with the same hidden input and a
//                button "Cancel" named "Cancel invite for ben"
//   <p id="invite-friends-help">help line</p>, then <section aria-labelledby="invite-link-heading"> holding
//   <h3 id="invite-link-heading">Or share the invite link</h3> and the unchanged B4 link block.
vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }), usePathname: () => '/boards/b' }))
const { InviteSheet } = await import('@/domains/challenges/ui/InviteSheet')

type Row = { username: string; displayName: string | null; state: 'invitable' | 'invited' }
const BOARD = '33333333-3333-4333-8333-333333333333'
const CODE = 'abcdef0123456789abcd'
const noop = async () => ({ ok: true as const })
const sheet = (friends: readonly Row[] | null, over: Record<string, unknown> = {}) =>
  renderToStaticMarkup(
    createElement(InviteSheet as unknown as ComponentType<Record<string, unknown>>, {
      boardId: BOARD,
      code: CODE,
      regenerate: async () => ({ ok: true as const, code: CODE }),
      friends,
      invite: noop,
      cancelInvite: noop,
      ...over,
    }),
  )
const row = (username: string, state: Row['state'] = 'invitable', displayName: string | null = null): Row => ({ username, displayName, state })

const decode = (s: string) => s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
const plain = (html: string) => decode(html.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim()
const withoutHidden = (html: string) => html.replace(/<(svg|span)\b[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/\1>/g, '')
const els = (html: string, tag: string) => [...html.matchAll(new RegExp(`<${tag}\\b([^>]*)>([\\s\\S]*?)</${tag}>`, 'g'))].map((m) => ({ attrs: m[1] ?? '', inner: m[2] ?? '' }))
const attr = (attrs: string, name: string) => {
  const m = new RegExp(`(?:^|\\s)${name}(?:="([^"]*)")?(?=\\s|/|$)`, 'i').exec(attrs)
  return m ? decode(m[1] ?? '') : null
}
const byId = (html: string, id: string) => {
  const m = new RegExp(`<(\\w+)\\b([^>]*\\sid="${id}"[^>]*)>([\\s\\S]*?)</\\1>`).exec(html)
  expect(m, `an element with id ${id}`).not.toBeNull()
  return m ? { tag: m[1]!, attrs: m[2]!, inner: m[3]! } : { tag: '', attrs: '', inner: '' }
}
/** The <li> items of the <ul aria-labelledby=id>. */
const items = (html: string, headingId: string) => {
  const ul = new RegExp(`<ul\\b[^>]*aria-labelledby="${headingId}"[^>]*>([\\s\\S]*?)</ul>`).exec(html)?.[1] ?? ''
  return els(ul, 'li').map((li) => li.inner)
}
/** Accessible name: aria-label, else the text that is not aria-hidden (so visually hidden text counts). */
const nameOf = (b: { attrs: string; inner: string }) => attr(b.attrs, 'aria-label') ?? plain(withoutHidden(b.inner))
const buttons = (html: string) => els(html, 'button')
const hidden = (html: string) =>
  [...html.matchAll(/<input\b([^>]*)>/g)]
    .map((m) => m[1] ?? '')
    .filter((a) => attr(a, 'type') === 'hidden' && !(attr(a, 'name') ?? '').startsWith('$ACTION'))
    .map((a) => [attr(a, 'name'), attr(a, 'value')])
/** The link block's section; asserted to exist so a missing wrapper fails as an assertion. */
const linkSection = (html: string) => {
  const m = /<section\b[^>]*aria-labelledby="invite-link-heading"[^>]*>([\s\S]*)<\/section>/.exec(html)
  expect(m, 'the link block section').not.toBeNull()
  return m?.[1] ?? ''
}
const at = (html: string, needle: string) => html.indexOf(needle)
/** The friend rows, asserted to exist first so a missing list fails as an assertion, not a TypeError. */
const friendRows = (html: string, n: number) => {
  const r = items(html, 'invite-title')
  expect(r).toHaveLength(n)
  return r
}

const HELP = 'Friends you invite see the board name until they accept. Only members see the board.'
const READ_FAILED = "Couldn't load your friends. Close this and open Invite again."
const FRIENDS = [row('zed', 'invited', 'Zed Z'), row('amy'), row('ben', 'invitable', 'Ben'), row('mia', 'invited')]

describe('InviteSheet: heading and dialog name', () => {
  const html = sheet(FRIENDS)

  it('is a dialog named by the h2 "Invite friends", with "friends" in italics', () => {
    expect(html).toMatch(/<dialog\b[^>]*aria-labelledby="invite-title"/)
    const h2 = byId(html, 'invite-title')!
    expect(h2.tag).toBe('h2')
    expect(plain(h2.inner)).toBe('Invite friends')
    expect(h2.inner).toMatch(/<em>friends<\/em>/)
  })

  it('no longer has the B4 "Invite link" heading, and keeps the Close button named Close', () => {
    expect(plain(byId(html, 'invite-title')!.inner)).not.toContain('link')
    expect(buttons(html).map(nameOf)).toContain('Close')
  })

  it('keeps one hidden status region first, empty at rest', () => {
    const status = els(html, 'p').find((p) => attr(p.attrs, 'role') === 'status')!
    expect(attr(status.attrs, 'aria-atomic')).toBe('true')
    expect(plain(status.inner)).toBe('')
  })
})

describe('InviteSheet: the friends list', () => {
  const html = sheet(FRIENDS)

  it('is a list labelled by the heading, one row per friend, A to Z by username whatever the state', () => {
    expect(html).toMatch(/<ul\b[^>]*aria-labelledby="invite-title"/)
    const rows = items(html, 'invite-title')
    expect(rows).toHaveLength(4)
    expect(rows.map((r) => plain(r))).toEqual([
      expect.stringMatching(/^amy(?! ·)/),
      expect.stringMatching(/^ben · Ben/),
      expect.stringMatching(/^mia(?! ·)/),
      expect.stringMatching(/^zed · Zed Z/),
    ])
  })

  it('an invitable row has one Invite button named "Invite <username>" that starts with its visible label', () => {
    const [amy] = friendRows(html, 4)
    const bs = buttons(amy!)
    expect(bs).toHaveLength(1)
    expect(nameOf(bs[0]!)).toBe('Invite amy')
    expect(plain(withoutHidden(bs[0]!.inner)).startsWith('Invite')).toBe(true)
    expect(attr(bs[0]!.attrs, 'disabled')).toBeNull()
    expect(attr(bs[0]!.attrs, 'aria-disabled')).toBeNull()
  })

  it('every Invite button is described by the help line', () => {
    friendRows(html, 4)
    const invitable = items(html, 'invite-title').flatMap(buttons).filter((b) => nameOf(b).startsWith('Invite '))
    expect(invitable).toHaveLength(2)
    for (const b of invitable) expect(attr(b.attrs, 'aria-describedby')).toBe('invite-friends-help')
  })

  it('an invited row shows Invited as a native-disabled button and a Cancel button named for the friend', () => {
    const rows = friendRows(html, 4)
    const zed = rows[3]!
    const bs = buttons(zed)
    expect(bs.map(nameOf)).toEqual(['Invited zed', 'Cancel invite for zed'])
    expect(attr(bs[0]!.attrs, 'disabled')).not.toBeNull()
    expect(plain(withoutHidden(bs[0]!.inner)).startsWith('Invited')).toBe(true)
    expect(plain(withoutHidden(bs[1]!.inner)).startsWith('Cancel')).toBe(true)
    expect(attr(bs[1]!.attrs, 'disabled')).toBeNull()
    expect(attr(bs[1]!.attrs, 'aria-disabled')).toBeNull()
  })

  it('an invited row has no Invite button and an invitable row has no Cancel or Invited', () => {
    const rows = friendRows(html, 4)
    expect(buttons(rows[3]!).map(nameOf).some((n) => n.startsWith('Invite '))).toBe(false)
    expect(buttons(rows[0]!).map(nameOf).some((n) => /^(Cancel|Invited)/.test(n))).toBe(false)
  })

  it('each row posts only a hidden username: the Invite form and the Cancel form, nothing else', () => {
    const rows = friendRows(html, 4)
    expect(hidden(rows[0]!)).toEqual([['username', 'amy']])
    expect(hidden(rows[3]!)).toEqual([['username', 'zed']])
    expect(hidden(html).map(([n]) => n)).toEqual(['username', 'username', 'username', 'username'])
  })

  it('every action button sits inside a form', () => {
    for (const li of friendRows(html, 4)) {
      const inForms = els(li, 'form').flatMap((f) => buttons(f.inner))
      const actionable = buttons(li).filter((b) => attr(b.attrs, 'disabled') === null)
      expect(inForms.length).toBe(actionable.length)
    }
  })

  it('a long list keeps one row per friend', () => {
    const many = Array.from({ length: 12 }, (_, i) => row(`friend_${String(i).padStart(2, '0')}`))
    friendRows(sheet(many), 12)
  })

  it('writes display names and usernames as text: markup in a name is escaped', () => {
    const evil = sheet([row('ben', 'invitable', '<img src=x onerror=alert(1)>')])
    expect(evil).not.toContain('<img')
    expect(plain(friendRows(evil, 1)[0]!)).toContain('<img src=x onerror=alert(1)>')
  })
})

describe('InviteSheet: help line and link block', () => {
  const html = sheet(FRIENDS)

  it('has the help line with id invite-friends-help', () => {
    const help = byId(html, 'invite-friends-help')!
    expect(help.tag).toBe('p')
    expect(plain(help.inner)).toBe(HELP)
  })

  it('wraps the link block in a section labelled by an h3 "Or share the invite link"', () => {
    expect(html).toMatch(/<section\b[^>]*aria-labelledby="invite-link-heading"/)
    const h3 = byId(html, 'invite-link-heading')!
    expect(h3.tag).toBe('h3')
    expect(plain(h3.inner)).toBe('Or share the invite link')
    expect(els(html, 'h3')).toHaveLength(1)
  })

  it('keeps the B4 link block: URL box, Copy, privacy line, Regenerate link', () => {
    const section = linkSection(html)
    expect(plain(byId(section, 'invite-url')!.inner)).toContain(`/boards/join/${CODE}`)
    expect(buttons(section).map(nameOf)).toEqual(expect.arrayContaining(['Copy', 'Regenerate link']))
    expect(plain(section)).toContain('Anyone with this link can join. Only members see the board.')
  })

  it('DOM order: heading, friends list, help line, link heading, URL', () => {
    const order = ['id="invite-title"', '<ul', 'id="invite-friends-help"', 'id="invite-link-heading"', 'id="invite-url"'].map((n) => at(html, n))
    expect(order.every((i) => i >= 0)).toBe(true)
    expect([...order].sort((a, b) => a - b)).toEqual(order)
  })

  it('the friends buttons are not part of the link block', () => {
    const section = linkSection(html)
    expect(buttons(section).map(nameOf).some((n) => /^(Invite|Invited|Cancel invite) /.test(n))).toBe(false)
  })
})

describe('InviteSheet: no friends to list', () => {
  const html = sheet([])

  it('shows "Add friends to invite them here." with Add friends as a link to /friends, and no list', () => {
    expect(plain(html)).toContain('Add friends to invite them here.')
    const link = [...html.matchAll(/<a\b([^>]*)>([\s\S]*?)<\/a>/g)].map((m) => ({ href: attr(m[1] ?? '', 'href'), name: plain(m[2] ?? '') }))
    expect(link).toContainEqual({ href: '/friends', name: 'Add friends' })
    expect(html).not.toMatch(/<ul\b[^>]*aria-labelledby="invite-title"/)
    expect(hidden(html)).toEqual([])
  })

  it('still shows the heading, the help line and the whole link block', () => {
    expect(plain(byId(html, 'invite-title')!.inner)).toBe('Invite friends')
    expect(plain(byId(html, 'invite-friends-help')!.inner)).toBe(HELP)
    expect(plain(byId(html, 'invite-link-heading')!.inner)).toBe('Or share the invite link')
    expect(buttons(html).map(nameOf)).toEqual(expect.arrayContaining(['Copy', 'Regenerate link']))
  })

  it('does not show the read-failed line', () => {
    expect(plain(html)).not.toContain(READ_FAILED)
  })
})

describe('InviteSheet: friends read failed (null)', () => {
  const html = sheet(null)

  it('shows the load-failed line, no list, no Add friends link', () => {
    expect(plain(html)).toContain(READ_FAILED)
    expect(html).not.toMatch(/<ul\b[^>]*aria-labelledby="invite-title"/)
    expect(plain(html)).not.toContain('Add friends')
    expect(html).not.toContain('href="/friends"')
  })

  it('still shows the help line and a working link block', () => {
    expect(plain(byId(html, 'invite-friends-help')!.inner)).toBe(HELP)
    expect(buttons(html).map(nameOf)).toEqual(expect.arrayContaining(['Copy', 'Regenerate link']))
    expect(plain(byId(html, 'invite-url')!.inner)).toContain(CODE)
  })
})

describe('InviteSheet: privacy', () => {
  it('writes no user id, auth address, since date or member count', () => {
    friendRows(sheet(FRIENDS), 4)
    for (const html of [sheet(FRIENDS), sheet([]), sheet(null)]) {
      expect(html).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-/i)
      expect(html).not.toContain('@users.invalid')
      expect(plain(html)).not.toMatch(/\d+ members?/i)
    }
  })

  it('the board id never reaches the markup (the page binds it through props)', () => {
    expect(sheet(FRIENDS)).not.toContain(BOARD)
  })

  it('never shows a user-visible error code or apology word', () => {
    expect(plain(sheet(FRIENDS))).not.toMatch(/board_invite_invalid|P0001|42501|\b(sorry|oops)\b/i)
  })
})

describe('InviteSheet: ?invite=regenerate keeps working inside the link section', () => {
  it('opens with the regenerate confirm expanded for ?invite=regenerate, still inside the link section', () => {
    const html = sheet(FRIENDS, { confirmFirst: true })
    const section = linkSection(html)
    expect(plain(section)).toContain('The old link stops working. People already in stay in.')
  })
})
