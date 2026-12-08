# 0016 — Shared kernel: infrastructure lives in `src/lib/`

- Status: Accepted · Date: 2026-10-15

## Context
[ADR 0014](0014-ddd-light-bounded-contexts.md) groups code by bounded context, but says nothing about code that
no context owns: Supabase client factories, env validation, generated database types.

## Decision
Infrastructure with no business rules lives in `src/lib/`: Supabase client factories, the Zod env parser
(`src/lib/env.ts`) and the generated database types (`src/lib/database.types.ts`). Business rules, queries and UI
stay in `src/domains/*`. `src/lib` never imports from `src/domains`. Contexts and routes may import from `src/lib`.

## Consequences
- + One home for shared plumbing; the dependency direction (`domains` to `lib`) cannot form a cycle.
- − `src/lib` can become a dumping ground; anything with a business rule belongs in a context instead.
- Extends ADR 0014; it does not supersede it.
