import { describe, expect, it } from 'vitest'
import { notificationBody, notificationPayload } from '@/domains/identity/domain/notification-text'

// Red first (N2): src/domains/identity/domain/notification-text.ts does not exist yet.
//
// PINNED CONTRACT (Blueprint 261019b §4.3, ADR 0041 name rule, owner gate G6 "names + Board title on the lock screen").
//   notificationPayload({ id, kind, actorName, boardName }): { title, body, url }
//     kind      'friend_request' | 'friend_accepted' | 'board_invite' | 'board_shot'
//     actorName the already-resolved name (Display name, then Username, then "A member"); this function never resolves it
//     boardName the Board's title, used by board_invite and board_shot only
//   title is always "Photo Academy"; url is `/notifications/open/<id>`; no other key ever.
// Pure TypeScript: no database, no env, no next/*.
const ID = '5b0f0d54-8a53-4a53-9d0a-1f6f0c7f2a11'
const input = (over: Record<string, unknown> = {}) =>
  ({ id: ID, kind: 'friend_request', actorName: 'Maria', boardName: null, ...over }) as Parameters<typeof notificationPayload>[0]

describe('notificationPayload wording', () => {
  it.each([
    ['friend_request', 'Maria sent you a friend request'],
    ['friend_accepted', 'Maria accepted your friend request'],
    ['board_invite', 'Maria invited you to Weekend Bingo'],
    ['board_shot', 'Maria posted a shot to Weekend Bingo'],
  ] as const)('%s body names the actor (and the Board title where there is one)', (kind, body) => {
    expect(notificationPayload(input({ kind, boardName: 'Weekend Bingo' }))).toEqual({
      title: 'Photo Academy',
      body,
      url: `/notifications/open/${ID}`,
    })
  })

  it.each(['friend_request', 'friend_accepted'] as const)('%s does not mention the Board even when a Board name is supplied', (kind) => {
    expect(notificationPayload(input({ kind, boardName: 'Weekend Bingo' })).body).not.toContain('Weekend Bingo')
  })

  it('uses the supplied fallback name verbatim ("A member")', () => {
    expect(notificationPayload(input({ actorName: 'A member', kind: 'board_shot', boardName: 'Bingo' })).body).toBe(
      'A member posted a shot to Bingo',
    )
  })

  it('the url follows the row id, so each Notification opens its own row', () => {
    const other = '11111111-2222-4333-8444-555555555555'
    expect(notificationPayload(input({ id: other })).url).toBe(`/notifications/open/${other}`)
  })
})

describe('notificationPayload privacy and plain text', () => {
  it.each(['friend_request', 'friend_accepted', 'board_invite', 'board_shot'] as const)(
    '%s returns exactly title, body and url and nothing else',
    (kind) => {
      const out = notificationPayload(
        // extra fields a careless caller might pass: none may be forwarded
        input({ kind, boardName: 'Bingo', shotId: 'shot-1', imageUrl: 'https://r2.example/x.jpg', icon: 'https://x/y.png', exif: { iso: 100 }, actorId: 'u-1' }),
      )
      expect(Object.keys(out).sort()).toEqual(['body', 'title', 'url'])
      const text = JSON.stringify(out)
      for (const leak of ['shot-1', 'r2.example', 'y.png', 'iso', 'u-1', 'http']) expect(text).not.toContain(leak)
    },
  )

  it('inserts names as plain text: no HTML escaping, no markup interpretation, no trimming of the name itself', () => {
    const out = notificationPayload(input({ kind: 'board_shot', actorName: '<b>Eve</b> & "co"', boardName: '<img src=x onerror=alert(1)>' }))
    expect(out.body).toBe('<b>Eve</b> & "co" posted a shot to <img src=x onerror=alert(1)>')
    expect(out.title).toBe('Photo Academy')
  })

  it('a name cannot change the url or the title', () => {
    const out = notificationPayload(input({ actorName: '/notifications/open/evil', boardName: '../x' }))
    expect(out.url).toBe(`/notifications/open/${ID}`)
    expect(out.title).toBe('Photo Academy')
  })
})

// N4 (design spec N4 section 5): the lock-screen sentence and the list row sentence come from one function, so they cannot drift.
//   notificationBody({ kind, actorName, boardName }): string        (object argument, like notificationPayload)
// notificationPayload keeps its contract and now takes its body from notificationBody.
describe('notificationBody (shared by the push and the list)', () => {
  it.each([
    ['friend_request', 'Maria sent you a friend request'],
    ['friend_accepted', 'Maria accepted your friend request'],
    ['board_invite', 'Maria invited you to Weekend Bingo'],
    ['board_shot', 'Maria posted a shot to Weekend Bingo'],
  ] as const)('%s is the spec sentence, with no trailing full stop', (kind, sentence) => {
    expect(notificationBody({ kind, actorName: 'Maria', boardName: 'Weekend Bingo' })).toBe(sentence)
    expect(sentence.endsWith('.')).toBe(false)
  })

  it.each(['friend_request', 'friend_accepted', 'board_invite', 'board_shot'] as const)('notificationPayload(%s).body is exactly notificationBody', (kind) => {
    for (const [actorName, boardName] of [['Maria', 'Weekend Bingo'], ['A member', 'Golden Hour'], ['<b>Eve</b> & "co"', '<img src=x>']] as const) {
      expect(notificationPayload(input({ kind, actorName, boardName })).body).toBe(notificationBody({ kind, actorName, boardName }))
    }
  })

  it('inserts names as plain text, never escaped, so a row renders it as text only when React does the escaping', () => {
    expect(notificationBody({ kind: 'board_shot', actorName: '<b>Eve</b>', boardName: '<i>x</i>' })).toBe('<b>Eve</b> posted a shot to <i>x</i>')
  })

  it('a friend sentence never mentions the Board, even when a name is passed', () => {
    expect(notificationBody({ kind: 'friend_request', actorName: 'Maria', boardName: 'Weekend Bingo' })).not.toContain('Weekend Bingo')
  })
})
