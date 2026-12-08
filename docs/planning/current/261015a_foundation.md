# Foundation — Task Blueprint

> **Type:** Task Blueprint (AI-Assisted Development Methodology)
> **Created:** 2026-10-15
> **Status:** In progress — 4.1–4.9 merged (4.7 in #19); 4.6 owner install check pending
> **PRD:** [docs/prd/01-foundation.md](../../prd/01-foundation.md)
> **Plan task:** none — the earlier [Foundation plan](../../superpowers/plans/2026-10-15-foundation.md) is
> superseded; its code snippets are reference material only

## 1. Problem Statement

Photo Academy has a complete design and no code. Foundation delivers a deployed, installable, empty-but-working
app: a learner signs up with a username, password and invite code, sees the approved app shell on phone and laptop, picks a gear profile
and a theme, and can install it to the home screen. It also lays the local-dev, test and CI rails every later
phase builds on, so it must get the conventions right the first time.

### Constraints

- Privacy lives in RLS only; every table ships with an RLS test (ADR 0004, 0009, 0012).
- Next.js 16 conventions: `src/proxy.ts`, async request APIs; `getUser()` for authorisation (AGENTS.md).
- Magic link with token-hash flow (ADR 0010); auth redirect URLs restricted to the app domain.
- One command local dev: `./run`, Compose for the app, Supabase CLI for Supabase (ADR 0011).
- Bounded contexts (ADR 0014); gear profiles and themes belong to `identity` (glossary).
- UI per [visual-direction.md](../../design/visual-direction.md): nav A, Ink default, vermilion `#c93a19` /
  cobalt accents, light/dark, Instrument Serif + Inter, Lucide, bans. Phone and laptop first-class; WCAG 2.2 AA.
- Free tiers: Vercel Hobby (non-commercial), Supabase Free (pauses after 7 idle days).
- Docs ship with code (ADR 0015).
- **Assumption:** the owner frees ~5 GB of disk before slice 1 runs; slice 1 trims unused Supabase services.
- **Assumption:** a private GitHub remote exists before slice 8 (CI) can go green.

### Prior Art

- ADRs 0002–0015; DL-0001–0005.
- Superseded plan `docs/superpowers/plans/2026-10-15-foundation.md`: working snippets for `proxy.ts`,
  `@supabase/ssr` server client, profiles migration with column grants, token-hash confirm route, Mailpit helper,
  manifest/service worker, keep-alive cron. Reuse the code ideas, not its `src/lib`-everything layout.
- Skills: `nextjs-supabase-patterns`, `supabase-migrations`, `rls-testing`, `ui-implementation`,
  `e2e-verification`.
- No completed Blueprints yet.

## 2. Decision Summary

**Chosen approach:** "Thin rails, additive schema" — scaffold + `./run` first; auth, shell, PWA in parallel on
top; profiles grow one migration per feature that uses them; R2 deferred to PRD 2.

**Rationale:** each slice is a usable increment that leaves `main` deployable; schema is additive and fails
closed (column grants); nothing speculative lands (no R2 code, no unused profile columns, no browser Supabase
client).

**Reversibility:** Easy for code and local dev. **Hard once production exists:** Supabase project region, the
first `supabase db push` (profile shape is then fix-forward only).

**Human discussion required before implementation:** **Yes** — slices 4.2 (auth/session), 4.4 and 4.5
(RLS policies, migrations) are on the strongest-tier list. Owner decisions OQ1–OQ4 are answered (below); the
owner confirms each strongest-tier slice when its run starts.

**Rejected alternatives:**

- Supabase reached via the CLI's docker network (`kong:8000`) — depends on CLI-internal names; contradicts ADR 0011.
- Full spec §4 `profiles` row now — speculative columns each need grants and tests; additive later is safe.
- Shared infra inside `identity/server` — every context would depend on identity for plumbing.
- Local MinIO for R2 — disk cost and S3/CORS/signing differences from R2.
- Theme via inline script + `localStorage` — no cross-device sync; inline-script risk (secure-coding X4).
- Lefthook pre-commit now — host and container `node_modules` clash; CI covers the gates.

**Decision record:**

- New **ADR 0016** — shared kernel: infrastructure with no business rules (Supabase client factories, Zod env,
  generated DB types) lives in `src/lib/`; business rules, queries and UI stay in `src/domains/*`; `src/lib`
  never imports from `src/domains`. Extends ADR 0014. (Written in 4.1.)
- **DL-0006** — local dev and CI shape (4.1).
- **DL-0007** — local dev uses a dedicated R2 dev bucket; no MinIO; R2 code lands in PRD 2 (4.1).
- **DL-0009** — theme server-rendered from the profile row; profile columns land with the PRD that first uses
  them (4.5).

**Unresolved risks:**

- **iOS PWA login** — resolved by ADR 0017 (6-digit code). Residual: OTP brute-force limits must be confirmed in
  local and production auth settings.
- **Supabase cookie-name split** — `@supabase/ssr` derives the cookie name from the URL host; browser
  `127.0.0.1` vs server `host.docker.internal` would silently break sessions. Mitigation: pin
  `cookieOptions.name` in the server factory; no browser client in Foundation.
- **Keep-alive effectiveness** — whether an anon PostgREST read counts as Supabase activity, and Vercel Hobby
  cron timing (verification required). Mitigation: owner checks the project is active on day 8 after deploy.
- **Password auth without email** (ADR 0018) — reported Supabase edge cases with confirmations off and no SMTP;
  only the owner can reset passwords. Mitigation: first red test of 4.2 proves sign-up/sign-in locally; reset
  procedure in `deployment.md`.
- **Disk space** — mitigated by disabling `storage`, `realtime`, `analytics`, `edge_runtime` in
  `supabase/config.toml` and keeping the Playwright image behind a Compose profile.

### Owner decisions (2026-10-15)

- **OQ1 — iOS PWA login:** **Yes.** The email carries a 6-digit code as well as the link; `/login` accepts it.
  Recorded as [ADR 0017](../../adr/0017-login-code-fallback.md) (amends ADR 0010). In scope of 4.2.
- **OQ2 — Supabase region:** **EU (Frankfurt).**
- **OQ3 — SMTP:** **Superseded (2026-10-15).** The owner chose not to buy a domain; login no longer uses email
  ([ADR 0018](../../adr/0018-username-password-invite.md)). No SMTP provider is needed.
- **OQ4 — Node:** **Node 22** in the container, `engines`, CI and Vercel. The host needs Node only for the
  Supabase CLI via `npx`.

## 3. Context for Agents

**Required reading before implementation:**

| Category | Documents |
|---|---|
| Product | PRODUCT.md, docs/prd/01-foundation.md |
| Spec | docs/superpowers/specs/2026-10-15-photo-academy-design.md §3, §4 (profiles), §7 |
| Decisions | ADR 0002, 0003, 0004, 0009, 0010, 0011, 0012, 0014, 0015 (+ 0016 once written); DL-0002 |
| Engineering | docs/engineering/practices.md, glossary.md, architecture.md |
| Design | docs/design/visual-direction.md; mockups 01-navigation.html, 05-learn-home-me.html |
| Standards | AGENTS.md; docs/ai-methodology/specialist-team.md |

**Key patterns to follow:**

- Server client, `getUser()`, Zod in every action — `.agents/skills/nextjs-supabase-patterns/SKILL.md`
- Migrations: RLS + policy per operation in the same file, column grants, `private.` definer helpers —
  `.agents/skills/supabase-migrations/SKILL.md`
- RLS tests as real users with the anon key; `admin()` only to arrange — `.agents/skills/rls-testing/SKILL.md`
- Tokens, `data-accent`/`data-scheme`, nav A, frame slots, bans — `.agents/skills/ui-implementation/SKILL.md`
- Playwright + sign-up test users + axe, red-proof — `.agents/skills/e2e-verification/SKILL.md`

**Key files (to be created):**

- `run` — the dev command entry point
- `src/lib/{env.ts,supabase/server.ts,supabase/proxy.ts,database.types.ts}` — shared kernel (ADR 0016)
- `src/domains/identity/{domain,server,ui}/`, `index.ts`, `README.md`
- `src/app/(app)/_components/` — nav shell; `src/app/tokens.css` — design tokens
- `supabase/migrations/`, `tests/{unit,db,e2e}/`

## 4. Subtasks

### 4.1 Local dev rails: scaffold, `./run`, Compose, gear content

**What:** Next.js 16 TypeScript scaffold (`src/`, App Router, no Tailwind) on Node 22; `run` bash script with
`up`, `down`, `init`, `status`, `logs`, `sh`, `npm`, `checks`, `test`, `test:db`, `test:e2e`, `db:reset`,
`db:migration`, `db:types` (Supabase commands run on the host via `npx supabase@<pinned>`; npm/next/tsc/eslint/
vitest run in the container; `CI=true` runs natively). `docker-compose.yml` with `app` (`node:22-bookworm-slim`,
bind mount, named volumes for `node_modules` and `.next`, `extra_hosts: host.docker.internal:host-gateway`) and
an `e2e` service behind a profile. `supabase/config.toml` with unused services disabled (Supabase init lands here
so `./run up` works end to end). `./run up` writes `.env.local` from `supabase status`, rewriting the server URL
to `host.docker.internal`, without echoing values. `src/lib/env.ts` (Zod, `server-only`). Vitest config.
`src/app/tokens.css` + root layout with Instrument Serif + Inter via `next/font`. Identity gear content:
`content/gear/{nikon-z30,phone}/profile.md`, `identity/domain/gear.ts` (schema), `identity/server/gear-profiles.ts`
(loader), `identity/index.ts`, `scripts/check-content.ts` wired into `./run checks` and `prebuild`.

**Verify:** `./run up && ./run checks` — app serves on `http://localhost:3000`; checks green.

**Required skills:** Implementation, Test Generation

**Agent:** implementer

**Branch:** `chore/local-dev-rails`

**Base:** `main`

**Status:** merged — <#1>

**Acceptance criteria:**

- [ ] `./run up` on a clean checkout starts Supabase and the app and prints app, Studio and Mailpit URLs
- [x] `./run down` stops both; `./run status` reports state
- [x] `.env.local` is generated, git-ignored, never printed; `.env.example` lists names only
- [x] `./run checks` runs typecheck + lint + content check + unit tests inside the container
- [x] Invalid gear frontmatter fails the content check and the build, naming the file
- [ ] Root layout renders the two fonts and token CSS (Ink, light) with no layout shift
- [x] Tests pass: `tests/unit/identity/gear-profiles.test.ts`, `tests/unit/lib/env.test.ts`

**Design spec:** none — no user-visible screen beyond the root layout's fonts and tokens, which
`ui-implementation` already specifies

**Docs to update (ADR 0015):** create `docs/engineering/local-development.md`; create ADR 0016 (+ README row);
DL-0006, DL-0007; `src/domains/identity/README.md`; root `README.md` "Getting started" (now real); `docs/README.md`
(local-development row live); `architecture.md` code layout (`src/lib`)

**Context pointers:** ADR 0011, ADR 0014, glossary (Gear profile), curriculum §Gear profiles

**Testing requirements:**

- Positive: valid gear files load sorted by slug; env parses with all required names
- Negative: missing `device`, unknown device, missing env var → clear error naming the file/variable
- Red first: loader and env module do not exist yet
- RLS: none (no table)
- E2E: none

**Security considerations:**

- `env.ts` imports `server-only`; no secret in `NEXT_PUBLIC_*`
- `./run` never echoes `.env.local`; `.gitignore` keeps `.env*.local` out (with `!.env.example`)

---

### 4.2 Login: username + password, invite-code sign-up

> **Re-planned 2026-10-15 (ADR 0018).** The magic-link build of this subtask was paused before review; its work
> is kept on local branch `feat/magic-link-auth` (commit `962cc8a`) and reused where it still fits: `/login` page
> shell, `/auth/logout`, `src/proxy.ts` + `public-paths`, same-origin check, server Supabase client with the
> pinned cookie, E2E harness. Removed: email templates, `/auth/confirm`, send-magic-link action, Mailpit flows.

**What:** `supabase/config.toml`: `enable_confirmations = false`, `minimum_password_length = 10`, explicit sign-in
rate limits, no email templates. `src/lib/env.ts` gains `INVITE_CODE` (server-only, required). Identity domain:
`domain/username.ts` (Zod: 3-20 chars `a-z0-9_`, lower-cased; `toAuthEmail(username)` →
`<username>@users.invalid`), `domain/credentials.ts` (password rules). Identity server: `sign-up.ts` (Zod,
constant-time invite check, `signUp` with the derived email), `sign-in.ts` (`signInWithPassword`, generic error),
`sign-out.ts` (kept). UI: `/login` with Sign in / Create account (invite code field on create); redirect to
`/learn` on success. `src/proxy.ts` + `public-paths` kept; `/auth/confirm` deleted. Design spec updated.

**Verify:** `./run test tests/unit/identity && ./run test:e2e auth`

**Required skills:** Implementation, Security Review, Test Generation

**Agent:** architect confirms the contract; implementer builds; **security-auditor reviews (strongest tier)**

**Branch:** `feat/password-auth`

**Base:** `main` (`chore/local-dev-rails` merged as #1)

**Status:** merged — [PR #2](#2)

**Acceptance criteria:**

- [x] Logged-out request to any non-public path redirects to `/login`
- [x] Create account with valid username, password and invite code → logged in on `/learn`; no email is sent
  (no SMTP configured, Mailpit unused)
- [x] Wrong invite code, taken username, invalid username or short password → inline error, no account created;
  the taken-username and wrong-code messages do not reveal which existing usernames exist beyond "unavailable"
- [x] Sign in with correct credentials → `/learn`; wrong username or password → the same generic error
- [x] Usernames are case-insensitive (`Apostolis` and `apostolis` are the same account)
- [x] Logout clears the session on this device and returns to `/login`
- [ ] ~~Repeated failed sign-ins hit the configured rate limit~~ — waived by the owner (DL-0011); recorded as a deviation
- [x] Direct GoTrue sign-up with the anon key is refused (ADR 0019)
- [x] `INVITE_CODE` never reaches the client bundle or logs
- [x] `/login` passes axe and works at 390 px and 1440 px, keyboard only
- [x] Tests pass: `tests/unit/identity/{public-paths,username,credentials,auth-errors}.test.ts`,
  `tests/unit/lib/{safe-equal,env}.test.ts`,
  `tests/unit/lib/same-origin.test.ts`, `tests/e2e/auth.spec.ts` (spec consolidated into smoke/a11y-keyboard/pwa/theme-nojs in 4.9)

**Design spec:** `docs/design/specs/4.2-login.md` — update for the two modes (Sign in / Create account with
invite code); remove email and "check your inbox" states

**Docs to update (ADR 0015):** `docs/engineering/architecture.md` (login flow, no email); `identity/README.md`
(exports); `local-development.md` (INVITE_CODE in `.env.local`, Mailpit no longer used for auth); `AGENTS.md`
Project basics (auth line); spec §3 and §6 references; DL entry for auth cookie and local auth settings

**Context pointers:** ADR 0018 (supersedes 0010, 0017); `nextjs-supabase-patterns`; secure-coding A*

**Testing requirements:**

- Positive: sign-up with valid invite → session; sign-in → session; logout → no session
- Negative: wrong invite, missing invite, taken username (any case), invalid username, short password, wrong
  password, unknown username (same message), open-redirect attempts (`next=` unsupported, always `/learn`)
- Red first: sign-up/sign-in actions absent; E2E fails at the Create account form. The first red test proves the
  local stack signs up and signs in with confirmations off and no SMTP (ADR 0018 risk)
- RLS: none (no table yet — `auth.users` only)
- E2E: create account → `/learn`; logout; sign in again; wrong password; wrong invite

**Security considerations:**

- Authorisation uses `getUser()`, never `getSession()`; proxy is a redirect, not the authorisation check
- Server actions Zod-validate input; generic errors (no account enumeration); constant-time invite comparison
- Passwords only travel to Supabase over the server action; never logged; rate limits set explicitly
- `.invalid` addresses can never receive mail; no real email stored
- `/auth/confirm` is deleted: a background security review of the paused magic-link snapshot flagged
  login-CSRF / session fixation in it; security-auditor confirms the route and its imports are gone

---

### 4.3 App shell: nav A, placeholder tabs

**What:** `src/app/(app)/layout.tsx` with the laptop sidebar (Learn · Spin · Boards · My shots, avatar → Me,
"Up next" slot not rendered (design spec)) and the phone bottom tab bar with a disabled centre camera button;
`(app)/_components/{nav,ActiveLink}.tsx` with Lucide icons + labels; placeholder pages `/learn`, `/spin`,
`/boards`, `/shots`, `/me` (Me shows the username and Log out; ADR 0018 has no email); `/` redirects to `/learn`. Tablet 768–1023 px per
`ui-implementation`.

**Verify:** `./run checks && ./run test:e2e -- smoke` (was `shell`;spec consolidated into smoke/a11y-keyboard/pwa/theme-nojs in 4.9)

**Required skills:** Implementation, Design, Test Generation

**Agent:** implementer (after ui-designer)

**Branch:** `feat/app-shell`

**Base:** `main` (4.1 and 4.2 merged; tests sign in with the 4.2 sign-up helper)

**Status:** merged — [PR #4](#4)

**Acceptance criteria:**

- [x] Sidebar at ≥1024 px, bottom tabs below; active item marked (`aria-current="page"`)
- [x] No emoji, no kicker labels; Lucide icons with visible labels; 44 px targets on phone
- [x] Camera button is present and disabled with an accessible "Post shot (coming soon)" label
- [x] axe clean; keyboard reaches every nav item in visual order
- [x] Tests pass: `tests/e2e/shell.spec.ts` (390, 768, 1440 px) (spec consolidated into smoke/a11y-keyboard/pwa/theme-nojs in 4.9)

**Design spec:** `docs/design/specs/4.3-app-shell.md`, from `docs/design/mockups/01-navigation.html` (option A)
and `05-learn-home-me.html`

**Docs to update (ADR 0015):** `architecture.md` (route groups, `_components`); `visual-direction.md` only if
the spec refines it

**Context pointers:** visual-direction.md §Navigation & signature; ui-implementation

**Testing requirements:**

- Positive: each tab navigates; active state follows the route
- Negative: unknown route under `(app)` → not-found page inside the shell
- Red first: routes absent
- RLS: none
- E2E: shell at three widths, keyboard path

**Security considerations:**

- Shell pages sit behind the proxy redirect from 4.2 once merged; no data reads in this slice

---

### 4.4 Profiles table + gear profile on Me

**What:** First migration: `public.profiles (id uuid pk → auth.users on delete cascade, gear_profile text null
check slug format, created_at)`, RLS on, `profiles: owner reads` and `profiles: owner updates` (using + with
check), no insert/delete policy; revoke all from `anon`, revoke insert/update/delete from `authenticated`, grant
update (`gear_profile`) only; signup trigger `private.handle_new_user()` (`security definer`,
`search_path = ''`). `./run db:types` → `src/lib/database.types.ts`. Gear picker on Me:
`identity/server/update-gear-profile.ts` (Zod + allowlist from content), `identity/ui/GearPicker.tsx`
(two large choices per the Me mockup).

**Verify:** `./run db:reset && ./run test:db && ./run test:e2e -- smoke` (was `gear`;spec consolidated into smoke/a11y-keyboard/pwa/theme-nojs in 4.9)

**Required skills:** Database & RLS, Implementation, Security Review, Test Generation

**Agent:** supabase-migration-engineer (migration + RLS tests), then implementer (UI + action);
**security-auditor reviews**

**Branch:** `feat/profile-gear`

**Base:** `main` (4.2 and 4.3 merged)

**Status:** merged — [PR #6](#6)

**Acceptance criteria:**

- [x] Signing up creates exactly one profile row with `gear_profile` null
- [x] Owner reads and updates own `gear_profile`; another user's read returns nothing and update changes nothing
- [x] Anonymous reads return nothing; insert and delete denied; updating `id`/`created_at` fails
- [x] Malformed slug rejected by CHECK; unknown-but-well-formed slug rejected by the action's allowlist
- [x] Me shows the saved gear after reload, on phone and laptop
- [x] Tests pass: `tests/db/profiles-rls.test.ts`, `tests/unit/identity/parse-gear-profile.test.ts`,
  `tests/e2e/gear.spec.ts` (spec consolidated into smoke/a11y-keyboard/pwa/theme-nojs in 4.9)

**Design spec:** `docs/design/specs/4.4-gear-picker.md`, from `05-learn-home-me.html` (Me → Gear)

**Docs to update (ADR 0015):** create `docs/engineering/data-model.md` (profiles + policies + grants);
`identity/README.md` (owned table, exports); spec §4 if the shape differs

**Context pointers:** spec §4; ADR 0004, 0009; supabase-migrations; rls-testing

**Testing requirements:**

- Positive: owner read/update; trigger creates row
- Negative: other user read/update, anon read, insert, delete, protected-column update, bad slug
- Red first: table absent → RLS tests fail on relation missing
- RLS: `profiles` × owner / other user / anon × select/insert/update/delete
- E2E: log in → Me → pick Nikon Z30 → reload shows it

**Security considerations:**

- Column grants fail closed for every future column
- Trigger is `security definer` with empty `search_path`, in schema `private`
- No service-role use outside tests' `admin()` arrange step and the single ADR 0019 exception
  (`src/lib/supabase/admin.ts`, used only by identity sign-up)
- Each data-reading page calls `getUser()` itself (secure-coding A2); add a test that fails without the in-page/layout
  check, since the proxy redirect masks it in E2E.

---

### 4.5 Appearance: theme + scheme

**What:** Second migration adding `theme_accent text not null default 'ink' check in ('ink','vermilion','cobalt')`
and `theme_scheme text not null default 'system' check in ('system','light','dark')`, grant select and update on
both (4.4 grants select per column, so a new column without a select grant breaks `select('*')`);
types regenerated. `identity/domain/theme.ts` (`themeAttributes()`), root layout reads the profile via a
`cache()`-wrapped query and sets `data-accent`/`data-scheme` on `<html>` (logged-out: `ink`/`system`);
`system` handled in CSS with `prefers-color-scheme`. Appearance control on Me (segmented System/Light/Dark +
three swatches), server action with Zod.

**Verify:** `./run db:reset && ./run test:db && ./run test:e2e -- smoke` (was `appearance`, shipped before ADR 0022;spec consolidated into smoke/a11y-keyboard/pwa/theme-nojs in 4.9))

**Required skills:** Database & RLS, Implementation, Design, Test Generation

**Agent:** supabase-migration-engineer, then implementer

**Branch:** `feat/appearance`

**Base:** `main` (4.4 merged)

**Status:** in review — [PR #13](#13)

**Acceptance criteria:**

- [x] Default Ink + System; choosing Dark/Cobalt applies on the next render with no flash and persists across
  devices (same account)
- [x] All three accents pass AA for normal text in their scheme (contrast test against tokens)
- [x] Other users cannot read or change someone's theme (RLS)
- [x] Tests pass: profiles RLS tests extended; `tests/unit/identity/theme.test.ts`; `tests/e2e/appearance.spec.ts` (spec consolidated into smoke/a11y-keyboard/pwa/theme-nojs in 4.9)

**Design spec:** `docs/design/specs/4.5-appearance.md`, from `05-learn-home-me.html` (Me → Appearance)

**Docs to update (ADR 0015):** `data-model.md`; DL-0009; `visual-direction.md` (token values confirmed);
`identity/README.md`

**Context pointers:** visual-direction.md (themes, vermilion `#c93a19`); ui-implementation

**Testing requirements:**

- Positive: each accent/scheme combination renders the right attributes
- Negative: invalid value rejected by action and CHECK; other user cannot update
- Red first: columns absent
- RLS: updated `profiles` columns × owner / other / anon
- E2E: `tests/e2e/appearance.spec.ts` (written in 4.5 before ADR 0022; consolidated into `smoke`/`theme-nojs` in 4.9)

**Security considerations:**

- Attribute values come from an allowlist, never raw strings into HTML
- No inline script for theming (secure-coding X4)

---

### 4.6 Installable PWA

**What:** `src/app/manifest.ts` (name, `start_url: /learn`, standalone, theme colour), icons generated once into
`public/icons/`, `public/sw.js` (offline fallback for navigations only; upload queue is PRD 2),
`SwRegister` client component, `/offline` page, Apple web-app metadata.

**Verify:** `./run checks && ./run test:e2e -- pwa`

**Required skills:** Implementation, Design, Test Generation

**Agent:** implementer (after ui-designer for `/offline`)

**Branch:** `feat/pwa-install`

**Base:** `main`

**Status:** merged — [PR #5](#5) (owner merged before the Android/iOS install
check, which stays open as a post-merge owner item)

**Acceptance criteria:**

- [x] Chrome DevTools → Application shows no installability errors (replaces the PRD's "Lighthouse installable",
  whose PWA category was removed — verification required)
- [x] Offline navigation shows `/offline`; the service worker never caches authenticated HTML or API responses
- [ ] Owner installs on Android and iOS and the app opens full-screen (manual, recorded in the Execution Record)
- [x] Tests pass: `tests/unit/app/manifest.test.ts`, `tests/e2e/pwa.spec.ts` (offline fallback)

**Design spec:** `docs/design/specs/4.6-offline.md` (offline page and app icon), from `visual-direction.md`

**Docs to update (ADR 0015):** `architecture.md` (service worker scope); PRD 1 acceptance wording (Lighthouse →
DevTools + manual install)

**Context pointers:** ADR 0002; superseded plan Task 5

**Testing requirements:**

- Positive: manifest fields and icons exist; offline fallback served
- Negative: authenticated pages not served from cache after logout
- Red first: manifest route absent
- RLS: none
- E2E: offline navigation

**Security considerations:**

- Service worker scope limited to navigations; no caching of personal data
- `/manifest.webmanifest`, `/sw.js`, the four `/icons/*.png` files and `/offline` become public in `isPublicPath` (owner-approved
  2026-10-15, strongest tier: proxy policy); browsers fetch the manifest without cookies, so it must not redirect.
  Exact matches only, no prefix (narrowed in rework); unit-tested negatives (`/offline/x`, `/iconsx`, `/icons/x.png`).

---

### 4.7 Keep-alive cron + production deploy

**What:** `src/app/api/cron/keepalive/route.ts` (constant-time `CRON_SECRET` check, one publishable-key call to
`public.keepalive()`, no secret key); migration adding `public.keepalive()` (`select 1`, `security invoker`, reads
no table, execute granted to `anon` only) with a DB test, `vercel.json` cron (daily), public-path allowlist entry. Rename the Supabase env vars to the new API
key names: `SUPABASE_ANON_KEY` → `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` → `SUPABASE_SECRET_KEY`
(`src/lib/env.ts`, Supabase client factories, `./run up`, DB test config, `.env.example`), so local and tests use
`sb_publishable_` / `sb_secret_` keys and `./run test:db` proves admin `createUser` with an `sb_secret` key.
`docs/engineering/deployment.md`: key choice, `supabase link` + `db push` of both migrations, `CRON_SECRET` and
renamed variables in Vercel, production checks (sign-up closed, no secret in `.next/static`, `createUser` smoke,
`/me` gear save), legacy-key disable after the smoke test, keep-alive check on day 8. No SMTP. R2 setup stays in
PRD 2. Owner performs every hosted step.

**Verify:** `./run test tests/unit/app/cron && npx supabase@2.121.0 migration up --local && ./run test:db && curl -i <prod>/api/cron/keepalive` → 401 without
the secret

**Required skills:** Implementation, Security Review, Test Generation, Documentation

**Agent:** supabase-migration-engineer (keepalive function); implementer; technical-writer for `deployment.md`;
**security-auditor reviews**

**Human discussion required:** **Yes** — the anon `execute` grant is strongest tier. Owner approved option B
("B: add the function (Recommended)", 2026-10-15, relayed by the PRD 1 session).

**Branch:** `feat/keepalive-deploy` (renamed from the worktree branch `claude/keepalive-deploy-7f97d8`)

**Base:** `main` (4.4 merged as #6, 4.5 as #13)

**Status:** in review — [PR #19](#19) (owner hosted steps open)

**Acceptance criteria:**

- [x] Missing or wrong secret, or no `CRON_SECRET` configured → 401 with no DB call; correct secret → 200
- [x] Env vars renamed; `./run test:db` green with `sb_publishable_` / `sb_secret_` keys (admin `createUser` with
  an `sb_secret` key, locally)
- [ ] Hosted Supabase "Allow new users to sign up" is **off** (owner, dashboard); production
  `POST /auth/v1/signup` with the publishable key returns 422 `signup_disabled` (ADR 0019; recorded output)
- [ ] `SUPABASE_SECRET_KEY` set in Vercel as a server-only (non-`NEXT_PUBLIC_`) variable by the owner; a
  `.next/static` grep for `sb_secret_` finds nothing (value never printed)
- [ ] Production smoke: create an account with the invite code (admin `createUser` with the `sb_secret` key
  accepts the `.invalid` address — ADR 0018/0019) and sign in; no SMTP configured
- [ ] Production: sign up, log in, set gear on `/me` and theme on phone and laptop (owner, recorded; closes the
  4.4 `/me` file-tracing check)
- [ ] Legacy anon / service_role keys disabled after the smoke test; app still works (owner)
- [ ] Vercel shows the daily cron; one manual trigger returns 200; project still active on day 8 (owner)
- [x] `public.keepalive()`: anon gets `1`; a signed-in user gets 42501; anon still cannot read `profiles`
- [x] Tests pass: `tests/unit/app/cron/is-authorized.test.ts`

**Design spec:** none — no user-visible change

**Docs to update (ADR 0015):** `docs/engineering/deployment.md`; `data-model.md` (keepalive function); `local-development.md` (env names);
`README.md` status; `docs/README.md`; decision log (key names)

**Context pointers:** ADR 0003, 0004, 0018, 0019; spec §3

**Testing requirements:**

- Positive: correct bearer secret authorised
- Negative: missing header, wrong secret, empty secret configured, non-Bearer scheme
- Red first: route absent
- RLS/grant: `tests/db/keepalive.test.ts` (anon can execute, authenticated cannot, no table read); existing
  `./run test:db` re-run on the renamed keys
- E2E: none (ADR 0022; production steps are manual and recorded)

**Security considerations:**

- No account creation, terms acceptance, key handling or secret entry by agents — owner only (AGENTS.md)
- Constant-time comparison; the route reveals nothing on failure
- The secret key stays server-only: `src/lib/supabase/admin.ts` with `server-only`, never `NEXT_PUBLIC_*`

---

### 4.8 CI pipeline + baseline E2E

**What:** `.github/workflows/ci.yml` running `./run checks`, `./run test:db` (Supabase CLI on the runner),
`./run test:e2e` (one flow: sign up → shell → gear → logout, with axe), markdownlint-cli2 with a repo config,
relative-link check over `docs/`, `README.md`, `AGENTS.md`, `content/`, an **RLS gate** (SQL check failing if any
`public` table has RLS disabled), gitleaks; Dependabot weekly.

**Verify:** CI green on the PR (requires the GitHub remote); locally `./run checks && ./run test:db`

**Required skills:** Implementation, Test Generation

**Agent:** implementer

**Branch:** `ci/pipeline-e2e`

**Base:** `main` (4.4 merged as #6)

**Status:** merged — [PR #7](#7)

**Acceptance criteria:**

- [x] CI runs all gates on every PR and on `main`
- [x] Disabling RLS on `profiles` in a scratch migration makes the RLS gate fail (proved once, then reverted)
- [x] A broken relative link or Markdown lint error fails CI
- [x] gitleaks runs and passes
- [x] Tests pass: `tests/e2e/baseline.spec.ts` (with axe) (spec consolidated into smoke/a11y-keyboard/pwa/theme-nojs in 4.9)

**Design spec:** none — no user-visible change

**Docs to update (ADR 0015):** `local-development.md` (CI section); `practices.md` §Safety (gates live);
`writing-lint-clean-markdown` skill (repo config exists now)

**Context pointers:** practices.md §6–§9; ADR 0012; e2e-verification

**Testing requirements:**

- Positive: all gates green on a clean branch
- Negative: RLS-disabled table, broken link, lint error each fail CI
- Red first: workflow absent
- RLS: gate covers every `public` table
- E2E: baseline flow (now `smoke.spec.ts`, 4.9)

**Security considerations:**

- No secrets printed in logs; CI uses only the local Supabase stack, never production keys

---

### 4.9 Foundation E2E (PRD closing subtask)

**What:** The PRD's one E2E pass (ADR 0022), and a trim. Foundation's subtasks shipped about 90 Playwright test
definitions (`auth`, `shell`, `gear`, `pwa`, `appearance`, `baseline`), written before ADR 0022. Cut them to one smoke
flow for the PRD (sign up → shell → Me: gear + appearance → reload → log out) plus the checks only a browser can
make: service-worker offline fallback and install manifest, the theme in the server HTML with no flash, the no-JS
form POST, keyboard path and axe on each screen at 390 px and 1440 px. Copy, state and validation checks move to
unit tests (domain and server modules) or are dropped where a unit test already covers them. Then run the full
suite with the `e2e` label.

**Verify:** `./run test:e2e` (full suite, phone 390 + laptop 1440); CI runs it because the PR has the `e2e` label

**Required skills:** Test Generation

**Agent:** test-writer, then verifier

**Branch:** `test/foundation-e2e`

**Base:** `main` (4.5 merged; owner runs 4.9 before 4.7, 2026-10-15)

**Status:** in review — [PR #14](#14)

**Acceptance criteria:**

- [ ] PR opened with the `e2e` label; CI's `db-and-e2e` job ran the full E2E suite and passed
- [ ] E2E suite trimmed to one Foundation smoke flow plus the browser-only checks; every removed assertion is
  covered by a unit test or listed as dropped with a reason
- [ ] Appearance in the smoke flow passes axe in light and dark
- [ ] Full `./run test:e2e` passes locally at 390 px and 1440 px

**Design spec:** none (the 4.2–4.6 specs in `docs/design/specs/` are the reference for flows and copy)

**Docs to update (ADR 0015):** this Blueprint's execution record; none otherwise

**Context pointers:** ADR 0022; e2e-verification; `tests/e2e/*.spec.ts`; `docs/design/specs/`

**Testing requirements:**

- Unit: each copy or state assertion moved out of E2E gets a unit test that fails without the behaviour
- E2E: one smoke flow + browser-only checks, axe on each screen; a failing flow is fixed in this PR or reported
  as a defect

**Security considerations:**

- Playwright traces hold typed test credentials: do not upload them as CI artifacts

> Gates and verification run inside every subtask (Stages 4 and 6 of autonomous-execution.md).

## 5. Execution Plan

**Estimated scope:** ~1,800–2,400 lines of production code across 8 PRs, plus tests and docs.

**One subtask = one run of autonomous execution = one draft PR.**

- **Order:** 4.1 first → then 4.2, 4.3, 4.6 in parallel → 4.4 (needs 4.2 and 4.3) → 4.5, 4.7, 4.8 in parallel
  (each needs 4.4).
- **E2E (ADR 0022, 2026-10-15):** from now on only a PRD's closing subtask writes and runs E2E, labelled `e2e`.
  4.2–4.6 wrote specs before the ADR; 4.9 trims them to one smoke flow plus browser-only checks.
- **Owner gates:** OQ1–OQ4 answered (2026-10-15); disk freed before 4.1; GitHub remote before 4.8 goes green;
  accounts (OQ2) before 4.7.
- **Cut from scope:** R2 code (PRD 2, DL-0007); browser Supabase client; lefthook; profile columns
  `name`, `share_by_default`, `is_admin`, `home_timezone` (land with PRDs 5, 2/6, 6, 4); Me "Sharing" and
  "Storage" rows (PRD 2/6).
- **Cleanup owed:** mark the superseded Foundation plan "done (replaced)" once 4.8 merges; move this Blueprint
  `upcoming/` → `current/` → `completed/`.

## 6. Execution Record

[Left empty at authoring time. Filled during and after autonomous execution.]

**Run record:**

| Subtask | Stage | Agent requested | Actual executor | Skills applied | Round | Result / skip reason |
|---|---|---|---|---|---|---|
| 4.1 | 2 Design | ui-designer | skipped | — | — | Design spec: none (Blueprint) |
| 4.1 | 4a Scaffold | implementer | implementer | `nextjs-supabase-patterns`, `ui-implementation` | 1 | toolchain + rails; checks green |
| 4.1 | 3 Tests red | test-writer | test-writer | none loaded (read Blueprint, glossary) | 1 | 2 files red: module missing |
| 4.1 | 4b Build | implementer | implementer | `nextjs-supabase-patterns`, `secure-coding` | 1 | 18/18 green; content check proven |
| 4.1 | 5 Review | code-reviewer | code-reviewer | `code-reviewer` | 1 | 2 MEDIUM, 5 LOW |
| 4.1 | 5 Security | security-auditor | security-auditor | `secure-coding` | 1 | 2 MEDIUM, 6 LOW |
| 4.1 | 5 Rework | implementer + test-writer | implementer + test-writer | `secure-coding` | 1 | keys silenced, app on loopback, `serverEnv()` tests |
| 4.1 | 7 Document | technical-writer | technical-writer | `writing-lint-clean-markdown` | 1 | 4 docs created, 5 updated |
| 4.1 | 5 Re-review | code-reviewer + security-auditor | code-reviewer + security-auditor | `code-reviewer`, `secure-coding` | 2 | 1 MEDIUM (Node version) |
| 4.1 | 5 Rework | technical-writer | technical-writer | `writing-lint-clean-markdown` | 2 | `AGENTS.md` + local-development fixed |
| 4.1 | 5 Re-review | code-reviewer + security-auditor | code-reviewer + security-auditor | `code-reviewer`, `secure-coding` | 2 | clean |
| 4.1 | 6 Test | verifier | verifier | `e2e-verification` | 2 | 5/7 met; 1 and 6 partly evidenced |
| 4.2 | — | — | — | — | — | Re-planned to ADR 0018; magic-link run abandoned before review (snapshot `962cc8a`) |
| 4.2 | 1 Think | architect | architect | `nextjs-supabase-patterns`, `secure-coding` | 1 | Contract: approach A (invite check → `signUp`, anon server client); see 4.2 contract below |
| 4.2 | 2 Design | ui-designer | ui-designer | `ui-implementation`, impeccable craft floor | 1 | `docs/design/specs/4.2-login.md` finalised |
| 4.2 | 3 Tests red | test-writer | test-writer | `e2e-verification` | 1 | 94 unit + 80 E2E red for missing behaviour; existing 18 green; +72-byte password cases (ruling) |
| 4.2 | 4 Build | implementer (opus override: strongest tier) | implementer (opus) | `nextjs-supabase-patterns`, `secure-coding`, `ui-implementation`, `supabase-migrations` | 1 | unit 139/139, checks green; E2E 66/80 — 14 failures traced to 2 test defects (unscoped alert; 21-char vs maxLength 20) → test-writer |
| 4.2 | 4 Test fix | test-writer | test-writer | `e2e-verification` | 1 | 2 test defects fixed (alert scoped to main; helper strips maxlength) → E2E 80/80 |
| 4.2 | 5 Review | code-reviewer | code-reviewer | `code-reviewer`, `nextjs-supabase-patterns`, `ui-implementation` | 1 | 0 HIGH, 2 MEDIUM (network-failure path / no error.tsx; input-attribute coverage), 5 LOW |
| 4.2 | 5 Security | security-auditor | security-auditor | `secure-coding`, `nextjs-supabase-patterns` | 1 | 0 HIGH, 2 MEDIUM (sign-in limiter unverified + global lockout bucket; GoTrue /signup bypasses invite with anon key), 5 LOW — owner decision needed |
| 4.2 | 3 Tests red (r2) | test-writer | test-writer | `e2e-verification` | 2 | signup-closed ×3 red (200 vs ≥400); form-attributes ×2 characterisation; cannot-reach ×2 red NOT observed (Docker daemon crashed; Playwright image corrupted) |
| 4.2 | 4 Build (r2) | implementer (opus override) | implementer (opus) | `nextjs-supabase-patterns`, `secure-coding`, `ui-implementation` | 2 | ADR 0019 server-only sign-up, network-failure handling; checks + unit 139/139 + test:db 3/3 green; E2E not run (image) |
| 4.2 | 4 Coverage (r2) | test-writer | test-writer | — | 2 | `email_exists` → unavailable unit case added after the fact (21/21) |
| 4.2 | 4 Gate (r2) | — | self (session) | — | 2 | Playwright image re-pulled with owner approval; `./run test:e2e auth` 88/88 |
| 4.2 | 5 Re-review (r2) | code-reviewer | code-reviewer | `code-reviewer`, `nextjs-supabase-patterns`, `ui-implementation` | 2 | PASS — round-1 MEDIUMs fixed; 5 LOW |
| 4.2 | 5 Security (r2) | security-auditor | security-auditor | `secure-coding`, `nextjs-supabase-patterns` | 2 | 0 HIGH; 1 MEDIUM (Blueprint gap: 4.7 lacked hosted sign-up off + server-only key) → Blueprint amended by session; 5 LOW; Security sign-off on ADR 0019 R9 exception required |
| 4.2 | 5 Approval | owner | owner | — | 2 | 4.7 amendment approved; ADR 0019 R9 exception signed off (owner acting as Security, 2026-10-15) |
| 4.2 | 6 Test | verifier | verifier | `e2e-verification` | 2 | all criteria met (rate limit waived DL-0011); checks 140/140, test:db 3/3, e2e 88/88; red-proof: cannot-reach 4/4 and signup-closed 3/3 fail without the change; unit red-proof cites Stage 3 (sandbox) |
| 4.2 | 7 Document | technical-writer | technical-writer | `writing-lint-clean-markdown` | 2 | identity README, local-development, architecture, DL-0015, spec Q3, secure-coding R9 + nextjs-supabase-patterns stop condition |
| 4.2 | 7 Docs review | code-reviewer | code-reviewer | `code-reviewer` §9 | 2 | 0 HIGH/MEDIUM, 3 LOW |

**4.2 contract (Stage 1, architect, 2026-10-15):**

- **Superseded in round 2 by ADR 0019 (owner): approach B — `enable_signup = false`, admin `createUser` after the
  invite check, then `signInWithPassword`.** Original approach A: `[auth] enable_signup = true`, `[auth.email] enable_confirmations = false`,
  `minimum_password_length = 10`, `password_requirements = ""`, `[auth.rate_limit] sign_in_sign_ups` raised for
  local E2E, `[local_smtp] enabled = false`, email template blocks and `supabase/templates/` deleted;
  `site_url` kept, `additional_redirect_urls = []`. Production limits set in the dashboard at 4.7.
- Username: trim, lower-case, `^[a-z0-9_]{3,20}$`; `toAuthEmail` → `<username>@users.invalid`. Hosted
  acceptance of `.invalid` is verification required: first red E2E proves it locally, 4.7 smoke-tests production;
  fallback is approach B (service-role `createUser`) only with owner + Security sign-off.
- Password 10–72 characters, not trimmed ("Use 72 characters or fewer.").
- `INVITE_CODE` (`z.string().min(16)`, required, server-only) in `src/lib/env.ts`; constant-time compare in
  `src/lib/safe-equal.ts` (SHA-256 then `timingSafeEqual`; test `tests/unit/lib/safe-equal.test.ts` replaces the
  planned `invite.test.ts`). `./run up` keeps an existing `INVITE_CODE` in `.env.local`, else generates one
  (`openssl rand -hex 16`), never echoes it, `chmod 600`.
- Errors: sign-in → one generic message; 429 → "Too many attempts…"; sign-up order Zod → invite check →
  `signUp`, so only invite holders can learn a username is taken (accepted trade-off). Wrong invite codes are not
  rate-limited (random ≥16 chars; LOW, recorded).
- Delete: `send-magic-link.ts`, `confirm-link.ts`, `login-input.ts` (+ test), `src/app/auth/confirm/`,
  `tests/e2e/helpers/mail.ts`, `MAIL_URL`. Keep: `sign-out.ts`, logout route, `same-origin.ts`,
  `lib/supabase/{server,proxy}.ts`, `proxy.ts` (remove `/auth/confirm` from public paths).
- Add: `domain/username.ts`, `domain/credentials.ts`, `server/sign-in.ts`, `server/sign-up.ts`,
  `ui/LoginForm.tsx`; `index.ts` exports `signIn`, `signUp`, `signOut`, `LoginForm`, `isPublicPath`, gear exports.
- `/learn` lands in 4.3: E2E asserts the URL and session, not page content.

**Quality gates** — passed / failed / not run (with reason)

| Gate | Command | Result |
|---|---|---|
| Checks | `./run checks` | 4.1: passed (typecheck, lint, content, 21/21 unit) |
| RLS | `./run test:db` | 4.1: not run — no tables |
| E2E | `./run test:e2e` | 4.1: not run — no E2E in subtask |
| Verifier | acceptance evidence, red-proof, 390 px, 1440 px, keyboard, axe | 4.1: 5/7 met; red-proof import-level; UI checks N/A |

**Revisions:**

| Round | Finding | Severity | Reworked by | File |
|---|---|---|---|---|
| 4.2 r2 | No network-failure handling on `/login` (no `error.tsx`) | MEDIUM | test-writer → implementer | `LoginForm.tsx`, `src/app/login/` |
| 4.2 r2 | Spec input attributes (maxLength, minLength, autocomplete, autocapitalize) unasserted | MEDIUM | test-writer | `tests/e2e/auth.spec.ts` |
| 4.2 r2 | Open GoTrue sign-up bypasses invite → ADR 0019 server-only sign-up | MEDIUM | test-writer → implementer | `config.toml`, `sign-up.ts`, `src/lib/supabase/admin.ts` |
| 4.2 r2 | Sign-in limiter unverified / global bucket → accepted (DL-0011), criterion waived | MEDIUM | owner decision | — |
| 4.1 / 1 | `supabase start` stderr could print local keys | MEDIUM | implementer | `run` |
| 4.1 / 1 | App port bound to `0.0.0.0` | MEDIUM | implementer | `docker-compose.yml` |
| 4.1 / 1 | Supabase CLI ports bound to `0.0.0.0`; CLI 2.121.0 has no loopback option | MEDIUM | technical-writer (documented) | `docs/engineering/local-development.md` |
| 4.1 / 1 | `serverEnv()` untested | MEDIUM | test-writer | `tests/unit/lib/env.test.ts` |
| 4.1 / 1 | Identity barrel re-exports a `server-only` module | MEDIUM → LOW (session) | none — no client consumer yet; revisit in 4.2 | `src/domains/identity/index.ts` |
| 4.1 / 2 | `AGENTS.md` said Node >= 20.9; code pins Node 22 | MEDIUM | technical-writer | `AGENTS.md`, `docs/engineering/local-development.md` |

**Deviations from plan:**

- 4.1: owner approved dependency install for the scaffold (2026-10-15); the protocol does not grant it by default.
- 4.1: Stage 4 split into 4a (toolchain) before Stage 3, so red tests fail on missing behaviour, not a missing runner.
- 4.1: Stage 7 ran before round-2 review, because one round-1 fix was documentation.
- 4.1: `APP_PORT` override added (port 3000 held by an unrelated local container); verified on 3001.
- 4.1: TypeScript 6.0.3 and ESLint 9 (typescript-eslint peer range); `tsx --conditions=react-server` for the
  content check. Recorded in DL-0006.
- 4.1 criteria not ticked: **1** — `./run up` evidenced on this checkout, not on a fresh clone (would collide
  with the running stack); **6** — fonts and tokens evidenced, measured layout shift not (needs a production
  build and a browser run). Owner or 4.8 CI can close both.

**Findings not acted on:**

- 4.1 LOW: identity barrel re-exports a `server-only` loader; client code may only `import type` (DL-0006).
  Decide a client-safe entry in 4.2.
- 4.1 LOW: `config.toml` `site_url` is `127.0.0.1:3000` while the app prints `localhost:${APP_PORT}`; set exact
  redirect URLs in 4.2, no wildcards. Local email+password signup is on by CLI default.
- 4.1 LOW: `test:db` points at `vitest.db.config.ts`, which 4.4 must add with the first `tests/db/`.
- 4.1 LOW: `.env.local` mode 600 only on first creation (`umask`); add `chmod 600`.
- 4.1 LOW: `.gitignore` ignores `.env*.local` only, not `.env` / `.env.production`; gitleaks lands in 4.8.
- 4.1 LOW: gray-matter evaluates `---js` frontmatter; refuse the js engine.
- 4.1 LOW: no duplicate-slug or slug-equals-directory check in the gear loader.
- 4.1 LOW: `db:types` truncates the types file if generation fails; write to temp then move.
- 4.1 LOW: `./run init` runs `db reset` without starting Supabase; document as after `up`.
- 4.1 LOW: `z.url()` accepts any scheme for `SUPABASE_URL`.
- 4.1 LOW: Supabase ports on all interfaces are an accepted local-dev risk (owner sign-off pending, DL-0006);
  Docker Engine `"ip": "127.0.0.1"` is a machine-wide alternative (verification required).
- 4.1 LOW: `npm audit` — moderate `js-yaml` via gray-matter (trusted content only), high `braces` dev-only.

**4.2 quality gates (verifier, 97b2a39):** `./run checks` passed (140/140 unit) · `./run test:db` passed (3/3) ·
`./run test:e2e auth` passed (88/88, phone 390 + laptop 1440) · verifier: all criteria met except rate limit
(waived, DL-0011); red-proof cannot-reach 4/4 and signup-closed 3/3; tablet 768 manual + axe clean; no secret in
client bundles. Markdown lint not run (no repo config until 4.8).

**4.2 deviations from plan:**

- Re-planned mid-run from magic link to username + password + invite code (ADR 0018); magic-link snapshot kept
  on local branch `feat/magic-link-auth` (`962cc8a`).
- Sign-up switched from approach A (`signUp`, anon key) to approach B (admin `createUser`, ADR 0019) after the
  round-1 security review; open GoTrue sign-up disabled.
- Rate-limit acceptance criterion waived by the owner (DL-0011).
- `invite.test.ts` replaced by `safe-equal.test.ts` + `auth-errors.test.ts`; `tests/db/` + `vitest.db.config.ts`
  added for the signup-closed test.
- Cannot-reach E2E tests were not observed red at Stage 3 (Docker crash); the verifier red-proved them at Stage 6.
- `email_exists` unit case added after the fact (coverage, not red-first).
- Blueprint 4.7 amended (owner-approved): hosted sign-up off, server-only service-role key, production
  `signup_disabled` check, `.next/static` key grep.

**4.2 findings not acted on (LOW):**

- Any non-Next rejection in the login form shows the offline notice, including a server throw (scope to fetch
  `TypeError` later).
- Account exists but auto sign-in fails after `createUser` → user sees server error, retry says "unavailable".
- No throttle on invite-code guesses (code is random, ≥16 chars); sign-in timing reveals existing usernames.
- E2E container bind-mount can read `.env.local` (local demo key only; `run` comment overstates the isolation).
- Playwright traces keep typed test credentials (`test-results/`, git-ignored; mind CI artifacts at 4.8).
- `signup-closed` third case asserts only `>= 400`; no `/otp create_user` case.
- Identity README: "revisit in 4.2" client-import note to reword; Rules list split by a blank line.
- Module-level `lastMode` focus state in `LoginForm`; untrimmed invite comparison.
- DL numbering jumps DL-0011 → DL-0015 by design (DL-0012–0014 reserved by the Learn Blueprint).

**PR:** 4.1 — <#1> (draft) · 4.2: #2

---

### 4.3 run

| Subtask | Stage | Agent requested | Actual executor | Skills applied | Round | Result / skip reason |
|---|---|---|---|---|---|---|
| 4.3 | 0 Load | session | session | — | — | Blueprint fixed: 4.1/4.2 merged, 4.3 base `main`, Me shows username (ADR 0018) |
| 4.3 | 2 Design | ui-designer | ui-designer | `ui-implementation`, `writing-lint-clean-markdown` | 1 | `docs/design/specs/4.3-app-shell.md` |
| 4.3 | — Owner | owner | owner | — | — | Approved new dependency `lucide-react` 1.57.0 (2026-10-15, in chat) |
| 4.3 | 3 Tests red | test-writer | test-writer | `e2e-verification` | 1 | `shell.spec.ts`: 26 red (feature missing), 1 green by design (signed-out guard) |
| 4.3 | 4 Build | implementer | implementer | `ui-implementation`, `nextjs-supabase-patterns`, `react-best-practices`, `secure-coding` | 1 | shell 27/27, auth 88/88, checks green |
| 4.3 | 5 Review | code-reviewer | code-reviewer | `code-reviewer` | 1 | 3 MEDIUM, 6 LOW |
| 4.3 | 5 Security | security-auditor | security-auditor | `secure-coding` | 1 | none HIGH/MEDIUM, 2 LOW |
| 4.3 | 5 Rework | test-writer → implementer | test-writer → implementer | `e2e-verification`, `nextjs-supabase-patterns` | 1 | title/copy asserts; 404 `<title>` fixed |
| 4.3 | 5 Re-review | code-reviewer + security-auditor | code-reviewer + security-auditor | `code-reviewer`, `secure-coding` | 2 | clean (LOW only) |
| 4.3 | 6 Test | verifier | verifier | `e2e-verification`, `ui-implementation` | 2 | all criteria met; checks 148, shell 27, auth 88; red-proof 26 red without change |
| 4.3 | 7 Document | technical-writer | technical-writer | `writing-lint-clean-markdown` | 2 | architecture.md, identity README, Blueprint 4.3 What + 4.4 security note |
| 4.3 | 7 Docs review | code-reviewer | code-reviewer | `code-reviewer` §9 | 2 | clean (3 LOW) |

**Revisions:**

- Round 1, MEDIUM (code-reviewer): per-page `<title>`, placeholder copy and not-found copy unasserted →
  `test-writer`, `tests/e2e/shell.spec.ts`.
- Round 1, MEDIUM (code-reviewer): `architecture.md` and identity README not updated → Stage 7 `technical-writer`.
- Round 1, MEDIUM (code-reviewer): `lucide-react` approval unrecorded → recorded above (owner row).
- Round 1 result: new title assertions caught a real defect (404 `<title>` was "Photo Academy") →
  `implementer`, `src/app/(app)/not-found.tsx` renders `<title>` (Next ignores `metadata` on not-found). Shell
  27/27, auth 88/88, checks green.

**Open LOW findings (recorded, not acted on):**

- `src/app/(app)/layout.tsx`: the layout's own `getUser()` redirect has no test (the proxy masks it); carried
  into 4.4 security considerations.
- A session whose email is not `<username>@users.invalid` (account made in Studio) dead-ends on `/login`; fails
  closed. Create accounts only through sign-up (ADR 0019).
- `next.config.ts` `devIndicators: false` hides the dev overlay for everyone; it intercepted the 390 px tab click.
- `shell.spec.ts`: camera test title says "not in the Tab order" but only the keyboard test proves it; 44 px
  check runs at phone width only; no 20-character username truncation case; `laptop` project always skipped.
- `me/page.tsx` renders an empty `h1` if `currentUsername()` were null (layout guards it).
- Identity README intro and the long App shell bullet in `architecture.md` could be tidied.
- `architecture.md` "design phase, nothing built" banner is stale since 4.1 (phase-end sweep).

**Decisions made during execution:** Sidebar/TabBar are server components with one client `ActiveLink`; the
"Up next" slot is not rendered; Me is reached from a top-bar avatar on phone and tablet; the camera uses native
`disabled`; `--surface` token deferred to 4.5. All recorded in `docs/design/specs/4.3-app-shell.md`.

### 4.6 run

| Subtask | Stage | Agent requested | Actual executor | Skills applied | Round | Result / skip reason |
|---|---|---|---|---|---|---|
| 4.6 | 0 Load | session | session | — | — | Base `main`; proxy blocked manifest/sw/icons/offline → owner approved public paths |
| 4.6 | 2 Design | ui-designer | ui-designer | `ui-implementation`, `writing-lint-clean-markdown` | 1 | `docs/design/specs/4.6-offline.md` |
| 4.6 | 3 Tests red | test-writer | test-writer | `e2e-verification` | 1 | manifest unit red (stub), 7 public-path positives red, pwa E2E 18 red (307, no link, no /offline, no SW) |
| 4.6 | 4 Build | implementer (opus) | implementer (opus) | `nextjs-supabase-patterns`, `ui-implementation`, `secure-coding`, `react-best-practices` | 1 | checks 162/162, pwa 18/18 (+12 skipped by design, ×4 stable), auth 88/88 |
| 4.6 | 5 Review | code-reviewer | code-reviewer | `code-reviewer`, `ui-implementation` | 1 | 0 HIGH/MEDIUM, 4 LOW |
| 4.6 | 5 Security | security-auditor | security-auditor | `secure-coding` | 1 | 0 HIGH/MEDIUM, 4 LOW; live traversal probes on `/icons/` blocked |
| 4.6 | 6 Test | verifier | verifier | `e2e-verification`, `ui-implementation` | 1 | 3/4 met: CDP `Page.getInstallabilityErrors` → `[]`; cache holds only `/offline`; red-proof 18 E2E + unit red without change. Owner install not evidenced |
| 4.6 | 7 Document | technical-writer | technical-writer | `writing-lint-clean-markdown` | 1 | architecture, PRD 1, identity README, local-development, spec §10 |
| 4.6 | 7 Docs review | code-reviewer | code-reviewer | `code-reviewer` §9 | 1 | 1 MEDIUM (PRD 1 scope said "app shell cache") |
| 4.6 | 7 Docs rework | technical-writer | technical-writer | — | 2 | PRD 1 scope reworded; spec §10 trimmed |
| 4.6 | 7 Docs re-review | code-reviewer | code-reviewer | `code-reviewer` §9 | 2 | clean |
| 4.6 | Rework (owner) | test-writer → implementer (opus) | test-writer → implementer (opus) | `e2e-verification`, `secure-coding` | 2 | `/icons/` prefix → 4 exact paths; 7 negatives red then green; unit 40/40, checks 169/169, pwa 18/18 |
| 4.6 | Re-review | code-reviewer + security-auditor | code-reviewer + security-auditor | `code-reviewer`, `secure-coding` | 2 | security clean; 1 MEDIUM + 1 LOW Blueprint wording, fixed by session |

**Session defaults taken (owner may override at PR review):** icon is a white Instrument Serif "P" on `#111`;
home-screen label "Academy"; font fetched only at icon generation, no TTF committed; no CSS/font precache (offline
page may render unstyled but stays readable).

**Decisions made during execution:** navigation preload in `sw.js` (Playwright's offline emulation misses
worker-initiated fetches; also faster on weak signal); no `skipWaiting`; `SwRegister` in `src/app/_components/`;
`/offline` reuses `/login`'s frame CSS module.

**Open LOW findings (recorded, not acted on):**

- ~~`public-paths.ts`: `/icons/` prefix admits any future route or file under `/icons/`~~ — closed: narrowed
  to the four exact icon paths (owner-requested rework, below).
- `scripts/generate-icons.tsx`: font URL tracks `main` with no hash check; pin a commit and SHA-256 before rerunning.
- `sw.js`: cache name `offline-v1` is bumped by hand when `/offline` changes.
- `pwa.spec.ts`: username-absent assertions cannot fail until a page renders the username (4.3/4.4); the offline
  heading assertion is the real guard.
- `/offline` imports `/login`'s CSS module; lift to a shared frame when 4.5 touches tokens.
- Pre-existing `npm audit` dev/build-time advisories (eslint-config-next, gray-matter chains); track separately.

### 4.4 run

| Subtask | Stage | Agent requested | Actual executor | Skills applied | Round | Result / skip reason |
|---|---|---|---|---|---|---|
| 4.4 | 0 Load | session | session | — | — | Owner confirmed strongest tier; base `main`; Verify pre-approves `./run db:reset` |
| 4.4 | 2 Design | ui-designer | ui-designer | `ui-implementation`, `writing-lint-clean-markdown` | 1 | `docs/design/specs/4.4-gear-picker.md`; 4 open questions settled with session defaults |
| 4.4 | 3 Tests red | test-writer (opus) | test-writer (opus) | `rls-testing`, `e2e-verification`, `secure-coding` | 1 | RLS 27 red (PGRST205), unit 37 red (not a function), gear E2E 15 red |
| 4.4 | 4a Schema | supabase-migration-engineer | supabase-migration-engineer | `supabase-migrations`, `rls-testing`, `secure-coding` | 1 | `20261015183657_create_profiles.sql`; test:db 30/30 |
| 4.4 | 4b Build | implementer (opus) | implementer (opus) | `nextjs-supabase-patterns`, `secure-coding`, `ui-implementation`, `react-best-practices` | 1 | unit + db green; gear 11/15 (test defect: unscoped alert locator) |
| 4.4 | 4c Tests fix | test-writer (opus) | test-writer (opus) | `rls-testing`, `e2e-verification`, `secure-coding` | 1 | locator scoped; A2 test for `currentGearProfile` red-proven by mutation; checks 219, gear 15/15 |
| 4.4 | 5 Review | code-reviewer | code-reviewer | `code-reviewer`, `ui-implementation`, `rls-testing` | 1 | 3 MEDIUM, 6 LOW |
| 4.4 | 5 Security | security-auditor | security-auditor | `secure-coding`, `supabase-migrations`, `rls-testing` | 1 | 0 HIGH/MEDIUM, 3 LOW |
| 4.4 | 5 Rework | supabase-migration-engineer → implementer (opus) → test-writer (opus) | same | `supabase-migrations`, `nextjs-supabase-patterns`, `e2e-verification` | 1 | backfill, column select grant, file tracing, save-error + no-JS E2E |
| 4.4 | 5 Re-review | code-reviewer + security-auditor | same | `code-reviewer`, `secure-coding`, `supabase-migrations` | 2 | clean (LOW only) |
| 4.4 | 6 Test | verifier | verifier | `e2e-verification`, `rls-testing`, `ui-implementation` | 2 | 6/6 met; db 31/31, checks 219, full E2E 150 passed; red-proof: no migration → 28 RLS red, src reverted → 42 unit + 17 E2E red |
| 4.4 | 7 Document | technical-writer | technical-writer | `writing-lint-clean-markdown` | 2 | data-model.md created; identity README, local-development, deployment, docs map, spec §4, 4.4 spec §9 |
| 4.4 | 7 Docs review | code-reviewer | code-reviewer | `code-reviewer` §9 | 2 | clean (1 LOW) |

**Revisions:**

- Round 1, MEDIUM (code-reviewer): no backfill for accounts created before the migration →
  `supabase-migration-engineer`, migration (unapplied outside local, edited in place).
- Round 1, MEDIUM (contract, from security LOW): table-level `select` grant means future columns are readable,
  contradicting "column grants fail closed for every future column" → column-scoped select grant, same migration.
- Round 1, MEDIUM (code-reviewer): `/me` reads `content/gear` at runtime; Vercel file tracing may omit it →
  `implementer`, `next.config.ts` `outputFileTracingIncludes` (production check owed at 4.7 preview).
- Round 1, MEDIUM (code-reviewer): save-error and no-JS states untested → `test-writer`, `tests/e2e/gear.spec.ts`.
- Round 1 results: migration backfill (idempotent, proven in a rolled-back transaction) and column-scoped select
  grant (future column → 42501, proven); test:db 31/31. `outputFileTracingIncludes` for `/me`; production build
  `me/page.js.nft.json` lists both gear profiles. Save-error and no-JS E2E added, red-proven by 3 mutations; load
  error skipped (no seam without src change or service role in e2e). Gear 17/17, checks 219/219.

**Open LOW findings (recorded, not acted on):**

- `tests/db/helpers.ts` `admin()` does not refuse a non-local `SUPABASE_URL`; add a local-host guard (security).
- `GearPicker.tsx` maps every rejected action call to the offline message, including a server 500.
- Migration CHECK has no length bound (the action caps at 64); `select('*')` RLS test passes with table grants too.
- No test that `private.handle_new_user()` is not callable by API roles (catalog-verified only); backfill
  verified manually in a rolled-back transaction.
- Load-error E2E is a `test.skip` (no seam); production file tracing for `/me` owed at the 4.7 preview.
- Me makes two `getUser()` calls (username + gear); test users are not cleaned up; identity README cosmetic nits.

**Decisions made during execution:** two submit buttons with `aria-pressed` (no Save button, works without JS);
options show icon + name only (no new content field); Gear section capped at 560 px; slug format
`^[a-z0-9]+(-[a-z0-9]+)*$` in the DB, allowlist in the action; select granted per column; backfill folded into the
unapplied migration; `outputFileTracingIncludes` for `/me`. Spec §10 records the session defaults.

### 4.5 run

| Subtask | Stage | Agent requested | Actual executor | Skills applied | Round | Result / skip reason |
|---|---|---|---|---|---|---|
| 4.5 | 0 Load | session | session | — | — | Owner confirmed strongest tier ("start 4.5"); base `main`; select grant added to What (4.4 grants per column) |
| 4.5 | 2 Design | ui-designer | ui-designer | `ui-implementation`, `writing-lint-clean-markdown` | 1 | `docs/design/specs/4.5-appearance.md`; session defaults: `--accent-*` tokens, dark `--muted #9a9a9a` / `--line #2e2e2e`, swatch names |
| 4.5 | 3 Tests red | test-writer (opus) | test-writer (opus) | `rls-testing`, `e2e-verification`, `secure-coding` | 1 | RLS 29 red (42703 / PGRST204 columns missing); unit 112 red (modules missing, dark block absent); appearance E2E 16 red (no region); gear + shell tests updated red-first |
| 4.5 | 4a Schema | supabase-migration-engineer | supabase-migration-engineer | `supabase-migrations`, `rls-testing`, `secure-coding` | 1 | `20261015192357_add_profile_theme.sql`; test:db 59/59 |
| 4.5 | 4b Build | implementer (opus) | implementer (opus) | `nextjs-supabase-patterns`, `secure-coding`, `ui-implementation`, `react-best-practices` | 1 | unit 338/338; full E2E 163/166 (stale shell test) |
| 4.5 | 4c Tests | test-writer (opus) | test-writer (opus) | `e2e-verification` | 1 | shell test updated; theme-color test red-proven by mutation; lint fixed |
| 4.5 | 4d Investigate | implementer (opus) | stopped, then self | — | 1 | Saves stalled under load: app container OOM-killed (long-running Turbopack dev server). Restarted via `./run up`. Session (`self`, owner asked for speed) added `verifiedUser()` so readers share one `getUser` per request. gear + appearance 34/34 |
| 4.5 | 5 Review | code-reviewer | code-reviewer | `code-reviewer`, `ui-implementation` | 1 | 0 HIGH/MEDIUM code; docs pending; 2 LOW |
| 4.5 | 5 Security | security-auditor | security-auditor | `secure-coding`, `supabase-migrations` | 1 | 0 HIGH/MEDIUM; 1 LOW |
| 4.5 | 6 Test | verifier | verifier | `e2e-verification`, `rls-testing` | 1 | 4/4 met; db 59/59, checks 338, full E2E 167 passed; red-proof: no migration → 29 RLS red, src reverted → 112 unit red |
| 4.5 | 7 Document | technical-writer | technical-writer | `writing-lint-clean-markdown` | 1 | data-model, DL-0009, visual-direction, ui-implementation skill, identity README, architecture, local-development |
| 4.5 | 7 Docs review | code-reviewer | code-reviewer | `code-reviewer` §9 | 1 | clean (3 nits) |

**Open LOW findings (recorded, not acted on):**

- `AppearancePicker.tsx`: optimistic `dataset` write takes the submitted value without an allowlist check (values
  come from fixed buttons; server rejects others and the client reverts).
- Root layout `getUser` is a second Auth round trip per navigation on top of `src/proxy.ts` (cost of no-flash
  rendering); every route is now dynamic.
- `THEME_COLOR` in `layout.tsx` duplicates the `--bg` hexes (test-guarded).
- Process: the implementer ran `docker compose restart app` (local app container only) outside `./run`.
- Dev server memory grows under load (883 MiB → 2.7 GiB over one full E2E run); restart with `./run up` if it stalls.

### 4.8 run

| Subtask | Stage | Agent requested | Actual executor | Skills applied | Round | Result / skip reason |
|---|---|---|---|---|---|---|
| 4.8 | 2 Design | ui-designer | skipped | — | — | No user-visible change |
| 4.8 | 3 Tests red | test-writer | session | `e2e-verification` | 1 | `check-links.test.ts` red (module missing); `baseline.spec.ts` covers shipped flows, red-first is "workflow absent" |
| 4.8 | 4 Build | implementer | session | `writing-lint-clean-markdown` | 1 | `ci.yml`, `dependabot.yml`, `.markdownlint-cli2.jsonc`, `run` CI mode + `db:rls-check` + `docs:check`, `scripts/check-links.ts` |
| 4.8 | — Owner | owner | owner | — | — | Approved pinned `npx markdownlint-cli2@0.23.3` (no `package.json` change) and push + draft PR (2026-10-15, in chat) |
| 4.8 | 5 Review | code-reviewer, security-auditor | both | `secure-coding` | 1 | No HIGH; code MEDIUM (`decodeURIComponent` crash) fixed + test; LOWs below |
| 4.8 | 6 Test | verifier | session + CI | `e2e-verification` | 1 | See gates |

**Gates (local):** `./run checks` 229/229 unit · `./run docs:check` 0 broken links, 0 lint issues · `./run db:rls-check`
green · `./run test:e2e baseline` 2/2 (390 + 1440, axe) · `./run test:db` 30/31: the one failure is 4.5's theme
columns already applied to the shared local DB, not this branch (CI starts a clean DB).

**Red proofs (CI, PR #7):** scratch commit `60137a1` (migration disabling RLS on `profiles`) → `db:rls-check`
failed with `RLS disabled on public table(s): profiles`, exit 1
(run 38798437464); scratch commit
`1eaa1e3` (broken link) → `docs:check` failed with `1 broken relative link(s)`, exit 1
(run 38797364900). Lint red proved locally
with the same command: a bare URL → `MD034/no-bare-urls`, exit 1. gitleaks passed on run 38798437464 after
`pull-requests: read` was added. Both scratch changes were reverted in the next commit.

**Gates (CI, PR #7, `2e47d1e`):** all green: `checks` 44 s (229 unit, 0 broken links, 0 lint issues),
`secrets` 7 s, `db-and-e2e` 2 min 41 s (`db:rls-check` green, `test:db` 31/31, `test:e2e baseline` 2/2 with axe;
run 38800970889). Closes 4.1's open
criterion 1 in part: a fresh checkout runs `./run up` (CI mode) and every gate.

**Deviations from plan:**

- The existing docs failed the new lint (229 issues). Fixed with `markdownlint-cli2 --fix` (whitespace), `text`
  fence languages and trailing colons on bold labels. ADRs 0001–0019 are ignored instead of edited (ADRs are never
  edited); new ADRs are linted.
- Link check is a small script (`scripts/check-links.ts`) instead of a link-checker dependency, so it runs the
  same locally and in CI.
- Owner cut CI time (2026-10-15, in chat): CI ran only `baseline.spec.ts`; superseded by ADR 0022 (CI runs the full
  suite only on PRs labelled `e2e`). The DB/E2E workflow (`db-e2e.yml`) skips docs-only changes. A full run took 5 min 5 s before. Feature specs stay a local gate per
  subtask. The third cut, `supabase start -x` for unused services, hung `./run up` for more than 7 min in CI
  (72 s without it) and was reverted.

**Findings not acted on (LOW):**

- `db:rls-check` covers tables only; a `public` view without `security_invoker` or a materialized view would pass.
  None exist today.
- In CI, Playwright runs on the host and can read `.env.local` (local demo service-role key on a throwaway
  runner); locally it runs in a container that gets only `INVITE_CODE`. Accepted.
- Link check: targets with parentheses or spaces are not parsed; `#fragments` are not checked.
- No Playwright artifact upload, so CI-only E2E failures are debugged from the log alone (traces hold test
  credentials).
- `npm audit`: moderate `sprintf-js` via gray-matter (trusted content only); Dependabot tracks it.

### 4.9 run

**Dropped E2E assertions.** Every assertion removed from the pre-ADR 0022 specs, by where its coverage went.

Covered by an existing unit test:

- 72-character password: `credentials.test.ts`.
- Invalid usernames: `username.test.ts`.
- 9 and 73-character passwords: `credentials.test.ts` and `sign-up.test.ts`.
- New account has no gear: `current-gear-profile.test.ts`.
- Gear slugs save: `parse-gear-profile.test.ts` and `update-gear-profile.test.ts`.
- Refused saves: `update-gear-profile.test.ts` and `update-appearance.test.ts`.
- Default Ink and System: `theme.test.ts`.
- AA contrast: `tokens-contrast.test.ts`.
- Manifest fields: `manifest.test.ts`.
- Public paths and `/auth/confirm`: `public-paths.test.ts`.

Moved to new unit tests (`tests/unit/identity/sign-up.test.ts`, `sign-in.test.ts`, `tests/unit/app/logout-route.test.ts`):

- Invite: wrong, empty, stranger.
- Taken username in another case.
- All field errors before the invite check.
- Sign-in: case-insensitive, generic failure, username kept, malformed, empty, `next` ignored.
- Logout: same-origin POST, foreign-origin 403, no GET.

Dropped, UI state with no unit seam (no component tests):

- Password cleared after a failed sign-in.
- Mode-switch focus and the Show toggle.
- Gear and Appearance revert on refuse or offline.
- "Saved" copy beyond the smoke.
- Re-pick says Saved.
- Login, `/offline` copy and form attributes.
- Sign-up offline notice and the `navigator.onLine` variant.
- `aria-current` on one nav item.
- Nav labels and the sidebar-vs-tab-bar layout.

Dropped, measured by hand by the verifier:

- Target sizes, the Appearance width, Try again 44 px.

Dropped, redundant:

- Per-path redirects.
- Logged-out never sees the shell.
- No email shown.
- Appearance-instead-of-placeholder.
- Sign-in focus and Enter variants.
- Failed-notice axe.
- The empty load-error skip.

**Run (4.9):** test-writer mapped and built the trim (characterisation: written after the behaviour existed);
code-reviewer: 0 HIGH/MEDIUM, no security or privacy check lost. Gates: `./run checks` 382/382 (34 new unit tests,
red-proven by mutation: invite check removed → 2 fail; `next` honoured → 1; no lower-casing → 1; logout GET → 1;
origin check removed → 5); full `./run test:e2e` 19 passed, 7 skipped by design, 49 s (was about 90 definitions).

**Open LOW findings (recorded, not acted on):** signed-out redirect checked only for `/learn` (proxy has no unit
test); no "no email on Me" assertion; dark Vermilion and dark signed-in screens not axe-checked in a browser.

### 4.7 run

| Subtask | Stage | Agent requested | Actual executor | Skills applied | Round | Result / skip reason |
|---|---|---|---|---|---|---|
| 4.7 | 0 Load | session | session | — | — | Base fixed to `main` (#6, #13); branch renamed `claude/keepalive-deploy-7f97d8` → `feat/keepalive-deploy`; fast-forwarded to `main` (ADR 0022); criteria amended for new Supabase API keys, no R2, legacy-key disable |
| 4.7 | 2 Design | ui-designer | skipped | — | — | No user-visible change |
| 4.7 | 3 Tests red | test-writer | test-writer | `secure-coding`, `nextjs-supabase-patterns`, `rls-testing` | 1 | 29 unit red (modules missing, old env names) |
| 4.7 | 4 Build | implementer | implementer | brief only (did not read skills) | 1 | unit 394/394; test:db 59/59 with `sb_publishable_` / `sb_secret_` keys (admin `createUser` with `sb_secret`) |
| 4.7 | 5 Review | code-reviewer | code-reviewer | `code-reviewer` | 1 | 0 HIGH/MEDIUM; 8 LOW |
| 4.7 | 5 Security | security-auditor | security-auditor | `secure-coding` | 1 | 0 HIGH/MEDIUM; 2 LOW |
| 4.7 | 1 Think | architect | architect | — | 1 | Session measured: anon `profiles` read → 42501 is a rollback, absent from `pg_stat_statements`, so may not count as activity. Recommends anon-only `public.keepalive()`; owner approved B |
| 4.7 | 3 Tests red | test-writer | test-writer | `rls-testing` | 2 | `tests/db/keepalive.test.ts` 2 red (PGRST202); route unit 2 red |
| 4.7 | 4 Schema | supabase-migration-engineer | supabase-migration-engineer | `supabase-migrations`, `rls-testing`, `secure-coding` | 2 | `20261015210108_add_keepalive_function.sql`, applied with `migration up --local`; types regenerated; test:db 61/61; rls-check pass |
| 4.7 | 4 Build | implementer | implementer | `nextjs-supabase-patterns`, `secure-coding` | 2 | route calls `rpc('keepalive')`; checks 399/399; cron 35/35 |
| 4.7 | 5 Re-review | code-reviewer + security-auditor | code-reviewer + security-auditor | `code-reviewer`; `secure-coding`, `supabase-migrations` | 2 | 0 HIGH/MEDIUM; 3 + 2 LOW |
| 4.7 | — Merge | session | session | — | 2 | Merged `origin/main` (4.9 #14, Learn #15/#16, eslint #9); Blueprint conflict resolved (both run blocks kept); checks 433/433 |
| 4.7 | 6 Test | verifier | verifier | `e2e-verification`, `rls-testing` | 2 | 4 met locally, 6 owner-hosted not evidenced; checks 433, cron 35, db 61, rls-check pass; red-proof: route removed → 19 red; local build `.next/static` has no `sb_secret_` and no local secret value; `/me` trace includes `content/gear` |
| 4.7 | 7 Document | technical-writer | technical-writer | `writing-lint-clean-markdown` | 2 | deployment.md (key choice, keep-alive, owner checklist a–i), local-development, data-model, architecture, identity README, DL-0016 |
| 4.7 | 7 Docs review | code-reviewer | code-reviewer | `code-reviewer` §9 | 2 | 1 MEDIUM (no `supabase login` before `link`) + 4 LOW → fixed; re-review clean |
| 4.7 | 7 Docs re-review | code-reviewer | code-reviewer | `code-reviewer` §9 | 2 | clean; docs:check 0 issues |

**Revisions:**

- Round 2 (scope, owner decision B): keep-alive read changed from a denied `profiles` read to
  `public.keepalive()` (anon-only `select 1`) → `supabase-migration-engineer`, new migration; `implementer`,
  `route.ts`. Reviewer LOWs folded in (cheap): catch-branch test, duplicate case, failure log with code only,
  comment wraps.
- Docs round (shared cap): MEDIUM `deployment.md` step b lacked `supabase login` → `technical-writer`; LOWs
  folded in ("if present", architecture label, step d and step i verification notes).

**Open LOW findings (recorded, not acted on):**

- `route.ts`: `serverEnv()` runs before the auth check, so a broken env gives 500, not 401 (fail-closed, no leak).
- `keepalive()` must stay `security invoker` with a constant body; only review guards that (no catalog test
  through publishable-key clients). Hosted `proacl` may differ from local: owner checks after `db push`.
- Old Vercel variables stay stored until the owner deletes them (checklist step a).
- Skills and agent prompts still say "anon key" as generic wording (`rls-testing`, `secure-coding`,
  `code-reviewer`, `.claude/agents/{code-reviewer,test-writer}.md`); the superseded Foundation plan keeps old names.

**Decisions made during execution:** env names follow Supabase's new keys (DL-0016); keep-alive calls an
anon-only `public.keepalive()` instead of a denied table read (owner option B, DL-0016); cron daily at 06:00 UTC;
200 body `ok`, 502 body `keep-alive failed`, failure log carries the error code only.

**Unticked, owner-hosted:** sign-up 422, Vercel secret variable, production `createUser` smoke, production gear
and theme on phone and laptop, legacy-key disable, cron trigger and day-8 check. Steps a–i in
[deployment.md](../../engineering/deployment.md#owner-checklist-for-47).

## Appendix

### Planning record

| Step | Agent requested | Actual executor | Notes |
|---|---|---|---|
| 1–3 Dissect / Brainstorm / Analyse | architect | architect (opus) | Seven questions: `./run` + Compose, R2, shared kernel, theme rendering, profile scope, slicing, risks |
| Investigation | Explore | skipped | Greenfield repo — no code paths to trace; docs read directly by the architect |
| 4–5 Decide / Decompose | — | self (session) | Accepted the architect's recommendations; wrote this Blueprint |

### Analysis summary

| Question | Options | Chosen | Reversibility |
|---|---|---|---|
| Reach Supabase from the app container | `host.docker.internal:54321` · CLI docker network | host.docker.internal | Easy |
| R2 in Foundation | none · env names only · MinIO | none (dev bucket later) | Easy |
| Shared infrastructure | `src/lib` · `identity/server` · `src/platform` | `src/lib` (ADR 0016) | Easy |
| Theme without flash | profile SSR · cookie mirror · inline script | profile SSR | Easy |
| Profiles scope | full row · columns per PRD | columns per PRD | Easy now, Hard in prod |
