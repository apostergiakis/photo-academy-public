import type { SupabaseClient } from '@supabase/supabase-js'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { boardIdArgs, removeBoardMemberArgs } from '@/domains/challenges/domain/board-rpc'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { boardCode, createBoard, joinBoard, removeMember } from './boards-fixtures'
import { adminLinkRows, adminShotOwner, boardEl, bingoBoard, cellIds, postShot } from './board-shots-fixtures'
import { expectNothingRead, ownShot, PERMISSION_DENIED } from './shots-fixtures'

// B3 (Blueprint 261016g): a Shot linked to a Board (shot_links.board_id) is readable by every member of that Board,
// private or shared, hidden from Everyone or not, through "shots: board members read" using
// private.shot_on_my_board(id). Reads of its shot_links rows and its signed URL follow, because both go through an RLS
// select on shots. Removing or leaving deletes the member's links to that Board inside remove_board_member.
// Red first: before the migration create_shot ignores or rejects { board_id } elements (23514 one-target CHECK), so the
// arranging step fails and nothing below can run; the read-policy tests would fail the same way on their own because a
// non-member and a member read the same (empty) set. Every denial has a positive twin on the same row.
// Access is asserted only through anon-key clients. admin() arranges (post-rotation board state, read-back).
// Known and deliberately NOT asserted here: a Shot that is also shared stays readable by everyone (E3) and exposes its
// link rows to them (DL-0048/0050); the outsider negatives therefore use private or hidden Shots.

const seam = vi.hoisted(() => ({ client: null as SupabaseClient | null }))
vi.mock('@/lib/supabase/server', () => ({ createClient: async () => seam.client }))
vi.mock('@/domains/shots/server/r2', () => ({ signGet: async (key: string) => `https://r2.test/get/${key}?sig=x` }))
const { shotImageUrls } = await import('@/domains/shots/server/shot-urls')
const urlKeys = async (c: SupabaseClient, ids: string[]) => {
  seam.client = c
  return [...(await shotImageUrls(ids)).keys()].sort()
}

const shotRows = async (u: TestUser | null, id: string) =>
  (u ? u.client : anon()).from('shots').select('id, owner_id').eq('id', id)
const linkRows = async (u: TestUser | null, id: string) =>
  (u ? u.client : anon()).from('shot_links').select('shot_id, board_id, board_cell_id').eq('shot_id', id)
const canRead = async (u: TestUser, id: string) => ((await shotRows(u, id)).data ?? []).length === 1

describe('reading a board Shot', () => {
  let owner: TestUser // creator of the Board
  let poster: TestUser
  let reader: TestUser // a co-member
  let outsider: TestUser // signed in, on no Board
  let other: TestUser // creator and only member of another Board
  let boardId: string
  let cell: string
  let priv: string
  let shared: string
  let hidden: string
  let cellShot: string
  let plain: string // the poster's, linked to an assignment only
  let unlinked: string // the poster's, linked to nothing

  beforeAll(async () => {
    ;[owner, poster, reader, outsider, other] = await Promise.all([makeUser(), makeUser(), makeUser(), makeUser(), makeUser()])
    boardId = await bingoBoard(owner)
    const code = await boardCode(owner, boardId)
    await joinBoard(poster, code)
    await joinBoard(reader, code)
    await createBoard(other)
    cell = (await cellIds(owner, boardId))[0] as string
    priv = await postShot(poster, [boardEl(boardId)])
    shared = await postShot(poster, [boardEl(boardId)], { shared: true })
    hidden = await postShot(poster, [boardEl(boardId)], { shared: true })
    cellShot = await postShot(poster, [boardEl(boardId, cell)])
    plain = await postShot(poster, [{ assignment_slug: 'c/framing', techniques: [] }])
    unlinked = await ownShot(poster)
    // A real report from a non-member hides the shared board Shot from Everyone (E3).
    expect((await outsider.client.from('reports').insert({ shot_id: hidden, reason: 'other' })).error).toBeNull()
    expect((await admin().from('shots').select('is_hidden').eq('id', hidden).single()).data).toEqual({ is_hidden: true })
  })

  it('a board member reads a co-member\'s private board Shot, its link rows and its signed URL path', async () => {
    expect((await shotRows(reader, priv)).data).toEqual([{ id: priv, owner_id: poster.id }])
    expect((await linkRows(reader, priv)).data).toEqual([{ shot_id: priv, board_id: boardId, board_cell_id: null }])
    expect(await urlKeys(reader.client, [priv])).toEqual([priv])
  })

  it('a board member reads a shared board Shot and its links', async () => {
    expect((await shotRows(reader, shared)).data).toEqual([{ id: shared, owner_id: poster.id }])
    expect((await linkRows(reader, shared)).data).toHaveLength(1)
  })

  it('a board member still reads a board Shot after a report hides it from Everyone, and its signed URL', async () => {
    expect((await shotRows(reader, hidden)).data).toEqual([{ id: hidden, owner_id: poster.id }])
    expect((await linkRows(reader, hidden)).data).toHaveLength(1)
    expect(await urlKeys(reader.client, [hidden])).toEqual([hidden])
  })

  it('a board member reads a Shot posted to a cell, with the cell id on its link', async () => {
    expect((await linkRows(reader, cellShot)).data).toEqual([{ shot_id: cellShot, board_id: boardId, board_cell_id: cell }])
  })

  it('the creator of the Board reads a member\'s board Shot too', async () => {
    expect(await canRead(owner, priv)).toBe(true)
  })

  it.each(['priv', 'hidden', 'cellShot'] as const)('a signed-in non-member reads no row, link or signed URL of the %s board Shot', async (which) => {
    const id = { priv, hidden, cellShot }[which]
    expect(await canRead(reader, id)).toBe(true) // positive twin on the same row
    expectNothingRead(await shotRows(outsider, id))
    expectNothingRead(await linkRows(outsider, id))
    expect(await urlKeys(outsider.client, [id])).toEqual([])
  })

  it.each(['priv', 'hidden', 'cellShot'] as const)('a member of another Board reads nothing of the %s board Shot', async (which) => {
    const id = { priv, hidden, cellShot }[which]
    expect(await canRead(reader, id)).toBe(true)
    expectNothingRead(await shotRows(other, id))
    expectNothingRead(await linkRows(other, id))
    expect(await urlKeys(other.client, [id])).toEqual([])
  })

  it.each(['priv', 'hidden', 'cellShot'] as const)('a signed-out client reads nothing of the %s board Shot', async (which) => {
    const id = { priv, hidden, cellShot }[which]
    expect(await canRead(reader, id)).toBe(true)
    expectNothingRead(await shotRows(null, id))
    expectNothingRead(await linkRows(null, id))
  })

  it('board membership does not open the poster\'s other Shots: an assignment-only and an unlinked private Shot stay private', async () => {
    expect(await canRead(poster, plain)).toBe(true)
    expect(await canRead(poster, unlinked)).toBe(true)
    expect(await canRead(reader, plain)).toBe(false)
    expect(await canRead(reader, unlinked)).toBe(false)
    expect((await linkRows(reader, plain)).data).toEqual([])
  })

  it('the wall query shape (Shots embedded with their links, filtered by board) returns the board Shots to a member and nothing to a non-member', async () => {
    const wall = (c: SupabaseClient) =>
      c.from('shots').select('id, shot_links!inner(board_id)').eq('shot_links.board_id', boardId)
    const ids = ((await wall(reader.client)).data ?? []).map((r) => r.id).sort()
    expect(ids).toEqual([priv, shared, hidden, cellShot].sort())
    // A shared, visible Shot is Everyone's (E3), so only the private and hidden ones are asserted absent.
    for (const u of [outsider, other]) {
      const seen = ((await wall(u.client)).data ?? []).map((r) => r.id)
      for (const id of [priv, hidden, cellShot]) expect(seen).not.toContain(id)
    }
  })

  it('a member cannot read the poster\'s self-critique note or Pair on a board Shot', async () => {
    const note = await poster.client.from('shot_notes').insert({ shot_id: priv, owner_id: poster.id, self_critique: 'Tilted horizon.' })
    expect(note.error).toBeNull()
    const pair = await poster.client.from('shot_pairs').insert({ owner_id: poster.id, before_shot_id: priv, after_shot_id: shared })
    expect(pair.error).toBeNull()
    // positive twins: the poster reads both, and the member reads the Shots themselves
    expect((await poster.client.from('shot_notes').select('shot_id').eq('shot_id', priv)).data).toHaveLength(1)
    expect((await poster.client.from('shot_pairs').select('id').eq('before_shot_id', priv)).data).toHaveLength(1)
    expect(await canRead(reader, priv)).toBe(true)
    expect((await reader.client.from('shot_notes').select('*').eq('shot_id', priv)).data).toEqual([])
    expect((await reader.client.from('shot_pairs').select('*').or(`before_shot_id.eq.${priv},after_shot_id.eq.${priv}`)).data).toEqual([])
    expect((await owner.client.from('shot_notes').select('*').eq('shot_id', priv)).data).toEqual([])
  })

  it('a member cannot change or delete a co-member\'s board Shot or its board link', async () => {
    await reader.client.from('shots').update({ is_shared: true }).eq('id', priv)
    expect((await admin().from('shots').select('is_shared').eq('id', priv).single()).data).toEqual({ is_shared: false })
    await reader.client.from('shots').delete().eq('id', priv)
    expect(await adminShotOwner(priv)).toBe(poster.id)
    await reader.client.from('shot_links').delete().eq('shot_id', priv)
    expect(await adminLinkRows(priv)).toHaveLength(1)
    const add = await reader.client.from('shot_links').insert({ shot_id: priv, board_id: boardId, board_cell_id: cell })
    expect(add.error?.code).toBe(PERMISSION_DENIED)
    expect(await adminLinkRows(priv)).toHaveLength(1)
  })

  it('a member still reads board Shots after the Board closes (reading is membership, not "open")', async () => {
    const closing = await bingoBoard(owner)
    await joinBoard(reader, await boardCode(owner, closing))
    const s = await postShot(owner, [boardEl(closing)])
    expect(await canRead(reader, s)).toBe(true)
    expect((await owner.client.rpc('close_board', boardIdArgs(closing))).error).toBeNull()
    expect(await canRead(reader, s)).toBe(true)
    expect(await canRead(outsider, s)).toBe(false)
  })
})

describe('removal and Leave take a member\'s Shots off the Board', () => {
  let owner: TestUser
  let poster: TestUser
  let reader: TestUser
  let removed: TestUser
  let leaver: TestUser
  let boardId: string
  let otherBoardOwner: TestUser
  let otherBoardId: string
  let code: string
  let posterShot: string
  let removedShot: string // on this Board, on another Board and on an assignment
  let leaverShot: string

  beforeAll(async () => {
    ;[owner, poster, reader, removed, leaver, otherBoardOwner] = await Promise.all([
      makeUser(), makeUser(), makeUser(), makeUser(), makeUser(), makeUser(),
    ])
    boardId = await bingoBoard(owner)
    code = await boardCode(owner, boardId)
    for (const u of [poster, reader, removed, leaver]) await joinBoard(u, code)
    otherBoardId = await createBoard(otherBoardOwner)
    await joinBoard(removed, await boardCode(otherBoardOwner, otherBoardId))
    posterShot = await postShot(poster, [boardEl(boardId)])
    removedShot = await postShot(removed, [boardEl(boardId), boardEl(otherBoardId), { assignment_slug: 'c/framing', techniques: [] }])
    leaverShot = await postShot(leaver, [boardEl(boardId)])
  })

  const codeOf = () => boardCode(owner, boardId)

  it('before removal: the members read each other\'s Shots (positive twins)', async () => {
    expect(await canRead(removed, posterShot)).toBe(true)
    expect(await canRead(leaver, posterShot)).toBe(true)
    expect(await canRead(reader, removedShot)).toBe(true)
    expect(await canRead(reader, leaverShot)).toBe(true)
  })

  it('the owner removes a member: they read no board Shot at once, and the code still rotates (DL-0045)', async () => {
    const before = await codeOf()
    await removeMember(owner, boardId, removed.id)
    expect(await codeOf()).not.toBe(before)
    expect(await canRead(removed, posterShot)).toBe(false)
    expect((await linkRows(removed, posterShot)).data).toEqual([])
    expect(await urlKeys(removed.client, [posterShot])).toEqual([])
    expect(await canRead(reader, posterShot)).toBe(true) // the Board is intact for the others
    code = await codeOf()
  })

  it('the removed member\'s Shots leave the Board: no member reads them and their board link is gone, the Shot stays theirs', async () => {
    expect(await canRead(reader, removedShot)).toBe(false)
    expect(await canRead(owner, removedShot)).toBe(false)
    expect(await urlKeys(reader.client, [removedShot])).toEqual([])
    expect(await adminShotOwner(removedShot)).toBe(removed.id)
    expect(await canRead(removed, removedShot)).toBe(true) // still theirs
    const links = await adminLinkRows(removedShot)
    expect(links.some((l) => l.board_id === boardId)).toBe(false)
  })

  it('removal deletes only the links to that Board: the same Shot keeps its other Board and assignment links', async () => {
    const links = await adminLinkRows(removedShot)
    expect(links.map((l) => l.board_id ?? l.assignment_slug).sort()).toEqual([otherBoardId, 'c/framing'].sort())
    expect(await canRead(otherBoardOwner, removedShot)).toBe(true) // the other Board's member still reads it
  })

  it('removal leaves the other members\' links to the Board alone', async () => {
    expect((await adminLinkRows(posterShot)).map((l) => l.board_id)).toEqual([boardId])
    expect((await adminLinkRows(leaverShot)).map((l) => l.board_id)).toEqual([boardId])
  })

  it('a member who leaves loses the Board Shots at once, and their links to the Board are deleted (G12)', async () => {
    const before = await codeOf()
    await removeMember(leaver, boardId, leaver.id)
    expect(await codeOf()).toBe(before) // Leave keeps the code
    expect(await canRead(leaver, posterShot)).toBe(false)
    expect(await canRead(reader, leaverShot)).toBe(false)
    expect(await adminLinkRows(leaverShot)).toEqual([])
    expect(await adminShotOwner(leaverShot)).toBe(leaver.id)
    expect(await canRead(leaver, leaverShot)).toBe(true)
  })

  it('a member who left and rejoins reads the Board again, but their old Shots do not return to it', async () => {
    await joinBoard(leaver, code)
    expect(await canRead(leaver, posterShot)).toBe(true) // the rejoin worked
    expect(await canRead(reader, leaverShot)).toBe(false)
    expect(await adminLinkRows(leaverShot)).toEqual([])
  })

  it('a member cannot remove another member (42501), so no links are deleted that way', async () => {
    const { error } = await reader.client.rpc('remove_board_member', removeBoardMemberArgs(boardId, poster.id))
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await adminLinkRows(posterShot)).toHaveLength(1)
    expect(await canRead(poster, posterShot)).toBe(true)
  })
})

// B3 rework round 2 (characterisation: passes on the current policies). Board membership opens READING only. Reactions
// and Reports keep their Everyone rule (E3, E5): the Shot must be shared, not hidden and not the actor's own, so a
// member cannot react to or report a co-member's PRIVATE board Shot, and the denial is the same 42501 a non-member gets.
describe('reacting to and reporting a board Shot follow the Everyone rules, not membership', () => {
  let owner: TestUser
  let poster: TestUser
  let member: TestUser
  let boardId: string
  let priv: string
  let shared: string
  let sharedForReport: string

  const react = (u: TestUser, shotId: string) => u.client.from('reactions').insert({ shot_id: shotId, prompt_key: 'sharp-eyes' })
  const report = (u: TestUser, shotId: string) => u.client.from('reports').insert({ shot_id: shotId, reason: 'other' })
  const storedReactions = async (shotId: string) => (await admin().from('reactions').select('shot_id').eq('shot_id', shotId)).data ?? []
  const storedReports = async (shotId: string) => (await admin().from('reports').select('shot_id').eq('shot_id', shotId)).data ?? []
  const hidden = async (shotId: string) => (await admin().from('shots').select('is_hidden').eq('id', shotId).single()).data

  beforeAll(async () => {
    ;[owner, poster, member] = await Promise.all([makeUser(), makeUser(), makeUser()])
    boardId = await bingoBoard(owner)
    const code = await boardCode(owner, boardId)
    await joinBoard(poster, code)
    await joinBoard(member, code)
    priv = await postShot(poster, [boardEl(boardId)])
    shared = await postShot(poster, [boardEl(boardId)], { shared: true })
    sharedForReport = await postShot(poster, [boardEl(boardId)], { shared: true })
  })

  it('a board member cannot react to a co-member\'s private board Shot (42501), though they read it', async () => {
    expect(await canRead(member, priv)).toBe(true)
    const { error } = await react(member, priv)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await storedReactions(priv)).toEqual([])
  })

  it('a board member can react to a co-member\'s shared, visible board Shot (positive twin)', async () => {
    const { error } = await react(member, shared)
    expect(error).toBeNull()
    expect(await storedReactions(shared)).toHaveLength(1)
  })

  it('a board member cannot report a co-member\'s private board Shot (42501): nothing stored, the Shot stays visible', async () => {
    const { error } = await report(member, priv)
    expect(error?.code).toBe(PERMISSION_DENIED)
    expect(await storedReports(priv)).toEqual([])
    expect(await hidden(priv)).toEqual({ is_hidden: false })
  })

  it('a board member can report a co-member\'s shared, visible board Shot, which hides it from Everyone (positive twin)', async () => {
    const { error } = await report(member, sharedForReport)
    expect(error).toBeNull()
    expect(await storedReports(sharedForReport)).toHaveLength(1)
    expect(await hidden(sharedForReport)).toEqual({ is_hidden: true })
  })

  it('once reported and hidden, a board member can neither react to it nor report it again (42501), though they still read it', async () => {
    expect(await canRead(member, sharedForReport)).toBe(true)
    expect((await react(member, sharedForReport)).error?.code).toBe(PERMISSION_DENIED)
    expect((await report(poster, sharedForReport)).error?.code).toBe(PERMISSION_DENIED) // own Shot, and hidden
    expect(await storedReactions(sharedForReport)).toEqual([])
    expect(await storedReports(sharedForReport)).toHaveLength(1)
  })
})
