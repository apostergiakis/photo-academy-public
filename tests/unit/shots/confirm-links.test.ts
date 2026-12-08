import { beforeEach, describe, expect, it, vi } from 'vitest'
import { db, r2, resetR2, SHOT_A } from './support'

// S5 contract boundaries (1) and (2): the confirm body's `links` is a union of the queued shape
// { assignmentSlug, techniques } (items already in users' IndexedDB, written before S5) and { spinId }; the mapper
// builds create_shot's p_links as { assignment_slug, techniques } / { spin_id } (tests/db/create-shot-spin.test.ts calls
// the function with exactly these); create_shot's SP001 (spin not found or not yet synced) becomes `spin_pending`,
// which the route answers 503 (see STATUS in upload-routes.test.ts) and the client queue retries (flush.test.ts already
// pins that a confirm 503 backs off and retries the same shotId, so no queue change is needed).
// Same fakes as confirm-upload.test.ts.

vi.mock('@/lib/supabase/server', async () => ({ createClient: async () => (await import('./support')).db.client() }))
vi.mock('@/domains/shots/server/r2', async () => (await import('./support')).r2)

const { confirmUpload } = await import('@/domains/shots')

const exif = { deviceType: 'camera', takenAt: '2026-10-01T08:30:00Z', aperture: 1.8, shutter: '1/250', iso: 200, focalMm: 35, lens: 'Nikkor Z DX 16-50' }
const SPIN = '33333333-3333-4333-8333-333333333333'
const SPIN_2 = '44444444-4444-4444-8444-444444444444'
const body = (links: unknown) => ({ shotId: SHOT_A, exif, links })
const rpcLinks = () => (db.rpcs.filter((r) => r.fn === 'create_shot')[0]?.args as { p_links?: unknown } | undefined)?.p_links
const noRpc = () => expect(db.rpcs.filter((r) => r.fn === 'create_shot')).toHaveLength(0)

beforeEach(() => {
  db.reset()
  resetR2()
  db.results['upload_grants.select'] = { rows: [{ shot_id: SHOT_A }] }
  db.results['shots.select'] = { rows: [] }
})

describe('confirmUpload: links shapes', () => {
  it('still accepts the queued { assignmentSlug, techniques } shape and maps it to { assignment_slug, techniques }', async () => {
    expect(await confirmUpload(body([{ assignmentSlug: 'c/framing', techniques: ['c/side-light'] }]))).toEqual({ ok: true, shotId: SHOT_A })
    expect(rpcLinks()).toEqual([{ assignment_slug: 'c/framing', techniques: ['c/side-light'] }])
  })

  it('accepts { spinId } and maps it to exactly { spin_id } (no assignment_slug, no techniques key)', async () => {
    expect(await confirmUpload(body([{ spinId: SPIN }]))).toEqual({ ok: true, shotId: SHOT_A })
    expect(rpcLinks()).toEqual([{ spin_id: SPIN }])
    expect(Object.keys((rpcLinks() as object[])[0]!)).toEqual(['spin_id'])
  })

  it('accepts a mixed list in order and maps each kind to its own shape', async () => {
    const links = [{ assignmentSlug: 'c/framing', techniques: [] }, { spinId: SPIN }, { assignmentSlug: 'c/light', techniques: ['c/a'] }, { spinId: SPIN_2 }]
    expect(await confirmUpload(body(links))).toEqual({ ok: true, shotId: SHOT_A })
    expect(rpcLinks()).toEqual([
      { assignment_slug: 'c/framing', techniques: [] },
      { spin_id: SPIN },
      { assignment_slug: 'c/light', techniques: ['c/a'] },
      { spin_id: SPIN_2 },
    ])
  })

  it('counts both kinds toward the 10-link cap: 10 mixed pass, 11 are invalid before any rpc', async () => {
    const mixed = (n: number) => Array.from({ length: n }, (_, i) => (i % 2 ? { spinId: crypto.randomUUID() } : { assignmentSlug: `c/a-${i}`, techniques: [] }))
    expect(await confirmUpload(body(mixed(10)))).toEqual({ ok: true, shotId: SHOT_A })
    db.rpcs = []
    expect(await confirmUpload(body(mixed(11)))).toEqual({ ok: false, error: 'invalid' })
    noRpc()
  })

  it.each([
    ['both an assignmentSlug and a spinId', [{ assignmentSlug: 'c/framing', techniques: [], spinId: SPIN }]],
    ['a spinId with techniques', [{ spinId: SPIN, techniques: [] }]],
    ['a spinId and an assignmentSlug without techniques', [{ assignmentSlug: 'c/framing', spinId: SPIN }]],
    ['an empty element', [{}]],
    ['a spinId that is not a uuid', [{ spinId: 'not-a-uuid' }]],
    ['a spinId that is a number', [{ spinId: 7 }]],
    ['a null spinId', [{ spinId: null }]],
    ['an empty spinId', [{ spinId: '' }]],
    ['a uuid with trailing text', [{ spinId: `${SPIN}x` }]],
    ['an extra key on a spin element', [{ spinId: SPIN, extra: 'x' }]],
    ['an extra key on an assignment element', [{ assignmentSlug: 'c/framing', techniques: [], extra: 'x' }]],
    ['a snake_case spin_id (the database key, not the body key)', [{ spin_id: SPIN }]],
    ['a spin_id smuggled beside a valid spinId', [{ spinId: SPIN, spin_id: SPIN_2 }]],
    ['links as an object', { spinId: SPIN }],
    ['a null element', [null]],
  ])('rejects %s as invalid, with no HEAD, delete or rpc', async (_n, links) => {
    expect(await confirmUpload(body(links))).toEqual({ ok: false, error: 'invalid' })
    noRpc()
    expect(r2.head).not.toHaveBeenCalled()
    expect(r2.remove).not.toHaveBeenCalled()
  })

  it('one invalid element rejects the whole list, valid spin link included', async () => {
    expect(await confirmUpload(body([{ spinId: SPIN }, { spinId: 'nope' }]))).toEqual({ ok: false, error: 'invalid' })
    noRpc()
  })
})

describe('confirmUpload: SP001 (spin not found or not yet synced)', () => {
  const unsynced = () => { db.results['rpc.create_shot'] = { error: { code: 'SP001', message: `spin ${SPIN} not found or not yet synced` } } }

  it('maps SP001 to spin_pending', async () => {
    unsynced()
    expect(await confirmUpload(body([{ spinId: SPIN }]))).toEqual({ ok: false, error: 'spin_pending' })
  })

  it('carries no database message or spin id in the failure', async () => {
    unsynced()
    const r = await confirmUpload(body([{ spinId: SPIN }]))
    expect(JSON.stringify(r)).not.toContain(SPIN)
    expect(JSON.stringify(r)).not.toMatch(/synced|not found/)
  })

  it('keeps the uploaded objects so the retry can confirm them (a definite failure would remove them)', async () => {
    unsynced()
    await confirmUpload(body([{ spinId: SPIN }]))
    expect(r2.remove).not.toHaveBeenCalled()
  })

  it('does not change the other mappings (characterisation): 42501 stays not_found and 53400 stays quota_exceeded', async () => {
    const links = [{ assignmentSlug: 'c/framing', techniques: [] }]
    db.results['rpc.create_shot'] = { error: { code: '42501', message: 'x' } }
    expect(await confirmUpload(body(links))).toEqual({ ok: false, error: 'not_found' })
    db.results['rpc.create_shot'] = { error: { code: '53400', message: 'x' } }
    expect(await confirmUpload(body(links))).toEqual({ ok: false, error: 'quota_exceeded' })
  })
})

// B3 red-first (Blueprint 261016g_boards.md B3, spec B3-board-destination.md §4): the confirm body's links gain
// { boardId, cellId? }, mapped to create_shot's { board_id, board_cell_id? } (tests/db/shot-links-board-rls.test.ts calls
// the function with exactly these), and create_shot's PB001 becomes the definite, non-secret code `board_closed`.
describe('confirmUpload: Board links', () => {
  const BOARD = '00000000-0000-4000-8000-0000000000b1'
  const CELL = '00000000-0000-4000-8000-0000000000c1'

  it('accepts { boardId } and maps it to exactly { board_id }', async () => {
    expect(await confirmUpload(body([{ boardId: BOARD }]))).toEqual({ ok: true, shotId: SHOT_A })
    expect(rpcLinks()).toEqual([{ board_id: BOARD }])
  })

  it('accepts { boardId, cellId } and maps it to { board_id, board_cell_id }', async () => {
    expect(await confirmUpload(body([{ boardId: BOARD, cellId: CELL }]))).toEqual({ ok: true, shotId: SHOT_A })
    expect(rpcLinks()).toEqual([{ board_id: BOARD, board_cell_id: CELL }])
  })

  it('accepts a mixed list in order', async () => {
    const links = [{ assignmentSlug: 'c/framing', techniques: [] }, { boardId: BOARD }, { spinId: SPIN }]
    expect(await confirmUpload(body(links))).toEqual({ ok: true, shotId: SHOT_A })
    expect(rpcLinks()).toEqual([{ assignment_slug: 'c/framing', techniques: [] }, { board_id: BOARD }, { spin_id: SPIN }])
  })

  it.each([
    ['a cell without a board', [{ cellId: CELL }]],
    ['a boardId that is not a uuid', [{ boardId: 'not-a-uuid' }]],
    ['a cellId that is not a uuid', [{ boardId: BOARD, cellId: 'nope' }]],
    ['a null cellId', [{ boardId: BOARD, cellId: null }]],
    ['a boardId beside a spinId', [{ boardId: BOARD, spinId: SPIN }]],
    ['a boardId beside an assignmentSlug', [{ boardId: BOARD, assignmentSlug: 'c/framing', techniques: [] }]],
    ['boardId with techniques', [{ boardId: BOARD, techniques: [] }]],
    ['an extra key on a board element', [{ boardId: BOARD, extra: 'x' }]],
    ['a snake_case board_id (the database key, not the body key)', [{ board_id: BOARD }]],
    ['a board_cell_id smuggled beside a valid boardId', [{ boardId: BOARD, board_cell_id: CELL }]],
  ])('rejects %s as invalid, with no HEAD, delete or rpc', async (_n, links) => {
    expect(await confirmUpload(body(links))).toEqual({ ok: false, error: 'invalid' })
    noRpc()
    expect(r2.head).not.toHaveBeenCalled()
    expect(r2.remove).not.toHaveBeenCalled()
  })

  it('counts a Board link toward the 10-link cap', async () => {
    const ten = Array.from({ length: 10 }, (_, i) => (i === 0 ? { boardId: BOARD } : { assignmentSlug: `c/a-${i}`, techniques: [] }))
    expect(await confirmUpload(body(ten))).toEqual({ ok: true, shotId: SHOT_A })
    db.rpcs = []
    expect(await confirmUpload(body([...ten, { spinId: SPIN }]))).toEqual({ ok: false, error: 'invalid' })
    noRpc()
  })
})

describe('confirmUpload: PB001 (Board closed, or the poster is not a member)', () => {
  const BOARD = '00000000-0000-4000-8000-0000000000b1'
  const refused = () => { db.results['rpc.create_shot'] = { error: { code: 'PB001', message: 'board not postable' } } }

  it('maps PB001 to board_closed', async () => {
    refused()
    expect(await confirmUpload(body([{ boardId: BOARD }]))).toEqual({ ok: false, error: 'board_closed' })
  })

  it('carries no database message or Board id in the failure (one answer for closed, removed and unknown)', async () => {
    refused()
    const r = await confirmUpload(body([{ boardId: BOARD }]))
    expect(JSON.stringify(r)).not.toContain(BOARD)
    expect(JSON.stringify(r)).not.toMatch(/postable/)
  })

  it('keeps the uploaded objects so the board-less re-post can confirm them', async () => {
    refused()
    await confirmUpload(body([{ boardId: BOARD }]))
    expect(r2.remove).not.toHaveBeenCalled()
  })
})

// B3 rework round 2: a valid-uuid cellId that is not a cell of that Board makes create_shot raise 23503 (foreign key).
// That is permanent, not a server fault: `cell_invalid` (route 422) lets the flush drop just the cell. A 23503 with no
// cell in the payload has no such cause and stays a generic server_error.
describe('confirmUpload: 23503 (a cellId that is not a cell of the Board)', () => {
  const BOARD = '00000000-0000-4000-8000-0000000000b1'
  const CELL = '00000000-0000-4000-8000-0000000000c1'
  const fk = () => { db.results['rpc.create_shot'] = { error: { code: '23503', message: 'insert violates foreign key constraint' } } }

  it('maps 23503 on a payload with a Board cell to cell_invalid', async () => {
    fk()
    expect(await confirmUpload(body([{ boardId: BOARD, cellId: CELL }]))).toEqual({ ok: false, error: 'cell_invalid' })
  })

  it('maps it when the cell link sits among other links', async () => {
    fk()
    const links = [{ assignmentSlug: 'c/framing', techniques: [] }, { boardId: BOARD, cellId: CELL }]
    expect(await confirmUpload(body(links))).toEqual({ ok: false, error: 'cell_invalid' })
  })

  it.each([
    ['a Board link without a cell', [{ boardId: BOARD }]],
    ['a spin link', [{ spinId: '00000000-0000-4000-8000-0000000000a1' }]],
    ['an assignment link', [{ assignmentSlug: 'c/framing', techniques: [] }]],
    ['no links', []],
  ])('keeps 23503 as server_error for %s', async (_n, links) => {
    fk()
    expect(await confirmUpload(body(links))).toEqual({ ok: false, error: 'server_error' })
  })

  it('carries no database message, Board id or cell id in the failure', async () => {
    fk()
    const json = JSON.stringify(await confirmUpload(body([{ boardId: BOARD, cellId: CELL }])))
    expect(json).not.toContain(BOARD)
    expect(json).not.toContain(CELL)
    expect(json).not.toMatch(/foreign key/)
  })

  it('keeps the uploaded objects so the cell-less re-confirm can use them', async () => {
    fk()
    await confirmUpload(body([{ boardId: BOARD, cellId: CELL }]))
    expect(r2.remove).not.toHaveBeenCalled()
  })

  it('does not change PB001 on a cell payload (characterisation): still board_closed', async () => {
    db.results['rpc.create_shot'] = { error: { code: 'PB001', message: 'x' } }
    expect(await confirmUpload(body([{ boardId: BOARD, cellId: CELL }]))).toEqual({ ok: false, error: 'board_closed' })
  })
})
