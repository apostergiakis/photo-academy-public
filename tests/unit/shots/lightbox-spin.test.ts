import { describe, expect, it } from 'vitest'
import { lightboxModel, spinWallRef, type LightboxShot, type ShotWallRef } from '@/domains/shots/domain/lightbox-model'

// S5 red-first (design spec §3 Lightbox, §9). lightboxModel already honours any `from` that is one of the shot's own
// wall hrefs, so the spin allowlist is "the spin is a wall ref"; those lightboxModel cases are characterisation and pass.
const SPIN = '00000000-0000-4000-8000-000000000001'
const OTHER_SPIN = '00000000-0000-4000-8000-000000000002'
const shot: LightboxShot = {
  id: '11111111-1111-4111-8111-111111111111', taken_at: null, created_at: '2026-10-12T10:00:00Z', device_type: 'phone',
  aperture: null, shutter: null, iso: null, focal_mm: null, lens: null,
}
const drill: ShotWallRef = { href: '/learn/c/assignments/a', title: 'Drill A', selfCheck: ['q1', 'q2', 'q3'] }

describe('spinWallRef', () => {
  it('is a wall at /spin/<id> titled "Spin: <prompt>" with no self-check', () => {
    expect(spinWallRef({ id: SPIN, prompt: 'Something red' })).toEqual({ href: `/spin/${SPIN}`, title: 'Spin: Something red', selfCheck: null })
  })
})

describe('lightboxModel with a spin wall', () => {
  const spin = { href: `/spin/${SPIN}`, title: 'Spin: Something red', selfCheck: null } satisfies ShotWallRef
  it('returns Back to the spin wall and leaves the spin out of alsoOn when from is /spin/<id>', () => {
    const m = lightboxModel(shot, [drill, spin], `/spin/${SPIN}`)
    expect(m.back).toBe(`/spin/${SPIN}`)
    expect(m.alsoOn).toEqual([drill])
  })
  it('lists the spin under alsoOn when opened from elsewhere', () => {
    expect(lightboxModel(shot, [drill, spin], drill.href).alsoOn).toEqual([spin])
    expect(lightboxModel(shot, [drill, spin], null).alsoOn).toEqual([drill, spin])
  })
  it('ignores a from naming a different spin, a malformed id, another path or an encoded variant: back is /shots', () => {
    for (const from of [`/spin/${OTHER_SPIN}`, '/spin/not-a-uuid', '/spin', `/spin/${SPIN}/`, `/spin/${SPIN}#shot-x`, `//evil.example/spin/${SPIN}`, `https://evil.example/spin/${SPIN}`]) {
      expect(lightboxModel(shot, [drill, spin], from).back, from).toBe('/shots')
    }
  })
  it('has no self-check from a spin wall: a spin-only shot has none, an assignment shot still takes its drill one', () => {
    expect(lightboxModel(shot, [spin], spin.href).selfCheck).toBeNull()
    expect(lightboxModel(shot, [drill, spin], spin.href).selfCheck).toEqual(['q1', 'q2', 'q3'])
  })
  it('names no spin when the shot has no spin wall (a viewer who is not the owner is given none)', () => {
    const m = lightboxModel(shot, [drill], `/spin/${SPIN}`)
    expect(m.back).toBe('/shots')
    expect(m.alsoOn).toEqual([drill])
  })
})
