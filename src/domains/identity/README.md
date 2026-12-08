# Identity context

Accounts, profiles, gear, themes and the Home zone ([ADR 0014](../../../docs/adr/0014-ddd-light-bounded-contexts.md)). So far:
Gear profiles, the gear picker, login (username + password, invite-code sign-up; [ADR 0018](../../../docs/adr/0018-username-password-invite.md)),
appearance (accent and colour scheme) and the Home zone (zone list, save and clear actions, read helper; the UI
is the golden hour card in `challenges`, S9) the share-by-default setting and the display name shown on Boards (B5). The Me page also renders
`StorageSection` from the shots context (Sharing and Storage, after Appearance; [shots README](../shots/README.md)),
with the `ShareDefaultSwitch` passed in as its `shareSwitch` slot. For an admin it also shows the shots context's
`ReviewReportsLink`, gated by `isAdmin`, with identity's `ManageUsersLink` passed as its `children`.

## Public exports (`index.ts`)

A second public entry, `client.ts`, is safe for client components ([DL-0034](../../../docs/ai-methodology/decision-log.md)):
it re-exports only `resolveZone`, `zoneCoords`, `zoneOptions` and the `ZoneInfo` type from `domain/zones`. Import
from `@/domains/identity/client` in a `'use client'` file; everything else comes from `index.ts`. A unit test
(`tests/unit/identity/client-entry.test.ts`) fails if `client.ts` reaches `server/`, `ui/`, `server-only`, `next/*` or
Supabase.

| Export | Kind | Does |
|---|---|---|
| `GearProfile` | type | `{ slug, name, device: 'camera' \| 'phone' }` |
| `parseGearProfile` | function | Validates frontmatter with Zod; throws on invalid input |
| `loadGearProfiles` | function, server-only | Reads `content/gear/*/profile.md`, sorted by slug; the error names the invalid file |
| `parseGearChoice` | function | `{ ok: true, slug }` for a submitted choice, else `{ ok: false }`. The exact literal `none` gives `slug: null` (Show all lessons); a well-formed slug in the allowed list gives that slug; empty, missing, unknown or non-string input is `{ ok: false }`. `none` is reserved and must not become a Gear profile slug (not yet enforced by `parseGearProfile` or `./run checks`) |
| `GearPickerState` | type | The picker action's state: `idle`, `saved` with the slug (`string \| null`; `null` is Show all lessons), or `error` |
| `currentGearProfile`, `CurrentGearProfile` | function, type; server-only | The signed-in user's saved Gear profile slug (`loaded` with a slug or `null`, or `error`), read through RLS; redirects to `/login` when signed out |
| `updateGearProfile` | server action | Validates the slug against `loadGearProfiles()`, then updates the caller's `profiles` row; `none` writes `gear_profile = null` through the user's client after `getUser()`. Unknown or empty slug, no user, RLS no-op or DB failure all return `error`. Revalidates `/me` and the `/learn` layout on success only |
| `GearPicker` | component | The Gear picker on `/me` (Nikon Z30 / Phone / Show all lessons buttons, live result message). Show all lessons is pressed when the saved value is `null` or a slug no longer in content, and on a load error no option is pressed; it hides Gear tips and the copy says so |
| `currentShareByDefault`, `CurrentShareByDefault` | function, type; server-only | The signed-in user's `profiles.share_by_default` (`loaded` with a boolean, or `error`), read through RLS; signed out or a failed read is `error`. Memoised per request |
| `updateShareByDefault` | server action | Authenticates with `getUser()`, then validates the submitted choice with `parseShareDefaultChoice` and updates the caller's own `profiles` row. Changes no existing or queued Shot |
| `ShareDefaultSwitch` | client component | The "Share assignment shots by default" switch on `/me`, with the subtitle and the live saved or error line |
| `SHARE_DEFAULT_COPY` | constant | Every Me string for the setting (heading "Sharing", label, subtitles, saved, error, offline lines) |
| `parseShareDefaultChoice` | function | `"true"` gives `true`, `"false"` gives `false`, anything else gives `null`; never coerced |
| `shareDefaultSubtitle` | function | `(on)` to the line under the switch; `null` (setting unknown) gets the neutral "Applies to new shots only" line. Every variant says posted Shots stay as they are |
| `shareDefaultMessage`, `ShareDefaultState` | function, type | The status and alert lines for the action state (`idle`, `saved` with `on`, `error`); precedence pending, offline, error, saved, load error, never two at once |
| `parseDisplayName`, `DISPLAY_NAME_COPY`, `DisplayNameState` | function, constant, type | Pure (`domain/display-name.ts`): `parseDisplayName(input)` trims and returns `{ ok: true, value }` (`null` for an empty or spaces-only string, which clears the name) or `{ ok: false }` for a non-string, more than 30 characters, a control character or a Unicode format character (zero-width and direction marks). The database CHECK mirrors the length, control-character and trimming rules and also rejects the reserved labels `You` and `Member` with an optional number (any case), so a name cannot pose as the labels the UI shows; keep the two in step. `DISPLAY_NAME_COPY` is every string of the Name on boards section; `DisplayNameState` is the form's state (`idle`, `saved` with `cleared`, `invalid`, `error`, client-only `offline`) |
| `currentDisplayName`, `CurrentDisplayName` | function, type; server-only | The signed-in user's own `profiles.display_name` (`loaded` with a name or `null`, or `error`), read through RLS; signed out or a failed read is `error`. Memoised per request |
| `updateDisplayNameAction`, `updateDisplayNameForm` | server actions | Authenticate with `getUser()`, parse with `parseDisplayName` and update only `display_name` on the caller's own row; an RLS no-op, bad input, no user or a database failure is not ok. `updateDisplayNameAction({ displayName })` returns `{ ok }`; `updateDisplayNameForm(prev, formData)` is the Me form's `useActionState` action and works without JavaScript. Revalidate the layout on success, because Me and the Board pages read the name |
| `DisplayNameField` | component | The Name on boards section on `/me` (input, hint, Save, live status). Design: [B5 spec](../../../docs/design/specs/B5-board-targets.md) |
| `isPublicPath` | function | True for `/login`, `/auth/logout`, `/manifest.webmanifest`, `/sw.js`, `/offline` and the four PWA icons `/icons/icon-192.png`, `/icons/icon-512.png`, `/icons/icon-maskable-512.png`, `/icons/apple-touch-icon.png` (all exact match, no prefix); used by `src/proxy.ts`. The PWA paths are public because browsers and the service worker fetch them without cookies; a redirect to `/login` would break install and the offline page (owner-approved, 4.6) |
| `parseUsername`, `toAuthEmail` | functions | Normalises a Username (3-20 of `a-z 0-9 _`, case-insensitive); derives `<username>@users.invalid` |
| `passwordProblem`, `PasswordProblem` | function, type | 10 characters minimum, 72 bytes maximum, not trimmed |
| `signInErrorMessage`, `signUpErrorMessage`, `AuthErrorLike`, `SignUpFailure` | functions, types | Map Supabase auth errors to form copy; one generic message for bad credentials |
| `signIn`, `signUp`, `signOut` | server actions | `signInWithPassword`; invite-checked account creation then sign-in; sign out |
| `usernameFromAuthEmail` | function | Inverse of `toAuthEmail`: `<username>@users.invalid` to the Username, `null` for any other address; pure |
| `currentUsername` | function, server-only | The signed-in Username from `getUser()`, or `null`; memoised per request with React `cache` |
| `isAdmin` | function, server-only | `()` to whether the signed-in user's own `profiles.is_admin` is true, read under RLS. Fails closed: `false` when signed out, on error or for anything but `true`. It rethrows Next's own control-flow errors with `unstable_rethrow` (a `cookies()` call during prerender), so the dynamic bail-out is not swallowed as an "error". It only decides what the Me page shows; RLS and the `resolve_shot_reports` RPC are the gate (E4) |
| `AdminActionState`, `AdminAction`, `AdminActionCode`, `AdminAccount`, `AdminAccountList`, `ADMIN_ACCOUNT_COPY`, `DISABLE_BAN_DURATION` | types, constants | Pure (`domain/admin-accounts.ts`, PRD 8): an admin action's form state (`idle`, `done` with the action and optional username, `error` with a code and message; never a password or Auth error text), the eight error codes, one list row `{ userId, username, createdAt, lastSignInAt, bannedUntil, isAdmin }`, the default copy per code, and the ban length for Disable (`876000h`, 100 years, [DL-0056](../../../docs/ai-methodology/decision-log.md)). `adminAuthErrorCode` (same file, not re-exported from `index.ts`) maps a failed `auth.admin` call to a code |
| `createAccount`, `resetPassword`, `renameAccount`, `disableAccount`, `enableAccount` | server actions | The five admin account writes (`server/admin-accounts.ts`, `'use server'`, `useActionState` shape `(prev, formData)`). Order: FormData guard, `getUser()`, `isAdmin`, Zod, pre-check, `createAdminClient()`, one `auth.admin` call. Pre-checks: rename reads `admin_accounts()` for a taken username; disable asks `admin_target_is_admin` and answers `admin_target` for an admin. Reset and rename are allowed on admin accounts; only disable (and delete) refuse them. Only error codes are logged. `resetPassword` on the caller's own account ends their session (Supabase revokes it), so it calls `redirect('/login')` instead of revalidating. The page is `/admin/users` (4.3) |
| `listAccounts` | function, server-only | The `AdminAccountList` from the `admin_accounts()` RPC through the caller's own client (`server/admin-list.ts`); not a server action and never the service role. A failed read is `{ status: 'error' }`, logging the code only. Fails closed on a short list: it asks for `count: 'exact'` and returns `error` when the count is missing or differs from the rows returned, because PostgREST silently truncates at `max_rows` |
| `DELETE_ACCOUNT_COPY`, `DeleteAccountState`, `DeleteAccountCode` | constant, types | Pure (`domain/admin-accounts.ts`, 4.4): the delete form's state (`idle`, `done` with the username, `error` with a code and message) and its codes (`not_admin`, `invalid`, `admin_target`, `not_found`, `mismatch`, `r2_unavailable`, `r2_error`, `recent_upload`, `server_error`) with one string each, plus the key `server_error_disabled` (the server error once the account is disabled); never database, Auth or R2 text. Design: [A4 spec](../../../docs/design/specs/A4-delete-account.md) |
| `deleteAuthUser`, `isAdminTarget`, `accountUsername` | functions, server-only | `server/admin-delete.ts` (`server-only`, deliberately not `'use server'`, so none is an endpoint; [ADR 0042](../../../docs/adr/0042-account-delete-call-site.md)). `deleteAuthUser(userId)` is the one call site of `auth.admin.deleteUser`: it re-checks `getUser()` and `is_admin`, validates the id, refuses an admin target (`admin_target`) and only then creates the admin client; the caller must have purged R2 first. `isAdminTarget(userId)` asks `admin_target_is_admin` and `accountUsername(userId)` reads one row of `admin_accounts()`, both with the caller's own client and failing closed. The route-level `deleteAccountAction` composes them, in order: admin and Zod checks, admin-target refusal, exact username match, `disableAccount` (a ban stops new grants), a `recent_upload` refusal while shots' `adminLastGrantAt` is within `UPLOAD_URL_TTL_S` + `RECENT_UPLOAD_MARGIN_S` (the account stays disabled; retry after 11 minutes, [DL-0062](../../../docs/ai-methodology/decision-log.md)), shots' `purgeOwnerObjects`, then `deleteAuthUser` |
| `DeleteAccountDialog` | client component | The typed-username confirm dialog (4.4), rendered by `AccountList`; not exported from `index.ts`. Fetches the Boards count on open and posts the delete action. |
| `AccountList`, `CreateAccountForm`, `ManageUsersLink` | client, client, server components | The `/admin/users` UI (4.3, design: [A3 spec](../../../docs/design/specs/A3-admin-users.md)). `AccountList` takes `accounts` (`AdminAccount` plus `shotCount`), `now` (ISO string, so status is computed on the server's clock) and `actions` (the four row actions, passed in by the route), plus optional `deleteAction` (`deleteAccountAction`) and `boardsCountAction` (the Boards count); Delete shows only when both are passed; one row per account with status, dates, Shots and an inline panel for Reset password, Rename, Disable or Enable. `CreateAccountForm` takes `action` (`createAccount`). `ManageUsersLink` is the "Manage users" row in the Me Admin box. |
| `ADMIN_USERS_COPY` | constant | Every string of `/admin/users` (title, lead, labels, button and status copy, Me link), pure (`domain/admin-accounts.ts`) |
| `accountStatus`, `sortAccounts`, `adminErrorField`, `successLine`, `accountDateLabel`, `adminFieldCheck` | functions | Pure model helpers in `domain/admin-accounts.ts`, used by the UI and unit-tested, not re-exported from `index.ts`. `accountStatus(account, now)` is `disabled` only while `bannedUntil` is later than `now`, else `active`; `sortAccounts` is username A to Z, accounts without one last; `adminErrorField(state)` names the field an error belongs under (`username`, `password` or `null` for the alert line); `successLine(state, rowUsername)` is the status line for a finished action and never carries a password; `accountDateLabel(iso)` is "17 October 2026" in UTC; `adminFieldCheck(field, value)` is the browser's pre-send check (the server check stays the rule) |
| `PasswordField`, `UsernameField` | internal components | Not exported. `PasswordField` (login) gained optional `id` (default `password`; the hint and error ids derive from it), `label` and `errorIcon` props so the admin forms can render several per page. `UsernameField` is the admin forms' username input |
| `currentUserId` | function, server-only | The signed-in user's id from `getUser()`, or `null`; memoised per request. The upload queue's owner tag (DL-0019) |
| `ACCENTS`, `SCHEMES`, `Accent`, `Scheme` | constants, types | The allowed values: `ink` / `vermilion` / `cobalt` and `system` / `light` / `dark` |
| `ThemeChoice`, `AppearanceState` | types | One accent or scheme change (`field` + `value`); the picker action's state: `idle`, `saved` with the choice, or `error` |
| `themeAttributes` | function | Row (or `null`) to `{ 'data-accent', 'data-scheme' }`; anything unrecognised falls back to `ink` / `system` |
| `parseThemeChoice` | function | Validates one submitted accent or scheme; `null` unless exactly one allowed value |
| `currentAppearance`, `CurrentAppearance` | function, type; server-only | The signed-in user's accent and scheme (`loaded` or `error`), read through RLS; `null` when signed out, no redirect (the root layout calls it on public pages); memoised per request |
| `updateAppearance` | server action | Validates one choice, updates the caller's `profiles` row; bad input, no user, RLS no-op or DB failure return `error`. Revalidates `'/'` with `'layout'`, because the layout puts the theme on `<html>` |
| `AppearancePicker` | component | The Appearance section on `/me` (mode buttons, accent swatches, live messages) |
| `ZoneInfo`, `HomeZoneState` | types | A listed zone `{ zone, lat, lon, label }`; the action result: `saved` with the zone, `cleared` or `error`. The golden hour card in `challenges` uses them (S9) |
| `ZONE_NAME_PATTERN`, `ZONE_NAME_MAX` | constants | The name shape the database CHECK also enforces |
| `resolveZone` | function | Canonical zone name for a listed name (aliases such as `Asia/Calcutta` resolve to `Asia/Kolkata`), or `null` for anything not listed |
| `zoneCoords`, `zoneOptions` | functions | The `ZoneInfo` (with coordinates) of a listed zone or alias, else `null`; the picker's `{ zone, label }` options from the generated list |
| `saveHomeZone` | server action | Authenticates with `getUser()`, resolves the input to a listed zone and stores the canonical name on the caller's `profiles` row. Unlisted input, no user, RLS no-op or DB failure return `error`. Does not call `revalidatePath`: the S9 card holds the result in client state |
| `clearHomeZone` | server action | Sets `home_timezone` to `null` for the caller; same failure results as `saveHomeZone` |
| `homeZone` | function, server-only | The signed-in user's saved Home zone as a listed canonical zone name, or `null` (not set, unlisted, signed out or load failure) |
| `safeNext` | function | `(value: unknown)`: the value when it is a Board join path (whole-string `^/boards/join/[0-9a-f]{20}$`), else `null`. The one allowlist for the post-login `next` (secure-coding A4); used by `src/proxy.ts`, the login page, `signIn` and `signUp` |
| `LoginForm` | component | The Sign in / Create account form on `/login`. Optional `next` prop (an already validated join path or `null`): sent as a hidden field, kept on the mode link, and changes the sign-in lead to "Sign in to join the board." |
| `FriendRequestOutcome`, `FriendState`, `Friend`, `FriendError`, `FRIENDS_COPY`, `friendOutcomeMessage`, `parseFriendOutcome` | types, constant, functions | Pure (`domain/friends.ts`): the six `send_friend_request` outcomes, the four `my_friends` states (`friend`, `incoming`, `requested`, `declined`), `Friend = { username, displayName \| null, state, since }`, the failure codes, and the Friends status copy. `displayName` is set only for `friend` and `incoming` |
| `sendFriendRequest`, `respondFriendRequest`, `undoDecline`, `removeFriend` | functions, server-only | Parse the Username with `parseUsername` (invalid gives `invalid_username` with no RPC call), authenticate with `getUser()` and call the matching RPC. `sendFriendRequest` returns `{ ok: true, outcome }`; the others `{ ok: true }`; failures are `{ ok: false, error }` with `limit_reached` (`53400`), `request_invalid` (`P0001`), `invalid_username` (`22023`), `unauthenticated` or `server_error` (only the code is logged) |
| `myFriends`, `incomingFriendRequestCount` | functions, server-only | The caller's `Friend[]` (ordered by state then username) and their incoming request count, through the RPCs; both return empty or `0` signed out and throw on a database error |
| `dispatchNotifications` | function, server-only | `(actorId)`: claims the actor's recent push-due Notifications and sends Web Push to each recipient's devices. Best effort, never throws, a no-op unless all three VAPID values and the admin client exist. Call it only as `after(() => dispatchNotifications(user.id))` with the id from `getUser()`, after the action succeeded ([ADR 0041](../../../docs/adr/0041-web-push-notifications.md)) |
| `NotificationsSection` | client component | The Notifications section on `/me` (N3): device state (checking, needs Home Screen, unsupported, blocked, on, off), "Turn on notifications" (permission asked only from the click, then `subscribe({ userVisibleOnly: true })`), "Turn off on this device", the three kind switches (on only when this device is on) and the install help (Install app where the browser offers it, the Share, Add to Home Screen guide on iOS). Design: [N3 spec](../../../docs/design/specs/N3-notifications-settings.md) |
| `currentNotificationPrefs`, `updateNotificationPref` | function, server action; server-only | The caller's three kind booleans read under RLS (no row means all on), and the switches' `useActionState` action: authenticates with `getUser()`, parses with `parseNotificationPref`, saves update-then-insert (no upsert: `authenticated` has no `UPDATE` on `user_id`) and revalidates `/me` |
| `failSoftPrefs` | function, server-only | Awaits a prefs read and turns a failure into `{ status: 'error' }`, so the switches render disabled; Next control-flow errors still escape |
| `savePushSubscription`, `deletePushSubscription` | server actions | In `server/push-subscription-actions.ts` (a `'use server'` file, imported directly by `NotificationsSection`, not through `index.ts`). Zod-validate the subscription (https endpoint, base64url keys), authenticate with `getUser()`, then call `register_push_subscription` or delete the caller's row. Failures are `unauthenticated`, `invalid`, `unsupported` (`23514`, the endpoint host is not allowed) or `server_error` |
| `myNotifications` | function, server-only | The caller's Notifications as list rows (`my_notifications()` under the session, newest first), or `{ status: 'error' }` when signed out or the read fails. Rows carry names, never an id of another member |
| `hasUnreadNotifications` | function, server-only | Whether the caller has an unread row, from one bounded query (`select id … where read_at is null limit 1`, RLS) so it is cheap on every navigation. A failed read throws; the `(app)` layout catches it and hides the nav dot |
| `markAllNotificationsReadAction` | server action | The list's Mark all read: authenticates with `getUser()`, calls `mark_notifications_read()` and revalidates the layout (the nav dot). The form carries no id |
| `openNotification` | function, server-only | For the open route: finds the caller's own row in `my_notifications()` (another member's id matches nothing), marks it read and returns the target path only if it is one of `/friends`, `/boards` or one Board, else `/notifications`. A failed mark still opens the target |
| `NotificationList`, `NOTIFICATION_LIST_COPY` | client component, constant | The `/notifications` list (rows, unread styling, Mark all read, empty state) and its copy; the error state is the route's `notifications/error.tsx`. Rows link to `/notifications/open/<id>` with a plain anchor, because that GET marks the row read. Design: [N4 spec](../../../docs/design/specs/N4-notifications-list.md) |
| `BoardMuteSwitch`, `BOARD_MUTE_COPY` | client component, constant | The "Mute notifications" switch the Board page passes into the Board Options panel, and its copy |
| `setBoardMuted`, `boardMuted` | server action, function; server-only | Mute inserts the caller's `notification_board_mutes` row (RLS requires Board membership; no update grant, so never an upsert) and unmute deletes it; both are idempotent and revalidate the Board page. `boardMuted(boardId)` reads the caller's own row and throws on a failed read, so the page can show the load-error state |

`notificationBody` (`domain/notification-text.ts`) is the one sentence per kind that the push payload and the list share; it is internal and not exported from `index.ts`.

## Owned tables

- `profiles`: one row per account, `gear_profile`, `theme_accent`, `theme_scheme`, `home_timezone`, `share_by_default`, `display_name` (B5, owner-readable and updatable), `is_admin` (select-granted, never user-updatable; set by the owner's SQL, E4). Columns, RLS and grants are in
  [data model](../../../docs/engineering/data-model.md).
- `friendships` (F1): one row per unordered pair, RLS on with no policy and no client grant; read and written only through six definer RPCs that speak usernames and never return a user id. Columns, RPC rules and the lookup limit are in
  [data model](../../../docs/engineering/data-model.md#friendships-tables); decision in
  [ADR 0038](../../../docs/adr/0038-friends-and-direct-board-invites.md).
- `push_subscriptions`, `notifications`, `notification_prefs`, `notification_board_mutes` and `private.board_push_windows` (N1): the notification tables. Rows of `notifications` are written by triggers on `friendships`, `board_invites` and `shot_links` (through one definer helper) and cleaned by triggers on those tables and `board_members`; clients never insert or delete them and never read `actor_id`. Recipients read through `my_notifications()` and `mark_notifications_read`; a device registers through `register_push_subscription`; `actor_username` is for the service role only. Reads and writes `notification_board_mutes` through `boardMuted` and `setBoardMuted`. Columns, grants, the trigger matrix and batching are in
  [data model](../../../docs/engineering/data-model.md#notifications-tables); decision in
  [ADR 0041](../../../docs/adr/0041-web-push-notifications.md).
- `admin_accounts()` and `admin_target_is_admin(p_user_id)` (PRD 8): admin-only `security definer` functions that list accounts (six fields, never the email) and say whether a target is an admin; `42501` for a non-admin. Their siblings `admin_shot_counts` and `admin_upload_grant_ids` belong to [shots](../shots/README.md) and `admin_boards_created` to [challenges](../challenges/README.md), by the table each reads. Rules and grants are in
  [data model](../../../docs/engineering/data-model.md#admin-accounts-prd-8); decision in
  [ADR 0040](../../../docs/adr/0040-admin-account-management.md), [DL-0057](../../../docs/ai-methodology/decision-log.md).

## Rules

- Gear profiles come from `content/gear/<slug>/profile.md`; frontmatter is `slug`, `name`, `device` (`camera` or
  `phone`). `./run checks` validates them ([local development](../../../docs/engineering/local-development.md)).
- `loadGearProfiles` imports `server-only`, and the barrel re-exports it. Client components may therefore only
  `import type` from `@/domains/identity`; at runtime they use `@/domains/identity/client` (DL-0034, which supersedes
  DL-0006's limit).

- `currentGearProfile` and `updateGearProfile` each call `getUser()` themselves (A2): the proxy redirect and the
  `/me` page check are not the authorisation boundary. The database stores only the slug format; the allowlist lives
  in `updateGearProfile`.
- `verifiedUser()` (`server/verified-user.ts`) is internal and not exported from `index.ts`. It is a per-request
  cached `getUser()` plus the Supabase client, shared by `currentUsername`, `currentGearProfile` and
  `currentAppearance` so one request makes one Auth round trip. `updateGearProfile` and `updateAppearance` still
  call `getUser()` themselves.
- The zone list is generated, not read from tzdb at runtime: `src/domains/identity/data/zones.generated.json` comes
  from `vendor/tzdb/` via `scripts/generate-zones.ts` (refresh steps in
  [local development](../../../docs/engineering/local-development.md#zone-list-tzdb)). A unit test fails on drift.
- `home_timezone` is checked for shape in the database and against the listed zones in `saveHomeZone` and
  `homeZone()`. The check is a hand-rolled allowlist, not Zod, because an exact allowlist is stricter; an accepted
  exception to Zod at every boundary (DL-0032). Never expose it in a shared read of `profiles`
  ([data model](../../../docs/engineering/data-model.md)).
- `share_by_default` only pre-selects the upload sheet's switch for assignment destinations (G8); it never derives
  `shots.is_shared` and changes no existing or queued Shot. The `(app)` layout reads `currentShareByDefault` and passes
  it to the shots context's `UploadSheet`; the Me route passes `ShareDefaultSwitch` into `StorageSection`, so the two
  contexts never import each other's internals. An unreadable setting falls back to off.
- `display_name` is the only `profiles` value other users see, and only through the challenges database function
  `board_member_names(board_id)`, which a Board member calls and which returns `user_id`, `username` and `display_name` only
  ([DL-0049](../../../docs/ai-methodology/decision-log.md)); `profiles` stays owner-only. Nothing here reads another
  user's profile. `challenges` shows a missing name as the member's username, then "Member N" (DL-0055), and never writes the name.
- The theme is server-rendered on `<html>` from `currentAppearance` (DL-0009); there is no inline script or
  `localStorage`. `system` is resolved by CSS `prefers-color-scheme`.
- Sign-up checks run in order: field rules, invite code (`safeEqual` against `INVITE_CODE`), then account creation, so
  only an invite holder learns that a username is taken.
- **Exceptions to secure-coding R9:** `createAdminClient()` (`src/lib/supabase/admin.ts`, service role) has four
  callers here; see secure-coding R9 for the full list of permitted uses. `signUp` creates the account after the
  invite check ([ADR 0019](../../../docs/adr/0019-server-only-sign-up.md)); `server/admin-accounts.ts` makes the five
  admin account writes, each after `getUser()` and `isAdmin`
  ([ADR 0040](../../../docs/adr/0040-admin-account-management.md)); `server/admin-delete.ts` makes the one
  `deleteUser` call ([ADR 0042](../../../docs/adr/0042-account-delete-call-site.md)). None of those reads or writes
  `public` data; admin reads go through the gated RPCs. `dispatchNotifications` (`server/dispatch.ts`,
  [ADR 0041](../../../docs/adr/0041-web-push-notifications.md)) performs the four push operations the ADR lists
  (claim the actor's rows, read subscriptions, prefs, mutes and the names for the payload, delete a dead
  subscription) and nothing else, and it logs status codes only. Any other use needs a new ADR.
- Layering note: `NotificationsSection` (a `'use client'` file) imports the two push actions from their `'use server'` module, as `DeckEditor` and `UploadSheet` do. `updateNotificationPref` carries an inline `'use server'` inside a `server-only` module; `next build` passes with it (N3 verifier).
- `/api/cron/keepalive` is an exact entry in `domain/public-paths.ts`: Vercel calls it without a session, and the
  route checks its own `CRON_SECRET` bearer token.
- Friends: a user id never reaches a client (`shots.owner_id` is readable on shared Shots, so an id would attribute them), so the wrappers pass and receive Usernames only. A friend or a request's addressee sees Username and Display name only; the sender of a request sees no Display name until it is accepted. A decline is silent (DL-0052). The wrappers map error codes and never echo the Username.
- Sign-in failures show one generic message so usernames cannot be enumerated. A request that never reaches the
  server shows the offline notice. After sign-in or sign-up the redirect is `/learn`, except when a `next` field passes `safeNext` again
  in the action: then it is that join path. Any other `next` is ignored.

## Friends page (F2)

The `/friends` page, its nav entry and the request badge. The `friendships` table, the database functions and the
server wrappers (`sendFriendRequest`, `respondFriendRequest`, `undoDecline`, `removeFriend`, `myFriends`,
`incomingFriendRequestCount`) belong to F1 and are documented in F1's section. This block covers only what F2 adds on
top of them. Design: [F2 spec](../../../docs/design/specs/F2-friends-page.md).

| Export | Kind | Does |
|---|---|---|
| `FriendsPage` | component | The page body: Add a friend form, one status line, then Requests, Declined, Friends and Requested. A section renders only when it has rows; with none at all the empty lead shows under the heading. Strips `since` from the rows it hands to client components |
| `FriendsLink` | component | The "Friends" row on `/me`; takes the request badge as a `badge` slot, so the shell's `CountBadge` stays in `src/app` |
| `sendFriendRequestAction` | server action | The Add a friend form's `useActionState` action: trims and normalises with `parseUsername`, calls `sendFriendRequest`, returns `{ status: 'done', result, username }` for the page to word. Revalidates `/friends` and the layout (nav badge) on `sent` and `accepted`. A thrown error becomes `server_error`; nothing is logged because the message could carry a username. Works without JavaScript |
| `respondFriendRequestAction`, `undoDeclineAction`, `removeFriendAction` | server actions | Row actions taking `FormData` and returning `{ result: RowResult }`. `respond` takes `accept` as exactly `true` or `false`; `remove` serves both Remove (a friend) and Withdraw (a request). A missing or malformed username is `invalid`; `request_invalid` from the database (a stale row) is `invalid` and revalidates so the row shows its real state |
| `groupFriends` | function | Rows to the display sections, empty ones left out. Friends and Requested A to Z; Requests and Declined newest first. Requested is sorted by name on purpose: a `since` order would show when a request was declined (DL-0052) |
| `FRIENDS_PAGE_COPY` | constant | Every static string of the page |
| `sendOutcomeMessage`, `rowResultMessage`, `removeConfirmText`, `requestCountName`, `rowName`, `rowButtonName` | functions | Page copy built from a username or a result: the status or alert line (`PageMessage`), the inline remove confirmation, the badge's accessible name, and row and button names |
| `PageMessage`, `RowAction`, `RowResult`, `SendFriendState`, `SendResult` | types | The message shape, the five row actions, the row result, the form state and the send result (F1's outcome or error plus `empty` and `offline`) |

Rules:

- The page has its own copy with full stops (`FRIENDS_PAGE_COPY`, `sendOutcomeMessage`), not F1's
  `friendOutcomeMessage`; the two are not shared.
- No user id reaches a client component. Rows carry `username`, `displayName` and `state`.
- `src/app/(app)/friends/error.tsx` repeats three strings from `FRIENDS_PAGE_COPY` because a client file cannot import
  the barrel (it re-exports server modules). A unit test pins the copies to the constants.
- The layout and Me read `incomingFriendRequestCount()` with a fail-soft catch: a failed read hides the badge and
  nothing else ([DL-0054](../../../docs/ai-methodology/decision-log.md)).
- Withdraw calls `remove_friend` on the requester's own row, including one the other person declined, so the
  requester keeps seeing "Requested" and a decline stays silent. F1's function must accept that case.

## Links

[Glossary](../../../docs/engineering/glossary.md) ·
[Decision log](../../../docs/ai-methodology/decision-log.md) (DL-0036, DL-0049, DL-0052) ·
[ADR 0038](../../../docs/adr/0038-friends-and-direct-board-invites.md) ·
[ADR 0007](../../../docs/adr/0007-content-as-markdown-in-repo.md) ·
[ADR 0019](../../../docs/adr/0019-server-only-sign-up.md) ·
[ADR 0040](../../../docs/adr/0040-admin-account-management.md) ·
[4.2 login spec](../../../docs/design/specs/4.2-login.md) ·
[4.4 gear picker spec](../../../docs/design/specs/4.4-gear-picker.md) ·
[4.5 appearance spec](../../../docs/design/specs/4.5-appearance.md) ·
[B5 spec](../../../docs/design/specs/B5-board-targets.md)
