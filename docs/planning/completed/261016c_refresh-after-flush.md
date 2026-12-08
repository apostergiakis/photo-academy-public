# Refresh server components after a flush posts — Micro-blueprint

> **Type:** Micro-blueprint · **Created:** 2026-10-16 · **Status:** Completed — merged in #64

- **Goal:** after the upload queue posts a Shot, the sidebar Up next card, the Learn home Continue card and the
  assignment walls show it without a reload. Today a Next layout does not re-render after the client-side flush,
  so they stay stale until the learner navigates (flagged by both L7 reviews, PR #58).
- **Mirror:** `src/domains/shots/domain/upload-sheet-model.ts` `postedIds` — the sheet's pure decisions live
  there; `UploadSheet.tsx` `refresh()` already uses `postedIds` to detect posted rows.
- **What:** `refreshServerAfter(postedCount)` in `upload-sheet-model.ts`; `UploadSheet.tsx` `refresh()` calls
  `router.refresh()` when it returns true.
- **Verify:** `./run checks`
- **Required skills:** `react-best-practices`, `nextjs-supabase-patterns`
- **Agent:** implementer
- **Branch / Base:** `fix/refresh-after-flush` / `main`
- **Design spec:** none — no visible change to the sheet; server components re-render with data they already show
- **Docs to update (ADR 0015):** `src/domains/shots/README.md` if it lists the model's exports — else none
- **Rules to honour:** AGENTS.md "domain/ — pure TypeScript", Vitest has no DOM (decision in `domain/`)
- **Security / boundary check:** none, because `router.refresh()` re-runs server components under the same
  session and RLS; no new data path
- **Tests (red first):** `refreshServerAfter(1)` and `(3)` are true; `(0)` is false (nothing posted, e.g. a
  Discard or a new enqueue). Red because the function does not exist.
- **Acceptance criteria:**
  - [x] Unit test red, then green
  - [x] `./run checks` green
  - [ ] After posting a Shot in the app, Up next updates without a reload
- **Escalate if:** refreshing per posted row causes visible churn or refetch storms on a large queue

## Execution Record

- **Tests red:** `refreshServerAfter` tests failed with `TypeError: refreshServerAfter is not a function`
  (2 failed, 99 passed); verifier re-proved red by reverting `upload-sheet-model.ts` and restoring it.
- **Build:** green — `./run checks` exit 0, 2027 unit tests.
- **Review:** `code-reviewer` round 1, no HIGH or MEDIUM. LOW: the `router.refresh()` line itself has no test
  (Vitest has no DOM); cover it in the PRD's final E2E subtask.
- **Verify:** criteria 1–2 evidenced. Criterion 3 (Up next updates in the app) not run: posting a Shot writes to
  the R2 dev bucket, which needs owner permission, and the `:3000` container serves the main checkout, not this
  branch.
