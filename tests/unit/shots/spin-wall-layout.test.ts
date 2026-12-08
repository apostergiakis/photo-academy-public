import { describe, expect, it } from 'vitest'
import { outsideTime } from '@/domains/challenges/domain/timer'
import { spinWallLayout, type WallShot } from '@/domains/shots/domain/walls'

// S5 red-first (design spec §2 frame grid, §3 states, §5 copy). `spinWallLayout(shots, isOutside)` turns the spin's
// shots (already in posting order from `spinWall`) into the grid items: one filled frame per shot, one Post shots
// frame, then decorative empty frames until the grid holds at least 3 items. The route supplies `isOutside` from
// challenges' `outsideTime` (shots/domain cannot import another context).
const shot = (n: number, o: Partial<WallShot> = {}): WallShot => ({
  id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`, createdAt: `2026-10-12T1${n}:00:00Z`, takenAt: null,
  assignmentSlugs: [], thumbUrl: `https://r2.test/t${n}`, ...o,
})
const never = () => false
const kinds = (shots: WallShot[], isOutside = never) => spinWallLayout(shots, isOutside).frames.map((f) => f.kind)

describe('spinWallLayout frames', () => {
  it('shows Post shots then two decorative frames for 0 shots', () => {
    expect(kinds([])).toEqual(['post', 'empty', 'empty'])
  })
  it('shows the shot, Post shots, then one decorative frame for 1 shot', () => {
    expect(kinds([shot(1)])).toEqual(['shot', 'post', 'empty'])
  })
  it('needs no padding from 2 shots: shots, then Post shots', () => {
    expect(kinds([shot(1), shot(2)])).toEqual(['shot', 'shot', 'post'])
  })
  it('grows with the shots and always ends with Post shots (no cap, no extras)', () => {
    expect(kinds([1, 2, 3, 4, 5, 6, 7].map((n) => shot(n)))).toEqual([...Array(7).fill('shot'), 'post'])
  })
  it('keeps shots in the order given (posting order) and numbers them from 1', () => {
    const f = spinWallLayout([shot(3), shot(1), shot(2)], never).frames
    expect(f.flatMap((x) => (x.kind === 'shot' ? [x.id] : []))).toEqual([shot(3).id, shot(1).id, shot(2).id])
  })
  it('carries the thumb URL (null stays null for the unavailable frame) and the shot itself for the badge', () => {
    const f = spinWallLayout([shot(1), shot(2, { thumbUrl: null })], never).frames
    expect(f[0]).toMatchObject({ kind: 'shot', thumbUrl: 'https://r2.test/t1', shot: shot(1) })
    expect(f[1]).toMatchObject({ kind: 'shot', thumbUrl: null })
  })
})

describe('spinWallLayout names and outside time', () => {
  it('names a shot "Shot n, date" with the taken date, falling back to the posted date', () => {
    const f = spinWallLayout([shot(1, { takenAt: '2026-09-03T08:00:00Z' }), shot(2, { createdAt: '2026-10-13T10:00:00Z' })], never).frames
    expect(f[0]).toMatchObject({ name: 'Shot 1, 3 September 2026', outside: false })
    expect(f[1]).toMatchObject({ name: 'Shot 2, 13 October 2026', outside: false })
  })
  it('appends ", outside time" to the name of a flagged shot only, and reports anyOutside', () => {
    const r = spinWallLayout([shot(1), shot(2), shot(3)], (s) => s.id === shot(2).id)
    const named = r.frames.flatMap((f) => (f.kind === 'shot' ? [[f.name, f.outside] as const] : []))
    expect(named).toEqual([
      ['Shot 1, 12 October 2026', false],
      ['Shot 2, 12 October 2026, outside time', true],
      ['Shot 3, 12 October 2026', false],
    ])
    expect(r.anyOutside).toBe(true)
  })
  it('reports anyOutside false (no note) when nothing is flagged or there are no shots', () => {
    expect(spinWallLayout([shot(1)], never).anyOutside).toBe(false)
    expect(spinWallLayout([], never).anyOutside).toBe(false)
  })
  it('flags no frame other than a shot frame', () => {
    const f = spinWallLayout([shot(1)], () => true).frames
    expect(f.filter((x) => x.kind !== 'shot').every((x) => !('outside' in x))).toBe(true)
  })

  // The route's composition: isOutside = outsideTime(takenAt/createdAt, the spin's window).
  describe('composed with outsideTime (the route step)', () => {
    const spin = { spunAt: '2026-10-12T10:00:00Z', timerEndsAt: '2026-10-12T11:00:00Z' }
    const flag = (s: WallShot) => outsideTime({ takenAt: s.takenAt, createdAt: s.createdAt }, spin)
    const flagged = (shots: WallShot[], isOutside = flag) =>
      spinWallLayout(shots, isOutside).frames.flatMap((f) => (f.kind === 'shot' ? [f.outside] : []))
    it('flags a shot taken before the spin or after the timer, not one inside the window', () => {
      const before = shot(1, { takenAt: '2026-10-12T09:59:59Z', createdAt: '2026-10-12T10:30:00Z' })
      const inside = shot(2, { takenAt: '2026-10-12T10:30:00Z', createdAt: '2026-10-12T10:31:00Z' })
      const after = shot(3, { takenAt: '2026-10-12T11:00:01Z', createdAt: '2026-10-12T11:05:00Z' })
      expect(flagged([before, inside, after])).toEqual([true, false, true])
    })
    it('judges a shot with no takenAt by when it was posted', () => {
      expect(flagged([shot(1, { takenAt: null, createdAt: '2026-10-12T10:30:00Z' }), shot(2, { takenAt: null, createdAt: '2026-10-12T12:00:00Z' })])).toEqual([false, true])
    })
    it('never flags a shot on an untimed spin', () => {
      const untimed = (s: WallShot) => outsideTime({ takenAt: s.takenAt, createdAt: s.createdAt }, { spunAt: spin.spunAt, timerEndsAt: null })
      expect(flagged([shot(1, { takenAt: '2020-01-01T00:00:00Z' })], untimed)).toEqual([false])
    })
  })
})
