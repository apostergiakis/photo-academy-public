import type { NextConfig } from 'next'

const nextConfig: NextConfig = {
  // The dev-only indicator sits bottom-left and covers the first tab on phones, intercepting clicks in E2E.
  devIndicators: false,
  // loadGearProfiles() and loadCatalog() read content/ at runtime; tracing cannot see it. /me serves
  // updateGearProfile (gear only). '/learn/**' is a deliberately broad key: Learn pages and their server actions
  // all load the catalog, and a new route under it needs no config edit (an exact list would silently miss one).
  outputFileTracingIncludes: {
    '/me': ['./content/gear/**/*'],
    '/learn/**': ['./content/**/*'],
    // The lightbox maps a shot's links to walls through the catalog.
    '/shots/**': ['./content/**/*'],
    // Spin routes load the built-in decks and the catalog (the lessons deck is generated from it).
    '/spin/**': ['./content/**/*'],
    // POST /api/spins checks built-in refs against the decks and the catalog, so it reads content/ too.
    '/api/spins': ['./content/**/*'],
  },
}

export default nextConfig
