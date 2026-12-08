# 0014 — DDD-light: four bounded contexts, folder-by-context

- Status: Accepted · Date: 2026-10-15

## Decision
Code is grouped by bounded context: `src/domains/{identity,learning,shots,challenges}/`. Each context has:
- `domain/` — pure TypeScript types and rules (no Next.js, no Supabase). Fully unit-tested.
- `server/` — server actions/route helpers and Supabase queries for that context.
- `ui/` — React components for that context.

Next.js routes in `src/app/` stay thin and call into contexts. Cross-context calls go through a context's exported functions, never its internals. Privacy stays in RLS (ADR 0004), not in domain code.

## Consequences
- + Business rules testable without a database; clear ownership per feature PRD.
- − Some indirection for simple CRUD. No repository-per-table layer — Supabase queries live directly in `server/`.
