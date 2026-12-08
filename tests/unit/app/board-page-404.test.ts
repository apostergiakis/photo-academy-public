import { beforeEach, describe, expect, it, vi } from 'vitest'
import { BOARD_ID } from '../../fixtures/board-page'
import { db, r2, resetR2, USER_ID } from '../shots/support'

// B6 acceptance: a non-member and a removed member get the 404 page, not an error (RLS returns nothing), for the Board page
// and the new Members page, and nothing else is read or signed for them. The Supabase client is the shared recorder with NO
// rows, which is exactly what RLS gives a non-member, so the test does not depend on which reader the pages call. A signed-in
// user is supplied so a 404 cannot come from being signed out. The positive twin (a member gets the page) is in
// board-page.test.ts and stays green when the page is rebuilt.
// /boards/[id] already 404s today (B4), so those cases are characterisation guards for B6's new reads; the Members page is a
// stub that throws, so its cases are red.
vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('../shots/support')).db.client() }))
vi.mock('@/domains/shots/server/r2', async () => (await import('../shots/support')).r2)
vi.mock('@/domains/identity', async (orig) => ({ ...(await orig<typeof import('@/domains/identity')>()), currentUserId: async () => USER_ID }))
vi.mock('next/navigation', async (orig) => ({
  ...(await orig<typeof import('next/navigation')>()),
  notFound: () => {
    throw Object.assign(new Error('NEXT_HTTP_ERROR_FALLBACK;404'), { digest: 'NEXT_HTTP_ERROR_FALLBACK;404' })
  },
}))

const { default: BoardPage } = await import('@/app/(app)/boards/[id]/page')
const { default: MembersPage } = await import('@/app/(app)/boards/[id]/members/page')

const NOT_FOUND = { digest: 'NEXT_HTTP_ERROR_FALLBACK;404' }
const pages = [
  ['the Board page', (id: string, searchParams: Record<string, string> = {}) => BoardPage({ params: Promise.resolve({ id }), searchParams: Promise.resolve(searchParams) })],
  ['the Members page', (id: string) => (MembersPage as (p: unknown) => Promise<unknown>)({ params: Promise.resolve({ id }), searchParams: Promise.resolve({}) })],
] as const

beforeEach(() => {
  db.reset({ id: USER_ID })
  resetR2()
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

describe.each(pages)('%s: a viewer who is not (or no longer) a member', (_name, run) => {
  it('is a 404 when RLS returns no Board (non-member, removed member, or no such Board)', async () => {
    await expect(run(BOARD_ID)).rejects.toMatchObject(NOT_FOUND)
  })
  it('is a 404 for every wall view, so ?view= cannot reach a wall for someone with no Board', async () => {
    for (const view of ['members', 'mine', 'everyone', '']) await expect(run(BOARD_ID, { view })).rejects.toMatchObject(NOT_FOUND)
  })
  it.each([['not-a-uuid'], [''], [`${BOARD_ID}/../x`], ['<script>']])('is a 404 for the non-uuid id %j, before any database read', async (id) => {
    await expect(run(id)).rejects.toMatchObject(NOT_FOUND)
    expect(db.calls).toHaveLength(0)
  })
  it('signs no image and reads no Shots for them', async () => {
    await expect(run(BOARD_ID)).rejects.toMatchObject(NOT_FOUND)
    expect(r2.signGet).not.toHaveBeenCalled()
    expect(db.of('shots', 'select')).toHaveLength(0)
  })
})
