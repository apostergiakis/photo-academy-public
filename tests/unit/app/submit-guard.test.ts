import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createSubmitGuard } from '@/app/(app)/me/_components/submit-guard'

// S7 rework 1 (code-review MEDIUM 5). SignOutForm's "ignore a second press while one is in flight" as a pure guard, so
// a form that is restored from the back/forward cache (pageshow) can be pressed again. Red first: the module does
// not exist yet. Assumed, in src/app/(app)/me/_components/submit-guard.ts:
//   createSubmitGuard(): { tryStart(): boolean; reset(): void }
describe('createSubmitGuard', () => {
  it('lets the first press start', () => {
    expect(createSubmitGuard().tryStart()).toBe(true)
  })
  it('ignores a second press while the first is in flight', () => {
    const g = createSubmitGuard()
    g.tryStart()
    expect(g.tryStart()).toBe(false)
    expect(g.tryStart()).toBe(false)
  })
  it('allows a press again after reset (pageshow or timeout)', () => {
    const g = createSubmitGuard()
    g.tryStart()
    g.reset()
    expect(g.tryStart()).toBe(true)
  })
  it('reset on an idle guard changes nothing', () => {
    const g = createSubmitGuard()
    g.reset()
    expect(g.tryStart()).toBe(true)
    expect(g.tryStart()).toBe(false)
  })
  it('guards are independent', () => {
    const a = createSubmitGuard()
    const b = createSubmitGuard()
    a.tryStart()
    expect(b.tryStart()).toBe(true)
  })
})

describe('SignOutForm uses the guard', () => {
  const source = readFileSync('src/app/(app)/me/_components/SignOutForm.tsx', 'utf8')
  it('starts through createSubmitGuard and resets it on pageshow', () => {
    expect(source).toMatch(/createSubmitGuard\(/)
    expect(source).toMatch(/pageshow/)
    expect(source).not.toMatch(/submitting\.current/)
  })
})
