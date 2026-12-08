import { describe, expect, it, vi } from 'vitest'
import {
  clearDeviceBadge,
  NOTIFICATION_LIST_COPY as C,
  notificationRows,
  relativeTime,
} from '@/domains/identity/domain/notification-list'

// Red first (N4): src/domains/identity/domain/notification-list.ts does not exist yet.
//
// PINNED CONTRACT (Blueprint 261019b section 4.5, design spec N4 sections 2.2, 5, 7, 9). Pure TypeScript, no next/react.
//   NOTIFICATION_LIST_COPY            every section-5 list string; keys are the spec's suggestions and are pinned here
//   relativeTime(createdAt: string, now: Date): string
//   notificationRows(rows: MyNotificationRow[]): NotificationRowModel[]
//     MyNotificationRow = the my_notifications() row: { id, kind, actor_name, board_name, target_path, read_at, created_at }
//     NotificationRowModel = { id, kind, sentence, href, unread, createdAt }   exactly these six keys, same order as the input
//   clearDeviceBadge(nav): Promise<void>   the app badge cleared when the list mounts (spec 3.4); `nav` is navigator or a fake
const NOW = new Date('2026-10-19T12:00:00.000Z')
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString()
const SEC = 1000
const MIN = 60 * SEC
const HOUR = 60 * MIN
const DAY = 24 * HOUR

describe('relativeTime (spec section 5)', () => {
  it.each([
    [0, 'Just now'],
    [59 * SEC, 'Just now'],
    [60 * SEC, '1 min ago'],
    [89 * SEC, '1 min ago'],
    [2 * MIN, '2 min ago'],
    [59 * MIN, '59 min ago'],
    [59 * MIN + 59 * SEC, '59 min ago'],
    [60 * MIN, '1 hour ago'],
    [119 * MIN, '1 hour ago'],
    [2 * HOUR, '2 hours ago'],
    [23 * HOUR, '23 hours ago'],
    [24 * HOUR, '1 day ago'],
    [47 * HOUR, '1 day ago'],
    [2 * DAY, '2 days ago'],
    [6 * DAY, '6 days ago'],
    [7 * DAY, '1 week ago'],
    [13 * DAY, '1 week ago'],
    [14 * DAY, '2 weeks ago'],
    [28 * DAY, '4 weeks ago'],
    [34 * DAY, '4 weeks ago'],
    [35 * DAY, '1 month ago'],
    [59 * DAY, '1 month ago'],
    [60 * DAY, '2 months ago'],
    [330 * DAY, '11 months ago'],
    [364 * DAY, '11 months ago'],
    [365 * DAY, '1 year ago'],
    [729 * DAY, '1 year ago'],
    [730 * DAY, '2 years ago'],
    [3650 * DAY, '10 years ago'],
  ])('%i ms old reads "%s"', (age, text) => {
    expect(relativeTime(ago(age), NOW)).toBe(text)
  })

  it.each([1, 60 * SEC, 5 * DAY])('a time in the future (clock skew, %i ms ahead) reads Just now, never a negative age', (ahead) => {
    expect(relativeTime(new Date(NOW.getTime() + ahead).toISOString(), NOW)).toBe('Just now')
  })

  it('uses the injected now, not the real clock', () => {
    expect(relativeTime('2020-01-01T00:00:00.000Z', new Date('2020-01-01T03:00:00.000Z'))).toBe('3 hours ago')
  })

  it('does not depend on the time zone of the offset in the timestamp', () => {
    expect(relativeTime('2026-10-19T14:00:00.000+02:00', NOW)).toBe('Just now')
    expect(relativeTime('2026-10-19T13:30:00.000+02:00', NOW)).toBe('30 min ago')
  })

  it('never shows a number for "Just now" or an invented count', () => {
    expect(relativeTime(ago(10 * SEC), NOW)).not.toMatch(/\d/)
  })
})

describe('NOTIFICATION_LIST_COPY (spec section 5, verbatim)', () => {
  const strings: Record<string, string> = {
    title: 'Notifications · Photo Academy',
    heading: 'Notifications',
    markAll: 'Mark all read',
    marking: 'Marking…',
    markedAll: 'All notifications marked read.',
    markError: "Couldn't mark your notifications read. Try again.",
    markOffline: "You're offline, so nothing was marked read. Try again when you're connected.",
    unread: 'Unread:',
    emptyLine: 'Nothing here yet.',
    emptyLead: 'When someone sends you a friend request, invites you to a Board or posts a shot to one of your Boards, it shows up here.',
    addFriend: 'Add a friend',
    settings: 'Notification settings',
    errorHeading: "Couldn't load your notifications",
    errorLine: 'Check your connection, then try again.',
    retry: 'Try again',
    navLabel: 'Notifications',
    navUnread: ', unread',
  }
  it.each(Object.entries(strings))('%s is exactly the spec string', (key, text) => {
    expect((C as Record<string, unknown>)[key]).toBe(text)
  })

  it('uses no emoji', () => {
    expect(JSON.stringify(Object.values(strings))).not.toMatch(/\p{Extended_Pictographic}/u)
  })
})

describe('notificationRows', () => {
  const ID1 = '5b0f0d54-8a53-4a53-9d0a-1f6f0c7f2a11'
  const ID2 = '11111111-2222-4333-8444-555555555555'
  const row = (over: Record<string, unknown> = {}) => ({
    id: ID1,
    kind: 'friend_request',
    actor_name: 'apo',
    board_name: null,
    target_path: '/friends',
    read_at: null,
    created_at: ago(5 * MIN),
    ...over,
  })
  const rows = (input: unknown[]) => notificationRows(input as Parameters<typeof notificationRows>[0])

  it.each([
    ['friend_request', null, 'apo sent you a friend request'],
    ['friend_accepted', null, 'apo accepted your friend request'],
    ['board_invite', 'Weekend Bingo', 'apo invited you to Weekend Bingo'],
    ['board_shot', 'Weekend Bingo', 'apo posted a shot to Weekend Bingo'],
  ])('maps a %s row to the shared sentence', (kind, board_name, sentence) => {
    expect(rows([row({ kind, board_name })])[0]?.sentence).toBe(sentence)
  })

  it('has exactly the six keys and nothing from the database row: no target_path, no actor, no user id', () => {
    const out = rows([row({ actor_id: 'someone', user_id: 'me', shot_id: 'shot-1', board_id: 'b-1', pushed_at: ago(0) })])
    expect(Object.keys(out[0] ?? {}).sort()).toEqual(['createdAt', 'href', 'id', 'kind', 'sentence', 'unread'])
    const text = JSON.stringify(out)
    for (const leak of ['target_path', '/friends', 'someone', 'shot-1', 'b-1', 'user_id', 'actor_id']) expect(text).not.toContain(leak)
  })

  it('builds href from the id only, as /notifications/open/<id>, never from target_path', () => {
    const out = rows([row({ id: ID1, target_path: '/boards/abc' }), row({ id: ID2, target_path: 'https://evil.example/x' })])
    expect(out.map((r) => r.href)).toEqual([`/notifications/open/${ID1}`, `/notifications/open/${ID2}`])
  })

  it('unread is exactly read_at === null', () => {
    const out = rows([row({ read_at: null }), row({ id: ID2, read_at: ago(MIN) })])
    expect(out.map((r) => r.unread)).toEqual([true, false])
  })

  it('keeps the database order (newest first) and passes created_at through as createdAt', () => {
    const a = row({ id: ID1, created_at: ago(MIN) })
    const b = row({ id: ID2, created_at: ago(DAY) })
    const out = rows([a, b])
    expect(out.map((r) => r.id)).toEqual([ID1, ID2])
    expect(out.map((r) => r.createdAt)).toEqual([a.created_at, b.created_at])
  })

  it('a null actor name reads "A member"', () => {
    expect(rows([row({ actor_name: null })])[0]?.sentence).toBe('A member sent you a friend request')
  })

  it.each(['board_invite', 'board_shot'])('a %s row with no Board name never prints null or undefined', (kind) => {
    const sentence = rows([row({ kind, board_name: null })])[0]?.sentence ?? ''
    expect(sentence).not.toMatch(/\bnull\b|undefined/)
    expect(sentence.length).toBeGreaterThan(0)
  })

  it('drops a row whose kind is unknown rather than rendering it', () => {
    expect(rows([row({ kind: 'reminder' }), row({ id: ID2 })]).map((r) => r.id)).toEqual([ID2])
  })

  it('keeps names as plain text: markup in a name is not interpreted or escaped here (React escapes it when rendering)', () => {
    expect(rows([row({ actor_name: '<b>Eve</b>' })])[0]?.sentence).toBe('<b>Eve</b> sent you a friend request')
  })

  it('an empty list maps to an empty list', () => {
    expect(rows([])).toEqual([])
  })
})

describe('clearDeviceBadge (spec 3.4)', () => {
  it('calls clearAppBadge once, as a method of the navigator (the real one needs its this)', async () => {
    const nav = {
      calls: 0,
      self: null as unknown,
      clearAppBadge(this: unknown) {
        nav.calls++
        nav.self = this
        return Promise.resolve()
      },
    }
    await clearDeviceBadge(nav)
    expect(nav.calls).toBe(1)
    expect(nav.self).toBe(nav)
  })

  it('does nothing and does not throw when the API is missing (most desktop browsers)', async () => {
    await expect(clearDeviceBadge({})).resolves.toBeUndefined()
    await expect(clearDeviceBadge(undefined as never)).resolves.toBeUndefined()
  })

  it('swallows a rejection', async () => {
    await expect(clearDeviceBadge({ clearAppBadge: vi.fn().mockRejectedValue(new Error('not allowed')) })).resolves.toBeUndefined()
  })

  it('swallows a synchronous throw', async () => {
    await expect(
      clearDeviceBadge({
        clearAppBadge: () => {
          throw new Error('boom')
        },
      }),
    ).resolves.toBeUndefined()
  })

  it('ignores a clearAppBadge that is not a function', async () => {
    await expect(clearDeviceBadge({ clearAppBadge: 'yes' } as never)).resolves.toBeUndefined()
  })
})
