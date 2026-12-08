# 0012 — Testing strategy: RLS tests first

- Status: Accepted · Date: 2026-10-15

## Decision
- **RLS tests** (Vitest against the local Supabase stack): for every table, user A cannot read/modify user B's private rows; non-members cannot read board data. Highest priority — a failure here leaks photos.
- **Unit tests** (Vitest): pure logic — EXIF parsing, resizing, offline queue, timer window, input parsers.
- **Content schema check** at build.
- **One E2E flow per phase** (Playwright against the Compose stack, magic link read from Mailpit).
- **Manual field test** per phase: real phone, real Z30 photos via SnapBridge, weak signal.
- CI runs typecheck, lint, content check, unit and RLS tests.

## Consequences
- + The riskiest behaviour (privacy) has the most coverage.
- − CI needs Docker to run the Supabase stack (available on GitHub-hosted Ubuntu runners).
