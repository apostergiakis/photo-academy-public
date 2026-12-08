import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it, vi } from 'vitest'
import { NOTIFICATION_LIST_COPY as C } from '@/domains/identity/domain/notification-list'

// Red first (N4): src/domains/identity/ui/NotificationList.tsx does not exist yet. Static markup with react-dom/server (no DOM
// environment in this repo; file ends .test.ts, JSX is createElement), like friends-page.test.ts. What needs a click or an effect
// (Marking..., offline, focus to the h1, clearAppBadge on mount) is pinned elsewhere: the badge in notification-list.test.ts
// (clearDeviceBadge), the action in notifications-server.test.ts; the wiring is left to the verifier and N5.
//
// PINNED PROPS
//   NotificationList({ rows, now, action }) named export of src/domains/identity/ui/NotificationList.tsx
//     rows    NotificationRowModel[]   { id, kind, sentence, href, unread, createdAt }, newest first (from notificationRows)
//     now     Date                     the server's clock, so the relative times are deterministic
//     action  (prev, formData) => Promise<{ status: 'idle' | 'done' | 'error' }>   markAllNotificationsReadAction
//   Rows are PLAIN <a> elements (never next/link): a prefetch is a GET and would mark the row read before the tap.
vi.mock('next/link', async () => {
  const { createElement: h } = await import('react')
  // Any use of next/link leaves this marker on the anchor, so a row built with it can be told apart.
  return { default: (p: Record<string, unknown>) => h('a', { ...p, 'data-next-link': 'true' }) }
})
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }), usePathname: () => '/notifications', unstable_rethrow: vi.fn() }))

const { NotificationList } = await import('@/domains/identity/ui/NotificationList')

const NOW = new Date('2026-10-19T12:00:00.000Z')
const ID1 = '5b0f0d54-8a53-4a53-9d0a-1f6f0c7f2a11'
const ID2 = '11111111-2222-4333-8444-555555555555'
const ID3 = '99999999-2222-4333-8444-555555555555'
const model = (over: Record<string, unknown> = {}) => ({
  id: ID1, kind: 'friend_request', sentence: 'apo sent you a friend request', href: `/notifications/open/${ID1}`, unread: true,
  createdAt: '2026-10-19T11:55:00.000Z', ...over,
})
const action = async () => ({ status: 'idle' as const })
const list = (rows: unknown[]) => renderToStaticMarkup(createElement(NotificationList, { rows, now: NOW, action } as never))

const decode = (s: string) => s.replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
const plain = (html: string) => decode(html.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim()
const attr = (attrs: string, name: string) => {
  const m = new RegExp(`(?:^|\\s)${name}(?:="([^"]*)")?(?=\\s|/|$)`, 'i').exec(attrs)
  return m ? decode(m[1] ?? '') : null
}
function elements(html: string, tag: string): { attrs: string; inner: string }[] {
  const out: { attrs: string; inner: string }[] = []
  const open = new RegExp(`<${tag}\\b([^>]*)>`, 'g')
  let m: RegExpExecArray | null
  while ((m = open.exec(html))) {
    let depth = 1
    const scan = new RegExp(`<(/?)${tag}\\b[^>]*>`, 'g')
    scan.lastIndex = open.lastIndex
    let s: RegExpExecArray | null
    while ((s = scan.exec(html))) {
      depth += s[1] ? -1 : 1
      if (depth === 0) {
        out.push({ attrs: m[1] ?? '', inner: html.slice(open.lastIndex, s.index) })
        break
      }
    }
  }
  return out
}
const withoutHidden = (html: string) => html.replace(/<(svg|span)\b[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/\1>/g, '')
const anchors = (html: string) =>
  elements(html, 'a').map((a) => ({
    href: attr(a.attrs, 'href'),
    nextLink: attr(a.attrs, 'data-next-link') === 'true',
    name: plain(withoutHidden(a.inner)).replace(/^Unread:\s*/, 'Unread: '),
    inner: a.inner,
  }))
const items = (html: string) => elements(elements(html, 'ul')[0]?.inner ?? '', 'li')
const buttons = (html: string) => elements(html, 'button').map((b) => ({ ...b, name: plain(b.inner) }))
const regions = (html: string, role: 'status' | 'alert') => elements(html, 'p').filter((p) => attr(p.attrs, 'role') === role)

const MIXED = [
  model({ id: ID1, sentence: 'apo sent you a friend request', unread: true, createdAt: '2026-10-19T11:55:00.000Z' }),
  model({ id: ID2, kind: 'board_shot', sentence: 'maria posted a shot to Weekend Bingo', href: `/notifications/open/${ID2}`, unread: false, createdAt: '2026-10-18T11:00:00.000Z' }),
]

describe('NotificationList: the page', () => {
  const html = list(MIXED)

  it('has one h1 Notifications that is a programmatic focus target', () => {
    const h1 = elements(html, 'h1')
    expect(h1).toHaveLength(1)
    expect(plain(h1[0]?.inner ?? '')).toBe('Notifications')
    expect(attr(h1[0]?.attrs ?? '', 'tabindex')).toBe('-1')
  })

  it('has a list named by the h1, one item per row, in the given order', () => {
    const h1 = elements(html, 'h1')[0]
    const ul = elements(html, 'ul')[0]
    expect(attr(ul?.attrs ?? '', 'aria-labelledby')).toBe(attr(h1?.attrs ?? '', 'id'))
    expect(attr(ul?.attrs ?? '', 'aria-labelledby')).toBeTruthy()
    expect(items(html)).toHaveLength(2)
    expect(plain(items(html)[0]?.inner ?? '')).toContain('apo sent you a friend request')
    expect(plain(items(html)[1]?.inner ?? '')).toContain('maria posted a shot to Weekend Bingo')
  })

  it('has one always-present, empty status and alert pair', () => {
    expect(regions(html, 'status')).toHaveLength(1)
    expect(regions(html, 'alert')).toHaveLength(1)
    expect(plain(regions(html, 'status')[0]?.inner ?? '')).toBe('')
    expect(plain(regions(html, 'alert')[0]?.inner ?? '')).toBe('')
    for (const r of [...regions(html, 'status'), ...regions(html, 'alert')]) expect(attr(r.attrs, 'aria-atomic')).toBe('true')
  })

  it('ends with the Notification settings link to /me#notifications', () => {
    const settings = anchors(html).filter((a) => a.name === C.settings)
    expect(settings).toHaveLength(1)
    expect(settings[0]?.href).toBe('/me#notifications')
  })

  it('has no emoji', () => {
    expect(html).not.toMatch(/\p{Extended_Pictographic}/u)
  })
})

describe('NotificationList: rows', () => {
  const html = list(MIXED)
  const rowLinks = anchors(html).filter((a) => a.href?.startsWith('/notifications/open/'))

  it('each row is a link to /notifications/open/<id>, the id from the model', () => {
    expect(rowLinks.map((a) => a.href)).toEqual([`/notifications/open/${ID1}`, `/notifications/open/${ID2}`])
  })

  it('row links are plain anchors, not next/link (a prefetch would mark the row read)', () => {
    expect(rowLinks).toHaveLength(2)
    for (const a of rowLinks) expect(a.nextLink).toBe(false)
  })

  it('an unread row\'s link name starts "Unread:", a read row\'s does not', () => {
    expect(rowLinks.map((a) => a.name)).toEqual(['Unread: apo sent you a friend request', 'maria posted a shot to Weekend Bingo'])
  })

  it('the unread word is real text in the link, not only a colour or a dot', () => {
    expect(plain(rowLinks[0]?.inner ?? '')).toContain('Unread:')
    expect(plain(rowLinks[1]?.inner ?? '')).not.toContain('Unread')
  })

  it('shows the time as <time datetime> with the relative text, outside the link name', () => {
    const li = items(html)
    const t0 = elements(li[0]?.inner ?? '', 'time')[0]
    const t1 = elements(li[1]?.inner ?? '', 'time')[0]
    expect(attr(t0?.attrs ?? '', 'datetime')).toBe('2026-10-19T11:55:00.000Z')
    expect(plain(t0?.inner ?? '')).toBe('5 min ago')
    expect(plain(t1?.inner ?? '')).toBe('1 day ago')
    expect(rowLinks[0]?.name).not.toContain('min ago')
  })

  it('draws only decorative icons: every svg in a row is aria-hidden, two per row (kind icon and chevron)', () => {
    for (const li of items(html)) {
      const svgs = [...li.inner.matchAll(/<svg\b([^>]*)>/g)]
      expect(svgs).toHaveLength(2)
      for (const s of svgs) expect(attr(s[1] ?? '', 'aria-hidden')).toBe('true')
    }
  })

  it('renders names as text: markup in a sentence is escaped, never interpreted', () => {
    const out = list([model({ sentence: '<img src=x onerror=alert(1)> sent you a friend request' })])
    expect(out).not.toMatch(/<img\b/)
    expect(out).toContain('&lt;img')
  })

  it('never shows a path other than the open route: no target path, no id other than the row\'s', () => {
    expect(html).not.toContain('"/friends"')
    expect(html).not.toContain('/boards')
    expect(html).not.toContain(ID3)
  })
})

describe('NotificationList: Mark all read', () => {
  it('shows a Mark all read submit button inside a form when any row is unread', () => {
    const html = list(MIXED)
    const form = elements(html, 'form')
    expect(form).toHaveLength(1)
    const btn = buttons(form[0]?.inner ?? '')
    expect(btn.map((b) => b.name)).toEqual([C.markAll])
    expect(attr(btn[0]?.attrs ?? '', 'type')).toBe('submit')
    expect(attr(btn[0]?.attrs ?? '', 'aria-disabled')).toBeNull()
  })

  it('shows none when every row is read, and the rows are all without "Unread:"', () => {
    const html = list(MIXED.map((r) => ({ ...r, unread: false })))
    expect(buttons(html)).toHaveLength(0)
    expect(elements(html, 'form')).toHaveLength(0)
    expect(plain(html)).not.toContain('Unread')
  })

  it('the form posts no row id (it always marks all)', () => {
    const html = list(MIXED)
    expect(html).not.toMatch(/<input\b[^>]*name="(id|p_id|user_id)"/)
  })
})

describe('NotificationList: empty', () => {
  const html = list([])
  it('says Nothing here yet with its lead and no list, button or row', () => {
    expect(plain(html)).toContain(C.emptyLine)
    expect(plain(html)).toContain(C.emptyLead)
    expect(elements(html, 'ul')).toHaveLength(0)
    expect(buttons(html)).toHaveLength(0)
  })

  it('links Add a friend to /friends and Notification settings to /me#notifications', () => {
    const l = anchors(html)
    expect(l.find((a) => a.name === C.addFriend)?.href).toBe('/friends')
    expect(l.find((a) => a.name === C.settings)?.href).toBe('/me#notifications')
  })

  it('still has the h1 and the empty status and alert pair', () => {
    expect(plain(elements(html, 'h1')[0]?.inner ?? '')).toBe('Notifications')
    expect(regions(html, 'status')).toHaveLength(1)
    expect(regions(html, 'alert')).toHaveLength(1)
  })

  it('does not show the empty state when there are rows', () => {
    expect(plain(list(MIXED))).not.toContain(C.emptyLine)
  })
})
