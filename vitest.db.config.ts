import { fileURLToPath } from 'node:url'
import { loadEnv } from 'vite'
import { defineConfig } from 'vitest/config'

const fromRoot = (p: string) => fileURLToPath(new URL(p, import.meta.url))

// Only the Supabase URL and keys are loaded from .env.local (prefix filter). Access is asserted through anon-key
// clients; the secret key is loaded only for tests/db/helpers.ts admin(), which arranges data (creates users).
const env = loadEnv('', fromRoot('.'), ['SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'SUPABASE_SECRET_KEY'])

export default defineConfig({
  resolve: { alias: { '@': fromRoot('./src'), 'server-only': fromRoot('./tests/stubs/server-only.ts') } },
  test: { include: ['tests/db/**/*.test.ts'], env, fileParallelism: false },
})
