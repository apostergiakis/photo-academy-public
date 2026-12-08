import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const fromRoot = (p: string) => fileURLToPath(new URL(p, import.meta.url))

export default defineConfig({
  resolve: {
    alias: {
      '@': fromRoot('./src'),
      // server-only throws outside a React Server build; stub it so server modules are unit-testable.
      'server-only': fromRoot('./tests/stubs/server-only.ts'),
    },
  },
  test: { include: ['tests/unit/**/*.test.ts'] },
})
