import { describe, expect, it } from 'vitest'
import type { DrawDeck } from '@/domains/challenges/domain/draw'
import {
  initialSpinModel, offlineLead, saveFailed, saveQueued, settle, shootPlan, spin, spinView, startSave, toggleDeck,
  SPIN_COPY, type SpinModel,
} from '@/domains/challenges/domain/spin-model'

// Red first (S7 spec §3, §4, §9). New in spin-model.ts (names are mine; the strings are the spec's):
//   saveQueued(m): SpinModel                         -> save.status 'queued'
//   saveFailed(m, 'no_owner' | 'store_failed')       -> SaveError gains these two and loses 'offline'
//   spinView(m, decks, opts?: { offline?: boolean }) -> adds `queuedMessage: string | null`; saveLabel 'Saved' when queued;
//                                                       lessonSlug null when opts.offline (the offline page has no lesson link)
//   offlineLead(ownDeckCount: number): string
//   shootPlan(c: { mode: 'warm' | 'offline'; onLine: boolean; owner: string | null }): 'fetch' | 'enqueue' | 'no_owner'
// Each test fails now because the function or field is missing (TypeError "is not a function", or toBe on undefined).
type D = DrawDeck & { title: string }
const decks: readonly D[] = [
  { slug: 'subjects', title: 'Subjects', kind: 'prompt', prompts: [{ key: 'red', text: 'Something red' }] },
  { slug: 'find-the-lesson-in-the-wild', title: 'Find the Lesson in the Wild', kind: 'prompt', prompts: [{ key: 'course-1--aperture', text: 'Find Aperture in the wild', lessonSlug: 'course-1/aperture' }] },
  { slug: 'modifiers', title: 'Modifiers', kind: 'modifier', prompts: [{ key: 'ground', text: 'Shoot from ground level' }] },
]
let n = 0
const o = { random: () => 0, reducedMotion: true, newId: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}` }
const only = (...slugs: string[]) => {
  let m = initialSpinModel()
  for (const s of [...m.chosen]) if (!slugs.includes(s)) m = toggleDeck(m, s)
  for (const s of slugs) if (!m.chosen.includes(s)) m = toggleDeck(m, s)
  return m
}
const landed = (m: SpinModel = only('subjects', 'modifiers')) => {
  const s = spin(m, decks, o)
  return s.prompt.phase === 'spinning' ? settle(s) : s
}
const view = (m: SpinModel, opts?: { offline?: boolean }) => (spinView as (m: SpinModel, d: readonly D[], o?: { offline?: boolean }) => ReturnType<typeof spinView> & { queuedMessage: string | null })(m, decks, opts)

const QUEUED = "Saved on this phone. Syncs when you're back online."
const NO_OWNER = 'Sign in once while online to save spins on this phone. You can still go shoot this one.'
const STORE_FAILED = "Couldn't save this spin on this phone. Free up some space, then tap Shoot this again."

describe('queued state', () => {
  it('reads "Saved", is not shootable, shows the confirmation and no error', () => {
    const v = view(saveQueued(startSave(landed())))
    expect(v.saveLabel).toBe('Saved')
    expect(v.canShoot).toBe(false)
    expect(v.queuedMessage).toBe(QUEUED)
    expect(v.errorMessage).toBeNull()
  })

  it('keeps the landed reels (the draw is still shown)', () => {
    const m = saveQueued(landed())
    expect(m.prompt.phase).toBe('landed')
    expect(m.id).not.toBeNull()
  })

  it('a model that is not queued has no queued message and says Shoot this', () => {
    const v = view(landed())
    expect(v.queuedMessage).toBeNull()
    expect(v.saveLabel).toBe('Shoot this')
    expect(v.canShoot).toBe(true)
  })

  it('Spin again after queued clears the confirmation, resets the label and mints a new id', () => {
    const q = saveQueued(landed())
    const next = landed(q)
    expect(view(next).queuedMessage).toBeNull()
    expect(view(next).saveLabel).toBe('Shoot this')
    expect(next.save.status).toBe('idle')
    expect(next.id).not.toBe(q.id)
  })

  it('the confirmation string is in SPIN_COPY under any key', () => {
    expect(JSON.stringify(SPIN_COPY)).toContain(QUEUED)
  })
})

describe('save failures that need no network', () => {
  it('no_owner shows the sign-in-once alert and blocks Shoot this until the next landing', () => {
    const m = saveFailed(landed(), 'no_owner')
    expect(view(m).errorMessage).toBe(NO_OWNER)
    expect(view(m).canShoot).toBe(false)
    expect(view(landed(m)).canShoot).toBe(true)
    expect(view(landed(m)).errorMessage).toBeNull()
  })

  it('store_failed shows its alert and keeps Shoot this enabled (same id, tap again)', () => {
    const l = landed()
    const m = saveFailed(l, 'store_failed')
    expect(view(m).errorMessage).toBe(STORE_FAILED)
    expect(view(m).canShoot).toBe(true)
    expect(m.id).toBe(l.id)
  })

  it('neither is a queued state', () => {
    expect(view(saveFailed(landed(), 'no_owner')).queuedMessage).toBeNull()
    expect(view(saveFailed(landed(), 'store_failed')).saveLabel).toBe('Shoot this')
  })

  it('S4 offline alert is retired: SPIN_COPY.saveErrors has no offline key', () => {
    expect(Object.keys(SPIN_COPY.saveErrors)).not.toContain('offline')
    expect(JSON.stringify(SPIN_COPY)).not.toContain("You're offline, so this spin wasn't saved")
  })

  it('S4 alerts that stay (rate_limited, forbidden, server_error) are unchanged', () => {
    expect(view(saveFailed(landed(), 'rate_limited')).errorMessage).toBe(SPIN_COPY.saveErrors.rate_limited)
    expect(view(saveFailed(landed(), 'forbidden')).errorMessage).toBe(SPIN_COPY.saveErrors.forbidden)
  })
})

describe('offline mode', () => {
  const lessonLanded = () => landed(only('find-the-lesson-in-the-wild'))

  it('warm /spin shows the lesson link for a lesson Prompt', () => {
    expect(view(lessonLanded()).lessonSlug).toBe('course-1/aperture')
  })

  it('offline mode hides the lesson link (the lesson page is not cached)', () => {
    expect(view(lessonLanded(), { offline: true }).lessonSlug).toBeNull()
  })

  it('offline mode leaves the rest of the view alone', () => {
    const m = landed()
    const { lessonSlug: _a, ...warm } = view(m)
    const { lessonSlug: _b, ...off } = view(m, { offline: true })
    expect(off).toEqual(warm)
  })
})

describe('offlineLead', () => {
  it('0 own decks: built-ins and a pointer to coming back online', () => {
    expect(offlineLead(0)).toBe("Spin a built-in deck, then go shoot it. Your own decks appear when you're online.")
  })
  it('1 or more own decks: the short lead', () => {
    expect(offlineLead(1)).toBe('Spin a deck, then go shoot it.')
    expect(offlineLead(7)).toBe('Spin a deck, then go shoot it.')
  })
})

describe('shootPlan: where Shoot this goes', () => {
  const OWNER = '00000000-0000-4000-8000-0000000000aa'
  it('warm and online: fetch', () => expect(shootPlan({ mode: 'warm', onLine: true, owner: OWNER })).toBe('fetch'))
  it('warm and offline: enqueue, no fetch', () => expect(shootPlan({ mode: 'warm', onLine: false, owner: OWNER })).toBe('enqueue'))
  it('offline mode with a last owner: enqueue, even with a network (the page never fetches)', () => {
    expect(shootPlan({ mode: 'offline', onLine: true, owner: OWNER })).toBe('enqueue')
    expect(shootPlan({ mode: 'offline', onLine: false, owner: OWNER })).toBe('enqueue')
  })
  it('offline mode without a last owner: no_owner, nothing queued', () => {
    expect(shootPlan({ mode: 'offline', onLine: false, owner: null })).toBe('no_owner')
    expect(shootPlan({ mode: 'offline', onLine: true, owner: null })).toBe('no_owner')
  })
})
