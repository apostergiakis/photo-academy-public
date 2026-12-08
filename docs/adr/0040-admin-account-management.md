# 0040 — Admin account management: a narrow service-role module for Auth writes (amends 0019)

- Status: Accepted (owner, 2026-10-19) · Date: 2026-10-19 · Amends
  [ADR 0019](0019-server-only-sign-up.md) (the list of permitted service-role uses)

## Context

[PRD 8](../prd/08-admin.md) moves account management from the Supabase dashboard into `/admin/users`: create an
account, reset a password, rename, disable or enable, and delete an account with every owned row and R2 object.
GoTrue exposes these only through `auth.admin.*`, which needs the service-role key. ADR 0019 allows that key for
one job (creating an account after the invite check) and says any other use needs a new ADR. AGENTS.md and
secure-coding R9 say the same. Usernames are derived from `auth.users.email` (`<u>@users.invalid`), so a rename
needs no data migration. Every foreign key to `auth.users` is `on delete cascade`, so nothing blocks `deleteUser`.
R2 objects live at `u/<owner>/<shot>/{full,thumb}` ([ADR 0020](0020-upload-and-storage-contract.md)) and `r2.ts`
has no list operation.

## Options

1. `auth.admin.listUsers` for the list. Rejected: the service role would answer a read request, and full auth
   records would reach the server.
2. Definer SQL writing `auth.users` directly (password, ban, delete). Rejected: it bypasses GoTrue hashing,
   `auth.identities` sync and sessions.
3. ListObjectsV2 by prefix `u/<owner>/` to purge R2. Rejected: it needs a new signed list call and possibly a
   hosted R2 token change, and its authorisation would rest on app code only (R2 credentials reach every prefix).
4. Keep a deleted user's Shots as "Former member". Rejected with the owner (2026-10-19): Disable covers "keep";
   ownerless Shots would need new policies everywhere.
5. **A narrow identity module for the Auth writes, with every read through `is_admin`-gated definer RPCs under the
   admin's own session.**

## Decision

Option 5 (owner, 2026-10-19, via the [Blueprint](../planning/completed/261019a_admin-users.md)). This adds a second
recorded exception to secure-coding R9, next to ADR 0019.

**Permitted calls**, through `createAdminClient()` in `src/lib/supabase/admin.ts`:

- `auth.admin.createUser`.
- `auth.admin.updateUserById`, for `password`, `email` and `ban_duration` only.
- `auth.admin.deleteUser`.

**Single call site:** `src/domains/identity/server/admin-accounts.ts` (`server-only`, not exported beyond the
actions that call it). Sign-up keeps its own call from ADR 0019.

**Checks:** each call runs after `getUser()` and an `is_admin` check on the caller, in the same request. Disable and
delete run after an admin-target refusal through a gated RPC. Admin accounts (`profiles.is_admin`) cannot be
disabled or deleted.

**Reads:** every read (list, counts, grant ids, admin-target check) goes through `is_admin`-gated `security definer`
RPCs under the admin's own session. A non-admin gets `42501` before anything else.

**Delete order:** the route-level server action ([DL-0057](../ai-methodology/decision-log.md)) removes the R2
objects for every `upload_grants` row of the account (`full` and `thumb`, a 404 counts as removed), then calls
`deleteUser`. An R2 failure leaves the account in place and returns a retryable error.

**Disable:** sets `ban_duration`. Residual access of up to one hour is accepted
([DL-0056](../ai-methodology/decision-log.md)): the access token lives `jwt_expiry = 3600`, there is no session
revocation and no ban check in RLS. Sign-in and refresh are blocked at once. Whether `getUser()` also rejects a
banned user's still-valid token is open until subtask 4.2 tests it.

**Forbidden:**

- Any service-role read or write of `public` tables.
- `auth.admin.listUsers` and `auth.admin.getUserById`.
- Use of the admin client from routes or from any other context.
- Logging passwords or tokens.
- Pruning `upload_grants` while the objects they name can still exist. The purge derives its keys from them.

**Approval:** the owner, as sole maintainer, accepts this ADR and acts as the Security approver for the
service-role exception. No code in subtasks 4.1 to 4.5 starts before that.

## Consequences

- Gain: Reads never use the service role, so the AGENTS.md rule "never used to answer a user's read request" stands
  and the database stays the gate for everything except the Auth writes.
- Gain: `upload_grants` is permanent and every upload needs a grant, so it lists every object the app wrote without an
  R2 list call or a token change.
- Cost: The service-role key now guards more than sign-up: a leak can reset passwords, ban and delete accounts. The
  controls of ADR 0019 apply (server-only, never in `NEXT_PUBLIC_*`, client bundles, logs or test containers).
- Cost: A delete is irreversible: the account, its rows and its R2 objects are gone. A large account may approach the
  function timeout during the purge; it runs in parallel batches and is retry-safe.
- Cost: A Disabled user may keep access for up to an hour.
- Cost: A future orphan sweep that prunes grants before objects would blind the purge, hence the prohibition above.
- GDPR erasure obligations are not concluded here (verification required; Privacy to confirm if it ever applies).
