import { describe, expect, it } from 'vitest'
import nextConfig from '../../next.config'

// Tracing cannot see content/ reads at runtime; a route that loads the catalog needs its key here.
describe('next.config outputFileTracingIncludes', () => {
  const inc = nextConfig.outputFileTracingIncludes ?? {}
  it('bundles content/ for the lightbox, which reads the catalog at runtime (L6)', () => {
    expect(inc['/shots/**']).toEqual(['./content/**/*'])
  })
  it('bundles content/ for the Spin routes, which load decks and the catalog at runtime (S1)', () => {
    expect(inc['/spin/**']).toEqual(['./content/**/*'])
  })
  it('bundles content/ for POST /api/spins, which loads the catalog and decks to check built-in refs (S4)', () => {
    // '/spin/**' does not match '/api/spins': the route is traced on its own.
    expect(inc['/api/spins']).toEqual(['./content/**/*'])
  })
  it('keeps the existing Learn and gear keys', () => {
    expect(inc['/learn/**']).toEqual(['./content/**/*'])
    expect(inc['/me']).toEqual(['./content/gear/**/*'])
  })
})
