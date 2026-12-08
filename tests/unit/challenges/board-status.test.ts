import { describe, expect, it } from 'vitest'
import { boardStatus, boardTimerEndsAt } from '@/domains/challenges/domain/boards'

// Red first: challenges/domain/boards.ts does not exist yet.
const now = new Date('2026-10-17T12:00:00.000Z')
const at = (ms: number) => new Date(now.getTime() + ms)
const none = { closedAt: null, endsAt: null, timerEndsAt: null }

describe('boardStatus', () => {
  it('is open with no close, no end and no timer', () => {
    expect(boardStatus(none, now)).toEqual({ status: 'open', timeUp: false })
  })

  it('is closed once closedAt is set, even before endsAt', () => {
    expect(boardStatus({ ...none, closedAt: at(-1000), endsAt: at(86_400_000) }, now).status).toBe('closed')
  })

  it('stays open while endsAt is in the future', () => {
    expect(boardStatus({ ...none, endsAt: at(1) }, now).status).toBe('open')
  })

  it('is closed when endsAt equals now', () => {
    expect(boardStatus({ ...none, endsAt: at(0) }, now).status).toBe('closed')
  })

  it('is closed one ms after endsAt and open one ms before it', () => {
    expect(boardStatus({ ...none, endsAt: at(-1) }, now).status).toBe('closed')
    expect(boardStatus({ ...none, endsAt: at(1) }, now).status).toBe('open')
  })

  it('timeUp is true when the timer ended, and the open Board stays open (G8)', () => {
    expect(boardStatus({ ...none, timerEndsAt: at(-1000) }, now)).toEqual({ status: 'open', timeUp: true })
  })

  it('timeUp is true when timerEndsAt equals now, false one ms earlier than it', () => {
    expect(boardStatus({ ...none, timerEndsAt: at(0) }, now).timeUp).toBe(true)
    expect(boardStatus({ ...none, timerEndsAt: at(1) }, now).timeUp).toBe(false)
  })

  it('a closed Board with a running timer is closed and not timeUp', () => {
    expect(boardStatus({ closedAt: at(-5), endsAt: null, timerEndsAt: at(60_000) }, now)).toEqual({ status: 'closed', timeUp: false })
  })

  it('timeUp does not depend on the status', () => {
    expect(boardStatus({ closedAt: at(-5), endsAt: null, timerEndsAt: at(-1) }, now)).toEqual({ status: 'closed', timeUp: true })
  })
})

describe('boardTimerEndsAt', () => {
  const createdAt = new Date('2026-10-17T09:00:00.000Z')

  it('counts from the Board creation', () => {
    expect(boardTimerEndsAt(createdAt, 90)?.toISOString()).toBe('2026-10-17T10:30:00.000Z')
  })

  it('supports the 5 minute and 24 hour bounds', () => {
    expect(boardTimerEndsAt(createdAt, 5)?.toISOString()).toBe('2026-10-17T09:05:00.000Z')
    expect(boardTimerEndsAt(createdAt, 1440)?.toISOString()).toBe('2026-10-18T09:00:00.000Z')
  })

  it('is null when the Board has no timer', () => {
    expect(boardTimerEndsAt(createdAt, null)).toBeNull()
  })

  it('does not mutate createdAt', () => {
    boardTimerEndsAt(createdAt, 30)
    expect(createdAt.toISOString()).toBe('2026-10-17T09:00:00.000Z')
  })
})
