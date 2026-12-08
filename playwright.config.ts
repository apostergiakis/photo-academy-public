import { defineConfig } from '@playwright/test'

const baseURL = process.env.E2E_BASE_URL ?? 'http://localhost:3000'

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: false,
  use: { baseURL, trace: 'retain-on-failure' },
  // CI has no app container: build and serve the app on the runner. Locally `./run up` already serves it.
  webServer: process.env.CI
    ? { command: 'npm run build && npm run start', url: `${baseURL}/login`, timeout: 300_000 }
    : undefined,
  projects: [
    { name: 'phone', use: { viewport: { width: 390, height: 844 } } },
    { name: 'laptop', use: { viewport: { width: 1440, height: 900 } } },
  ],
})
