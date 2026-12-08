# PRD 8 — Admin: user management

Depends on: PRD 1, PRD 6 (E4 admin flag and `/admin/reports`) · Estimate: ~1 week

## Goal

Let the owner see, create, update, disable and delete accounts inside the app, so a forgotten password or a
departing friend no longer means working in the Supabase dashboard.

## Users

The owner (username `apo`) is the only admin. "Admin" means `profiles.is_admin = true`, the flag E4 added
([data model](../engineering/data-model.md#admin-review-e4)); this PRD adds no second admin mechanism and no in-app
way to become an admin.

## User stories

- As the admin, I see every account in a list: Username, Admin badge, status (Active or Disabled), Joined, Last
  sign-in and Shot count.
- As the admin, I create an account with a username and password and give the details to a friend privately.
  Invite-code sign-up ([ADR 0018](../adr/0018-username-password-invite.md)) keeps working unchanged.
- As the admin, I reset a user's password.
- As the admin, I rename a user. The new username shows everywhere at once (Boards, Friends, invites) and is the one
  they sign in with next.
- As the admin, I disable a user: they cannot sign in again and any open session ends within the hour
  ([DL-0056](../ai-methodology/decision-log.md)); everything they made stays visible. I can enable them again.
- As the admin, I delete a user after typing their username to confirm. The account and everything it owns are
  removed, photo files in R2 included (every uploaded file, not only Shot files).
- As the admin, I cannot disable or delete an admin account, including my own, from this page.

## Scope

- **Route:** `/admin/users`, next to `/admin/reports`, same gate pattern: `isAdmin()` decides what to render and
  answers `notFound()` for anyone else. `/me` gets a "Manage users" link for admins only.
- **Context:** identity owns accounts, so the list, the actions and the UI live in `src/domains/identity/`. The Shot
  count comes from shots; the route composes the two, as `/admin/reports` does
  ([DL-0036](../ai-methodology/decision-log.md)).
- **List:** an `is_admin`-gated `security definer` function (`search_path = ''`, `42501` for a non-admin, the
  `resolve_shot_reports` shape) returns username, created, last sign-in, `banned_until` and `is_admin` per account,
  called with the admin's own session. Shot counts and "Boards they created" come from gated functions in shots and
  challenges; the route composes them. Sorted by username, no paging (4-6 accounts). No service-role read anywhere:
  not `listUsers`, not `getUserById`, not `public` tables. Needs a migration and RLS tests (admin can, non-admin and
  anon cannot).
- **Create:** the same rules and the same `auth.admin.createUser` call as sign-up (ADR 0019), minus the invite code.
  Username 3-20 of `a-z 0-9 _`, unique, case-insensitive; password per `passwordProblem`. The `profiles` row comes
  from the existing `on_auth_user_created` trigger. No forced password change on first sign-in.
- **Reset password:** `auth.admin.updateUserById` with a new password checked by `passwordProblem`. The admin
  reads it from the form only; it is never logged or shown again.
- **Rename:** `auth.admin.updateUserById` with `email: toAuthEmail(newUsername)`; same rules as create; a taken
  username returns a clear error. The username is derived from the auth email everywhere
  (`usernameFromAuthEmail`), so no other table changes.
- **Disable / Enable:** Supabase Auth ban (`ban_duration`) on disable, `none` on enable. Status reads from
  `banned_until`. Owner decision: up to one hour of residual access is acceptable. A ban blocks sign-in and token
  refresh. Whether `getUser()` rejects a still-valid access token is verification required (answered in 4.2).
  Direct database API calls with a still-valid access token pass RLS until it expires (`jwt_expiry = 3600`). No
  session revocation, no ban check in RLS.
- **Delete:** removes the account, every row it owns (`on delete cascade` on all `auth.users` foreign keys) and
  every R2 object it uploaded, including uploads that never became a Shot. Order and purge: see
  [ADR 0040](../adr/0040-admin-account-management.md) and [DL-0057](../ai-methodology/decision-log.md). The
  confirmation names what goes: N Shots, and N Boards they created. Boards cascade on `owner_id`, so a deleted
  creator's Boards disappear for every member.
- **Admin protection:** every disable and delete action re-reads the target's `profiles.is_admin` on the server and
  refuses an admin target. The UI hides the controls too, but the server check is the rule.

## Out of scope

A second admin or admin promotion in the UI, an audit log, forced password change, user self-service delete or
reset, keeping a deleted user's Shots as "Former member", storage in MB per user (no file sizes are stored),
Board lists per user, report review (stays on `/admin/reports`).

## Acceptance criteria

- [x] A non-admin (and a signed-out visitor) gets a 404 at `/admin/users`, and every admin server action rejects
      them before touching Supabase Auth (unit test per action).
      Evidence: [4.2](../planning/records/261019a_admin-users/4.2.md), [4.3](../planning/records/261019a_admin-users/4.3.md), [4.4](../planning/records/261019a_admin-users/4.4.md).
- [x] The list shows every account with Username, Admin badge, status, Joined, Last sign-in and Shot count.
      Evidence: [4.1](../planning/records/261019a_admin-users/4.1.md), [4.3](../planning/records/261019a_admin-users/4.3.md).
- [x] Creating an account with a valid username and password lets that user sign in; a taken or invalid username or
      a weak password is rejected with the sign-up copy. Invite-code sign-up still works.
      Evidence: [4.2](../planning/records/261019a_admin-users/4.2.md) (copy), [4.5](../planning/records/261019a_admin-users/4.5.md) (E2E sign-in; the admin itself signs up with the
      invite code).
- [x] After a password reset the old password fails and the new one works.
      Evidence: [4.2](../planning/records/261019a_admin-users/4.2.md).
- [x] After a rename the user signs in with the new username only, and Boards and Friends show the new name.
      Evidence: [4.2](../planning/records/261019a_admin-users/4.2.md).
- [x] A disabled user cannot sign in, and app pages refuse them through `getUser()` (verification required: does
      `getUser()` reject a banned user's still-valid access token?). Enabling restores sign-in.
      Evidence: [4.2](../planning/records/261019a_admin-users/4.2.md).
- [ ] Deleting a user removes their auth account, every owned row and both R2 objects of every upload grant they
      held (Shots and orphan uploads); other users' rows and Shots are untouched (test against the local stack).
      Rows and survivors: evidenced in [4.4](../planning/records/261019a_admin-users/4.4.md) (local stack). R2 objects: unit tests with mocked R2
      only, because R2 is not configured locally. Open until a real-bucket delete is checked.
- [x] Disable and delete are refused for an admin target, from the UI and from a direct action call.
      Evidence: [4.2](../planning/records/261019a_admin-users/4.2.md), [4.3](../planning/records/261019a_admin-users/4.3.md), [4.4](../planning/records/261019a_admin-users/4.4.md).
- [x] Phone (390 px) and laptop (1440 px) widths, keyboard path and axe pass; delete needs the typed username.
      Evidence: [4.3](../planning/records/261019a_admin-users/4.3.md), [4.4](../planning/records/261019a_admin-users/4.4.md), [4.5](../planning/records/261019a_admin-users/4.5.md).

## Security notes

- **Service-role exception:** today the admin client is allowed only for sign-up ([ADR 0019](../adr/0019-server-only-sign-up.md)).
  A **new ADR** records a second, write-only exception: `auth.admin.createUser`, `updateUserById` (password, email,
  `ban_duration`) and `deleteUser`, from one identity `server/` module, each call after `getUser()` and an
  `is_admin` check on the caller in the same request. Reads never use it, so the AGENTS.md rule "never used to
  answer a user's read request" stands. Approver: the owner, before any code is written.
- **RLS stays as is:** no policy is widened. `is_admin` stays non-updatable by any user role.
- **Passwords:** never logged, never echoed back, never stored outside Supabase Auth.
- **Delete is irreversible:** typed confirmation, server-side admin-target refusal, R2 before row.
- **Personal data:** delete removing photos matches the private-by-default promise ([ADR 0009](../adr/0009-privacy-model.md)).
  Whether this meets any GDPR erasure obligation is not concluded here (verification required).
