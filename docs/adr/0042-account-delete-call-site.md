# 0042 — Account delete call site: `deleteUser` in a non-endpoint module (amends 0040)

- Status: Accepted (owner, 2026-10-19, chose option (a) in chat) · Date: 2026-10-19 · Amends
  [ADR 0040](0040-admin-account-management.md) (the single call site for `auth.admin.*`)

## Context

[ADR 0040](0040-admin-account-management.md) names `src/domains/identity/server/admin-accounts.ts` as the single call
site for the admin client. That file is a `'use server'` file, and every export of a `'use server'` file is a public
endpoint. A `deleteAccount` exported from it could be called directly by any admin and would skip the R2 purge, which
lives in the route-level action ([DL-0057](../ai-methodology/decision-log.md)). The result is orphaned photos in R2.

## Options

1. **`auth.admin.deleteUser` moves to a second identity module, `src/domains/identity/server/admin-delete.ts`.**
   It is `server-only` and not `'use server'`, so it is not an endpoint. It exports `deleteAuthUser(userId)`, which
   re-checks `getUser()` and `is_admin` and refuses an admin target before it creates the admin client. Only the
   route-level action `src/app/(app)/admin/users/delete-action.ts` calls it, after shots' `purgeOwnerObjects`
   succeeds. Chosen.
2. Keep `deleteAccount` as a `'use server'` export with a full gate. Rejected: an admin could still call it directly
   and skip the purge.
3. Identity imports shots and purges R2 inside one action. Rejected: [DL-0057](../ai-methodology/decision-log.md)
   already rejected a cross-context import for this.

## Decision

Option 1 (owner, 2026-10-19). The permitted call sites of the admin client under ADR 0040 become:

- `src/domains/identity/server/admin-accounts.ts`: `auth.admin.createUser` and `auth.admin.updateUserById`.
- `src/domains/identity/server/admin-delete.ts`: `auth.admin.deleteUser` only.

Everything else in ADR 0040 stands: the permitted calls and their arguments, the checks, reads through gated RPCs, the
delete order (purge first, then `deleteUser`) and the forbidden list.

## Consequences

- Gain: a direct call cannot skip the purge, because no `'use server'` export deletes an Auth user.
- Gain: the admin client still never leaves identity, and the gate sits in the module that holds it.
- Cost: a second file holds the service-role key. A review treats any other importer of `admin-delete.ts` as HIGH.
- Cost: the order "purge, then delete" is enforced by the one route-level action that calls `deleteAuthUser`, not by
  the module itself.
