import { beforeAll, describe, expect, it } from 'vitest'
import { anon, makeUser, type TestUser } from './helpers'

// public.keepalive() is the cron keep-alive target: callable by anon only (execute revoked from public and
// authenticated), returns 1, reads no table. Assertions use publishable-key clients; admin() only creates the user.
const PERMISSION_DENIED = '42501'

let user: TestUser
beforeAll(async () => {
  user = await makeUser()
})

describe('public.keepalive()', () => {
  it('an anonymous client gets 1 and no error', async () => {
    const { data, error } = await anon().rpc('keepalive')
    expect(error).toBeNull()
    expect(data).toBe(1)
  })

  it('a signed-in user cannot execute it (execute granted to anon only)', async () => {
    const { data, error } = await user.client.rpc('keepalive')
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(data).toBeNull()
  })
})
