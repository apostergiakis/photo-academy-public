# 0015 — Docs as code: documentation ships in the same PR as the code

- Status: Accepted · Date: 2026-10-15

## Context
Photo Academy is built mostly by AI agents working from Task Blueprints. Agents and skills read the docs as their source of truth (AGENTS.md "Read first"). Docs that drift from the code send every later agent down the wrong path.

## Decision
1. **Same PR rule.** A change that alters behaviour, structure, data, commands or setup updates the affected docs in the same PR. A PR without the doc update is not done (Definition of Done, practices.md §5).
2. **Docs map.** [`docs/README.md`](../README.md) indexes every doc and states which doc owns which fact. One fact lives in one place; others link to it.
3. **Living engineering docs** (in `docs/engineering/`), each owned by the subtask type that changes it:

   | Doc | Updated when |
   |---|---|
   | `architecture.md` | a component, service, context or data flow changes |
   | `data-model.md` (lands with the first migration) | any migration: tables, columns, RLS policy summary |
   | `local-development.md` (lands with `./run`) | `./run` commands, env vars, Docker/Supabase setup change |
   | `deployment.md` (lands with deploy) | hosting, env vars, cron, external services change |

4. **Per-context README.** Each `src/domains/<context>/README.md` states: purpose, public API (what its `index.ts` exports), tables it owns, key rules, links to ADRs/PRDs. Created with the context's first code.
5. **Root README** stays the front door: what it is, status, how to run, where the docs are. Updated whenever setup or status changes.
6. **Enforcement.**
   - Every Blueprint subtask lists **Docs to update** (or `none — reason`).
   - `code-reviewer` treats a missing doc update for a behaviour/structure change as **MEDIUM** (rework), a doc that now contradicts the code as **HIGH**.
   - CI (Foundation) runs Markdown lint and a relative-link check over `docs/`, `README.md`, `AGENTS.md` and `content/`.
   - At the end of each phase, `technical-writer` runs a docs sweep: README status, docs map, spec/PRD checkboxes.
7. **Code comments** explain *why*, not what. Public functions in `domain/` and `server/` get a one-line TSDoc summary. No generated API reference site (YAGNI).

## Consequences
- + Agents always have current references; onboarding a friend or a new agent is reading `README.md` → `docs/README.md`.
- − Every PR carries doc work; reviews reject behaviour changes without it.
- Accepted ADRs remain immutable (ADR 0001); docs elsewhere are edited in place.
