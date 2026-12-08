# Admin: user management — Task Blueprint

> **Type:** Task Blueprint (AI-Assisted Development Methodology)
> **Created:** 2026-10-19
> **Status:** Completed
> **PRD:** [docs/prd/08-admin.md](../../prd/08-admin.md)

## 1. Problem Statement

The owner manages accounts in the Supabase dashboard: forgotten passwords, removing a friend, renaming. PRD 8 moves
this into `/admin/users`: list, create, reset password, rename, disable or enable, and delete with every owned row
and R2 object. Invite-code sign-up stays.

### Constraints

- Privacy lives in RLS (ADR 0004, 0009); no policy is widened. Each new function ships with an RLS test: admin can,
  non-admin cannot, anon cannot (ADR 0022).
- Service-role use is limited to sign-up today ([ADR 0019](../../adr/0019-server-only-sign-up.md), secure-coding
  R9, AGENTS.md). Any new use needs a new ADR the owner approves before code.
- Usernames are never stored; they are derived from `auth.users.email` (`<u>@users.invalid`) everywhere, so a rename
  needs no data migration.
- Every foreign key to `auth.users` is `on delete cascade`; nothing blocks `deleteUser`. A deleted Board creator's
  Boards cascade away for every member; other members' Shots survive (their links go).
- R2 stays private; objects live at `u/<owner>/<shot>/{full,thumb}` (ADR 0020). `r2.ts` has no list operation.
- Owner decision (2026-10-19): up to one hour of residual access after Disable is acceptable (access token
  `jwt_expiry = 3600`). No session revocation, no ban check in RLS.
- Admin accounts (`profiles.is_admin`) cannot be disabled or deleted; enforced on the server.
- Phone (390 px) and laptop (1440 px), keyboard, WCAG 2.2 AA; C1 Editorial visual direction.

### Prior Art

- `/admin/reports` (E4): `isAdmin()` gate with `notFound()`, `resolve_shot_reports` definer RPC with `42501` first,
  route composes identity and shots ([DL-0036](../../ai-methodology/decision-log.md)). Blueprint
  [261016e_community.md](../completed/261016e_community.md).
- `identity/server/sign-up.ts`: `createUser`, `parseUsername`, `passwordProblem`, `signUpErrorMessage`.
- `shots/server/delete-shot.ts`: R2 before row, 404 counts as deleted, retry-safe.
- Migration template: `supabase/migrations/20261017122721_admin_review.sql`; test template
  `tests/db/admin-review-rls.test.ts` (`makeAdmin()`).

## 2. Decision Summary

**Chosen approach:** Writes through a narrow identity admin module using the service-role client; every read
through `is_admin`-gated definer RPCs under the admin's own session; delete purges R2 keys derived from
`upload_grants`, then calls `deleteUser`, composed by a route-level server action.

**Rationale:** No service role on any read, so AGENTS.md's read rule stands and the database stays the gate for
everything except the four Auth write calls. `upload_grants` is permanent and every PUT needs a grant, so it lists
every object the app wrote, without an R2 list call or a hosted token change.

**Reversibility:** Moderate for the code and functions (additive migration, one module). Hard for each executed
delete: account and R2 objects are gone for good.

**Human discussion required before implementation:** Yes — service-role use, migrations, auth handling and an
irreversible R2 purge are on the strongest-tier list.

**Rejected alternatives:**

- `auth.admin.listUsers` for the list — rejected: the service role would answer a read request (AGENTS.md) and
  pulls full auth records into the server.
- Definer SQL writing `auth.users` directly (password, ban, delete) — rejected: bypasses GoTrue hashing,
  `auth.identities` sync and sessions.
- ListObjectsV2 by prefix `u/<owner>/` — rejected: needs a new signed list call and possibly a hosted R2 token
  change, and its authorisation would rest on app code only (R2 credentials reach every prefix).
- Keeping a deleted user's Shots as "Former member" — rejected with the owner (2026-10-19): Disable covers "keep";
  ownerless Shots would need new policies everywhere.

**Decision record:** new ADR `docs/adr/0040-admin-account-management.md` (amends 0019), plus `DL-0056` (one-hour
residual access after Disable) and `DL-0057` (delete composed at the route, purge from `upload_grants`).

**Unresolved risks:**

- Does `getUser()` reject a banned user's still-valid access token? — mitigation: A2's first red test against the
  local stack answers it; if not, Disable still blocks sign-in and refresh, within the accepted hour.
- A large account (thousands of grants) could exceed the function timeout during purge — mitigation: parallel
  batches, retry-safe; verify with a seeded 2,000-grant user in A4.
- A future orphan sweep that prunes grants before objects would blind the purge — mitigation: the ADR forbids it.
- `auth.users` column names (`last_sign_in_at`, `banned_until`) can change on a Supabase upgrade — mitigation: the
  RLS test reads them, so an upgrade fails the gate.
- GDPR erasure obligations are not concluded here (verification required; Privacy to confirm if it ever applies).

## 3. Learner journey

The "learner" here is the owner as admin, plus one friend.

1. Owner opens Me on the laptop and sees "Manage users" under the Review reports link. *(A3)*
2. `/admin/users` lists every account: Username, Admin badge, Active or Disabled, Joined, Last sign-in, Shots. *(A3)*
   A friend who opens `/admin/users` gets the normal 404. *(A3)*
3. Owner clicks "Create account", types `maria` and a password, sees "Account created" and the row appears. Owner
   sends the details to Maria privately; Maria signs in on her phone. *(A2, A3)*
4. Maria forgets her password. Owner opens her row, "Reset password", types a new one; the old one stops working. *(A2,
   A3)*
5. Owner renames `maria` to `maria_k`; Boards and Friends show `maria_k` at once; she signs in as `maria_k`. *(A2, A3)*
   "Now what?" — Maria must be told her new username; the success line says so. *(A3 copy)*
6. Owner disables Nikos. Nikos cannot sign in; his open app sends him to `/login` within the hour. His Shots stay. Owner
   enables him again. *(A2, A3)*
7. Owner deletes a test account: the dialog names N Shots and N Boards that go, asks for the username, then the row
   disappears and the photos are gone. *(A4)*
8. On `apo`'s own row there is no Disable or Delete control; a forged request is refused. *(A2, A4)*
9. Phone: the same flows work at 390 px; the list becomes stacked rows. *(A3, A5)*

Out of scope (PRD 8): second admin, audit log, forced password change, self-service delete or reset.

## 3a. Context for Agents

**Required reading before implementation:**

| Category | Documents |
|---|---|
| Product | PRODUCT.md, docs/prd/08-admin.md |
| Decisions | ADR 0009, 0014, 0018, 0019, 0020, 0032, the new ADR 0040; DL-0036 |
| Engineering | docs/engineering/data-model.md (Admin review E4, profiles, upload_grants), architecture.md, practices.md, glossary.md |
| Design | docs/design/visual-direction.md |
| Standards | AGENTS.md |

**Key patterns to follow:**

- Admin page gate and composition — `src/app/(app)/admin/reports/page.tsx`
- Gated definer RPC — `supabase/migrations/20261017122721_admin_review.sql`
- Server action shape `(prev, formData)`, Zod, error-code mapping — `src/domains/shots/server/admin-review-action.ts`
- Username and password rules — `identity/domain/username.ts`, `identity/domain/credentials.ts`, `auth-errors.ts`

**Key files in the codebase:**

- `src/lib/supabase/admin.ts` — service-role client; second importer after this work
- `src/domains/identity/server/is-admin.ts` — caller admin check
- `src/domains/shots/server/r2.ts`, `delete-shot.ts` — R2 remove, order
- `tests/db/helpers.ts`, `tests/db/admin-review-rls.test.ts` — `makeUser`, `makeAdmin`
- `tests/unit/identity/sign-up.test.ts`, `tests/unit/shots/support.ts` — admin-client and R2 mocks

## 4. Subtasks

### 4.0 ADR and decision records

**What:** `docs/adr/0040-admin-account-management.md` (amends 0019) and its README row; DL-0056 and DL-0057; point
AGENTS.md "Service-role key" bullet, secure-coding R9 and nextjs-supabase-patterns at ADR 0040. The
`src/lib/supabase/admin.ts` doc comment moves to 4.2 (it changes with the code; keeps 4.0 docs-only). ADR 0040 permits: `auth.admin.createUser`, `updateUserById` (password,
email, `ban_duration` only) and `deleteUser`, from `src/domains/identity/server/admin-accounts.ts` (`server-only`,
not exported beyond the actions), each call after `getUser()` and an `is_admin` check on the caller in the same
request; disable and delete after an admin-target refusal through a gated RPC. Forbids: any service-role read or
write of `public` tables, `listUsers`, `getUserById`, use from routes or other contexts, logging passwords or
tokens, pruning `upload_grants` while their objects can exist.

**Verify:** `./run checks` (markdown lint clean); owner approves ADR 0040.

**Required skills:** Documentation, Architecture

**Agent:** technical-writer

**Branch:** `docs/adr-0040-admin-accounts`

**Base:** `main`

**Status:** merged — #138

**Acceptance criteria:**

- [x] ADR 0040 states permitted calls, call site, checks and forbidden uses as above, with Status Proposed until the
      owner accepts it.
- [x] ADR README row; DL-0056 and DL-0057 appended; AGENTS.md and both skills link ADR 0040.
- [x] PRD 8 linked from the docs map (`docs/README.md`, "01 Foundation to 08 Admin").

**Design spec:** none — docs only.

**Docs to update (ADR 0015):** as in What.

**Context pointers:** ADR 0019, secure-coding SKILL.md R9, this Blueprint §2.

**Testing requirements:** none — docs only (fast lane).

**Security considerations:** the ADR is the control; the code-reviewer and security-auditor check every later
subtask against it.

---

### 4.1 Admin read functions (migration + RLS tests)

**What:** one migration via `./run db:migration admin_accounts`:

- `public.admin_accounts()` — `security definer`, `search_path = ''`, `42501` unless `private.is_admin()`; returns
  `user_id`, `username` (from `email`, `users.invalid` guarded), `created_at`, `last_sign_in_at`, `banned_until`,
  `is_admin`. Nothing else from `auth.users`.
- `public.admin_target_is_admin(p_user_id uuid)` — same gate; `boolean`.
- `public.admin_shot_counts()` — same gate; `owner_id`, count from `shots`.
- `public.admin_boards_created(p_user_id uuid)` — same gate; count from `boards` where `owner_id`.
- `public.admin_upload_grant_ids(p_user_id uuid)` — same gate; `shot_id` set from `upload_grants`.
- Execute revoked from `public`, `anon`; granted to `authenticated`. Regenerate types (`./run db:types`).

**Verify:** `./run test:db` (new `tests/db/admin-accounts-rls.test.ts` green, all existing green).

**Required skills:** Database & RLS, Test Generation

**Agent:** supabase-migration-engineer

**Branch:** `feat/admin-accounts-db`

**Base:** `main` (after 4.0 merges)

**Status:** merged — #142

**Acceptance criteria:**

- [x] Each function returns data for an admin caller and raises `42501` for a non-admin and for anon.
- [x] `admin_accounts` returns no column beyond the six listed (no `encrypted_password`, no `raw_*_meta_data`).
- [x] Counts and grant ids match seeded data for two users and never mix them.
- [x] No existing policy or grant changes; existing `test:db` stays green.

**Design spec:** none — no UI.

**Docs to update (ADR 0015):** `docs/engineering/data-model.md` — new "Admin accounts (PRD 8)" section; identity
README owned functions.

**Context pointers:** `20261017122721_admin_review.sql`, `tests/db/admin-review-rls.test.ts`, supabase-migrations
SKILL.md.

**Testing requirements:**

- Positive: admin reads all five.
- Negative: non-admin and anon get `42501` from each; a user cannot flip `is_admin` (existing test still green).
- Red first: functions do not exist.
- RLS: `profiles`, `shots`, `boards`, `upload_grants` reached only through the definer functions.
- E2E: none.
- Contract: `admin_accounts` row shape pinned by the RLS test and the regenerated types A2/A3 compile against.

**Security considerations:** definer functions read `auth.users`; the column list is the exposure boundary; empty
`search_path`; gate first so a non-admin learns nothing.

---

### 4.2 Admin account actions (identity server)

**What:** `src/domains/identity/server/admin-accounts.ts` (`server-only`): `createAccount`, `resetPassword`,
`renameAccount`, `disableAccount`, `enableAccount`, each `'use server'` `(prev, formData)` action: `getUser()`,
`isAdmin()`, Zod, then the `auth.admin.*` call. Disable calls `admin_target_is_admin` first and refuses an admin.
Reuse `parseUsername`, `toAuthEmail`, `passwordProblem`, `signUpErrorMessage` (move `PASSWORD_ERRORS` to
`domain/`). Domain types `AdminActionState` and copy in `identity/domain/admin-accounts.ts`. `listAccounts()` reads
`admin_accounts()` with the caller's client. Export through `identity/index.ts`. Update the `src/lib/supabase/admin.ts` doc comment to cite ADR 0040.

**Verify:** `./run test tests/unit/identity` and `./run test:db` (ban behaviour test).

**Required skills:** Implementation, Security Review, Test Generation

**Agent:** implementer (strongest tier: service-role and auth handling)

**Branch:** `feat/admin-account-actions`

**Base:** `feat/admin-accounts-db`

**Status:** merged — #143

**Acceptance criteria:**

- [x] Every action returns `not_admin` for a non-admin or signed-out caller before the admin client is created (unit
      test per action asserts the admin client mock was never called).
- [x] Create: valid input creates an account that can sign in; taken, invalid username or weak password return the
      sign-up copy.
- [x] Reset: old password fails, new works (local stack).
- [x] Rename: sign-in works with the new username only; `board_member_names` returns it; a taken name returns
      "taken".
- [x] Disable refuses an admin target; on a normal user sign-in fails, and the test records whether `getUser()`
      rejects the existing token (answers the open risk; result goes into DL-0056).
- [x] Enable restores sign-in.
- [x] No password or token appears in any log call (unit test spies on `console`).

**Design spec:** none — no UI in this subtask.

**Docs to update (ADR 0015):** identity README exports; architecture.md admin section.

**Context pointers:** ADR 0040, `sign-up.ts`, `admin-review-action.ts`, `tests/unit/identity/sign-up.test.ts`.

**Testing requirements:**

- Positive: admin performs each action.
- Negative: non-admin, signed out, malformed FormData, admin target for disable.
- Red first: module does not exist.
- RLS: none new (A1 covers the functions).
- E2E: none (A5).
- Contract: action state union consumed by A3's UI; pinned by a shared domain type.

**Security considerations:** caller check in the same request as each Auth call; Zod on every field; passwords
never echoed back or logged; generic error copy.

---

### 4.3 `/admin/users` page and action UI

**What:** `src/app/(app)/admin/users/{page,loading,error}.tsx` (thin: `isAdmin()` → `notFound()`, compose
`listAccounts()` with shots' `adminShotCounts()`); identity `ui/` `AccountList`, `CreateAccountForm`, per-row
`ResetPasswordForm`, `RenameForm`, `DisableToggle` (no Disable on admin rows); "Manage users" link on `/me` for
admins.

**Verify:** `./run checks`; verifier checks 390 px and 1440 px, keyboard, axe.

**Required skills:** UI Implementation, Implementation, Test Generation

**Agent:** implementer

**Branch:** `feat/admin-users-page`

**Base:** `feat/admin-users` (integration branch, owner 2026-10-19)

**Status:** merged — #147

**Acceptance criteria:**

- [x] Non-admin and signed-out get 404 (route unit test, mirrors `admin-review-route.test.ts`).
- [x] List shows Username, Admin badge, Active or Disabled, Joined, Last sign-in, Shots, sorted by username.
- [x] Each form shows pending, success and error states in a live region; rename success says to tell the user their
      new username.
- [x] Admin rows show no Disable or Delete control.
- [x] Phone stacked rows at 390 px, table at 1440 px; keyboard and axe clean.

**Design spec:** `docs/design/specs/A3-admin-users.md`, by `ui-designer`, from `/admin/reports` as precedent.

**Docs to update (ADR 0015):** identity README; architecture.md routes; glossary "Admin" (adds user management,
Disabled).

**Context pointers:** `src/app/(app)/admin/reports/`, visual-direction.md, ui-implementation SKILL.md.

**Testing requirements:**

- Positive: list renders seeded rows; forms post the right action.
- Negative: non-admin 404; failed read renders `error.tsx`, never an empty list.
- Red first: route does not exist.
- E2E: none (A5).
- Contract: `admin_shot_counts` via shots export; pinned by a route unit test with both mocks.

**Security considerations:** password fields `type="password"`, `autocomplete="new-password"`; nothing secret in
URLs; the gate is the actions and RPCs, the page check only hides.

---

### 4.4 Delete account

**What:** shots exports `purgeOwnerObjects(ownerId)` (server-only): ids from `admin_upload_grant_ids` with the
caller's client (non-admin gets `42501` before any R2 call), `remove(full)` and `remove(thumb)` in parallel batches,
404 is success. Identity adds `deleteAccount(userId)` to `admin-accounts.ts` (`auth.admin.deleteUser`). Route-level
server action `src/app/(app)/admin/users/delete-action.ts`: `getUser()`, `isAdmin()`, Zod, `admin_target_is_admin`
refusal, typed-username match, `purgeOwnerObjects`, then `deleteAccount`. UI: `DeleteAccountDialog` naming N Shots
and N Boards (`admin_boards_created`), typed username to enable the button.

**Verify:** `./run test tests/unit` scoped to the new files and `./run test:db` (cascade test).

**Required skills:** Implementation, Security Review, UI Implementation, Test Generation

**Agent:** implementer (strongest tier: service-role, irreversible R2 purge)

**Branch:** `feat/admin-delete-account`

**Base:** `feat/admin-users`, after 4.3 merges into it

**Status:** merged — #150

**Acceptance criteria:**

- [x] R2 removes for every grant run before `deleteUser` (order log, as `delete-shot.test.ts` does); an R2 failure
      leaves the account and returns a retryable error.
- [x] After delete: no auth user, no owned rows in any table; another user's Shots and rows are untouched; a co-member's
      Shot linked to the deleted creator's Board survives (local-stack test).
- [x] Admin target refused; typed username mismatch refused; non-admin refused before any R2 or Auth call.
- [ ] A 2,000-grant seeded user purges within the function timeout (scoped test with mocked R2 timing). Paging of
      2,500 ids and the 20-grant batches are tested; wall-clock time is not measured (R2 unconfigured locally). Open.
- [x] Dialog names Shot and Board counts; keyboard and axe clean.

**Design spec:** `docs/design/specs/A4-delete-account.md`, by `ui-designer`.

**Docs to update (ADR 0015):** shots README (`purgeOwnerObjects`); identity README; data-model.md row lifecycle
(account delete); architecture.md.

**Context pointers:** `delete-shot.ts`, `tests/unit/shots/support.ts`, ADR 0020, ADR 0040.

**Testing requirements:**

- Positive: delete a seeded user with Shots, orphan grants, a Board with another member.
- Negative: non-admin, admin target, mismatched username, R2 failure mid-purge.
- Red first: functions and action do not exist.
- RLS: cascade proven through anon-key reads by the surviving user.
- E2E: none (A5).
- Contract: shots `purgeOwnerObjects` and identity `deleteAccount` composed only by the route; pinned by the
  action's unit test.

**Security considerations:** irreversible; R2 before Auth; no service-role read; route action re-checks everything
the UI checks.

---

### 4.5 Admin E2E (PRD close)

**What:** `tests/e2e/admin/users.spec.ts`: create, sign in as created user, reset, rename, disable and enable, delete
a throwaway account; non-admin 404; phone and laptop; axe. PR carries the `e2e` label (ADR 0022). PRD 8 close docs.

**Verify:** `./run test:e2e tests/e2e/admin`.

**Required skills:** Test Generation, E2E Verification, Documentation

**Agent:** test-writer, then technical-writer

**Branch:** `test/admin-e2e`

**Base:** `feat/admin-users`, after 4.4 merges into it

**Status:** in review

**Acceptance criteria:**

- [x] Journey §3 steps 1-9 pass at 390 px and 1440 px with axe clean.
- [x] An admin who resets their own password lands on `/login`, and only the new password signs in (carried from
      4.3: the local database had more than 1000 users, so the list fails closed and the row was unreachable).
- [ ] Delete dialog interactions (typed confirm enables Delete, pending, Escape and backdrop while pending, focus
      return, focus to the Accounts heading after delete, Count again) pass in the browser (carried from 4.4: no DOM
      test library).
      Partly met: typed confirm, Escape, focus return and focus to the heading pass in E2E and the 4.4 browser pass;
      the pending state, Escape or backdrop while pending, and Count again are transient or fault-only and not exercised.
- [x] PRD 8 acceptance boxes ticked with evidence; Blueprint moved to `completed/`.

**Design spec:** none — tests only.

**Docs to update (ADR 0015):** PRD 8 ticks, README and onboarding "built" status.

**Context pointers:** e2e-verification SKILL.md, `tests/e2e/friends/`.

**Testing requirements:** positive and negative as above; delete only accounts the test created.

**Security considerations:** test users only, created through the stack; never against production.

## 5. Execution Plan

**Estimated scope:** ~1,300-1,700 production lines across ~25 files, plus tests; one migration.

**One subtask = one run of autonomous execution = one draft PR.**

- **Order:** 4.0 → 4.1 → 4.2 → 4.3 → 4.4 → 4.5, each stacked on the previous. From 4.3 on (owner, 2026-10-19), PRs target the integration
  branch `feat/admin-users`; one PR `feat/admin-users` → `main` after 4.5, so one deploy. Owner accepts ADR 0040 before 4.1
  starts. 4.3's design spec can be written while 4.2 builds.
- **Gates per subtask:** `./run checks`; `./run test:db` for 4.1, 4.2, 4.4; `./run db:reset` pre-approved for
  4.1 to apply the migration locally; `./run test:e2e` for 4.5. No hosted command in any subtask; pushing the
  migration to production follows the standing push grant after merge.
- **Cut from scope:** second admin, audit log, storage MB, Board lists per user, forced password change (PRD 8 Out
  of scope).
- **Cleanup owed:** the deployment doc's "reset passwords in the Supabase dashboard" line changes to `/admin/users`
  in 4.3.

## 6. Execution Record

- 4.0 — merged (#138): [record](../records/261019a_admin-users/4.0.md)
- 4.1 — merged (#142): [record](../records/261019a_admin-users/4.1.md)
- 4.2 — merged (#143): [record](../records/261019a_admin-users/4.2.md)
- 4.3 — merged into `feat/admin-users` (#147): [record](../records/261019a_admin-users/4.3.md)
- 4.4 — merged into `feat/admin-users` (#150): [record](../records/261019a_admin-users/4.4.md)
- 4.5 — in review: [record](../records/261019a_admin-users/4.5.md)
