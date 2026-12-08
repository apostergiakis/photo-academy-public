import { beforeAll, describe, expect, it } from 'vitest'
import { anon, makeUser, type TestUser } from './helpers'
import { PERMISSION_DENIED, sendExpect, SLOW } from './notifications-fixtures'

// N4 round 1 (CR-M1). hasUnreadNotifications() asks exactly: from('notifications').select('id').is('read_at', null).limit(1)
// under the user's anon-key session. This proves that query shape works for a real signed-in user under the column grants
// (select is granted on id and read_at, not on actor_id or shot_id) and under RLS (own rows only). It is a characterisation of
// the grants, so it passes on the N1 schema by design; it fails if the grant on id or read_at is ever narrowed, or the policy
// widened. admin() is not used: every assertion goes through a signed-in client or anon().
const unread = (u: TestUser) => u.client.from('notifications').select('id').is('read_at', null).limit(1)

describe('the unread query hasUnreadNotifications runs', () => {
  let a: TestUser
  let b: TestUser
  let c: TestUser

  beforeAll(async () => {
    ;[a, b, c] = await Promise.all([makeUser(), makeUser(), makeUser()])
    await sendExpect(b, a, 'sent') // the trigger writes one friend_request row for a
  }, SLOW)

  it('a recipient with an unread row gets exactly one row back (limit 1), and no error', async () => {
    const { data, error } = await unread(a)
    expect(error).toBeNull()
    expect(data).toHaveLength(1)
    expect(Object.keys(data?.[0] ?? {})).toEqual(['id'])
  })

  it('the answer is data.length > 0: a user with no rows, even while another has an unread one, gets none', async () => {
    const { data, error } = await unread(c)
    expect(error).toBeNull()
    expect(data).toEqual([])
  })

  it("the sender sees none of the recipient's rows (RLS: own rows only)", async () => {
    const { data, error } = await unread(b)
    expect(error).toBeNull()
    expect(data).toEqual([])
  })

  it('a signed-out client cannot run it', async () => {
    const { data, error } = await anon().from('notifications').select('id').is('read_at', null).limit(1)
    expect(data ?? []).toEqual([])
    expect(error?.code).toBe(PERMISSION_DENIED)
  })

  it('the same column grants still refuse the actor: selecting actor_id fails, so the unread query must select id only', async () => {
    const { data, error } = await a.client.from('notifications').select('id, actor_id').is('read_at', null).limit(1)
    expect(data ?? []).toEqual([])
    expect(error?.code).toBe(PERMISSION_DENIED)
  })

  it('after the recipient marks everything read the query returns nothing', async () => {
    expect((await a.client.rpc('mark_notifications_read')).error).toBeNull()
    const { data, error } = await unread(a)
    expect(error).toBeNull()
    expect(data).toEqual([])
  })
})
