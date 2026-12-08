# 0022 — Testing strategy: RLS and unit tests per change, E2E when a PRD completes

- Status: Accepted · Date: 2026-10-15 · Supersedes ADR 0012

## Context

ADR 0012 asked for one E2E flow per phase, but Foundation (PRD 01) wrote and ran Playwright specs in nearly every
subtask. Each subtask's Verify ran `./run test:e2e`, and after 4.8 CI ran E2E on every push. The full suite took
about 3 minutes in CI and longer locally, so most of each subtask's feedback time went to E2E. The owner wants
fast development loops: unit tests while building, E2E only when a feature is complete.

## Options

1. Keep E2E per subtask and per push (ADR 0012 as practised).
2. E2E on every push to `main` only.
3. **E2E only on the final PR of a PRD, triggered by an `e2e` label; unit and RLS tests on every change.**

## Decision

Option 3 (owner, 2026-10-15). The rest of ADR 0012 still holds and is restated here, so this ADR stands alone.

- **RLS tests** (Vitest against the local Supabase stack) for every new or changed table, in the same subtask.
  Highest priority: a failure here leaks photos. CI runs `./run db:rls-check` and `./run test:db` on every PR.
- **Unit tests** (Vitest) are the per-subtask development gate, written red-first: domain rules, parsers, server
  actions with their data access stubbed, components' logic. `./run checks` in CI on every PR.
- **Content schema check** at build and in `./run checks`.
- **E2E** (Playwright with axe) runs only when a PRD completes. Each PRD's Task Blueprint ends with one **E2E
  subtask**. That subtask writes or updates the specs for the PRD's user flows, runs the full `./run test:e2e`
  locally at phone and laptop widths, and opens its PR with the `e2e` label. With the label, CI runs the full
  suite. Without it, CI runs no E2E.
- Other subtasks neither write nor run E2E. Their acceptance criteria name unit and RLS tests. The verifier checks
  UI subtasks at 390 px and 1440 px and on the keyboard path by hand.
- **Manual field test** per PRD: real phone, real Z30 photos, weak signal.

## Consequences

- \+ Subtask feedback stays at unit-test speed, and CI stays at about 1–2 minutes per push.
- \+ Each feature's E2E is written once, against the finished flow, instead of being reworked subtask by subtask.
- − A regression in a flow that unit tests cannot see (routing, proxy redirects, cookies, the service worker)
  surfaces only at the PRD's E2E subtask. Unit tests must cover server actions and domain rules well enough to
  compensate.
- − axe runs only at PRD completion; an accessibility regression can live for a few subtasks. The verifier's
  manual checks cover the keyboard path and widths in between.
- − The `e2e` label is a human step: a PRD's final PR without it merges without E2E. The E2E subtask's acceptance
  criteria name the label so the verifier checks it.
