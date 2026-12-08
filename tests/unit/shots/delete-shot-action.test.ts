import { beforeEach, describe, expect, it, vi } from 'vitest'
import { SHOT_A, SHOT_B } from './support'

// L8: the delete server action is a public endpoint. It validates the form, calls the existing deleteShot (which
// authenticates with getUser, reads the row through RLS and removes both R2 objects before the row), and only
// on success revalidates and redirects. Every failure keeps the row and returns the design spec §5 message.
// deleteShot itself is covered in delete-shot.test.ts; here it is mocked at its module boundary.

const mocks = vi.hoisted(() => ({
  deleteShot: vi.fn(),
  revalidatePath: vi.fn(),
}))

vi.mock('@/domains/shots/server/delete-shot', () => ({ deleteShot: mocks.deleteShot }))
vi.mock('next/cache', () => ({ revalidatePath: mocks.revalidatePath, revalidateTag: vi.fn(), updateTag: vi.fn(), refresh: vi.fn() }))
vi.mock('next/navigation', () => ({
  redirect: (to: string) => {
    throw Object.assign(new Error(`NEXT_REDIRECT ${to}`), { redirectTo: to })
  },
}))

const { deleteShotAction } = await import('@/domains/shots/server/delete-shot-action')

const MSG = {
  kept: "Couldn't delete this shot. It's still in My shots. Try again in a moment.",
  notFound: "This shot couldn't be found. It may already be deleted.",
  signedOut: "You're signed out. Sign in and try again.",
}

const form = (fields: Record<string, string>) => {
  const fd = new FormData()
  for (const [k, v] of Object.entries(fields)) fd.set(k, v)
  return fd
}
/** Runs the action; a thrown redirect is returned as { redirect } the way Next would navigate. */
const run = (fd: unknown) =>
  deleteShotAction({ status: 'idle' }, fd as FormData).catch((e: unknown) => {
    if (e instanceof Error && 'redirectTo' in e) return { redirect: e.redirectTo as string }
    throw e
  })

beforeEach(() => {
  mocks.deleteShot.mockReset().mockResolvedValue({ ok: true })
  mocks.revalidatePath.mockReset()
})

describe('deleteShotAction: success', () => {
  it('deletes the posted Shot, revalidates the whole layout (walls, archive, quota) and redirects to /shots', async () => {
    expect(await run(form({ shotId: SHOT_A }))).toEqual({ redirect: '/shots' })
    expect(mocks.deleteShot).toHaveBeenCalledTimes(1)
    expect(mocks.deleteShot).toHaveBeenCalledWith(SHOT_A)
    expect(mocks.revalidatePath).toHaveBeenCalledWith('/', 'layout')
  })

  it('revalidates before it redirects (redirect throws, so a later revalidate would never run)', async () => {
    const order: string[] = []
    mocks.revalidatePath.mockImplementation(() => void order.push('revalidate'))
    await run(form({ shotId: SHOT_A }))
    expect(order).toEqual(['revalidate'])
  })

  it('passes only the shotId on: extra form fields (owner_id, key, redirect target) are ignored', async () => {
    const out = await run(form({ shotId: SHOT_A, owner_id: SHOT_B, key: 'shots/x/full.jpg', redirectTo: 'https://evil.example' }))
    expect(out).toEqual({ redirect: '/shots' })
    expect(mocks.deleteShot).toHaveBeenCalledTimes(1)
    expect(mocks.deleteShot).toHaveBeenCalledWith(SHOT_A)
  })
})

describe('deleteShotAction: input it must refuse before deleteShot runs', () => {
  it.each([
    ['a missing shotId', form({})],
    ['an empty shotId', form({ shotId: '' })],
    ['a non-uuid shotId', form({ shotId: 'nope' })],
    ['a path-like shotId', form({ shotId: `../${SHOT_A}` })],
    ['a uuid with trailing text', form({ shotId: `${SHOT_A} ` })],
    ['a shotId under another field name', form({ shot_id: SHOT_A, id: SHOT_A })],
  ])('answers the Not found message for %s, without calling deleteShot, revalidating or redirecting', async (_name, fd) => {
    expect(await run(fd)).toEqual({ status: 'error', code: 'invalid', message: MSG.notFound })
    expect(mocks.deleteShot).not.toHaveBeenCalled()
    expect(mocks.revalidatePath).not.toHaveBeenCalled()
  })

  it.each([
    ['a plain object', { shotId: SHOT_A }],
    ['a string', SHOT_A],
    ['null', null],
    ['undefined', undefined],
  ])('answers an error state (never throws) when the form is %s rather than FormData, and calls nothing', async (_name, fd) => {
    const out = await run(fd)
    expect(out).toMatchObject({ status: 'error', code: 'invalid' })
    expect(out).not.toHaveProperty('redirect')
    expect(mocks.deleteShot).not.toHaveBeenCalled()
    expect(mocks.revalidatePath).not.toHaveBeenCalled()
  })
})

describe('deleteShotAction: failures keep the row and show the spec message, with no revalidate and no redirect', () => {
  it.each([
    ['not_found', 'not_found', MSG.notFound, 'a foreign or unknown Shot id (RLS returned no row)'],
    ['invalid', 'invalid', MSG.notFound, 'an id deleteShot itself rejects'],
    ['unauthenticated', 'unauthenticated', MSG.signedOut, 'no verified user'],
    ['r2_error', 'failed', MSG.kept, 'R2 failing: the row stays so the user can retry'],
    ['r2_unavailable', 'failed', MSG.kept, 'R2 not configured: the row stays'],
    ['server_error', 'failed', MSG.kept, 'a database failure'],
  ])('%s -> code %s and its message (%#: %s)', async (error, code, message) => {
    mocks.deleteShot.mockResolvedValue({ ok: false, error })
    expect(await run(form({ shotId: SHOT_A }))).toEqual({ status: 'error', code, message })
    expect(mocks.revalidatePath).not.toHaveBeenCalled()
  })

  it('never puts an error code, a key or database text in the message', async () => {
    for (const error of ['not_found', 'invalid', 'unauthenticated', 'r2_error', 'r2_unavailable', 'server_error']) {
      mocks.deleteShot.mockResolvedValue({ ok: false, error })
      const out = String(((await run(form({ shotId: SHOT_A }))) as { message?: string }).message)
      expect(out).not.toMatch(/r2_|server_error|not_found|unauthenticated|shots\/|R2/)
    }
  })

  it('treats an unexpected deleteShot throw as a failure that keeps the row, not an unhandled error or a redirect', async () => {
    mocks.deleteShot.mockRejectedValue(new Error('secret-db-text'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const out = await run(form({ shotId: SHOT_A }))
    expect(out).toMatchObject({ status: 'error', code: 'failed', message: MSG.kept })
    expect(JSON.stringify(out)).not.toContain('secret-db-text')
    expect(mocks.revalidatePath).not.toHaveBeenCalled()
  })

  it('returns a fresh error state on each failed attempt, so a retry after R2 recovers can succeed', async () => {
    mocks.deleteShot.mockResolvedValueOnce({ ok: false, error: 'r2_error' }).mockResolvedValueOnce({ ok: true })
    expect(await run(form({ shotId: SHOT_A }))).toMatchObject({ status: 'error', code: 'failed', message: MSG.kept })
    expect(await run(form({ shotId: SHOT_A }))).toEqual({ redirect: '/shots' })
    expect(mocks.revalidatePath).toHaveBeenCalledTimes(1)
  })
})
