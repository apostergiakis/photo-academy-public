import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { lightboxModel, type LightboxShot, type ShotWallRef } from '@/domains/shots/domain/lightbox-model'
import { Lightbox } from '@/domains/shots/ui/Lightbox'
import { BOARD_ID, BOARD_NAME, EXIF_VALUES, SHOT_1 } from '../../fixtures/guess'

// B8 spec §7 "Changed: shots/ui/Lightbox.tsx": two props, a slot rendered right after the EXIF slot and a flag that renders
// neither the EXIF list nor its "No camera settings" line. Shots never imports challenges; the page composes. Prop names
// (`guessSlot`, `hideExif`) are a proposal; the page-level contract is pinned name-free in lightbox-guess-route.test.ts.
// Red first: Lightbox ignores both props (the default-render cases are characterisation: they pass today).
const shot: LightboxShot & { fullUrl: string | null } = {
  id: SHOT_1, taken_at: null, created_at: '2026-10-12T10:00:00Z', device_type: 'camera', is_shared: false, is_hidden: false,
  ...EXIF_VALUES, fullUrl: 'https://r2.test/full',
}
const bare = { ...shot, aperture: null, shutter: null, iso: null, focal_mm: null, lens: null }
const board: ShotWallRef = { href: `/boards/${BOARD_ID}`, title: BOARD_NAME, selfCheck: null }
const SLOT = '<section aria-label="slot-marker">SLOT</section>'
const render = (s: typeof shot, props: Record<string, unknown> = {}) =>
  renderToStaticMarkup(createElement(Lightbox, { shot: s, model: lightboxModel(s, [board], `board:${BOARD_ID}`, 'other'), wallTitle: BOARD_NAME, ...props }))
const slot = createElement('section', { 'aria-label': 'slot-marker' }, 'SLOT')

describe('Lightbox: the guess slot', () => {
  it('renders the slot after the EXIF list and before the Report control, inside the details column', () => {
    const html = render({ ...shot, is_shared: true }, { guessSlot: slot })
    const at = (s: string) => html.indexOf(s)
    expect(at(SLOT)).toBeGreaterThan(-1)
    expect(at('<dl')).toBeGreaterThan(-1)
    expect(at(SLOT)).toBeGreaterThan(at('</dl>'))
    expect(at(SLOT)).toBeGreaterThan(at('Camera'))
    expect(at(SLOT)).toBeLessThan(at('Report'))
  })
  it('without the slot nothing changes: no marker, the EXIF list still shows (characterisation)', () => {
    const html = render(shot)
    expect(html).not.toContain('slot-marker')
    expect(html).toMatch(/<dt>Aperture<\/dt><dd>f\/2.8<\/dd>/)
  })
})

describe('Lightbox: hideExif', () => {
  it('hides the whole EXIF list: no label and no value, in the markup at all', () => {
    const html = render(shot, { hideExif: true })
    expect(html).not.toContain('<dl')
    for (const v of ['Aperture', 'Shutter', 'Focal length', 'Lens', 'f/2.8', '1/320', 'Zeiss Test Lens 50']) expect(html, v).not.toContain(v)
  })
  it('hides the "No camera settings were saved" line too, for a Shot with no EXIF', () => {
    expect(render(bare)).toContain('No camera settings were saved with this shot.') // positive twin (characterisation)
    expect(render(bare, { hideExif: true })).not.toContain('No camera settings')
  })
  it('keeps the device line and the date: only the EXIF goes', () => {
    const html = render(shot, { hideExif: true, guessSlot: slot })
    expect(html).toContain('Camera')
    expect(html).toContain('12 October 2026')
    expect(html).toContain('slot-marker')
  })
  it('shows the EXIF list when the flag is false, with the slot present (the revealed state)', () => {
    const html = render(shot, { hideExif: false, guessSlot: slot })
    expect(html).toMatch(/<dt>Aperture<\/dt><dd>f\/2.8<\/dd>/)
    expect(html.indexOf('slot-marker')).toBeGreaterThan(html.indexOf('</dl>'))
  })
})
