import { describe, expect, it } from 'vitest'
import manifest from '@/app/manifest'

// Red-first: src/app/manifest.ts does not exist yet, so the import fails ("manifest route absent").
describe('web app manifest', () => {
  const m = manifest()

  it('names the app Photo Academy with the short home-screen label Academy', () => {
    expect(m.name).toBe('Photo Academy')
    expect(m.short_name).toBe('Academy')
  })

  it('opens full-screen at /learn within the whole origin', () => {
    expect(m.start_url).toBe('/learn')
    expect(m.display).toBe('standalone')
    expect(m.id).toBe('/')
    expect(m.scope).toBe('/')
  })

  it('uses the light Ink background for status bar and splash', () => {
    expect(m.theme_color).toBe('#ffffff')
    expect(m.background_color).toBe('#ffffff')
  })

  it('lists exactly the 192 any, 512 any and 512 maskable PNG icons', () => {
    expect(m.icons).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' }),
        expect.objectContaining({ src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' }),
        expect.objectContaining({ src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' }),
      ]),
    )
    expect(m.icons).toHaveLength(3)
  })

  it('does not list the apple-touch-icon (it is not a manifest icon)', () => {
    expect(JSON.stringify(m.icons)).not.toContain('apple-touch-icon')
  })
})
