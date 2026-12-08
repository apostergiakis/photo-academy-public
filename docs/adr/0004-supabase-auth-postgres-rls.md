# 0004 — Supabase for auth and Postgres; RLS enforces privacy

- Status: Accepted · Date: 2026-10-15

## Context
Shared walls mean one user's private photos sit in the same tables as others' shared ones. A missed check in app code would leak photos.

## Options
1. **Supabase Free** — Postgres + Auth; Row Level Security in the database.
2. Cloudflare D1 + an auth library — no RLS; privacy checks hand-written in app code.
3. Firebase — Cloud Storage now requires the paid Blaze plan.

## Decision
Option 1. All privacy rules live in Postgres RLS policies; app code never relies on its own filtering for access control.

## Consequences
- + One place to audit privacy; testable with SQL-level tests (ADR 0012).
- − Free projects pause after 7 days without activity → daily keep-alive cron.
- − Free tier: 500 MB DB, 1 GB file storage (we don't store files here — ADR 0005), image transforms are paid-only (ADR 0006).
- Upgrade path: Supabase Pro ($25/mo) only if pausing becomes a problem.
