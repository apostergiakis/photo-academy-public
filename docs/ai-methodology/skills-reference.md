# Skills Reference

Tool-agnostic map of the capabilities a Photo Academy subtask can require. Each entry says **what** it covers,
**when** to activate it, and **where** the knowledge lives — in `docs/` and in the skill that carries the
instructions.

This file does not dispatch: a subtask's `Required skills` resolve to agents in
[autonomous-execution.md Stage 0](autonomous-execution.md#stage-0--load-and-resolve), and the pipeline order and
roster live in [specialist-team.md](specialist-team.md). What lives here is what each capability has to *know*.

## Cross-tool discovery paths

**`.agents/skills/` is the single canonical copy** (the cross-tool convention, like `AGENTS.md` for rules).
Everything else points at it, so a skill is written once:

- `.claude/skills/<name>` — one symlink per skill → `../../.agents/skills/<name>`. Claude Code only discovers
  skills under `.claude/skills/` and documents per-skill symlinks as supported; a whole-directory symlink is not
  documented, so each new skill needs its own link (`ln -s ../../.agents/skills/<name> .claude/skills/<name>`).
- Codex, Cursor and Copilot read `.agents/skills/` directly, so they need no extra folder.
- `.claude/agents/` stays a real directory: subagents are Claude-specific and only discovered there.
- `.claude/CLAUDE.md` contains only `@../AGENTS.md`. Claude Code reads `AGENTS.md` natively only when no
  `CLAUDE.md` exists, and documents the import as the fallback; the import is a pointer, not a copy.

| Tool | Path(s) it scans | Shape |
|---|---|---|
| Claude Code | `.claude/skills/<name>/SKILL.md` | folder + `SKILL.md`, `name:`/`description:` frontmatter |
| Codex CLI | `.codex/skills/`, `.agents/skills/` | same folder shape |
| GitHub Copilot | `.claude/skills/`, `.github/skills/`, `.agents/skills/` | same folder shape |
| Cursor (Agent Skills) | `.agents/skills/`, `.cursor/skills/`; also reads `.claude/skills/` | same folder shape |

`AGENTS.md` is the authority when a skill and the repo rules differ.

### What does not travel between tools

**The verification grant is a permission setting, not just a document.** Each tool enforces permissions its own
way, so outside Claude Code an agent told to verify its own work may still be blocked from running `./run`.

**Only Claude Code binds a Blueprint's `Agent:` field.** Specialist agents and their `model:` tier live in
`.claude/agents/*.md`. Other tools still get `AGENTS.md` and every skill, but lose each agent's constraints,
verify step and stop rules, and run at whatever model the session uses. Keep dispatch and final review in
Claude Code.

## How skills connect to the methodology

| Phase | Capabilities | Why |
|---|---|---|
| Thinking — Dissect | Architecture, Security Review | Context ownership, constraints, prior art, privacy traps |
| Thinking — Brainstorm | Architecture, Implementation | Approaches grounded in the codebase; reversibility |
| Thinking — Analyse | Architecture, Security Review, Code Review | Tradeoffs, privacy risk, rollback cost |
| Thinking — Decide | Architecture, Documentation | ADR or decision-log entry |
| Thinking — Decompose | Implementation, Database & RLS, Test Generation | Subtasks that are each one PR |
| Execution — Design | Design | Screen spec with every state before any test or code |
| Execution — Tests red | Test Generation | Failing tests that prove the behaviour is missing |
| Execution — Build | Implementation, Database & RLS, Refactoring | The smallest change that turns them green |
| Execution — Review | Code Review, Security Review | Complete-diff review in parallel, test-first and spec conformance |
| Execution — Test | Verification | Evidence per acceptance criterion, red-proof, widths, keyboard, axe |
| Execution — Document | Documentation | ADR 0015 doc list, then a docs-only review |
| Content — Research, Write, Validate | Content | Sourced brief per lesson, content from it, independent review ([content pipeline](specialist-team.md#content-pipeline)) |

## Capability → agent

The mapping lives in [autonomous-execution.md Stage 0](autonomous-execution.md#stage-0--load-and-resolve), one
table in the file that dispatches from it. Model tier lives on each `.claude/agents/<name>.md`, so naming the
agent picks the model.

| Agent | Model | Tools | Role |
|---|---|---|---|
| `architect` | opus | read-only | Compares approaches, places code in a context, judges reversibility |
| `ui-designer` | opus | read + write one spec file | Per-subtask screen spec: layouts, states, copy, accessibility, tokens |
| `test-writer` | sonnet | read, edit, Bash | Red-first Vitest unit, Vitest RLS, Playwright E2E |
| `implementer` | sonnet | read, edit, Bash | Turns the red tests green for one subtask, from a named precedent |
| `supabase-migration-engineer` | opus | read, edit, Bash | Migrations, RLS policies, functions, grants, seeds |
| `code-reviewer` | sonnet | read-only + Bash for gates | Standards, contexts, tests, gates |
| `security-auditor` | opus | read-only + Bash for inspection | RLS, auth, storage, secrets, XSS, SSRF |
| `technical-writer` | sonnet | read, edit, Bash for lint | ADR 0015 doc list, ADRs, decision-log entries, phase-end sweep |
| `refactoring-specialist` | opus | read, edit, Bash | Behaviour-preserving restructuring |
| `content-researcher` | sonnet | read, web search and fetch, write one brief in `docs/research/lessons/` | Sourced research brief per lesson |
| `content-author` | sonnet | read, edit, Bash for the content check | Lessons, assignments, gear tips, decks in `content/`, from the brief |
| `content-reviewer` | opus | read-only + Bash for the content check | Traces every claim to the brief; device, originality, drill, self-checks |
| `verifier` | sonnet | read-only + Bash for gates and red-proof | Acceptance evidence, red-proof, widths, keyboard, axe; never fixes |

## Skills in this repo

| Skill | Use |
|---|---|
| `thinking-phase` | Entry point for Layer 2 — loads [thinking-phase.md](thinking-phase.md) |
| `autonomous-execution` | Entry point for Layer 3 — loads [autonomous-execution.md](autonomous-execution.md) |
| `slicing-pull-requests` | Cutting work into increments that each merge on their own |
| `retro-root-cause` | Investigating why a real defect got past review |
| `react-best-practices` | React / Next.js 16 performance rules for UI and data-fetching work |
| `secure-coding` | Supabase RLS, auth, storage, server actions, XSS, SSRF, secrets |
| `code-reviewer` | Review checklist and TypeScript gates, with `references/review-lenses.md` |
| `writing-lint-clean-markdown` | Markdown rules for every `.md` change |
| `nextjs-supabase-patterns` | `proxy.ts`, async request APIs, `getUser()`, Zod in every action, `server-only`, context `index.ts` |
| `supabase-migrations` | Migration shape, policies per operation, column grants, definer helpers, expand-contract |
| `rls-testing` | The RLS test matrix, real users with the anon key, how denials show up |
| `ui-implementation` | Tokens and themes, type, icons, nav A, frame slots, breakpoints, states, bans |
| `lesson-research` | Source ranking, confidence per fact, Z30 / phone split, the research brief |
| `content-authoring` | Content paths and frontmatter, drills, self-checks, device tags, gear tips, decks |
| `content-review` | Content checklist: facts traced to the brief, device, phrasing, clarity, drill, self-checks, schema |
| `e2e-verification` | Playwright with sign-up test users, axe, widths, keyboard path, safe red-proof, evidence format |

## Capabilities

### Architecture

**Purpose:** evaluate approaches and make structural decisions that fit ADR 0014 and the privacy model.

**When to activate:** any non-trivial change during the thinking phase; a feature spanning contexts; deciding
where code lives; changing the data model; drafting an ADR.

**Mandatory outputs:**

- 2–4 viable approaches for non-trivial work, with tradeoffs
- Reversibility per approach (`easy` / `moderate` / `hard`) and an explicit owner-sign-off callout when hard
- Owning bounded context and layer (`domain/`, `server/`, `ui/`, route) for each change
- The ADRs that govern it; a new ADR when the choice is system-wide

**Key knowledge:**

- Four contexts: `identity` (accounts, profiles, themes) · `learning` (curriculum, progress) · `shots` (upload,
  storage, walls) · `challenges` (decks, spins, boards)
- `domain/` is pure TypeScript; `server/` holds actions and Supabase queries; `ui/` holds components; routes in
  `src/app/` stay thin; no repository-per-table layer
- Privacy only in RLS; one `Shot` entity, walls are filtered views (ADR 0008)
- Lessons and assignments are Markdown in `content/`, referenced from the DB by slug (ADR 0007)
- Images are processed in the browser; the server never handles image bytes (ADR 0006)
- Free tiers bound every choice (spec §3)

**Required reading:** spec, `docs/adr/` (all), `docs/engineering/practices.md`, the relevant PRD.

**Skill:** none — the `architect` agent carries the contract.

---

### Implementation

**Purpose:** build features in Next.js 16 + Supabase following the contexts and existing patterns.

**When to activate:** any hands-on coding task.

**Mandatory outputs:**

- `./run checks` green (typecheck, lint, content check, unit tests)
- Code in the right context and layer; route files thin
- Zod at every boundary; user-scoped Supabase client for user data
- UI matches the visual direction and works at phone and laptop widths with keyboard

**Key knowledge:**

- Next.js 16: `src/proxy.ts` exporting `proxy`; async `cookies()`, `headers()`, `params`, `searchParams`;
  server actions are public POST endpoints
- `@supabase/ssr` server and browser clients; `getUser()` (or verified claims) for identity on the server
- Generated types from `./run db:types`; never hand-edit them
- Themes via `data-accent` / `data-scheme` on `<html>`; Instrument Serif + Inter; Lucide line icons; frame slots
  as the signature pattern

**Required reading:** `AGENTS.md`, `docs/engineering/practices.md`, `docs/engineering/glossary.md`,
`docs/design/visual-direction.md` and the relevant mockup for UI work.

**Skills:** `.agents/skills/nextjs-supabase-patterns/SKILL.md` for server code;
`.agents/skills/ui-implementation/SKILL.md` for UI; `.agents/skills/react-best-practices/SKILL.md` for UI and data
fetching; `.agents/skills/secure-coding/SKILL.md` when the change crosses a trust boundary.

---

### Database & RLS

**Purpose:** schema changes, RLS policies, functions, grants and seed data via Supabase CLI migrations.

**When to activate:** adding or changing a table, column, index, policy, function, trigger or grant.

**Mandatory outputs:**

- A new migration from `./run db:migration <name>`; applied migrations untouched
- RLS enabled on every new `public` table, with a policy per allowed operation (`using` and `with check`)
- An RLS test per table: owner can, other user cannot, non-member cannot
- Regenerated types (`./run db:types`)
- Rollback path stated (forward-fix migration) and data impact assessed

**Key knowledge:**

- Read rule for shots (ADR 0009): `owner = me OR (is_shared AND NOT is_hidden) OR linked to a board I'm a member of`
- RLS is row-level: protecting a column (`is_admin`) needs column privileges or a trigger, not just a policy
- Policies referencing their own table recurse; use a `security definer` helper with `set search_path = ''`
- Views bypass RLS unless created with `security_invoker = true`
- CI fails if any `public` table has RLS disabled (practices.md §6)

**Required reading:** ADR 0004, 0009, 0022; spec §4 (data model).

**Skills:** `.agents/skills/supabase-migrations/SKILL.md`, `.agents/skills/rls-testing/SKILL.md`,
`.agents/skills/secure-coding/SKILL.md` (section R).

---

### Test Generation

**Purpose:** tests that prove observable behaviour, privacy first.

**When to activate:** any subtask that adds behaviour; regression coverage for a bug; characterisation before a
refactor.

**Mandatory outputs:**

- Positive and negative cases for every behaviour
- RLS tests sign in as real test users with the anon key — never through the service-role client
- Domain logic unit-tested with no database
- E2E only when the subtask changes a covered flow (one flow per phase)

**Key knowledge:** Vitest unit tests (`./run test <path>`), Vitest RLS tests against the local stack
(`./run test:db`), Playwright with test users created via sign-up (`./run test:e2e`), axe in E2E.

**Red-first:** at Stage 3 the tests are written before the build and must fail because the behaviour is missing;
the red evidence is handed to the build agent.

**Required reading:** ADR 0022, `docs/engineering/practices.md` §3 and §5.

**Skills:** `.agents/skills/rls-testing/SKILL.md` for RLS tests; `.agents/skills/e2e-verification/SKILL.md` for
Playwright.

---

### Security Review

**Purpose:** find vulnerabilities in a change, or audit an existing area.

**When to activate:** migrations and policies; server actions and route handlers; auth, session and
`src/proxy.ts`; env vars and secrets; signed URLs, uploads, EXIF; rendering user-supplied text; outbound requests.

**Mandatory outputs:**

- Each finding anchored to `file:line`, graded HIGH / MEDIUM / LOW, with a concrete remediation
- RLS checked for every touched table, including the negative-case test
- Confirmation the service-role key cannot reach the client

**Required reading:** ADR 0004, 0005, 0006, 0009, 0010; spec §6.

**Skill:** `.agents/skills/secure-coding/SKILL.md`.

---

### Code Review

**Purpose:** review a diff against standards, contexts, tests and the Blueprint.

**When to activate:** Stage 5 of every run and the docs-only pass at Stage 7; self-review before a PR; reviewing
someone else's PR.

**Mandatory outputs:**

- Blueprint acceptance criteria checked item by item
- Gates run, not assumed
- Every changed source line mapped to a test that fails if it is reverted, or a coverage finding
- Test-first evidence and design-spec conformance checked

**Skill:** `.agents/skills/code-reviewer/SKILL.md` and its `references/review-lenses.md`.

---

### Documentation

**Purpose:** keep `docs/` true: spec and PRD updates, ADRs, decision-log entries, Blueprints, diagrams.

**When to activate:** Stage 7 of every run whose **Docs to update** is not `none`; the phase-end docs sweep.

**Mandatory outputs:**

- Every row of the ADR 0015 doc list updated or marked not affected

- Every referenced path resolves; related docs cross-link
- Mermaid blocks parse
- Accepted ADRs are never edited — supersede them; the decision log is append-only
- Markdown is lint-clean

**Skill:** `.agents/skills/writing-lint-clean-markdown/SKILL.md`.

---

### Design

**Purpose:** decide what a screen looks like and does in every state before tests or code exist.

**When to activate:** Stage 2 of any subtask that changes something a user sees.

**Mandatory outputs:**

- `docs/design/specs/<subtask-id>-<slug>.md`: layout per breakpoint (390 / 768 / 1440 px), states (default,
  loading, empty, error, offline, private vs shared), interactions, copy, accessibility, tokens, bans, test hooks
- Or `Skipped: <reason>` for a subtask with no user-visible change

**Required reading:** `docs/design/visual-direction.md`, the mockups, `PRODUCT.md`, spec §7, the PRD.

**Skills:** `.agents/skills/ui-implementation/SKILL.md`; the global `impeccable` skill's craft floor when
installed (referenced, not copied).

---

### Content

**Purpose:** write lessons, assignments, gear tips and decks that send a beginner outside with one clear task.

**When to activate:** any subtask under `content/`. It runs the
[content pipeline](specialist-team.md#content-pipeline): research → write → validate → owner field test.

**Mandatory outputs:**

- A research brief per lesson in `docs/research/lessons/`: every fact with a source URL and a confidence
- Schema-valid frontmatter; `./run checks` green
- Every lesson has a drill; titles and device tags match `docs/curriculum.md`
- Original text; every factual claim traced to a `verified` or `single-source` brief row, the rest withheld and
  listed
- `content-reviewer` findings table with no HIGH or MEDIUM open

**Required reading:** spec §5, `docs/curriculum.md`, `docs/prd/03-content.md`, `docs/research/`, ADR 0007.

**Skills:** `.agents/skills/lesson-research/SKILL.md` (research),
`.agents/skills/content-authoring/SKILL.md` (write), `.agents/skills/content-review/SKILL.md` (validate).

---

### Verification

**Purpose:** turn "done" into evidence someone else can check.

**When to activate:** Stage 6 of every run, after review is clean.

**Mandatory outputs:**

- Gate table: passed / failed / not run with reason
- One evidence row per acceptance criterion: met / not met / not evidenced
- Red-proof for new unit tests; red evidence cited for RLS and E2E
- For UI: 390 px and 1440 px, keyboard path, axe, design-spec conformance

**Skill:** `.agents/skills/e2e-verification/SKILL.md`.

---

### Refactoring

**Purpose:** improve structure while preserving behaviour.

**Mandatory outputs:**

- Characterisation tests exist before the change
- Behaviour, RLS and public contracts unchanged
- `./run checks` and `./run test:db` green after each step

**Skill:** `.agents/skills/nextjs-supabase-patterns/SKILL.md` for the layering it moves toward; the
`refactoring-specialist` agent carries the constraints.

## Quick reference

| Task | Primary | Supporting |
|---|---|---|
| New table or column | Database & RLS | Test Generation, Security Review |
| New screen or component | Design, Implementation | Test Generation, Code Review, Verification |
| New server action / route handler | Implementation | Security Review, Test Generation |
| Upload or signed URL change | Implementation | Security Review, Database & RLS |
| Auth / session change | Security Review | Implementation, Test Generation |
| Bug fix | Implementation | Test Generation, Code Review |
| Refactor | Refactoring | Architecture, Test Generation |
| New cross-context feature | Architecture | Implementation, Database & RLS, Test Generation, Security Review |
| Lesson, assignment, gear tip or deck | Content (research → write → validate) | Owner field test |
| Docs / ADR | Documentation | Architecture |

## Adding a skill

1. **Identify the gap** — a recurring task that keeps needing the same context.
2. **Add an entry** to this file: purpose, when to activate, key knowledge, required reading, skill path (or
   "none").
3. **Write it once** at `.agents/skills/<name>/SKILL.md` with `name:` and `description:` frontmatter and the
   sections When to Use · Read First · Local Patterns · Mandatory Outputs · Stop Conditions · Verification.
   Add its link: `ln -s ../../.agents/skills/<name> .claude/skills/<name>`. Never create per-tool copies.
4. **Update the quick reference** and, if it maps to a phase, the phase table above.

Directory names are lowercase kebab-case and describe the capability, not the persona.
