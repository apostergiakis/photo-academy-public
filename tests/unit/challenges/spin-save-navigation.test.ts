import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { finishSpinSave } from '@/domains/challenges/domain/spin-model'

// S5 rework 1 (journey steps 9-10). The upload sheet's spin destinations come from the persistent (app) layout, which
// does not re-render on a soft navigation. After "Shoot this" saved, the client must push to the new spin AND refresh
// the router, or the sheet misses the spin just created. Seam: `finishSpinSave(router, spinId)` in spin-model takes a
// router-shaped object, so Node can pin the order with a fake (no DOM, no React); a source check pins that SpinView
// calls it instead of a bare push. This follows `refreshServerAfter` in the shots model, one step stronger because it
// owns the call, not just the predicate.
const SPIN = '00000000-0000-4000-8000-0000000000a1'

describe('finishSpinSave', () => {
  it('opens the new spin, then refreshes the router so the layout re-reads spins', () => {
    const calls: string[] = []
    finishSpinSave({ push: (href) => calls.push(`push ${href}`), refresh: () => calls.push('refresh') }, SPIN)
    expect(calls).toEqual([`push /spin/${SPIN}`, 'refresh'])
  })
})

describe('SpinView after a successful save', () => {
  const source = readFileSync('src/domains/challenges/ui/SpinView.tsx', 'utf8')
  it('finishes through finishSpinSave rather than a bare router.push', () => {
    expect(source).toMatch(/finishSpinSave\(/)
    expect(source).not.toMatch(/router\.push\(/)
  })
})
