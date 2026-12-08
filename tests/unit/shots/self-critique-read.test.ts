import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db, OTHER_ID, resetR2, SHOT_A, USER_ID } from './support'

// P2: the note is read inside shotDetail (chosen over a sibling ownNote), only when the viewer owns the shot.
// Assumed ShotDetail additions: isOwner: boolean, note: string | null.
vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('./support')).db.client() }))
vi.mock('@/domains/shots/server/r2', async () => (await import('./support')).r2)

const { shotDetail } = await import('@/domains/shots')
type WithNote = { isOwner: boolean; note: string | null }

const shotRow = (ownerId: string) => ({
  id: SHOT_A, owner_id: ownerId, created_at: '2026-10-12T10:00:00Z', taken_at: null, device_type: 'camera', aperture: null, shutter: null, iso: null, focal_mm: null, lens: null, shot_links: [],
})
const noteQueries = () => db.calls.filter((c) => c.table === 'shot_notes')

beforeEach(() => {
  db.reset()
  resetR2()
})

describe('shotDetail: the Self-critique read', () => {
  it("returns the owner's note, fetched by shot_id AND owner_id = the session user", async () => {
    db.results['shots.select'] = { rows: [shotRow(USER_ID)] }
    db.results['shot_notes.select'] = { rows: [{ self_critique: 'Soften the shadows' }] }
    const d = (await shotDetail(SHOT_A)) as unknown as WithNote
    expect(d).toMatchObject({ isOwner: true, note: 'Soften the shadows' })
    expect(noteQueries()).toHaveLength(1)
    expect(noteQueries()[0]!.chain).toEqual(expect.arrayContaining([['eq', 'shot_id', SHOT_A], ['eq', 'owner_id', USER_ID]]))
  })

  it('returns note null for an owner with no note', async () => {
    db.results['shots.select'] = { rows: [shotRow(USER_ID)] }
    db.results['shot_notes.select'] = { rows: [] }
    expect(await shotDetail(SHOT_A)).toMatchObject({ isOwner: true, note: null })
  })

  it('does not query shot_notes at all when the viewer does not own the shot (isOwner false, note null)', async () => {
    db.results['shots.select'] = { rows: [shotRow(OTHER_ID)] }
    db.results['shot_notes.select'] = { rows: [{ self_critique: 'must never be read' }] }
    const d = (await shotDetail(SHOT_A)) as unknown as WithNote
    expect(d).toMatchObject({ isOwner: false, note: null })
    expect(noteQueries()).toHaveLength(0)
    expect(JSON.stringify(d)).not.toContain('must never be read')
  })

  it('does not query shot_notes without a verified user', async () => {
    db.user = null
    db.results['shots.select'] = { rows: [shotRow(USER_ID)] }
    const d = (await shotDetail(SHOT_A)) as unknown as WithNote | null
    expect(d === null || (d.isOwner === false && d.note === null)).toBe(true)
    expect(noteQueries()).toHaveLength(0)
  })

  it('returns null and reads no note when RLS hides the shot', async () => {
    db.results['shots.select'] = { rows: [] }
    expect(await shotDetail(SHOT_A)).toBeNull()
    expect(noteQueries()).toHaveLength(0)
  })
})
