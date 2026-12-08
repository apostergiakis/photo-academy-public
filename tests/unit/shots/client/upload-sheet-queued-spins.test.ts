import { describe, expect, it } from 'vitest'
import { rowStatus, spinOptions, toSpinDestination, withQueuedSpins, type PostDestination, type SpinDestination } from '@/domains/shots/domain/upload-sheet-model'

// Red first (S7 spec §3, §5, §9; contract ruling 1). New in upload-sheet-model.ts:
//   withQueuedSpins(dests: PostDestination[], queued: readonly { body: QueuedBody }[]): PostDestination[]
//     where QueuedBody = { id; promptText; modifierText?; spunAt; timerEndsAt? } (a challenges `QueuedSpin` fits structurally,
//     so the sheet passes pendingSpins(...) straight in; shots never imports challenges types).
//   SpinDestination gains `queued?: true`; spinOptions text ends " · Not synced yet" for a queued destination;
//   rowStatus ctx gains `spinQueued?: boolean`, RowItem gains `error?: string`.
// All fail now: withQueuedSpins is not exported, and rowStatus/spinOptions ignore the new inputs.
const SPIN_A = '11111111-1111-4111-8111-111111111111'
const SPIN_B = '22222222-2222-4222-8222-222222222222'
const NOW = new Date('2026-10-17T12:00:00Z')
const ctx = { pathname: '/spin', now: NOW, whenLabel: () => 'Today' }
const assignment: PostDestination = { slug: 'c1/drill-a', title: 'Drill A', courseTitle: 'C1', kind: 'drill', covers: [] }
const queuedSpin = (id: string, over: Record<string, unknown> = {}) => ({
  body: { id, owner: '00000000-0000-4000-8000-0000000000aa', promptRef: 'subjects/red', promptText: 'Something red', spunAt: '2026-10-17T11:00:00.000Z', ...over },
})
const server = (id: string): SpinDestination => toSpinDestination({ id, prompt_text: 'Something red', modifier_text: null, spun_at: '2026-10-17T11:00:00.000Z', timer_ends_at: null })

describe('withQueuedSpins', () => {
  it('adds a queued spin as a spin:<uuid> destination flagged queued, mapped from the body', () => {
    const out = withQueuedSpins([assignment], [queuedSpin(SPIN_A, { modifierText: 'Shoot from ground level', timerEndsAt: '2026-10-17T11:15:00.000Z' })])
    expect(out).toContainEqual({
      kind: 'spin', slug: `spin:${SPIN_A}`, spinId: SPIN_A, title: 'Something red', twist: 'Shoot from ground level',
      spunAt: '2026-10-17T11:00:00.000Z', timerEndsAt: '2026-10-17T11:15:00.000Z', queued: true,
    })
    expect(out).toContain(assignment)
  })

  it('maps a body with no twist or timer to null twist and null timerEndsAt', () => {
    const added = withQueuedSpins([], [queuedSpin(SPIN_A)])[0]
    expect(added).toMatchObject({ twist: null, timerEndsAt: null })
  })

  it('lets the server copy win on the same slug: one entry, no queued flag', () => {
    const out = withQueuedSpins([server(SPIN_A)], [queuedSpin(SPIN_A)])
    const same = out.filter((d) => d.slug === `spin:${SPIN_A}`)
    expect(same).toHaveLength(1)
    expect(same[0]).not.toHaveProperty('queued')
  })

  it('keeps a queued spin the server does not have, next to one it does', () => {
    const out = withQueuedSpins([server(SPIN_A)], [queuedSpin(SPIN_A), queuedSpin(SPIN_B)])
    expect(out.map((d) => d.slug).sort()).toEqual([`spin:${SPIN_A}`, `spin:${SPIN_B}`])
  })

  it('returns the destinations unchanged when nothing is queued, without mutating the input', () => {
    const dests = [assignment, server(SPIN_A)]
    const copy = [...dests]
    expect(withQueuedSpins(dests, [])).toEqual(dests)
    expect(dests).toEqual(copy)
  })

  it('never produces the same slug twice for the same queued id queued twice', () => {
    expect(withQueuedSpins([], [queuedSpin(SPIN_A), queuedSpin(SPIN_A)]).filter((d) => d.slug === `spin:${SPIN_A}`)).toHaveLength(1)
  })
})

describe('spinOptions: queued spins', () => {
  const queued = (twist: string | null = null, timerEndsAt: string | null = null): SpinDestination =>
    ({ ...server(SPIN_A), twist, timerEndsAt, queued: true })

  it('ends the option with " · Not synced yet"', () => {
    expect(spinOptions([queued()], ctx)).toEqual([{ slug: `spin:${SPIN_A}`, text: 'Something red · Not synced yet' }])
  })

  it('puts the twist before it', () => {
    expect(spinOptions([queued('Shoot from ground level')], ctx)[0]?.text).toBe('Something red · Twist: Shoot from ground level · Not synced yet')
  })

  it('"Not synced yet" replaces the time and the Timer running label', () => {
    const text = spinOptions([queued(null, '2026-10-17T12:30:00.000Z')], ctx)[0]?.text
    expect(text).toBe('Something red · Not synced yet')
    expect(text).not.toMatch(/Timer running|Today/)
  })

  it('a synced spin never has it', () => {
    expect(spinOptions([server(SPIN_A)], ctx)[0]?.text).toBe('Something red · Today')
  })
})

describe('rowStatus: queued spin and spin_pending', () => {
  const waiting = { state: 'processed' }
  it('online with its spin still queued: "Posts after its spin syncs"', () => {
    expect(rowStatus(waiting, 'idle', { online: true, spinQueued: true })).toBe('Posts after its spin syncs')
  })

  it('stays "Posts after its spin syncs" while a backoff is set (a held spin is not a retry)', () => {
    expect(rowStatus({ state: 'processed', nextAttemptAt: 1 }, 'stopped:rate_limited', { online: true, spinQueued: true })).toBe('Posts after its spin syncs')
  })

  it('offline wins over a queued spin: "Waiting for a connection"', () => {
    expect(rowStatus(waiting, 'idle', { online: false, spinQueued: true })).toBe('Waiting for a connection')
  })

  it('without a queued spin the L5 strings stay', () => {
    expect(rowStatus(waiting, 'idle', { online: true, spinQueued: false })).toBe('Waiting to upload')
    expect(rowStatus(waiting, 'idle', { online: true })).toBe('Waiting to upload')
    expect(rowStatus(waiting, 'idle', { online: false, spinQueued: false })).toBe('Waiting for a connection')
    expect(rowStatus({ state: 'put' }, 'idle', { online: true, uploading: true })).toBe('Uploading')
  })

  it('a spin_pending back-off (spin not queued locally) still reads "Trying again soon"', () => {
    expect(rowStatus({ state: 'put', nextAttemptAt: 5 }, 'idle', { online: true, spinQueued: false })).toBe('Trying again soon')
  })

  it("a failed spin_pending item says its spin wasn't saved", () => {
    expect(rowStatus({ state: 'failed', error: 'spin_pending' }, 'idle', { online: true })).toBe(
      "Couldn't post this shot because its spin wasn't saved. Retry later, or discard it.",
    )
  })

  it('any other failed item keeps the generic string', () => {
    expect(rowStatus({ state: 'failed', error: 'put_refused' }, 'idle', { online: true })).toBe("Couldn't post this shot.")
    expect(rowStatus({ state: 'failed' }, 'idle', { online: true })).toBe("Couldn't post this shot.")
  })

  it('failed wins over a queued spin', () => {
    expect(rowStatus({ state: 'failed', error: 'spin_pending' }, 'idle', { online: true, spinQueued: true })).toMatch(/spin wasn't saved/)
  })
})
