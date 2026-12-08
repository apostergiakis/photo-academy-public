import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Database } from '@/lib/database.types'

// Red first (N2): src/domains/identity/server/dispatch.ts does not exist yet.
//
// PINNED CONTRACT (Blueprint 261019b §4.3, ADR 0041 "Permitted service-role operations", DL-0058..0062).
//   dispatchNotifications(actorId: string): Promise<void>      ('server-only'; never throws)
//   The only service-role operations (createAdminClient()), in this order:
//     1. CLAIM  from('notifications').update({ pushed_at: <iso now> }) filtered by actor_id = actorId, push_due = true,
//               pushed_at is null, created_at > now - 5 minutes (recent rows only, DL-0059), then .select() the rows.
//     2. READ   push_subscriptions, notification_prefs, notification_board_mutes for those rows' recipients (filtered by user_id).
//     3. NAMES  profiles.display_name (id = actor), boards.name (id = board_id), then rpc('actor_username', { p_user_id })
//               as the fallback when there is no Display name; still none -> "A member".
//     4. SEND   webpush.sendNotification({ endpoint, keys: { p256dh, auth } }, JSON.stringify(notificationPayload(...))) once per
//               subscription of the recipient; a 404 or 410 deletes that subscription by its id; anything else keeps it.
//   VAPID: serverEnv() VAPID_SUBJECT, NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY. Any one unset -> return before
//   createAdminClient() is called. Handed to web-push either by setVapidDetails(subject, public, private) or as the
//   `vapidDetails` option of sendNotification; both are accepted here.
//   Kinds map to prefs: friend_request and friend_accepted -> friends, board_invite -> board_invites, board_shot -> board_shots.
//   A disabled kind or a muted Board sends nothing, but the row stays claimed. No prefs row means everything on (G4).
//   Logs carry a status code only: never an endpoint, key, payload, name or error message.
//
// The fake admin client is an in-memory Postgres stand-in that honours eq, neq, in, is, gt, gte, lt, lte filters, update,
// delete, select-after-update, single and maybeSingle. A filter outside that set throws, so use those.
type Tables = Database['public']['Tables']
type Row<T extends keyof Tables> = Tables[T]['Row']

const h = vi.hoisted(() => ({
  env: {} as Record<string, string | undefined>,
  client: null as unknown,
  createAdminClient: vi.fn(),
  sendNotification: vi.fn(),
  setVapidDetails: vi.fn(),
  payloadCalls: [] as { kind: string; boardName: unknown }[],
}))
vi.mock('web-push', () => {
  const api = { sendNotification: h.sendNotification, setVapidDetails: h.setVapidDetails }
  return { default: api, ...api }
})
vi.mock('@/domains/identity/domain/notification-text', async (orig) => {
  const real = await orig<typeof import('@/domains/identity/domain/notification-text')>()
  return {
    ...real,
    notificationPayload: (i: Parameters<typeof real.notificationPayload>[0]) => {
      h.payloadCalls.push({ kind: i.kind, boardName: i.boardName })
      return real.notificationPayload(i)
    },
  }
})
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: h.createAdminClient }))
vi.mock('@/lib/env', () => ({ serverEnv: () => h.env }))

const NOW = new Date('2026-10-19T12:00:00.000Z')
const ago = (ms: number) => new Date(NOW.getTime() - ms).toISOString()
const MIN = 60_000

const ACTOR = '00000000-0000-4000-8000-0000000000a1'
const OTHER_ACTOR = '00000000-0000-4000-8000-0000000000a2'
const MARIA = '00000000-0000-4000-8000-0000000000b1'
const NINA = '00000000-0000-4000-8000-0000000000b2'
const BOARD = '33333333-3333-4333-8333-333333333333'
const BOARD_2 = '44444444-4444-4444-8444-444444444444'
const N1 = 'aaaaaaaa-0000-4000-8000-000000000001'
const N2 = 'aaaaaaaa-0000-4000-8000-000000000002'
const N3 = 'aaaaaaaa-0000-4000-8000-000000000003'

const VAPID = { subject: 'mailto:ops@example.test', pub: 'BPublicKeyFixtureNotReal', priv: 'private-key-fixture-not-real' }
// Device secrets: none of these strings may ever reach a log.
const EP1 = 'https://fcm.googleapis.com/fcm/send/endpoint-one-fixture'
const EP2 = 'https://web.push.apple.com/endpoint-two-fixture'
const EP3 = 'https://fcm.googleapis.com/fcm/send/endpoint-three-fixture'
const P256 = 'p256dh-fixture-not-real'
const AUTH = 'auth-fixture-not-real'

const notification = (over: Partial<Row<'notifications'>> = {}): Row<'notifications'> => ({
  id: N1,
  user_id: MARIA,
  kind: 'friend_request',
  actor_id: ACTOR,
  board_id: null,
  shot_id: null,
  push_due: true,
  pushed_at: null,
  read_at: null,
  created_at: ago(MIN),
  ...over,
})
const sub = (over: Partial<Row<'push_subscriptions'>> = {}): Row<'push_subscriptions'> => ({
  id: 'sub-1',
  user_id: MARIA,
  endpoint: EP1,
  p256dh: P256,
  auth: AUTH,
  user_agent: null,
  created_at: ago(60 * MIN),
  ...over,
})
const prefs = (over: Partial<Row<'notification_prefs'>> = {}): Row<'notification_prefs'> => ({
  user_id: MARIA,
  friends: true,
  board_invites: true,
  board_shots: true,
  ...over,
})
const profile = (id: string, display_name: string | null) => ({ id, display_name }) as Row<'profiles'>
const board = (id: string, name: string) => ({ id, name }) as Row<'boards'>

type AnyRow = Record<string, unknown>
type Call = { table: string; op: 'select' | 'update' | 'delete'; payload?: AnyRow; filters: [string, ...unknown[]][] }
const world = {
  tables: {} as Record<string, AnyRow[]>,
  calls: [] as Call[],
  rpcs: [] as { fn: string; args: unknown }[],
  rpcResult: { data: null as string | null, error: null as null | { code: string; message: string } },
  claimErrorOnce: false,
  failRead: null as string | null,
  /** Interleaved log of claim and send, to prove the claim precedes every send. */
  order: [] as string[],
}

const FILTERS = new Set(['eq', 'neq', 'in', 'is', 'gt', 'gte', 'lt', 'lte'])
function matches(row: AnyRow, [m, col, val]: [string, ...unknown[]]): boolean {
  const v = row[col as string]
  const time = (x: unknown) => new Date(String(x)).getTime()
  switch (m) {
    case 'eq': return v === val
    case 'neq': return v !== val
    case 'in': return (val as unknown[]).includes(v)
    case 'is': return val === null ? v == null : v === val
    case 'gt': return time(v) > time(val)
    case 'gte': return time(v) >= time(val)
    case 'lt': return time(v) < time(val)
    case 'lte': return time(v) <= time(val)
  }
  return false
}

function fakeClient() {
  return {
    from(table: string) {
      const call: Call = { table, op: 'select', filters: [] }
      world.calls.push(call)
      let returning = false
      let single: 'one' | 'maybe' | null = null
      const run = () => {
        const rows = world.tables[table] ?? (world.tables[table] = [])
        if (call.op === 'update' && table === 'notifications') {
          world.order.push('claim')
          if (world.claimErrorOnce) {
            world.claimErrorOnce = false
            return { data: null, error: { code: 'XX000', message: `claim failed ${EP1} ${P256}` } }
          }
        }
        if (call.op === 'select' && world.failRead === table) return { data: null, error: { code: 'XX001', message: `read failed ${EP1}` } }
        const hit = rows.filter((r) => call.filters.every((f) => matches(r, f)))
        if (call.op === 'update') for (const r of hit) Object.assign(r, call.payload)
        if (call.op === 'delete') world.tables[table] = rows.filter((r) => !hit.includes(r))
        const out = call.op === 'select' || returning ? hit.map((r) => ({ ...r })) : null
        if (single && out) return { data: out[0] ?? null, error: null }
        return { data: out, error: null }
      }
      const b: Record<string, unknown> = {}
      b.select = () => {
        if (call.op === 'select') call.payload = undefined
        else returning = true
        return b
      }
      b.update = (p: AnyRow) => ((call.op = 'update'), (call.payload = p), b)
      b.delete = () => ((call.op = 'delete'), b)
      for (const m of ['eq', 'neq', 'in', 'is', 'gt', 'gte', 'lt', 'lte', 'or', 'not', 'like', 'ilike', 'contains', 'match', 'filter']) {
        b[m] = (...args: unknown[]) => {
          if (!FILTERS.has(m)) throw new Error(`fake admin client: unsupported filter .${m}() - use eq, neq, in, is, gt, gte, lt or lte`)
          call.filters.push([m, ...args])
          return b
        }
      }
      for (const m of ['order', 'limit', 'range']) b[m] = () => b
      b.single = () => ((single = 'one'), b)
      b.maybeSingle = () => ((single = 'maybe'), b)
      b.then = (ok: (v: unknown) => unknown, ko: (e: unknown) => unknown) => Promise.resolve().then(run).then(ok, ko)
      return b
    },
    rpc: async (fn: string, args: unknown) => {
      world.rpcs.push({ fn, args })
      return { ...world.rpcResult }
    },
  }
}

const { dispatchNotifications } = await import('@/domains/identity/server/dispatch')

const ENV_KEYS = ['VAPID_SUBJECT', 'NEXT_PUBLIC_VAPID_PUBLIC_KEY', 'VAPID_PRIVATE_KEY'] as const
function setVapid(on: boolean | Partial<Record<(typeof ENV_KEYS)[number], string | undefined>> = true) {
  const values = on === true ? { VAPID_SUBJECT: VAPID.subject, NEXT_PUBLIC_VAPID_PUBLIC_KEY: VAPID.pub, VAPID_PRIVATE_KEY: VAPID.priv }
    : on === false ? {} : { VAPID_SUBJECT: VAPID.subject, NEXT_PUBLIC_VAPID_PUBLIC_KEY: VAPID.pub, VAPID_PRIVATE_KEY: VAPID.priv, ...on }
  h.env = { SUPABASE_URL: 'http://x.test', SUPABASE_PUBLISHABLE_KEY: 'p', INVITE_CODE: 'i'.repeat(16), ...values }
  for (const k of ENV_KEYS) vi.stubEnv(k, values[k as keyof typeof values] ?? '') // also covers a direct process.env read
}

/** What the fake web-push saw: [subscription, parsed payload] per send. */
const sent = () =>
  h.sendNotification.mock.calls.map(([s, body]) => ({
    endpoint: (s as { endpoint: string }).endpoint,
    keys: (s as { keys: { p256dh: string; auth: string } }).keys,
    payload: JSON.parse(String(body)) as { title: string; body: string; url: string },
  }))
const sentTo = () => sent().map((s) => s.endpoint)
const rowOf = (id: string) => world.tables.notifications?.find((r) => r.id === id)
const logged = () =>
  JSON.stringify(
    (['error', 'warn', 'log', 'info', 'debug'] as const).flatMap((m) => vi.mocked(console[m]).mock.calls),
  )

function seed(t: Partial<Record<string, AnyRow[]>>) {
  for (const [k, v] of Object.entries(t)) world.tables[k] = (v ?? []).map((r) => ({ ...r }))
}
/** One friend request from ACTOR to MARIA, Maria has one device, Actor has a Display name. */
function baseline() {
  seed({
    notifications: [notification()],
    push_subscriptions: [sub()],
    notification_prefs: [],
    notification_board_mutes: [],
    profiles: [profile(ACTOR, 'Apo')],
    boards: [board(BOARD, 'Weekend Bingo')],
  })
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(NOW)
  world.tables = {}
  world.calls = []
  world.rpcs = []
  world.rpcResult = { data: null, error: null }
  world.claimErrorOnce = false
  world.failRead = null
  world.order = []
  h.payloadCalls = []
  h.client = fakeClient()
  h.createAdminClient.mockReset().mockImplementation(() => h.client)
  h.sendNotification.mockReset().mockImplementation(async () => {
    world.order.push('send')
    return { statusCode: 201, body: '', headers: {} }
  })
  h.setVapidDetails.mockReset()
  setVapid(true)
  for (const m of ['error', 'warn', 'log', 'info', 'debug'] as const) vi.spyOn(console, m).mockImplementation(() => {})
  baseline()
})

afterEach(() => {
  // Every test, not only the dedicated one: the dispatcher never leaves the ADR 0041 list.
  const allowed: Record<string, Call['op'][]> = {
    notifications: ['update'],
    push_subscriptions: ['select', 'delete'],
    notification_prefs: ['select'],
    notification_board_mutes: ['select'],
    profiles: ['select'],
    boards: ['select'],
  }
  for (const c of world.calls) {
    expect(Object.keys(allowed), `table ${c.table} is outside ADR 0041`).toContain(c.table)
    expect(allowed[c.table], `${c.op} on ${c.table} is outside ADR 0041`).toContain(c.op)
  }
  for (const r of world.rpcs) expect(r.fn).toBe('actor_username')
  vi.useRealTimers()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
})

describe('dispatchNotifications: claim', () => {
  it('claims with one update that sets only pushed_at, filtered to the caller as actor, push_due, unpushed and recent', async () => {
    await dispatchNotifications(ACTOR)
    const claims = world.calls.filter((c) => c.table === 'notifications')
    expect(claims).toHaveLength(1)
    const [claim] = claims
    if (!claim) throw new Error('no claim call recorded')
    expect(claim.op).toBe('update')
    expect(Object.keys(claim.payload ?? {})).toEqual(['pushed_at'])
    expect(claim.payload?.pushed_at).toBe(NOW.toISOString())
    expect(claim.filters).toContainEqual(['eq', 'actor_id', ACTOR])
    expect(claim.filters).toContainEqual(['eq', 'push_due', true])
    expect(claim.filters).toContainEqual(['is', 'pushed_at', null])
    const recent = claim.filters.find(([m, col]) => (m === 'gt' || m === 'gte') && col === 'created_at')
    expect(recent, 'a created_at lower bound').toBeDefined()
    expect(new Date(String(recent?.[2])).getTime()).toBe(NOW.getTime() - 5 * MIN)
  })

  it('claims the row before any send, and marks it pushed_at', async () => {
    await dispatchNotifications(ACTOR)
    expect(world.order).toEqual(['claim', 'send'])
    expect(rowOf(N1)?.pushed_at).toBe(NOW.toISOString())
  })

  it('a second call finds nothing to claim and sends nothing (no double push)', async () => {
    await dispatchNotifications(ACTOR)
    await dispatchNotifications(ACTOR)
    expect(h.sendNotification).toHaveBeenCalledTimes(1)
  })

  it('leaves another actor\'s row untouched and unsent', async () => {
    seed({ notifications: [notification(), notification({ id: N2, actor_id: OTHER_ACTOR, user_id: NINA })], push_subscriptions: [sub(), sub({ id: 'sub-n', user_id: NINA, endpoint: EP2 })], profiles: [profile(ACTOR, 'Apo')] })
    await dispatchNotifications(ACTOR)
    expect(rowOf(N2)?.pushed_at).toBeNull()
    expect(sentTo()).toEqual([EP1])
  })

  it('does not claim a row that is not push_due (a batched Board Shot) or already pushed', async () => {
    seed({
      notifications: [notification({ id: N1, push_due: false }), notification({ id: N2, pushed_at: ago(2 * MIN) })],
      push_subscriptions: [sub()],
      profiles: [profile(ACTOR, 'Apo')],
    })
    await dispatchNotifications(ACTOR)
    expect(h.sendNotification).not.toHaveBeenCalled()
    expect(rowOf(N1)?.pushed_at).toBeNull()
    expect(rowOf(N2)?.pushed_at).toBe(ago(2 * MIN))
  })

  it('claims only recent rows: 4 minutes old is sent, 6 minutes old stays unclaimed and unsent (DL-0059)', async () => {
    seed({
      notifications: [notification({ id: N1, created_at: ago(4 * MIN) }), notification({ id: N2, user_id: NINA, created_at: ago(6 * MIN) })],
      push_subscriptions: [sub(), sub({ id: 'sub-n', user_id: NINA, endpoint: EP2 })],
      profiles: [profile(ACTOR, 'Apo')],
    })
    await dispatchNotifications(ACTOR)
    expect(sentTo()).toEqual([EP1])
    expect(rowOf(N2)?.pushed_at).toBeNull()
  })

  it('a failed claim sends nothing, does not throw and logs no message (it can carry device secrets)', async () => {
    world.claimErrorOnce = true
    await expect(dispatchNotifications(ACTOR)).resolves.toBeUndefined()
    expect(h.sendNotification).not.toHaveBeenCalled()
    for (const secret of [EP1, P256]) expect(logged()).not.toContain(secret)
  })
})

describe('dispatchNotifications: send', () => {
  it('sends one push per subscription of the recipient, each with the same JSON payload and the device keys', async () => {
    seed({ push_subscriptions: [sub(), sub({ id: 'sub-2', endpoint: EP2, p256dh: 'p2', auth: 'a2' }), sub({ id: 'sub-n', user_id: NINA, endpoint: EP3 })] })
    await dispatchNotifications(ACTOR)
    expect(h.sendNotification).toHaveBeenCalledTimes(2)
    expect(sent().map((s) => s.endpoint).sort()).toEqual([EP1, EP2].sort())
    expect(sent().find((s) => s.endpoint === EP2)?.keys).toEqual({ p256dh: 'p2', auth: 'a2' })
    for (const s of sent()) expect(s.payload).toEqual({ title: 'Photo Academy', body: 'Apo sent you a friend request', url: `/notifications/open/${N1}` })
  })

  it('sends nothing for a recipient with no subscription (the row is still claimed)', async () => {
    seed({ push_subscriptions: [] })
    await dispatchNotifications(ACTOR)
    expect(h.sendNotification).not.toHaveBeenCalled()
    expect(rowOf(N1)?.pushed_at).toBe(NOW.toISOString())
  })

  it('never sends to a subscription of someone who is not a recipient, and filters the subscription read by user', async () => {
    seed({ push_subscriptions: [sub({ id: 'sub-n', user_id: NINA, endpoint: EP3 })] })
    await dispatchNotifications(ACTOR)
    expect(h.sendNotification).not.toHaveBeenCalled()
    for (const c of world.calls.filter((c) => c.table === 'push_subscriptions' && c.op === 'select')) {
      expect(c.filters.some(([m, col]) => (m === 'eq' || m === 'in') && col === 'user_id')).toBe(true)
    }
  })

  it('words each kind for its recipient: Board invite and Board Shot carry the Board title', async () => {
    seed({
      notifications: [
        notification({ id: N1, kind: 'board_invite', board_id: BOARD }),
        notification({ id: N2, kind: 'board_shot', board_id: BOARD_2, user_id: NINA }),
        notification({ id: N3, kind: 'friend_accepted', user_id: NINA }),
      ],
      push_subscriptions: [sub(), sub({ id: 'sub-n', user_id: NINA, endpoint: EP2 })],
      boards: [board(BOARD, 'Weekend Bingo'), board(BOARD_2, 'Golden Hour')],
    })
    await dispatchNotifications(ACTOR)
    const bodies = Object.fromEntries(sent().map((s) => [s.payload.url, s.payload.body]))
    expect(bodies[`/notifications/open/${N1}`]).toBe('Apo invited you to Weekend Bingo')
    expect(bodies[`/notifications/open/${N2}`]).toBe('Apo posted a shot to Golden Hour')
    expect(bodies[`/notifications/open/${N3}`]).toBe('Apo accepted your friend request')
  })

  it('hands web-push the VAPID subject and keys from env', async () => {
    await dispatchNotifications(ACTOR)
    const viaSetter = h.setVapidDetails.mock.calls.some((c) => c[0] === VAPID.subject && c[1] === VAPID.pub && c[2] === VAPID.priv)
    const viaOption = h.sendNotification.mock.calls.some(
      ([, , o]) => JSON.stringify((o as { vapidDetails?: unknown } | undefined)?.vapidDetails) === JSON.stringify({ subject: VAPID.subject, publicKey: VAPID.pub, privateKey: VAPID.priv }),
    )
    expect(viaSetter || viaOption).toBe(true)
  })

  it('the payload carries no Shot id, image, signed URL, EXIF, actor id or Board id', async () => {
    seed({ notifications: [notification({ kind: 'board_shot', board_id: BOARD, shot_id: '99999999-9999-4999-8999-999999999999' })] })
    await dispatchNotifications(ACTOR)
    const text = JSON.stringify(h.sendNotification.mock.calls.map((c) => c[1]))
    for (const leak of ['99999999', ACTOR, BOARD, 'http', 'exif', 'image', 'icon']) expect(text.toLowerCase()).not.toContain(leak.toLowerCase())
  })
})

describe('dispatchNotifications: the actor name', () => {
  it('uses the Display name and does not need the username function', async () => {
    await dispatchNotifications(ACTOR)
    expect(sent()[0]?.payload.body).toBe('Apo sent you a friend request')
  })

  it('falls back to the Username from rpc actor_username when there is no Display name', async () => {
    seed({ profiles: [profile(ACTOR, null)] })
    world.rpcResult = { data: 'apo_77', error: null }
    await dispatchNotifications(ACTOR)
    expect(world.rpcs).toEqual([{ fn: 'actor_username', args: { p_user_id: ACTOR } }])
    expect(sent()[0]?.payload.body).toBe('apo_77 sent you a friend request')
  })

  it('treats a blank Display name as missing', async () => {
    seed({ profiles: [profile(ACTOR, '   ')] })
    world.rpcResult = { data: 'apo_77', error: null }
    await dispatchNotifications(ACTOR)
    expect(sent()[0]?.payload.body).toBe('apo_77 sent you a friend request')
  })

  it.each([
    ['no username either', { data: null, error: null }],
    ['the username function errors', { data: null, error: { code: '42501', message: 'denied' } }],
  ])('ends with "A member" when there is no Display name and %s', async (_n, result) => {
    seed({ profiles: [profile(ACTOR, null)] })
    world.rpcResult = result
    await dispatchNotifications(ACTOR)
    expect(sent()[0]?.payload.body).toBe('A member sent you a friend request')
  })

  it('treats a missing profile row like a missing Display name', async () => {
    seed({ profiles: [] })
    world.rpcResult = { data: null, error: null }
    await dispatchNotifications(ACTOR)
    expect(sent()[0]?.payload.body).toBe('A member sent you a friend request')
  })
})

describe('dispatchNotifications: preferences and mutes', () => {
  it.each([
    ['friend_request', 'friends'],
    ['friend_accepted', 'friends'],
    ['board_invite', 'board_invites'],
    ['board_shot', 'board_shots'],
  ] as const)('%s is not sent when %s is off, but the row is still claimed', async (kind, column) => {
    seed({
      notifications: [notification({ kind, board_id: kind.startsWith('board') ? BOARD : null })],
      notification_prefs: [prefs({ [column]: false } as Partial<Row<'notification_prefs'>>)],
    })
    await dispatchNotifications(ACTOR)
    expect(h.sendNotification).not.toHaveBeenCalled()
    expect(rowOf(N1)?.pushed_at).toBe(NOW.toISOString())
  })

  it('turning one kind off leaves the other kinds on', async () => {
    seed({
      notifications: [notification({ id: N1, kind: 'friend_request' }), notification({ id: N2, kind: 'board_invite', board_id: BOARD })],
      notification_prefs: [prefs({ friends: false })],
    })
    await dispatchNotifications(ACTOR)
    expect(sent().map((s) => s.payload.url)).toEqual([`/notifications/open/${N2}`])
  })

  it('a missing prefs row means every kind is on (G4)', async () => {
    seed({ notification_prefs: [] })
    await dispatchNotifications(ACTOR)
    expect(h.sendNotification).toHaveBeenCalledTimes(1)
  })

  it('another member\'s prefs do not switch off this recipient', async () => {
    seed({ notification_prefs: [prefs({ user_id: NINA, friends: false })] })
    await dispatchNotifications(ACTOR)
    expect(h.sendNotification).toHaveBeenCalledTimes(1)
  })

  it('a muted Board sends no Board Shot, but the row is still claimed', async () => {
    seed({ notifications: [notification({ kind: 'board_shot', board_id: BOARD })], notification_board_mutes: [{ user_id: MARIA, board_id: BOARD }] })
    await dispatchNotifications(ACTOR)
    expect(h.sendNotification).not.toHaveBeenCalled()
    expect(rowOf(N1)?.pushed_at).toBe(NOW.toISOString())
  })

  it('a mute applies to its Board only, and to its member only', async () => {
    seed({
      notifications: [
        notification({ id: N1, kind: 'board_shot', board_id: BOARD }),
        notification({ id: N2, kind: 'board_shot', board_id: BOARD_2 }),
        notification({ id: N3, kind: 'board_shot', board_id: BOARD, user_id: NINA }),
      ],
      push_subscriptions: [sub(), sub({ id: 'sub-n', user_id: NINA, endpoint: EP2 })],
      boards: [board(BOARD, 'One'), board(BOARD_2, 'Two')],
      notification_board_mutes: [{ user_id: MARIA, board_id: BOARD }],
    })
    await dispatchNotifications(ACTOR)
    expect(sent().map((s) => s.payload.url).sort()).toEqual([`/notifications/open/${N2}`, `/notifications/open/${N3}`])
  })

  it('a Board mute does not silence a friend request', async () => {
    seed({ notification_board_mutes: [{ user_id: MARIA, board_id: BOARD }] })
    await dispatchNotifications(ACTOR)
    expect(h.sendNotification).toHaveBeenCalledTimes(1)
  })
})

describe('dispatchNotifications: push service answers', () => {
  const gone = (statusCode: number) => Object.assign(new Error(`gone ${EP1}`), { statusCode, body: 'body-secret-fixture', endpoint: EP1, headers: {} })

  it.each([404, 410])('a %i deletes that subscription by its id and keeps the others', async (status) => {
    seed({ push_subscriptions: [sub({ id: 'sub-1', endpoint: EP1 }), sub({ id: 'sub-2', endpoint: EP2 })] })
    h.sendNotification.mockImplementation(async (s: { endpoint: string }) => {
      if (s.endpoint === EP1) throw gone(status)
      return { statusCode: 201 }
    })
    await dispatchNotifications(ACTOR)
    const deletes = world.calls.filter((c) => c.table === 'push_subscriptions' && c.op === 'delete')
    expect(deletes).toHaveLength(1)
    expect(deletes[0]?.filters).toEqual([['eq', 'id', 'sub-1']])
    expect((world.tables.push_subscriptions ?? []).map((r) => r.id)).toEqual(['sub-2'])
    expect(h.sendNotification).toHaveBeenCalledTimes(2) // a dead device does not stop the next one
  })

  it.each([500, 429, 401])('a %i keeps the subscription and does not throw', async (status) => {
    h.sendNotification.mockRejectedValue(gone(status))
    await expect(dispatchNotifications(ACTOR)).resolves.toBeUndefined()
    expect(world.calls.some((c) => c.op === 'delete')).toBe(false)
    expect(world.tables.push_subscriptions).toHaveLength(1)
  })

  it('a network error with no status keeps the subscription and does not throw', async () => {
    h.sendNotification.mockRejectedValue(new Error(`ECONNRESET ${EP1}`))
    await expect(dispatchNotifications(ACTOR)).resolves.toBeUndefined()
    expect(world.calls.some((c) => c.op === 'delete')).toBe(false)
  })

  it('logs the status code and never an endpoint, key, payload, name or error body', async () => {
    seed({ profiles: [profile(ACTOR, 'Distinctive Name')], boards: [board(BOARD, 'Distinctive Board')], notifications: [notification({ kind: 'board_invite', board_id: BOARD })] })
    h.sendNotification.mockRejectedValue(gone(500))
    await dispatchNotifications(ACTOR)
    const log = logged()
    expect(log).toContain('500')
    for (const secret of [EP1, 'endpoint-one-fixture', P256, AUTH, 'body-secret-fixture', 'Distinctive', MARIA, ACTOR, 'Photo Academy', VAPID.priv]) {
      expect(log).not.toContain(secret)
    }
  })

  it('a client that throws on any call does not escape, and logs no message', async () => {
    h.client = { from: () => { throw new Error(`db down ${EP1}`) }, rpc: async () => { throw new Error(`db down ${EP1}`) } }
    await expect(dispatchNotifications(ACTOR)).resolves.toBeUndefined()
    expect(logged()).not.toContain(EP1)
  })

  it('a failed read of subscriptions sends nothing and does not throw', async () => {
    world.failRead = 'push_subscriptions'
    await expect(dispatchNotifications(ACTOR)).resolves.toBeUndefined()
    expect(h.sendNotification).not.toHaveBeenCalled()
    expect(logged()).not.toContain(EP1)
  })
})

describe('dispatchNotifications: send options (SA-L1, SA-L2)', () => {
  it('bounds each push with timeout 10000, TTL 86400 and urgency normal', async () => {
    await dispatchNotifications(ACTOR)
    expect(h.sendNotification).toHaveBeenCalledTimes(1)
    expect(h.sendNotification.mock.calls[0]?.[2]).toMatchObject({ timeout: 10000, TTL: 86400, urgency: 'normal' })
  })
})

describe('dispatchNotifications: a Board kind needs the Board title (CR-M3)', () => {
  const boardRow = (id: string, kind: 'board_invite' | 'board_shot', board_id: string, user_id = MARIA) => notification({ id, kind, board_id, user_id })

  it.each(['board_invite', 'board_shot'] as const)('%s whose Board read errors sends nothing, and the row stays claimed', async (kind) => {
    seed({ notifications: [boardRow(N1, kind, BOARD)], boards: [board(BOARD, 'Weekend Bingo')] })
    world.failRead = 'boards'
    await expect(dispatchNotifications(ACTOR)).resolves.toBeUndefined()
    expect(h.sendNotification).not.toHaveBeenCalled()
    expect(rowOf(N1)?.pushed_at).toBe(NOW.toISOString())
    expect(world.calls.some((c) => c.table === 'boards')).toBe(true) // the read is made, and its error is honoured
    expect(logged()).not.toContain(EP1)
  })

  it.each(['board_invite', 'board_shot'] as const)('%s whose Board has no row (deleted, or unreadable) sends nothing, and the row stays claimed', async (kind) => {
    seed({ notifications: [boardRow(N1, kind, BOARD)], boards: [] })
    await dispatchNotifications(ACTOR)
    expect(h.sendNotification).not.toHaveBeenCalled()
    expect(rowOf(N1)?.pushed_at).toBe(NOW.toISOString())
  })

  it('never builds a payload for a Board kind without a Board title: no "null" or "undefined" reaches a device', async () => {
    seed({
      notifications: [boardRow(N1, 'board_invite', BOARD), boardRow(N2, 'board_shot', BOARD_2), notification({ id: N3 })],
      boards: [board(BOARD_2, 'Golden Hour')], // BOARD is missing
    })
    await dispatchNotifications(ACTOR)
    for (const c of h.payloadCalls.filter((c) => c.kind === 'board_invite' || c.kind === 'board_shot')) {
      expect(typeof c.boardName).toBe('string')
      expect(String(c.boardName).trim()).not.toBe('')
    }
    const text = JSON.stringify(h.sendNotification.mock.calls.map((c) => c[1]))
    expect(text).not.toMatch(/\bnull\b|undefined/)
  })

  it('skips only the row whose Board is missing: others still go out, and friend kinds need no Board', async () => {
    seed({
      notifications: [boardRow(N1, 'board_invite', BOARD), boardRow(N2, 'board_shot', BOARD_2), notification({ id: N3, kind: 'friend_accepted' })],
      boards: [board(BOARD_2, 'Golden Hour')],
    })
    await dispatchNotifications(ACTOR)
    expect(sent().map((s) => s.payload.body).sort()).toEqual(['Apo accepted your friend request', 'Apo posted a shot to Golden Hour'])
  })

  it('a friend request is still sent when the Boards read fails', async () => {
    world.failRead = 'boards'
    await dispatchNotifications(ACTOR)
    expect(h.sendNotification).toHaveBeenCalledTimes(1)
  })
})

describe('dispatchNotifications: failed settings reads and what a mute covers (CR-M4)', () => {
  it.each(['notification_prefs', 'notification_board_mutes'])('a failed %s read sends nothing (it must not override an "off"), and the row stays claimed', async (table) => {
    world.failRead = table
    await expect(dispatchNotifications(ACTOR)).resolves.toBeUndefined()
    expect(h.sendNotification).not.toHaveBeenCalled()
    expect(rowOf(N1)?.pushed_at).toBe(NOW.toISOString())
    expect(logged()).not.toContain(EP1)
  })

  it('a Board invite to a muted Board IS still sent: a mute silences Board Shots only', async () => {
    seed({ notifications: [notification({ kind: 'board_invite', board_id: BOARD })], notification_board_mutes: [{ user_id: MARIA, board_id: BOARD }] })
    await dispatchNotifications(ACTOR)
    expect(sent().map((s) => s.payload.body)).toEqual(['Apo invited you to Weekend Bingo'])
  })
})

describe('dispatchNotifications: configuration', () => {
  it.each(ENV_KEYS)('does nothing, without throwing, when %s is unset: no admin client, no web-push', async (name) => {
    setVapid({ [name]: undefined } as Partial<Record<(typeof ENV_KEYS)[number], string | undefined>>)
    await expect(dispatchNotifications(ACTOR)).resolves.toBeUndefined()
    expect(h.createAdminClient).not.toHaveBeenCalled()
    expect(h.sendNotification).not.toHaveBeenCalled()
    expect(h.setVapidDetails).not.toHaveBeenCalled()
    expect(world.calls).toEqual([])
  })

  it('does nothing when none of the VAPID values are set', async () => {
    setVapid(false)
    await expect(dispatchNotifications(ACTOR)).resolves.toBeUndefined()
    expect(h.createAdminClient).not.toHaveBeenCalled()
    expect(h.sendNotification).not.toHaveBeenCalled()
  })

  it('does nothing, without throwing, when the admin client is not configured (null)', async () => {
    h.createAdminClient.mockReturnValue(null)
    await expect(dispatchNotifications(ACTOR)).resolves.toBeUndefined()
    expect(h.sendNotification).not.toHaveBeenCalled()
    expect(rowOf(N1)?.pushed_at).toBeNull()
  })
})

describe('dispatchNotifications: stays inside ADR 0041', () => {
  it('a full run touches only the listed tables and operations, and calls only the actor_username function', async () => {
    seed({
      notifications: [notification({ id: N1, kind: 'board_shot', board_id: BOARD }), notification({ id: N2, kind: 'friend_request' })],
      profiles: [profile(ACTOR, null)],
    })
    world.rpcResult = { data: 'apo_77', error: null }
    h.sendNotification.mockRejectedValueOnce(Object.assign(new Error('gone'), { statusCode: 410 }))
    await dispatchNotifications(ACTOR)
    const tables = new Set(world.calls.map((c) => c.table))
    expect([...tables].sort()).toEqual(['boards', 'notification_board_mutes', 'notification_prefs', 'notifications', 'profiles', 'push_subscriptions'].sort())
    expect(world.calls.filter((c) => c.table === 'notifications').map((c) => c.op)).toEqual(['update'])
    expect(world.calls.filter((c) => c.table === 'profiles' || c.table === 'boards').every((c) => c.op === 'select')).toBe(true)
  })
})
