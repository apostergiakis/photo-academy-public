import { beforeEach, describe, expect, it, vi } from 'vitest'

// L7 (contract D3): after a successful confirmUpload the route records assignment progress from the shots' own
// link counts. A progress failure answers 500 server_error (confirm is idempotent; the L5 queue retries). The
// generic route behaviour (origin, JSON, status map) stays in upload-routes.test.ts.
const shots = vi.hoisted(() => ({ requestUploads: vi.fn(), confirmUpload: vi.fn(), ownLinkCounts: vi.fn() }))
const learning = vi.hoisted(() => ({ recordAssignmentProgress: vi.fn() }))
vi.mock('@/domains/shots', () => shots)
vi.mock('@/domains/learning', () => learning)

const route = await import('@/app/api/uploads/confirm/route')

const counts = [{ assignmentSlug: 'c1/drill', count: 3 }]
const post = (body: unknown = { shotId: 'x' }) =>
  route.POST(new Request('http://localhost:3000/api/uploads/confirm', {
    method: 'POST',
    headers: { host: 'localhost:3000', 'content-type': 'application/json', origin: 'http://localhost:3000' },
    body: JSON.stringify(body),
  }))

beforeEach(() => {
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  shots.confirmUpload.mockReset().mockResolvedValue({ ok: true, shotId: 'shot-1' })
  shots.ownLinkCounts.mockReset().mockResolvedValue(counts)
  learning.recordAssignmentProgress.mockReset().mockResolvedValue({ ok: true })
})

describe('POST /api/uploads/confirm progress', () => {
  it('records progress from the new shot own link counts and answers the confirm result', async () => {
    const res = await post()
    expect(shots.ownLinkCounts).toHaveBeenCalledWith('shot-1')
    expect(learning.recordAssignmentProgress).toHaveBeenCalledWith(counts)
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ shotId: 'shot-1' })
  })

  it('does not call progress when confirmUpload fails, and answers the confirm error', async () => {
    shots.confirmUpload.mockResolvedValue({ ok: false, error: 'invalid_object' })
    const res = await post()
    expect(res.status).toBe(400)
    expect(await res.json()).toEqual({ error: 'invalid_object' })
    expect(shots.ownLinkCounts).not.toHaveBeenCalled()
    expect(learning.recordAssignmentProgress).not.toHaveBeenCalled()
  })

  it('answers 500 server_error when recording progress fails', async () => {
    learning.recordAssignmentProgress.mockResolvedValue({ ok: false, error: 'server_error' })
    const res = await post()
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: 'server_error' })
  })

  it('answers 500 server_error when counting links throws, and does not record', async () => {
    shots.ownLinkCounts.mockRejectedValue(new Error('boom'))
    const res = await post()
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: 'server_error' })
    expect(learning.recordAssignmentProgress).not.toHaveBeenCalled()
  })

  it('answers 500 server_error when recording progress throws', async () => {
    learning.recordAssignmentProgress.mockRejectedValue(new Error('boom'))
    const res = await post()
    expect(res.status).toBe(500)
    expect(await res.json()).toEqual({ error: 'server_error' })
  })

  it('answers the progress error code, not a message, when progress is unauthenticated', async () => {
    learning.recordAssignmentProgress.mockResolvedValue({ ok: false, error: 'unauthenticated' })
    const res = await post()
    expect(res.status).toBe(401)
    expect(await res.json()).toEqual({ error: 'unauthenticated' })
  })

  it('refuses a foreign origin before confirming or recording anything', async () => {
    const res = await route.POST(new Request('http://localhost:3000/api/uploads/confirm', {
      method: 'POST', headers: { host: 'localhost:3000', origin: 'https://evil.example' }, body: '{}',
    }))
    expect(res.status).toBe(403)
    expect(shots.confirmUpload).not.toHaveBeenCalled()
    expect(learning.recordAssignmentProgress).not.toHaveBeenCalled()
  })
})
