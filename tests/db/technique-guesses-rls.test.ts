import { beforeAll, describe, expect, it } from 'vitest'
import { boardIdArgs } from '@/domains/challenges/domain/board-rpc'
import { admin, anon, makeUser, type TestUser } from './helpers'
import { boardCode, createBoard, joinBoard, removeMember } from './boards-fixtures'
import { bingoBoard, boardEl, postShot } from './board-shots-fixtures'
import { CHECK_VIOLATION, expectNothingRead, ownShot, PERMISSION_DENIED, UNIQUE_VIOLATION } from './shots-fixtures'

// B8 (Blueprint 261016g, DL-0047): public.technique_guesses(shot_id -> shots cascade, guesser_id -> auth.users cascade,
// technique slug checked like private.valid_techniques, created_at, PK (shot_id, guesser_id)). Select: only guesser_id = auth.uid()
// (no owner policy, so no counts to the Shot's owner). Insert: guesser_id = auth.uid() and private.shot_guessable(shot_id) = the
// Shot is on a Board I am a member of, is not mine, and some shot_link of it has non-empty techniques. No update, no delete.
// The database never decides right or wrong: any valid slug is accepted; the UI compares with the tags.
// Red first: before the migration the table does not exist (PostgREST PGRST205), so every insert fails to go through, every
// denial test's error code is not 42501/23514/23505 and every read-back errors. Each denial has a positive twin on the same Shot.
// Access is asserted only through anon-key clients. admin() arranges (cascade, teardown) and reads back state.
const PORTRAIT = 'genres/portrait'
const STREET = 'genres/street'
const CAPSTONE = { assignment_slug: 'genres/portrait-capstone', techniques: [PORTRAIT] }
const UNTAGGED_LINK = { assignment_slug: 'composition/framing', techniques: [] }

type Row = { shot_id: string; guesser_id: string; technique: string }
const guess = (u: TestUser, shotId: string, technique: string | null = PORTRAIT, as: string = u.id) =>
  u.client.from('technique_guesses').insert({ shot_id: shotId, guesser_id: as, technique })
/** Arrange only: every stored row for a Shot, through the service role (read-back that a write was blocked). */
const stored = async (shotId: string): Promise<Row[]> => {
  const { data, error } = await admin().from('technique_guesses').select('shot_id, guesser_id, technique').eq('shot_id', shotId)
  expect(error).toBeNull()
  return (data ?? []) as Row[]
}
const mine = async (u: TestUser, shotId: string) => (await u.client.from('technique_guesses').select('shot_id, guesser_id, technique').eq('shot_id', shotId)).data as Row[] | null

describe('technique_guesses: who may guess', () => {
  let owner: TestUser // creator of Board A
  let poster: TestUser // posts every Shot below
  let reader: TestUser // a co-member
  let reader2: TestUser // another co-member
  let outsider: TestUser // signed in, on no Board
  let other: TestUser // creator and only member of Board B
  let boardA: string
  let boardB: string
  let tagged: string // poster's, on Board A, capstone link with a technique
  let taggedShared: string // same, but shared with Everyone
  let untaggedBoardOnly: string // on Board A, no assignment link at all
  let untaggedLink: string // on Board A and an assignment link with empty techniques
  let taggedNoBoard: string // poster's, shared, tagged, on no Board
  let taggedBoardB: string // other's, on Board B, tagged

  beforeAll(async () => {
    ;[owner, poster, reader, reader2, outsider, other] = await Promise.all([makeUser(), makeUser(), makeUser(), makeUser(), makeUser(), makeUser()])
    boardA = await bingoBoard(owner)
    const code = await boardCode(owner, boardA)
    for (const u of [poster, reader, reader2]) await joinBoard(u, code)
    boardB = await createBoard(other)
    tagged = await postShot(poster, [boardEl(boardA), CAPSTONE])
    taggedShared = await postShot(poster, [boardEl(boardA), CAPSTONE], { shared: true })
    untaggedBoardOnly = await postShot(poster, [boardEl(boardA)])
    untaggedLink = await postShot(poster, [boardEl(boardA), UNTAGGED_LINK])
    taggedNoBoard = await postShot(poster, [CAPSTONE], { shared: true })
    taggedBoardB = await postShot(other, [boardEl(boardB), CAPSTONE])
  })

  it('a co-member guesses a tagged board Shot once and reads their own guess back', async () => {
    const { error } = await guess(reader, tagged)
    expect(error).toBeNull()
    expect(await mine(reader, tagged)).toEqual([{ shot_id: tagged, guesser_id: reader.id, technique: PORTRAIT }])
    const stamp = await reader.client.from('technique_guesses').select('created_at').eq('shot_id', tagged).single()
    expect(typeof (stamp.data as { created_at: string }).created_at).toBe('string')
  })

  it('the database accepts a wrong guess: any well-formed lesson slug is stored, right or wrong is the UI\'s call', async () => {
    expect((await guess(reader2, tagged, STREET)).error).toBeNull()
    expect(await mine(reader2, tagged)).toEqual([{ shot_id: tagged, guesser_id: reader2.id, technique: STREET }])
    const fresh = await postShot(poster, [boardEl(boardA), CAPSTONE])
    expect((await guess(reader, fresh, 'removed-course/removed-lesson')).error).toBeNull() // a slug the catalog no longer holds
  })

  it('the creator of the Board is a member and can guess a co-member\'s tagged Shot too', async () => {
    const s = await postShot(poster, [boardEl(boardA), CAPSTONE])
    expect((await guess(owner, s)).error).toBeNull()
    expect(await mine(owner, s)).toHaveLength(1)
  })

  it('a shared tagged board Shot can be guessed by a member just as a private one', async () => {
    expect((await guess(reader, taggedShared)).error).toBeNull()
  })

  it('guessing stays open after the Board closes (reading is membership, not "open")', async () => {
    const closing = await bingoBoard(owner)
    await joinBoard(reader, await boardCode(owner, closing))
    const s = await postShot(owner, [boardEl(closing), CAPSTONE])
    expect((await owner.client.rpc('close_board', boardIdArgs(closing))).error).toBeNull()
    expect((await guess(reader, s)).error).toBeNull()
  })

  describe('refused (42501), with the same Shot guessable by a member afterwards', () => {
    it('on the poster\'s own Shot, even though it is tagged and on their Board', async () => {
      const s = await postShot(poster, [boardEl(boardA), CAPSTONE])
      expect((await guess(poster, s)).error?.code).toBe(PERMISSION_DENIED)
      expect(await stored(s)).toEqual([])
      expect((await guess(reader, s)).error).toBeNull() // twin: same Shot, a co-member
    })

    it('on a board Shot with no technique tags: no assignment link, or one with empty techniques', async () => {
      for (const s of [untaggedBoardOnly, untaggedLink]) {
        expect((await guess(reader, s)).error?.code).toBe(PERMISSION_DENIED)
        expect(await stored(s)).toEqual([])
      }
      expect((await guess(reader, tagged, PORTRAIT)).error?.code).toBe(UNIQUE_VIOLATION) // twin: the tagged Shot is reachable (already guessed above)
    })

    it('on a tagged Shot that is on no Board, even for a member of the poster\'s Board and though it is shared', async () => {
      expect((await guess(reader, taggedNoBoard)).error?.code).toBe(PERMISSION_DENIED)
      expect(await stored(taggedNoBoard)).toEqual([])
    })

    it('by a signed-in non-member, on a private and on a shared tagged board Shot', async () => {
      const s = await postShot(poster, [boardEl(boardA), CAPSTONE])
      const sharedToo = await postShot(poster, [boardEl(boardA), CAPSTONE], { shared: true }) // Everyone can read it, still not guess it
      for (const id of [s, sharedToo]) {
        expect((await guess(outsider, id)).error?.code).toBe(PERMISSION_DENIED)
        expect(await stored(id)).toEqual([])
        expect((await guess(reader, id)).error).toBeNull() // twin
      }
    })

    it('by a member of another Board only', async () => {
      const s = await postShot(poster, [boardEl(boardA), CAPSTONE])
      expect((await guess(other, s)).error?.code).toBe(PERMISSION_DENIED)
      expect(await stored(s)).toEqual([])
      expect((await guess(reader, s)).error).toBeNull() // twin
    })

    it('on a tagged Shot of a Board the guesser is not in, though they are a member of another Board', async () => {
      expect((await guess(reader, taggedBoardB)).error?.code).toBe(PERMISSION_DENIED)
      expect(await stored(taggedBoardB)).toEqual([])
      expect((await guess(owner, taggedBoardB)).error?.code).toBe(PERMISSION_DENIED)
    })

    it('by the Board\'s own creator on their own tagged Shot (no owner policy, not even for the creator)', async () => {
      const s = await postShot(owner, [boardEl(boardA), CAPSTONE])
      expect((await guess(owner, s)).error?.code).toBe(PERMISSION_DENIED)
      expect((await guess(reader, s)).error).toBeNull()
    })

    it('by a signed-out client, whoever the guesser_id claims to be', async () => {
      const s = await postShot(poster, [boardEl(boardA), CAPSTONE])
      const { error } = await anon().from('technique_guesses').insert({ shot_id: s, guesser_id: reader.id, technique: PORTRAIT })
      expect(error?.code).toBe(PERMISSION_DENIED)
      expect(await stored(s)).toEqual([])
      expect((await guess(reader, s)).error).toBeNull()
    })

    it('with a guesser_id that is someone else\'s: no member can guess in another member\'s name', async () => {
      const s = await postShot(poster, [boardEl(boardA), CAPSTONE])
      expect((await guess(reader, s, PORTRAIT, reader2.id)).error?.code).toBe(PERMISSION_DENIED)
      expect((await guess(outsider, s, PORTRAIT, reader.id)).error?.code).toBe(PERMISSION_DENIED)
      expect((await guess(reader, s, PORTRAIT, poster.id)).error?.code).toBe(PERMISSION_DENIED)
      expect(await stored(s)).toEqual([])
      expect((await guess(reader, s)).error).toBeNull() // twin, as themselves
      expect(await stored(s)).toEqual([{ shot_id: s, guesser_id: reader.id, technique: PORTRAIT }])
    })

    it('by a removed member, once removed; and by a member who left', async () => {
      const removed = await makeUser()
      const leaver = await makeUser()
      const code = await boardCode(owner, boardA)
      await joinBoard(removed, code)
      await joinBoard(leaver, code)
      const before = await postShot(poster, [boardEl(boardA), CAPSTONE])
      const after = await postShot(poster, [boardEl(boardA), CAPSTONE])
      expect((await guess(removed, before)).error).toBeNull() // twins: both could guess while members
      expect((await guess(leaver, before)).error).toBeNull()
      await removeMember(owner, boardA, removed.id)
      await removeMember(leaver, boardA, leaver.id)
      expect((await guess(removed, after)).error?.code).toBe(PERMISSION_DENIED)
      expect((await guess(leaver, after)).error?.code).toBe(PERMISSION_DENIED)
      expect(await stored(after)).toEqual([])
      expect((await guess(reader, after)).error).toBeNull() // the Shot is still guessable by a member
    })

    it('on a private Shot of the poster that is linked to nothing', async () => {
      const s = await ownShot(poster) // a plain private Shot, linked to nothing
      expect((await guess(reader, s)).error?.code).toBe(PERMISSION_DENIED)
      expect(await stored(s)).toEqual([])
    })
  })

  describe('one guess per member per Shot, and a guess is final', () => {
    it('a second guess on the same Shot is refused (23505) and the stored one is unchanged, same or different technique', async () => {
      const s = await postShot(poster, [boardEl(boardA), CAPSTONE])
      expect((await guess(reader, s, PORTRAIT)).error).toBeNull()
      expect((await guess(reader, s, STREET)).error?.code).toBe(UNIQUE_VIOLATION)
      expect((await guess(reader, s, PORTRAIT)).error?.code).toBe(UNIQUE_VIOLATION)
      expect(await mine(reader, s)).toEqual([{ shot_id: s, guesser_id: reader.id, technique: PORTRAIT }])
      expect((await guess(reader2, s, STREET)).error).toBeNull() // twin: a different member still guesses once
      expect(await stored(s)).toHaveLength(2)
    })

    it('an upsert cannot change a guess (there is no update policy): the stored technique stays', async () => {
      const s = await postShot(poster, [boardEl(boardA), CAPSTONE])
      expect((await guess(reader, s, PORTRAIT)).error).toBeNull()
      const { error } = await reader.client.from('technique_guesses').upsert({ shot_id: s, guesser_id: reader.id, technique: STREET }, { onConflict: 'shot_id,guesser_id' })
      expect(error).not.toBeNull()
      expect(await stored(s)).toEqual([{ shot_id: s, guesser_id: reader.id, technique: PORTRAIT }])
    })

    it('nobody updates a guess: not the guesser, not the Shot\'s owner, not a co-member, not a signed-out client', async () => {
      const s = await postShot(poster, [boardEl(boardA), CAPSTONE])
      expect((await guess(reader, s, PORTRAIT)).error).toBeNull()
      for (const c of [reader.client, poster.client, reader2.client, owner.client, outsider.client, anon()]) {
        await c.from('technique_guesses').update({ technique: STREET }).eq('shot_id', s)
        await c.from('technique_guesses').update({ guesser_id: poster.id }).eq('shot_id', s)
      }
      expect(await stored(s)).toEqual([{ shot_id: s, guesser_id: reader.id, technique: PORTRAIT }])
      expect(await mine(reader, s)).toHaveLength(1) // twin: the guesser still reads it
    })

    it('nobody deletes a guess: not the guesser, not the Shot\'s owner, not a co-member, not a signed-out client', async () => {
      const s = await postShot(poster, [boardEl(boardA), CAPSTONE])
      expect((await guess(reader, s, PORTRAIT)).error).toBeNull()
      for (const c of [reader.client, poster.client, reader2.client, owner.client, outsider.client, anon()]) {
        await c.from('technique_guesses').delete().eq('shot_id', s)
      }
      expect(await stored(s)).toEqual([{ shot_id: s, guesser_id: reader.id, technique: PORTRAIT }])
      expect(await mine(reader, s)).toHaveLength(1)
    })
  })

  describe('the technique column is validated like shot_links.techniques', () => {
    let s: string
    beforeAll(async () => {
      s = await postShot(poster, [boardEl(boardA), CAPSTONE])
    })
    const bad: [string, string | null][] = [
      ['a forged value', 'hacker'],
      ['a bare stem', 'portrait'],
      ['an empty string', ''],
      ['upper case', 'Genres/Portrait'],
      ['three segments', 'genres/portrait/extra'],
      ['a leading dash', '-genres/portrait'],
      ['a trailing space', 'genres/portrait '],
      ['a trailing newline', 'genres/portrait\n'],
      ['a space inside', 'genres/por trait'],
      ['sql', "genres/portrait'; drop table shots;--"],
      ['121 characters', `${'a'.repeat(60)}/${'b'.repeat(60)}`],
    ]
    it.each(bad)('refuses %s (23514) and stores nothing', async (_label, value) => {
      expect((await guess(reader, s, value)).error?.code).toBe(CHECK_VIOLATION)
      expect(await stored(s)).toEqual([])
    })
    it('refuses a missing technique (not null) and stores nothing', async () => {
      const { error } = await guess(reader, s, null)
      expect(error).not.toBeNull()
      expect(['23502', CHECK_VIOLATION]).toContain(error?.code)
      expect(await stored(s)).toEqual([])
    })
    it('twin: the longest legal slug (100 characters) and a plain lesson slug are stored', async () => {
      const longest = `${'a'.repeat(49)}/${'b'.repeat(50)}`
      expect((await guess(reader, s, longest)).error).toBeNull()
      expect((await guess(reader2, s, PORTRAIT)).error).toBeNull()
      expect(await stored(s)).toHaveLength(2)
    })
  })

  describe('reading: only the guesser reads a guess (DL-0047)', () => {
    let s: string
    beforeAll(async () => {
      s = await postShot(poster, [boardEl(boardA), CAPSTONE])
      expect((await guess(reader, s, STREET)).error).toBeNull()
      expect((await guess(reader2, s, PORTRAIT)).error).toBeNull()
    })

    it('the guesser reads exactly their own row', async () => {
      expect(await mine(reader, s)).toEqual([{ shot_id: s, guesser_id: reader.id, technique: STREET }])
      expect(await mine(reader2, s)).toEqual([{ shot_id: s, guesser_id: reader2.id, technique: PORTRAIT }])
    })

    it('the Shot\'s owner reads zero guess rows and a zero count, though two members guessed (no counts, no guessers)', async () => {
      expect(await stored(s)).toHaveLength(2) // positive twin: the rows exist
      expectNothingRead(await poster.client.from('technique_guesses').select('*').eq('shot_id', s))
      expectNothingRead(await poster.client.from('technique_guesses').select('*')) // unfiltered
      const count = await poster.client.from('technique_guesses').select('*', { count: 'exact', head: true }).eq('shot_id', s)
      expect(count.error).toBeNull()
      expect(count.count).toBe(0)
    })

    it('the owner embedding guesses on their own Shot gets none', async () => {
      const { data, error } = await poster.client.from('shots').select('id, technique_guesses(technique)').eq('id', s)
      expect(error).toBeNull()
      expect(data).toEqual([{ id: s, technique_guesses: [] }])
      const viaReader = await reader.client.from('shots').select('id, technique_guesses(technique)').eq('id', s)
      expect(viaReader.data).toEqual([{ id: s, technique_guesses: [{ technique: STREET }] }]) // twin: the guesser sees only theirs
    })

    it('another member reads nothing of someone else\'s guess, filtered by Shot, by guesser or unfiltered', async () => {
      const filtered = await reader2.client.from('technique_guesses').select('guesser_id, technique').eq('guesser_id', reader.id)
      expectNothingRead(filtered)
      const all = await reader2.client.from('technique_guesses').select('shot_id, guesser_id, technique')
      expect((all.data ?? []).every((r) => (r as Row).guesser_id === reader2.id)).toBe(true)
      expect(await mine(reader2, s)).toHaveLength(1)
    })

    it('the Board\'s creator, a non-member, a member of another Board and a signed-out client read nothing', async () => {
      expect(await mine(reader, s)).toHaveLength(1) // twin
      for (const c of [owner.client, outsider.client, other.client, anon()]) expectNothingRead(await c.from('technique_guesses').select('*').eq('shot_id', s))
    })
  })

  describe('cascades', () => {
    it('deleting the Shot deletes its guesses', async () => {
      const s = await postShot(poster, [boardEl(boardA), CAPSTONE])
      expect((await guess(reader, s)).error).toBeNull()
      expect((await guess(reader2, s)).error).toBeNull()
      expect(await stored(s)).toHaveLength(2)
      expect((await admin().from('shots').delete().eq('id', s)).error).toBeNull() // arrange: teardown with the service role
      expect(await stored(s)).toEqual([])
    })

    it('deleting the guesser\'s account deletes their guesses and only theirs', async () => {
      const gone = await makeUser()
      await joinBoard(gone, await boardCode(owner, boardA))
      const s = await postShot(poster, [boardEl(boardA), CAPSTONE])
      expect((await guess(gone, s)).error).toBeNull()
      expect((await guess(reader, s)).error).toBeNull()
      expect((await admin().auth.admin.deleteUser(gone.id)).error).toBeNull()
      expect(await stored(s)).toEqual([{ shot_id: s, guesser_id: reader.id, technique: PORTRAIT }])
    })
  })
})
