# Agent Rules

Rules for every AI agent (and human) working in this repository. Skills and agent definitions refine these
rules; when they conflict, this file wins.

## Read first

| What | Where |
|---|---|
| Docs map (start here) | [docs/README.md](docs/README.md) |
| Product, users, principles | [PRODUCT.md](PRODUCT.md) |
| Architecture | [docs/engineering/architecture.md](docs/engineering/architecture.md) |
| Design spec (data model, upload flow, screens) | [docs/superpowers/specs/2026-10-15-photo-academy-design.md](docs/superpowers/specs/2026-10-15-photo-academy-design.md) |
| Feature PRDs, one per build phase | [docs/prd/](docs/prd/) |
| Architecture decisions | [docs/adr/README.md](docs/adr/README.md) |
| Engineering practices and Definition of Done | [docs/engineering/practices.md](docs/engineering/practices.md) |
| Ubiquitous language | [docs/engineering/glossary.md](docs/engineering/glossary.md) |
| Visual direction and approved mockups | [docs/design/visual-direction.md](docs/design/visual-direction.md), [docs/design/mockups/](docs/design/mockups/) |
| AI workflow (thinking-phase, Blueprints, autonomous-execution) | [docs/ai-methodology/README.md](docs/ai-methodology/README.md) |

## Permission required

Never do any of the following without explicit user permission:

- Run terminal commands other than read-only inspection (`git status`, `git diff`, `git log`, `ls`, file search).
- Run tests. Ask the user, or ask permission to run them yourself.
- Install, remove or upgrade dependencies (`npm install`, `npm update`, editing `package.json` dependencies).
- Reset or change database state: `./run db:reset`, anything run against a linked or remote Supabase project
  (`supabase db push`, `supabase link`), seeding production.
- Touch any hosted service: Vercel, the Supabase dashboard or production project, Cloudflare R2, DNS, SMTP.
- Run `git add`, `git commit` or `git push`.

The one scoped exception is the verification and publication grant in
[docs/ai-methodology/autonomous-execution.md](docs/ai-methodology/autonomous-execution.md), which applies only
while building an approved Task Blueprint subtask.

## Project basics

- **Node 22** (container image, `engines`, CI and Vercel). The host needs Node only to run the Supabase CLI via `npx`. Next.js 16 (App Router), React, TypeScript `strict`.
- Next.js 16 conventions: request interception lives in `src/proxy.ts` exporting `proxy` (not `middleware.ts`);
  `cookies()`, `headers()`, `params` and `searchParams` are async. When unsure about a Next.js API, check the
  installed version's docs (context7) instead of relying on memory — model training data skews older.
- Supabase: Postgres + Row Level Security + Auth (username + password, invite-code sign-up, no email — ADR 0018). Use `@supabase/ssr`.
- Cloudflare R2 for photos: private bucket, short-lived signed URLs (ADR 0005).
- Zod validates every boundary: forms, server action and route input, env vars, content frontmatter.
- Vitest for unit and RLS tests, Playwright for E2E.
- Content (courses, lessons, assignments, gear tips, decks) is Markdown/YAML in `content/` (ADR 0007).
- Use context7 when fetching dependency documentation.

### Commands

Every dev task goes through the `./run` script (ADR 0011). Do not call `npm`, `npx supabase` or `docker compose`
directly when a `./run` command exists.

| Command | Does |
|---|---|
| `./run checks` | typecheck + lint + content check + unit tests |
| `./run test <path>` | unit tests scoped to a path |
| `./run test:db` | RLS tests against the local Supabase stack |
| `./run test:e2e` | Playwright against the local stack |
| `./run db:migration <name>` | create a new migration in `supabase/migrations/` |
| `./run db:reset` | reset the local DB and re-apply migrations + seed (destroys local data — ask first) |
| `./run db:types` | regenerate the TypeScript types from the local schema |

## Safety rules

These protect user photos and accounts. They are not style preferences.

- **Privacy lives in RLS** (ADR 0004, 0009). Every table in `public` has RLS enabled and a policy for each
  operation it allows. Never disable or weaken RLS, and never rely on app-side filtering for access control.
- **Every new or changed table ships with an RLS test** (ADR 0022): owner can, other user cannot, non-member
  cannot.
- **Service-role key is server-only.** Never in a `NEXT_PUBLIC_*` variable, never imported into a client
  component, never used to answer a user's read request. Server modules that hold it import `server-only`.
  The only permitted uses are sign-up ([ADR 0019](docs/adr/0019-server-only-sign-up.md)), admin account writes
  ([ADR 0040](docs/adr/0040-admin-account-management.md), call sites amended by
  [ADR 0042](docs/adr/0042-account-delete-call-site.md)) and push dispatch
  ([ADR 0041](docs/adr/0041-web-push-notifications.md)).
- **Never edit an applied migration.** Fix forward with a new migration created by `./run db:migration <name>`.
- **R2 bucket stays private.** No public bucket access, no public URLs; reads go through signed GET URLs issued
  only for shots the user can read under RLS.
- **Never store GPS.** Only the EXIF whitelist from ADR 0006 reaches the database.
- **Secrets:** `.env.local` and `.env.test.local` are git-ignored; only `.env.example` (names, no values) is
  committed. Never print, log, paste or commit a secret value.
- **Server actions and route handlers are public endpoints.** Authenticate and Zod-validate inside each one;
  `src/proxy.ts` refreshes the session and redirects, it is not the authorisation check.
- Follow `.agents/skills/secure-coding/SKILL.md` for anything that handles untrusted input.

## Workflow

Every code change goes through one pipeline, one subtask per pull request
([specialist-team.md](docs/ai-methodology/specialist-team.md)):

1. **Think** — `thinking-phase` produces at least a micro-blueprint; there is no size exemption. Ask before
   proceeding if scope, intended behaviour or the owning bounded context is unclear.
2. **Design** — `ui-designer` writes `docs/design/specs/<subtask>.md` for any user-visible change.
3. **Tests red** — `test-writer` writes tests that fail because the behaviour is missing.
4. **Build** — `implementer` (or `supabase-migration-engineer`) turns them green with the minimum focused
   change. Content subtasks follow the content pipeline instead: `content-researcher` → `content-author` →
   `content-reviewer` → owner field test ([specialist-team.md](docs/ai-methodology/specialist-team.md)).
5. **Review** — `code-reviewer`, plus `security-auditor` when the diff crosses a trust boundary. HIGH or MEDIUM
   findings go back to step 4; at most 3 rounds, and both reviews repeat. New code written during rework
   ships with its own red-first test.
6. **Test** — `verifier` runs the gates and evidences every acceptance criterion. It never fixes code.
7. **Document** — `technical-writer` updates the docs ADR 0015 lists.

Read the docs in [Read first](#read-first) that the change touches before step 1. If a change breaks tests,
typecheck, lint or existing behaviour, stop and report it. Documentation-only changes skip the pipeline.

## Change discipline

- Preserve existing content. Do not rewrite files or sections unless explicitly instructed.
- If you catch yourself making unrelated changes, stop, flag the error, and unwind them.
- Report tangential issues separately. Do not fix them unless asked.
- Never hand-edit generated files: the Supabase types written by `./run db:types`, lockfiles, applied migrations.
  If a file looks generated, check its header before editing.
- ADRs are never edited after acceptance; supersede with a new ADR (docs/adr/README.md).

## Code rules

- TypeScript `strict`. No `any`; use `unknown` and narrow with Zod at the boundary. No `@ts-ignore`; a
  `@ts-expect-error` needs a reason on the same line. No non-null `!` on data that came from outside the process.
- Code is grouped by bounded context (ADR 0014): `src/domains/{identity,learning,shots,challenges}/`.
  - `domain/` — pure TypeScript types and rules. No `next/*`, no Supabase, no React imports. Fully unit-tested.
  - `server/` — server actions, route helpers and Supabase queries for that context.
  - `ui/` — React components for that context.
- Routes in `src/app/` stay thin and call into contexts.
- Each context exposes `src/domains/<context>/index.ts` as its public API, plus an optional client-safe `client.ts`
  that re-exports only pure `domain/` items and browser-only `client/` modules, never `server/`, `ui/`, `next/*` or
  Supabase (DL-0034, DL-0051). Other contexts and routes import only from those two files,
  never from another context's `domain/`, `server/` or `ui/` files.
- No repository class per table (ADR 0014, practices.md "Deliberately not now"); queries live in `server/`.
- Names in code, database, UI and docs match [glossary.md](docs/engineering/glossary.md) exactly: `Shot`, not
  `photo`; `Board`, not `group`.
- `'use client'` only where interactivity needs it. Client components never import `server/` modules or read
  non-public env vars.
- Accessibility and layout are part of done: keyboard, labels, contrast (WCAG 2.2 AA), phone and laptop widths.
- UI follows [visual-direction.md](docs/design/visual-direction.md): Ink default, accent and scheme themes via
  `data-accent` / `data-scheme` on `<html>`, Instrument Serif + Inter, Lucide line icons. Banned: emoji icons,
  kicker labels, decorative monospace, glass, gradient text.

## Tests

- Strategy: [ADR 0022](docs/adr/0022-e2e-at-prd-completion.md). RLS tests are the highest priority.
- RLS tests sign in as real test users with the anon key. A test that queries through the service-role client
  bypasses RLS and proves nothing.
- Every positive case has a matching negative case.
- Domain logic gets unit tests with no database.
- Unit and RLS tests are the per-subtask gate. E2E (Playwright with axe) is written and run only in a PRD's final
  E2E subtask, whose PR carries the `e2e` label so CI runs the suite (ADR 0022).
- Do not run tests unless the user permitted it or the autonomous-execution grant applies.

## Git

- Base branch: `main`. Short-lived branches named `<type>/<short-slug>`, where `<type>` is a Conventional Commit
  type (`feat/board-invites`, `fix/magic-link-expired`, `docs/adr-0015`). One branch per Blueprint subtask.
- Commits follow [Conventional Commits](https://www.conventionalcommits.org/): `type(scope): subject`. Subject
  50 characters or fewer, body wrapped at 72.
- One logical change per commit. The codebase passes `./run checks` after each commit.
- PRs are squash-merged once CI is green. The owner allows agents to commit and push their own branch and to
  squash-merge PRs into `main` with `gh pr merge --squash` after CI passes (owner decision 2026-10-16). Agents
  never force-push and never push directly to `main`.
- Use chained git operations to minimise interference with other agents.

## Documentation

Docs are code (ADR 0015). Agents rely on them, so stale docs are bugs.

- **Same PR rule:** a change to behaviour, structure, data, commands or setup updates the docs that describe it
  in the same PR — spec/PRD, `docs/engineering/*`, the context's `README.md`, root `README.md`, docs map.
- **One owner per fact:** check [docs/README.md](docs/README.md) for which doc owns it; link instead of copying.
- **Per-context README** in `src/domains/<context>/README.md`: purpose, public exports, owned tables, rules, links.
- Every migration updates `docs/engineering/data-model.md`; every `./run` or env change updates
  `docs/engineering/local-development.md`.
- Code comments say why, not what. Public `domain/` and `server/` functions get a one-line TSDoc summary.
- Markdown in `docs/`, English, lint-clean (`.agents/skills/writing-lint-clean-markdown/SKILL.md`).
- Code examples in TypeScript or SQL.
- New architectural decision: new ADR in `docs/adr/` and a row in its README.
- Task Blueprints live in `docs/planning/{upcoming,current,completed}/`, named `yyMMdd[letter]_name.md`.
- Link to real files. Cross-link related docs.
