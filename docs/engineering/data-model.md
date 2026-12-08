# Data model

Tables in the `public` schema, in plain words. The planned full model is in the
[design spec §4](../superpowers/specs/2026-10-15-photo-academy-design.md); this doc lists only what migrations have
created. Every table has Row Level Security on ([ADR 0004](../adr/0004-supabase-auth-postgres-rls.md),
[ADR 0009](../adr/0009-privacy-model.md)). Migrations live in `supabase/migrations/`; the generated types are in
`src/lib/database.types.ts` (`./run db:types`).

```mermaid
erDiagram
  "auth.users" ||--o| "public.profiles" : "id, deleted by cascade"
  "public.profiles" {
    uuid id PK
    text gear_profile "null means Show all lessons"
    text theme_accent "ink, vermilion or cobalt"
    text theme_scheme "system, light or dark"
    text home_timezone "null"
    text display_name "null, 1 to 30 characters, the name on Boards"
    boolean is_admin "default false, never user-updatable"
    timestamptz created_at
  }
  "auth.users" ||--o{ "public.upload_grants" : "user_id, deleted by cascade"
  "auth.users" ||--o{ "public.shots" : "owner_id, deleted by cascade"
  "public.shots" ||--o{ "public.shot_links" : "shot_id, deleted by cascade"
  "public.spins" ||--o{ "public.shot_links" : "spin_id, deleted by cascade"
  "public.boards" ||--o{ "public.shot_links" : "board_id, deleted by cascade"
  "public.upload_grants" {
    uuid shot_id PK "server-issued"
    uuid user_id
    timestamptz issued_at
  }
  "public.shots" {
    uuid id PK "matches a grant of the owner"
    uuid owner_id
    timestamptz taken_at "null"
    text device_type "camera or phone"
    numeric aperture "null"
    text shutter "null"
    int iso "null"
    numeric focal_mm "null"
    text lens "null"
    timestamptz created_at
    boolean is_shared "default false"
    boolean is_hidden "default false"
  }
  "public.shot_links" {
    uuid shot_id
    text assignment_slug "null, one target of three"
    uuid spin_id "null, one target of three"
    uuid board_id "null, third target"
    uuid board_cell_id "null, needs board_id"
    text_array techniques "at most 5"
  }
  "public.shots" ||--o{ "public.reports" : "shot_id, deleted by cascade"
  "public.reports" {
    uuid id PK
    uuid shot_id
    uuid reporter_id "default auth.uid()"
    text reason "off_topic, personal_or_private, offensive, other"
    timestamptz created_at
    timestamptz resolved_at "null"
    text resolution "null, restored or removed"
  }
  "public.shots" ||--o{ "public.reactions" : "shot_id, deleted by cascade"
  "public.reactions" {
    uuid shot_id PK
    uuid reactor_id PK "default auth.uid(), never readable"
    text prompt_key PK "shape checked, key set in content"
    timestamptz created_at "never readable"
  }
  "public.shots" ||--o| "public.shot_notes" : "shot_id, deleted by cascade"
  "public.shots" ||--o{ "public.shot_pairs" : "before and after, deleted by cascade"
  "public.shot_notes" {
    uuid shot_id PK
    uuid owner_id
    text self_critique "1 to 280 characters"
  }
  "public.shot_pairs" {
    uuid id PK "server-set"
    uuid owner_id
    uuid before_shot_id
    uuid after_shot_id "unique"
    timestamptz created_at "server-set"
  }
  "auth.users" ||--o{ "public.lesson_progress" : "user_id, deleted by cascade"
  "auth.users" ||--o{ "public.assignment_progress" : "user_id, deleted by cascade"
  "public.lesson_progress" {
    uuid user_id PK
    text lesson_slug PK "course/stem"
    timestamptz read_at "server-set"
  }
  "public.assignment_progress" {
    uuid user_id PK
    text assignment_slug PK "course/stem"
    timestamptz completed_at "server-set"
  }
  "auth.users" ||--o{ "public.lesson_bookmarks" : "user_id, deleted by cascade"
  "public.lesson_bookmarks" {
    uuid user_id PK
    text lesson_slug PK "course/stem"
    timestamptz created_at "server-set"
  }
  "auth.users" ||--o{ "public.decks" : "owner_id, deleted by cascade"
  "public.decks" ||--o{ "public.prompts" : "deck_id, deleted by cascade"
  "auth.users" ||--o{ "public.spins" : "owner_id, deleted by cascade"
  "public.decks" {
    uuid id PK
    uuid owner_id
    text name "1 to 60 characters"
    text kind "prompt or modifier"
    text copied_from "null, built-in deck slug"
    timestamptz created_at "server-set"
  }
  "public.prompts" {
    uuid id PK
    uuid deck_id
    text text "1 to 120 characters"
    int position
    timestamptz created_at "server-set"
  }
  "public.spins" {
    uuid id PK "client-generated"
    uuid owner_id
    text prompt_ref "no foreign key"
    text prompt_text "snapshot"
    text modifier_ref "null"
    text modifier_text "null"
    timestamptz spun_at "device time"
    timestamptz timer_ends_at "null"
    timestamptz created_at "server-set"
  }
  "auth.users" ||--o{ "public.boards" : "owner_id, deleted by cascade"
  "public.boards" ||--o{ "public.board_members" : "board_id, deleted by cascade"
  "public.boards" ||--o| "public.board_codes" : "board_id, deleted by cascade"
  "public.boards" ||--o{ "public.board_cells" : "board_id, deleted by cascade"
  "public.boards" ||--o{ "public.board_prompts" : "board_id, deleted by cascade"
  "public.boards" ||--o{ "public.board_swaps" : "board_id, deleted by cascade"
  "public.boards" {
    uuid id PK
    uuid owner_id
    text name "1 to 60 characters"
    text template "plain, weekly, bingo or blind_swap"
    text target_mode "same, separate or grid"
    text_array deck_refs "1 to 11"
    int pool_size
    smallint shots_required "1 to 10"
    timestamptz ends_at "null"
    timestamptz closed_at "null"
    timestamptz swap_started_at "null, set by start_swap"
  }
  "public.board_prompts" {
    uuid board_id PK
    text ref PK "snapshot of the pool"
    text text "1 to 120 characters"
  }
  "public.board_swaps" {
    uuid board_id PK
    uuid member_id PK "the member who receives the target"
    uuid spinner_id "unique per Board, never the member"
    timestamptz created_at
  }
  "public.board_members" {
    uuid board_id PK
    uuid user_id PK
    text target_ref "null, snapshot"
    timestamptz joined_at
  }
  "public.board_codes" {
    uuid board_id PK
    text code "unique, 20 hex characters"
  }
  "public.board_cells" {
    uuid id PK
    uuid board_id
    smallint position "0 to 24"
    text prompt_ref "snapshot"
  }
  "public.shots" ||--o{ "public.technique_guesses" : "shot_id, deleted by cascade"
  "auth.users" ||--o{ "public.technique_guesses" : "guesser_id, deleted by cascade"
  "public.technique_guesses" {
    uuid shot_id PK
    uuid guesser_id PK "one guess per member per Shot"
    text technique "a lesson slug"
    timestamptz created_at
  }
```

## `public.profiles`

Owned by the identity context ([README](../../src/domains/identity/README.md)). One row per account. Created in
`20261015183657_create_profiles.sql` (4.4); the theme columns were added in `20261015192357_add_profile_theme.sql`
(4.5); `home_timezone` was added in `20261017024544_profile_home_timezone.sql` (S8, PRD 4); `share_by_default` was added in
`20261017080315_share_by_default.sql` (E2, PRD 6); `is_admin` was added in `20261017122721_admin_review.sql` (E4, PRD 6); `display_name` was added in `20261017155848_board_targets.sql` (B5, PRD 5). Further columns
arrive with the PRD that first uses them, each with its own column grant (DL-0009).

| Column | Type | Rules |
|---|---|---|
| `id` | `uuid` | Primary key; foreign key to `auth.users(id)`, `on delete cascade` |
| `gear_profile` | `text`, null | A Gear profile slug. Check `^[a-z0-9]+(-[a-z0-9]+)*$`: the database checks the format only. Membership in the known slugs from `content/gear/` is checked by `updateGearProfile`. `null` means Show all lessons (every lesson, no Gear tips): the default for a new account and the result when the owner picks Show all lessons. The form value `none` is reserved for this and is never stored |
| `created_at` | `timestamptz` | Not null, default `now()` |
| `theme_accent` | `text` | Not null, default `'ink'`. Check: one of `ink`, `vermilion`, `cobalt` |
| `theme_scheme` | `text` | Not null, default `'system'`. Check: one of `system`, `light`, `dark` |
| `home_timezone` | `text`, null | The Home zone: a canonical IANA zone name such as `Asia/Kolkata`. Checks: at most 64 characters and the shape `^[A-Za-z_]+(/[A-Za-z0-9_+-]+){1,2}$`. The database checks the shape only; membership in the generated zone list is checked by `saveHomeZone` and by `homeZone()` on read. `null` means no saved zone (the card uses the browser's zone). It is the only location-like value stored per user |
| `share_by_default` | `boolean` | Not null, default `false`. The Me setting "Share assignment shots by default". It only pre-selects the upload sheet's "Share to Everyone" switch for assignment destinations (G8); nothing in the database derives `shots.is_shared` from it, so each Shot's sharing is still the value its owner sends. Existing rows read `false` |
| `display_name` | `text`, null | The name co-members see on Boards (G5; Community E3b is not built, so B5 added it). Checks: 1 to 30 characters, no control characters, no leading or trailing whitespace, not a reserved label (`You`, or `Member` with an optional number, any case), so a name cannot pose as the "Member N" or "You" the UI shows. `parseDisplayName` in `identity/domain/display-name.ts` trims and also rejects Unicode format characters (zero-width and direction marks), which the CHECK does not; keep the two in step. `null` means no name: Boards show that member's username, or "Member N" by join order if the username is also missing (DL-0055). The owner reads and edits it; co-members read it only through `board_member_names` |
| `is_admin` | `boolean` | Not null, default `false`. Admins review Reports (E4). Readable by its owner (select grant, owner policy), never updatable by any user role: the owner update policy covers the row, and the missing column grant is what stops self-promotion. Every existing and new account reads `false`; there is no in-app way to become an admin |

### Row Level Security

RLS is on. Policies:

| Policy | Operation | Rule |
|---|---|---|
| `profiles: owner reads` | select, `authenticated` | `(select auth.uid()) = id` |
| `profiles: owner updates` | update, `authenticated` | Same rule in `using` and `with check` |

The policies did not change in 4.5, S8, E2, E4 or B5: they already limit both operations to the owner's row.

There is no insert policy and no delete policy: no signed-in user can create or delete a row.

### Grants

All privileges are revoked from `anon` and `authenticated`, then granted back per column:

- `anon`: nothing.
- `authenticated`: select on `id`, `gear_profile`, `created_at`, `theme_accent`, `theme_scheme`, `home_timezone`,
  `share_by_default`, `is_admin`, `display_name`; update on `gear_profile`, `theme_accent`, `theme_scheme`,
  `home_timezone`, `share_by_default`, `display_name` (not `is_admin`).

Every new column needs its own select grant. Without it, `select('*')` fails with error 42501 (permission denied).
That is fail closed, but it looks like an outage, so add the grant in the same migration as the column.

### Setting an admin

The project owner sets an admin once, in the production SQL editor (treat it as production access; G7 of the
[Community Blueprint](../planning/completed/261016e_community.md)). No migration hard-codes an id:

```sql
update public.profiles set is_admin = true where id = '<user id>';
```

### Shared reads must exclude `home_timezone`

Only the owner can read a `profiles` row, and B5 did not widen that. Member names reach co-members through the
definer function `board_member_names` ([Boards RPCs](#rpcs), DL-0049), which returns `user_id`, `username` and `display_name`
and nothing else, so `home_timezone` and `is_admin` never leave the table. Any other shared read of `profiles` must
do the same (a narrow function, or a `security_invoker` view that omits `home_timezone`), never a widened select
policy on the table ([design spec §4](../superpowers/specs/2026-10-15-photo-academy-design.md)).

### Row lifecycle

- **Create:** trigger `on_auth_user_created` (after insert on `auth.users`) runs `private.handle_new_user()`, which
  inserts the row. If the trigger fails, sign-up is rolled back (fails closed).
- **Backfill:** the migration inserts a row for every existing `auth.users` account, idempotently
  (`on conflict do nothing`), because accounts made before 4.4 never fired the trigger.
- **Delete:** by cascade when the `auth.users` row is deleted.

`private.handle_new_user()` is `security definer` with `search_path = ''`, and execute is revoked from `public`,
`anon` and `authenticated`. The `private` schema is not exposed through the API (it is not in `config.toml`
`api.schemas`). A policy that calls a `private.*` helper needs an execute grant on the function to the roles that
evaluate the policy. Schema usage is granted once, by B2 (see [The `private` schema grant](#the-private-schema-grant)),
so every `private` function revokes execute from `authenticated` unless a policy or CHECK needs it.

Tests: `tests/db/profiles-rls.test.ts` (owner can, other user cannot, signed out cannot).

## Shots tables

Owned by the shots context ([README](../../src/domains/shots/README.md)). All three were created in
`20261016054504_shots.sql` (L3); the upload contract behind them is
[ADR 0020](../adr/0020-upload-and-storage-contract.md). The migration is additive: nothing existed to backfill.

- **No key columns.** R2 object keys are derived as `u/<owner_id>/<shot_id>/{full,thumb}` and never stored, so no row
  can point at another user's object.
- **EXIF is typed columns** (DL-0014), only the [ADR 0006](../adr/0006-client-side-image-processing.md) whitelist.
  There is no GPS column.
- **Share columns** (`is_shared`, `is_hidden`) were added to `shots` in `20261017062634_shots_sharing.sql` (E1, PRD 6).
  The migration is additive: existing rows become private and not hidden, with no backfill. E3 added the permissive
  select policy that lets other users read a shared, not hidden Shot ([ADR 0032](../adr/0032-community-visibility-and-moderation.md)).
- **Every `authenticated` policy is owner-scoped.** `anon` has no privileges on any of the three tables.

### `public.upload_grants`

One row per server-issued shot id. The sign route (L4) inserts it before the upload; it gates the `shots` insert and
counts the hourly limit. No foreign key to `shots`: the grant exists before the shot and outlives a deleted one.

| Column | Type | Rules |
|---|---|---|
| `shot_id` | `uuid` | Primary key |
| `user_id` | `uuid` | Not null; foreign key to `auth.users(id)`, `on delete cascade` |
| `issued_at` | `timestamptz` | Not null, default `now()`; not insertable, so a client cannot backdate it |

| Policy | Operation | Rule |
|---|---|---|
| `upload_grants: owner reads` | select, `authenticated` | `user_id = (select auth.uid())` |
| `upload_grants: owner inserts as self` | insert, `authenticated` | `with check` same rule |

No update or delete policy and no grant: a grant is permanent so deleting rows cannot reset the hourly limit.
Grants never expire; the planned orphan sweep can prune them. Grants: select on all three columns, insert on
`shot_id` and `user_id` only.

### `public.shots`

One row per Shot. Immutable once posted, except `is_shared`, which the owner can change.

| Column | Type | Rules |
|---|---|---|
| `id` | `uuid` | Primary key, no default; must match a grant of the owner (insert policy) |
| `owner_id` | `uuid` | Not null; foreign key to `auth.users(id)`, `on delete cascade` |
| `taken_at` | `timestamptz`, null | EXIF capture time |
| `device_type` | `text` | Not null. Check: `camera` or `phone` |
| `aperture` | `numeric(5,2)`, null | Check: greater than 0 and not NaN (`numeric(5,2)` caps it at 999.99) |
| `shutter` | `text`, null | Check: at most 64 characters |
| `iso` | `int`, null | Check: greater than 0 |
| `focal_mm` | `numeric(6,2)`, null | Check: greater than 0 and not NaN (`numeric(6,2)` caps it at 9999.99) |
| `lens` | `text`, null | Check: at most 200 characters |
| `created_at` | `timestamptz` | Not null, default `now()` |
| `is_shared` | `boolean` | Not null, default `false`. Private by default ([ADR 0009](../adr/0009-privacy-model.md)); the owner sets it on upload or later |
| `is_hidden` | `boolean` | Not null, default `false`. Set only by the report trigger (`private.hide_reported_shot`, E3) and cleared only by `public.resolve_shot_reports` (E4, `restored`); no user can write it |

The bounds on the EXIF columns mirror `exifSchema` and exist for storage: direct PostgREST inserts skip Zod and could
fill the 500 MB free tier. Oversize numbers fail with errcode 22003. The NaN checks are needed because Postgres orders
NaN above every number, so `NaN > 0` is true.

| Policy | Operation | Rule |
|---|---|---|
| `shots: owner reads` | select, `authenticated` | `owner_id = (select auth.uid())` |
| `shots: everyone reads shared` | select, `authenticated` | `is_shared and not is_hidden` (E3, [ADR 0032](../adr/0032-community-visibility-and-moderation.md)). A separate permissive policy that reads only `shots` columns, so it does not recurse through `shot_links`. `anon` holds no privilege on `shots` |
| `shots: board members read` | select, `authenticated` | `private.shot_on_my_board(id)` (B3, [ADR 0036](../adr/0036-board-membership-and-board-reads.md)): the Shot has a link to a Board the caller is a member of. Private or shared, and `is_hidden` is ignored, so a report never hides a Shot from its Board. Membership alone, not "open", so members keep reading a closed Board's Shots. The helper is a `security definer` function and the policy holds no `shot_links` subquery, so it does not recurse |
| `shots: owner inserts as self with a grant` | insert, `authenticated` | `owner_id` is the caller and an `upload_grants` row with the same `shot_id` and the caller's `user_id` exists |
| `shots: owner deletes` | delete, `authenticated` | `owner_id = (select auth.uid())` |
| `shots: owner updates sharing` | update, `authenticated` | Same rule in `using` and `with check` |

Grants to `authenticated`: select on every column (`is_shared` and `is_hidden` included), insert on every column except
`created_at` and `is_hidden` (so `is_shared` can be set on insert), update on `is_shared` only, delete. There is no
table-level update, so an update of any other column, `is_hidden` included, fails with errcode `42501`. `anon` has no
privilege on `shots`.

In plain words: an owner can share or unshare their own Shots and nothing else about them; they cannot hide or unhide
one. Any signed-in user can read another user's Shot only while it is shared and not hidden; a private or hidden
Shot is readable by its owner only, plus the members of any Board the Shot is linked to (B3). Board membership opens
the `shots` row and its image, never the poster's `shot_notes`, `shot_pairs`, `reactions` or `reports`: those policies
are owner-only or Everyone-only and never consult Shot visibility alone. Reading `owner_id` of such a Shot is allowed (select is table-wide), so owner-only
queries must filter on `owner_id` themselves (see the [shots README](../../src/domains/shots/README.md)).

### `public.shot_links`

Links a Shot to a wall. A link targets exactly one of an assignment (`assignment_slug`, a content slug, not a database
row) a spin (`spin_id`, a row of `spins`) or a Board (`board_id`, a row of `boards`, B3). A Board link may also name a
Bingo cell of that Board (`board_cell_id`).

| Column | Type | Rules |
|---|---|---|
| `shot_id` | `uuid` | Not null; foreign key to `shots(id)`, `on delete cascade` |
| `assignment_slug` | `text` | Null for a spin link. Check: a catalog slug `<course>/<stem>` (`^[a-z0-9]+(-[a-z0-9]+)*/[a-z0-9]+(-[a-z0-9]+)*$`) of at most 100 characters (DL-0018) |
| `spin_id` | `uuid` | Null for an assignment link. Foreign key to `spins(id)`, `on delete cascade` (S5) |
| `board_id` | `uuid` | Null for an assignment or spin link. Foreign key to `boards(id)`, `on delete cascade` (B3): a deleted Board takes its links, never the Shot. Users never delete Boards (they close them), so this fires on account delete or service-role cleanup |
| `board_cell_id` | `uuid` | Null unless the link names a Bingo cell. Composite foreign key `(board_cell_id, board_id)` to `board_cells (id, board_id)`, `on delete cascade`, so a cell of another Board fails with `23503`. A null cell skips the check (`MATCH SIMPLE`). Check `shot_links_board_cell_needs_board_check`: `board_cell_id is null or board_id is not null` |
| `techniques` | `text[]` | Not null, default `{}`. Check: at most 5 entries, and `private.valid_techniques(techniques)`: every element is a lesson slug of the same `<course>/<stem>` shape, at most 100 characters, no NULL elements |

`private.valid_techniques(text[])` is immutable SQL, `security invoker` (it reads no table). A CHECK runs with the
inserting role's privileges, so execute is granted to `authenticated` and `service_role` (revoked from `public` and
`anon`). Each shot can hold at most 10 links (trigger below); the bounds are storage limits for the same reason as above.

**One target per link (S5, [ADR 0030](../adr/0030-decks-as-content-and-spin-snapshots.md); B3).** A table CHECK,
`num_nonnulls(assignment_slug, spin_id, board_id) = 1` (widened from two columns in B3), rejects a link with both or neither. The old primary key
`(shot_id, assignment_slug)` was replaced by a unique constraint on the same columns, because a primary key cannot hold
a null `assignment_slug`. Nulls are distinct, so spin links never collide with it, and it is the `on conflict` arbiter
for assignment links. A partial unique index `(shot_id, spin_id) where spin_id is not null` does the same for spin
links. A partial unique index `(shot_id, board_id) where board_id is not null` does the same for Board links (one link
per Shot and Board, with or without a cell). Its leading `shot_id` still serves the cascade and per-shot lookups.

The migration `20261017113435_shot_links_spin.sql` is expand-only: every existing row keeps its slug and techniques and
gets `spin_id` null, so it already passes the CHECK. It sets a 5 second `lock_timeout`, counts the rows before and after,
and aborts if the count changed or a row breaks the CHECK. Deploy it before the app code that sends spin links (the
`create_shot` signature is unchanged, so old code keeps working).

The B3 migration `20261017130137_board_shots.sql` is expand-only the same way: existing rows get `board_id` and
`board_cell_id` null and pass the widened CHECK. It sets a 5 second `lock_timeout` and runs in one transaction, so it
fails fast and leaves nothing applied. Deploy it before the app code that sends Board links; `create_shot` keeps its
ten arguments, so old code keeps working.

| Policy | Operation | Rule |
|---|---|---|
| `shot_links: readers of the shot read` | select, `authenticated` | The linked shot is visible to the caller (an `exists` on `shots`, under its RLS). Since E3 that includes other users' Everyone Shots, so the links of a shared, not hidden Shot are readable by any signed-in user |
| `shot_links: shot owner inserts` | insert, `authenticated` | `with check`: the linked shot's `owner_id` is the caller, and a `spin_id`, when set, names a spin the caller owns (an `exists` on `spins`, under its owner-only policy), and a `board_id`, when set, passes `private.can_post_to_board(board_id)` (B3): the caller is a member and the Board is open. A Board the caller is not in, a closed or ended one, and one that does not exist all answer `42501` before the foreign key, so nothing about other Boards leaks |
| `shot_links: shot owner deletes` | delete, `authenticated` | Same owner rule |

No update policy and no update grant: relink is delete plus insert. Grants: select and insert on `shot_id`, `assignment_slug` and `techniques`,
delete. Select and insert are granted per column, so `spin_id` has its own grant (S5) and `board_id` and `board_cell_id` have theirs (B3, select and insert, no update); nothing is granted to `anon`.
Because the select policy follows the shot's visibility, it widened with `shots` in E3 without a rewrite.

**Accepted exposure (DL-0050):** `spin_id` is selectable, so since E3 other users who can read a shared Shot can read
its `shot_links.spin_id` values. The ids are opaque and `spins` stays owner-only, so nobody learns a prompt
(`tests/db/shot-links-spin-rls.test.ts`).

**Accepted exposure (DL-0048):** `board_id` and `board_cell_id` are selectable, so an Everyone reader of a shared Shot
that is also on a Board reads its opaque Board ids. `boards` and `board_cells` stay member-only, so a non-member learns
nothing about the Board, only that the Shot is on one (`tests/db/everyone-rls.test.ts`).

The same select grant widens one more read, also accepted: a Board member who reads a co-member's private Shot through
`shots: board members read` sees all of that Shot's link rows, because the `shot_links` select policy follows Shot
visibility. That includes the `board_id` of Boards the member is not in, the `spin_id`, and the assignment slugs and
techniques (so `shotDetail` links show them). All of it is opaque or non-sensitive: Boards are member-only and Spins
owner-only.

**Posting vs removing (B3).** `private.can_post_to_board` takes a `FOR KEY SHARE` lock on the caller's
`board_members` row. A concurrent `remove_board_member` deletes that row first, so it waits for the post to commit and
its later link delete then sees the new link. Without the lock, a post racing a removal could leave the removed
member's Shot on the wall.

No recursion: the `spins` policies never read `shot_links`, so the insert policy's `exists` on `spins` is safe.

**Recursion trap:** a `shots` read policy that queries `shot_links` will recurse, because the
`shot_links` select policy queries `shots` (E3's policy avoids it by reading `shots` columns only). Put that lookup in a private `security definer` helper (see
[Row lifecycle](#row-lifecycle) for the grants a policy helper needs).

### Indexes

| Index | Serves |
|---|---|
| `upload_grants (user_id, issued_at)` | The hourly count and the user cascade |
| `shots (owner_id, created_at desc)` | My shots archive (newest first), the owner policy, the quota count and the user cascade |
| `shot_links (assignment_slug)` | Assignment and lesson walls, which filter by slug |
| `shot_links` unique `(shot_id, assignment_slug)` | The shot cascade, per-shot lookups, and the `on conflict` arbiter for assignment links |
| `shot_links` partial unique `(shot_id, spin_id)` where `spin_id` is not null | The `on conflict` arbiter for spin links |
| `shot_links (spin_id)` partial, where `spin_id` is not null | The spin wall, past-spin thumbnails and the spin cascade |
| `shot_links` partial unique `(shot_id, board_id)` where `board_id` is not null | The `on conflict` arbiter for Board links |
| `shot_links_board_id_idx` `(board_id)` partial, where `board_id` is not null | The Board wall, the Board cascade and `remove_board_member`'s link delete |

### Triggers

All three trigger functions are `security definer` in `private` with `search_path = ''`, and execute is revoked from `public`,
`anon` and `authenticated`. They are `before insert ... for each row` triggers and fire for every role, the service
role included, because triggers are not RLS. Security definer is needed so the count covers every row of the user,
whatever the caller's select policy shows.

**Foreign owner, signed-in caller (E1).** These three functions return early, adding no count, when the caller's role is
`authenticated` (`current_setting('role')`, which keeps the caller's role inside a definer function) and the row belongs
to someone else: for `shots` and `upload_grants` the row's owner is not `auth.uid()`; for `shot_links` the linked Shot's
owner is not. RLS then rejects the insert with `42501`, so a caller can no longer tell from `53400` versus `42501`
whether another user is at a cap. Every insert policy on these tables requires the row to be the caller's, so no row
gets past the caps this way. The service role (role `service_role`, `auth.uid()` null) and the owner's own rows still
hit the caps.

**Residual rule:** a future `security definer` function that inserts into a capped table for another user inside a
signed-in session would bypass RLS and skip the cap, so it must enforce its own limit.

| Trigger | On | Rule |
|---|---|---|
| `enforce_link_limit` (`private.enforce_link_limit`) | `shot_links` | Takes a per-shot advisory lock, skips a link whose target already exists, compared as the triple `(assignment_slug, spin_id, board_id)` with `is not distinct from` (so a `create_shot` retry at 10 links works, and a spin or Board link never matches another kind; the cell is not compared, because a second link to the same Board adds no row), otherwise rejects the insert when the shot already has 10 links of any kind (B3 counts Board links). A bulk insert of 11 fails as a whole. Errcode `53400`. The cap is exact |
| `enforce_upload_grant_limit` (`private.enforce_upload_grant_limit`) | `upload_grants` | Takes a per-user advisory lock, then rejects the insert if the user already has 60 grants in the last hour. Errcode `53400` (L4 maps it to 429). The limit is exact |
| `enforce_shot_quota` (`private.enforce_shot_quota`) | `shots` | Takes a per-owner advisory lock, skips ids that already exist (so an idempotent retry at the cap works), otherwise rejects the insert when the owner already has 2,000 Shots. Errcode `53400`. The cap is exact |

The limits are also constants in `src/domains/shots/domain/limits.ts` (`UPLOAD_URLS_PER_HOUR`, `MAX_SHOTS_PER_USER`,
`MAX_LINKS_PER_SHOT`, `MAX_TECHNIQUES_PER_LINK`); change both together.

### `public.create_shot`

`public.create_shot(p_id, p_device_type, p_taken_at, p_aperture, p_shutter, p_iso, p_focal_mm, p_lens, p_is_shared boolean default false, p_links jsonb default '[]')`
inserts the Shot and its links in one transaction, for L4's confirm route. It is `security invoker`, so RLS, the grant
gate and column privileges apply to the caller, and the owner is always `auth.uid()`, never a parameter.

- Idempotent: `on conflict do nothing` on the shot and on each link, so a retried confirm adds nothing.
- If the shot already exists but belongs to someone else, it raises errcode `42501` before touching links.
- `p_links` is an array of `{ assignment_slug, techniques }`, `{ spin_id }` (S5) or `{ board_id, board_cell_id? }`
  (B3). Assignment links insert with `on conflict (shot_id, assignment_slug) do nothing`, spin links with
  `on conflict (shot_id, spin_id) where spin_id is not null do nothing`, Board links with
  `on conflict (shot_id, board_id) where board_id is not null do nothing`. An element with two target keys or none
  fails the CHECK (`23514`). A cell of another Board fails the composite foreign key (`23503`), after the `PB001`
  check.
- A `board_id` the caller may not post to raises errcode `PB001` with the fixed message "board not open to this post":
  not a member, closed, ended or nonexistent look the same, so the function is no membership oracle and carries no
  Board detail. The raise rolls back the whole call, Shot included, so nothing is half posted. The confirm route maps
  it to `board_closed` (HTTP 422) and the browser queue retries the post without the Board link (G9).
- A `spin_id` that is not one of the caller's own spins raises errcode `SP001` ("spin not found or not yet synced")
  before any link is inserted. A foreign spin and one that has not synced yet look the same, so the function is no
  oracle for other users' spins. The confirm route maps `SP001` to `spin_pending`, HTTP 503, which the browser queue
  retries (DL-0031).
- `p_is_shared` (E1) sits before `p_links`. The first value wins on a retry (`on conflict do nothing` keeps the stored
  row), and an explicit `null` stores `false`.
- The E1 migration drops the nine-argument function and creates the ten-argument one. `create or replace` with a new
  argument list would leave the old overload callable beside it (`PGRST203` for callers that omit `p_is_shared`).
- **Deploy order:** push the migration before the code that sends `p_is_shared`. Old code keeps working through the
  default; new code calling the old function fails.
- Execute is revoked from `public` and `anon` and granted to `authenticated`.

Tests: `tests/db/upload-grants-rls.test.ts`, `tests/db/shots-rls.test.ts`, `tests/db/shot-links-rls.test.ts`,
`tests/db/shot-links-spin-rls.test.ts`, `tests/db/create-shot.test.ts`, `tests/db/create-shot-spin.test.ts`,
`tests/db/sharing-rls.test.ts`, `tests/db/sharing-server-reads.test.ts`, `tests/db/shots-board-rls.test.ts`,
`tests/db/shot-links-board-rls.test.ts`.

**Migration test over existing rows.** `tests/db/migrations/shot-links-spin.sh` proves the S5 migration keeps
production-like data intact. It resets the local DB to the pre-S5 schema, seeds assignment links through the old
`create_shot` (including a Shot at the 10-link cap), applies S5 with `supabase migration up`, and asserts the rows,
walls and an old-payload retry are unchanged. It is not a vitest file, because it needs the pre-S5 schema. Run it from
the repo root with the local stack up, after asking, because it wipes local data like `./run db:reset`:

```bash
bash tests/db/migrations/shot-links-spin.sh
./run db:reset
```

Reset again afterwards to drop the seeded users before `./run test:db`.

## Shot progress tables

Owned by the shots context ([README](../../src/domains/shots/README.md)). Both were created in
`20261016203850_progress_notes_pairs.sql` (P1, [PRD 7](../prd/07-progress.md)). The migration is additive: nothing
existed to backfill, and a later migration can drop both tables.

- **Select reads the table's own `owner_id`, never `shots`.** PRD 6 widened who can read a Shot (E3). A Self-critique
  and a Before/after pair stay owner-only after that, because no select or delete policy here queries `public.shots`
  (unlike `shot_links`, whose read widens with `shots` on purpose). Same-owner is checked on the referenced Shots
  only at insert and update, where it is safe: `shots.owner_id` never changes (the only update grant on `shots` is `is_shared`).
- **Cascades.** Deleting a Shot removes its note and every pair it is in; deleting the account removes both tables'
  rows. `deleteShot` needs no change.
- **Table-wide select grants** on both: no column is hidden from the owner.
- **`anon` has no privileges** on either table.

### `public.shot_notes`

One Self-critique per Shot (an optional one-line "What would I change?").

| Column | Type | Rules |
|---|---|---|
| `shot_id` | `uuid` | Primary key; foreign key to `shots(id)`, `on delete cascade` |
| `owner_id` | `uuid` | Not null; foreign key to `auth.users(id)`, `on delete cascade` |
| `self_critique` | `text` | Not null. Check: 1 to 280 characters. Keep in sync with `SELF_CRITIQUE_MAX` in the shots domain |

| Policy | Operation | Rule |
|---|---|---|
| `shot_notes: owner reads` | select, `authenticated` | `owner_id = (select auth.uid())` |
| `shot_notes: owner inserts on own shot` | insert, `authenticated` | `with check`: `owner_id` is the caller and the Shot's `owner_id` is the caller |
| `shot_notes: owner updates` | update, `authenticated` | `using` `owner_id` is the caller; `with check` the same rule as insert |
| `shot_notes: owner deletes` | delete, `authenticated` | `owner_id = (select auth.uid())` |

Grants to `authenticated`: select, delete, insert on `(shot_id, owner_id, self_critique)` and update on
`(self_critique)` only, so `shot_id` and `owner_id` are fixed once inserted.

**Save contract: update, then insert, never upsert.** A PostgREST `upsert` on `shot_id` sends a full-row update
(`on conflict do update`), which needs update on `shot_id` and `owner_id`; the grant above refuses it with
errcode `42501`. Do not widen the update grant to make it work. `saveSelfCritique` (shots context, P2) updates `self_critique` where
`shot_id` is the Shot; if no row was updated it inserts; if the insert fails with `23505` (a concurrent insert won)
it retries the update once. Clearing the text deletes the row.

Index: none beyond the primary key. The owner reads a note by `shot_id`, and the user cascade scans this table,
which is bounded by the 2,000-Shot quota per user. Add `(owner_id)` if a query ever lists notes by owner.

Tests: `tests/db/shot-notes-rls.test.ts`.

### `public.shot_pairs`

A Before/after pair of two of the owner's Shots. The server orders the pair by Shot date (P3), so `before_shot_id` is
the older Shot.

| Column | Type | Rules |
|---|---|---|
| `id` | `uuid` | Primary key, default `gen_random_uuid()`; not insertable |
| `owner_id` | `uuid` | Not null; foreign key to `auth.users(id)`, `on delete cascade` |
| `before_shot_id` | `uuid` | Not null; foreign key to `shots(id)`, `on delete cascade` |
| `after_shot_id` | `uuid` | Not null; foreign key to `shots(id)`, `on delete cascade`; unique |
| `created_at` | `timestamptz` | Not null, default `now()`; not insertable, so a client cannot backdate it |

Constraints: `before_shot_id <> after_shot_id`, and `unique (after_shot_id)`. A newer Shot has one "before"; an old
Shot can be the "before" of many. A second pair with the same `after_shot_id` fails with errcode `23505`, which `createPair` answers as "already paired". The unique
constraint also caps pairs at the 2,000-Shot quota per user with no trigger.

| Policy | Operation | Rule |
|---|---|---|
| `shot_pairs: owner reads` | select, `authenticated` | `owner_id = (select auth.uid())` |
| `shot_pairs: owner inserts own shots` | insert, `authenticated` | `with check`: `owner_id` is the caller and both Shots' `owner_id` is the caller |
| `shot_pairs: owner deletes` | delete, `authenticated` | `owner_id = (select auth.uid())` |

No update policy and no update grant: re-pairing is delete plus insert. The shots context (P3) writes this table only through `createPair` (insert, the older Shot as `before_shot_id`) and `deletePair`, and reads it with `myPairs` and `pairFor`, always with `owner_id` filtered as well as RLS. Grants to `authenticated`: select, delete and
insert on `(owner_id, before_shot_id, after_shot_id)`. A pair that mixes in another user's Shot fails with errcode
`42501`.

| Index | Serves |
|---|---|
| `shot_pairs (owner_id, created_at desc)` | The Pairs list on My shots (newest first), the owner policy and the user cascade |
| `shot_pairs (before_shot_id)` | The `before_shot_id` cascade on Shot delete, and "A year ago" hiding Shots already reshot |
| `unique (after_shot_id)` | The `after_shot_id` cascade |

Tests: `tests/db/shot-pairs-rls.test.ts`.

In plain words: a user can read, add and remove only their own notes and pairs, and edit only the text of their own
notes. Another user and a signed-out visitor see nothing and can write nothing. The shared-viewer cases are added
with PRD 6's sharing subtask.

## `public.reports`

Owned by the shots context ([README](../../src/domains/shots/README.md)). Created in
`20261017091224_everyone_and_reports.sql` (E3, [PRD 6](../prd/06-community.md), [ADR 0032](../adr/0032-community-visibility-and-moderation.md)),
together with the Everyone read policy so no Shot is visible to others before a way to hide it exists. A Report is a
member flagging another member's Everyone Shot for one of four fixed reasons.

| Column | Type | Rules |
|---|---|---|
| `id` | `uuid` | Primary key, default `gen_random_uuid()` |
| `shot_id` | `uuid` | Not null; foreign key to `shots(id)`, `on delete cascade` |
| `reporter_id` | `uuid` | Not null, default `auth.uid()`; foreign key to `auth.users(id)`, `on delete cascade` |
| `reason` | `text` | Not null. Check: `off_topic`, `personal_or_private`, `offensive` or `other` |
| `created_at` | `timestamptz` | Not null, default `now()` |
| `resolved_at` | `timestamptz`, null | Set when an admin resolves the Report, by `public.resolve_shot_reports` (E4) |
| `resolution` | `text`, null | Check: `restored` or `removed` |

| Policy | Operation | Rule |
|---|---|---|
| `reports: reporter inserts on Everyone shots` | insert, `authenticated` | `reporter_id` is the caller, and the Shot is shared, not hidden and not owned by the caller |
| `reports: admin reads` | select, `authenticated` | `private.is_admin()` and the Report's Shot is shared (E4) |

Grants to `authenticated`: `insert (shot_id, reason)` and, since E4, `select (id, shot_id, reason, created_at,
resolved_at, resolution)`. There is no update or delete policy or grant for any user role, and `anon` has no
privilege. So the reporter is always the column default, nobody can pre-resolve or backdate a Report, and the owner
never learns who reported (G4). There is no select grant on `reporter_id`: selecting or filtering on it answers
`42501`, even for an admin, who judges the Shot and not the reporter. Reporters cannot read Reports back (the admin
policy tests `is_admin`, which they are not). The admin read is narrower than the Blueprint: it applies only while
the Shot is shared, so a Shot its owner makes private leaves the queue with its Reports ([DL-0036](../ai-methodology/decision-log.md)).

Partial unique index `reports_open_shot_id_reporter_id_key` on `(shot_id, reporter_id)` where `resolved_at is null`:
one open Report per reporter per Shot, and reporting again after a restore is allowed. It leads with `shot_id`, so it
also serves the admin's open-reports lookup. There are no plain foreign-key indexes; add them if the table grows past a few
thousand rows.

**Trigger `hide_reported_shot`** (after insert, per row) calls `private.hide_reported_shot()`, a `security definer`
function with `search_path = ''` and execute revoked from `public`, `anon` and `authenticated`. It sets
`shots.is_hidden = true` for the new Report's `shot_id`, so a Report hides the Shot from Everyone for every user at
once, the reporter included. It runs as the table owner because users hold no update on `is_hidden`.

In plain words: any signed-in member can report another member's Everyone Shot once, nobody but an admin can read a
Report, nobody can change one except through `resolve_shot_reports`, and the Shot disappears from Everyone
immediately. A second report by the same reporter fails with `42501` (the Shot is already hidden, so the insert policy
refuses it); `23505` is reachable only if a Shot is un-hidden while its Report is open. A Report hides a Shot from
Everyone only, not from boards (ADR 0032). Tests: `tests/db/reports-rls.test.ts`, `tests/db/everyone-rls.test.ts`,
`tests/db/admin-review-rls.test.ts`.

### Admin review (E4)

Created in `20261017122721_admin_review.sql` ([ADR 0032](../adr/0032-community-visibility-and-moderation.md),
[DL-0036](../ai-methodology/decision-log.md)). It is additive: a column with a constant default, two select policies
and a function; nothing to backfill.

| Object | What it does |
|---|---|
| `profiles.is_admin` | See [`public.profiles`](#publicprofiles) |
| `private.is_admin()` | `stable`, `security definer`, `search_path = ''`. Returns the caller's own `profiles.is_admin`, `false` for anon or no row. It runs as the table owner so a `shots` or `reports` policy can use it without depending on the `profiles` policies, and it cannot recurse. Execute is revoked from `public` and `anon` and granted to `authenticated` (listed in [The `private` schema grant](#the-private-schema-grant)) |
| `shots: admin reads shared` | select, `authenticated`: `is_shared and (select private.is_admin())`. The admin reads shared Shots, hidden ones included, never a private Shot. A separate permissive policy: the owner and Everyone policies are untouched, and the Everyone wall still filters `is_hidden` itself |
| `reports: admin reads` | See the [`public.reports`](#publicreports) policies |
| `public.resolve_shot_reports(p_shot_id uuid, p_action text)` | The first `public` `security definer` function (`search_path = ''`, execute revoked from `public` and `anon`, granted to `authenticated`). Definer because users hold no update on `shots.is_hidden` or on `reports`. It is the whole authorisation check |

`resolve_shot_reports` checks in this order, so a non-admin learns nothing about the action or the Shot:

1. Caller is not an admin: errcode `42501`.
2. `p_action` is null or not `restored` or `removed`: `22023`.
3. The Shot is missing or not shared: `P0002`. A private Shot is out of review; its open Reports stay open.

Then `restored` sets `is_hidden = false` (back on Everyone for everyone). `removed` leaves the Shot hidden and stored
(G1: off Everyone and non-destructive; the owner keeps it privately and can delete it). Either way every open Report on
the Shot gets `resolved_at = now()` and the resolution; Reports already resolved keep their earlier record. The shots
context calls it through `resolveShotReports`.

In plain words: an admin sees reported shared Shots and the reasons, never who reported, and can restore a Shot or
take it off Everyone. A non-admin can do none of it and cannot make themselves an admin. Tests:
`tests/db/admin-review-rls.test.ts`, `tests/db/profiles-rls.test.ts`.

### Resolving a Report

Use `/admin/reports` ([architecture](architecture.md)), signed in as an admin. The owner makes the first admin with the
[SQL statement above](#setting-an-admin). There is no SQL runbook for restoring or removing a Report any more.

## Admin accounts (PRD 8)

Created in `20261019133138_admin_accounts.sql` ([ADR 0040](../adr/0040-admin-account-management.md),
[DL-0057](../ai-methodology/decision-log.md)). It is additive: five functions and no table, policy or grant change on
an existing object, so there is nothing to backfill. Every read for `/admin/users` goes through these, never the
service role. Each is `security definer` (it reads `auth.users` and other users' rows), `plpgsql`, `stable` and
`search_path = ''`. Execute is revoked from `public` and `anon` (Supabase's default privileges grant `anon` directly)
and granted to `authenticated`.

| Function | Returns | Reads |
|---|---|---|
| `public.admin_accounts()` | `table (user_id, username, created_at, last_sign_in_at, banned_until, is_admin)` | `auth.users` left-joined to `profiles`, ordered by username then id. `is_admin` is `false` when there is no profile row |
| `public.admin_target_is_admin(p_user_id uuid)` | `boolean` | `profiles.is_admin` of the target. The identity server asks it before it bans or deletes and refuses an admin (reset and rename are allowed on admin accounts). The migration's comment says "ban, reset or delete"; the applied file is not edited, and only disable and delete refuse admin targets ([DL-0061](../ai-methodology/decision-log.md)) |
| `public.admin_shot_counts()` | `table (owner_id, shot_count bigint)` | `shots`, one grouped scan. Owners with no Shot are absent (the app reads 0) |
| `public.admin_boards_created(p_user_id uuid)` | `bigint` | `boards` where `owner_id` is the target: the Boards that go with a deleted account (the `owner_id` cascade), shown in the delete confirmation |
| `public.admin_upload_grant_ids(p_user_id uuid)` | `setof uuid` | `upload_grants.shot_id` of the target, including grants whose Shot was never confirmed, so the R2 purge before `deleteUser` misses no object key. Ordered by `shot_id` since `20261019183513_admin_delete_guards.sql`, so paged reads are stable |
| `public.admin_last_grant_at(p_user_id uuid)` | `timestamptz` | `max(issued_at)` of the target's `upload_grants`, or null with none (served by `upload_grants_user_id_issued_at_idx`). The delete flow refuses while an upload link may still be open ([DL-0062](../ai-methodology/decision-log.md)) |

Every function runs the gate first: `if not (select private.is_admin())` raises `42501` before any argument is looked
at, so a non-admin gets the same error for a real and an invented user id and learns nothing. They are `plpgsql`, not
`sql`, so the gate can raise instead of returning an empty set (the `resolve_shot_reports` shape).

The column list of `admin_accounts` is the exposure boundary on `auth.users`: six fields, never the email, password
hash, metadata or tokens. `username` is derived from the email and is `null` unless the address is
`<username>@users.invalid` (the same guard as `board_member_names`).

These are `public` functions, so they are not in [The `private` schema grant](#the-private-schema-grant) table, which
covers `private` functions only.

Known exposure: an admin sees counts, and the upload grant ids, of other users' private Shots. That is not access to
the photos: the admin cannot get signed URLs for them, because `shot-urls` re-checks the ids through RLS, and an admin
reads shared Shots only.

In plain words: an admin sees every account with its username and activity dates, how many Shots each has, and what a
delete would take with it. Anyone else gets `42501` from all five. Tests: `tests/db/admin-accounts-rls.test.ts`.

### Row lifecycle on account delete

Delete account (PRD 8, 4.4, [ADR 0042](../adr/0042-account-delete-call-site.md), [DL-0062](../ai-methodology/decision-log.md))
first disables the account, so it can get no new upload grant. It refuses (`recent_upload`) while the newest grant
(`admin_last_grant_at`) is no more than 11 minutes old (the 600 s upload URL lifetime plus a 60 s margin), and the account stays disabled for a retry. Then it removes the R2
objects named by the account's `upload_grants` rows (`admin_upload_grant_ids`), then calls `auth.admin.deleteUser`. Every foreign key to
`auth.users` is `on delete cascade`, so that one call removes every row the account owns: profile, Shots and their
links, notes, pairs, Reports and Reactions it made, grants, Spins, Decks, Friends, Board memberships and the rest. In
plain words: a deleted creator's Boards go for every member, and co-members keep their own Shots (a Shot's Board link
goes with the Board; the Shot stays with its owner). An R2 failure stops before `deleteUser`, so the account and its
rows stay and the admin retries. The only migration is `20261019183513_admin_delete_guards.sql` (the two functions above). Test: `tests/db/admin-delete-account.test.ts`.

## `public.reactions`

Owned by the shots context ([README](../../src/domains/shots/README.md)). Created in
`20261017105821_reactions.sql` (E5, [PRD 6](../prd/06-community.md), [DL-0037](../ai-methodology/decision-log.md)).
A Reaction is one fixed prompt ("Great light", "Try a lower angle") a member gives on another member's Everyone Shot.
It is feedback for the photographer alone: never counted for others, never named, never timed.

| Column | Type | Rules |
|---|---|---|
| `shot_id` | `uuid` | Not null; foreign key to `shots(id)`, `on delete cascade` |
| `reactor_id` | `uuid` | Not null, default `auth.uid()`; foreign key to `auth.users(id)`, `on delete cascade` |
| `prompt_key` | `text` | Not null. Check: matches `^[a-z0-9]+(-[a-z0-9]+)*$` and at most 50 characters |
| `created_at` | `timestamptz` | Not null, default `now()` |

Primary key `(shot_id, reactor_id, prompt_key)`: one row per reactor per prompt, so reacting twice is a `23505`, not a
second vote. It leads with `shot_id`, so it also serves the owner's per-Shot read and the Feedback marker lookup. There
is no index on `reactor_id`; add one if the table grows past a few thousand rows.

The database checks a key's shape only. Which keys exist is `content/reactions/prompts.md`; `toggleReaction` checks
membership, so a new prompt needs no migration, and reads drop a key that is no longer in the file.

| Policy | Operation | Rule |
|---|---|---|
| `reactions: reactor reads own on Everyone shots` | select, `authenticated` | `reactor_id` is the caller, and the Shot is shared and not hidden |
| `reactions: shot owner reads` | select, `authenticated` | the Shot belongs to the caller, whatever its visibility |
| `reactions: reactor inserts on Everyone shots` | insert, `authenticated` | `reactor_id` is the caller, and the Shot is shared, not hidden and not owned by the caller |
| `reactions: reactor deletes own` | delete, `authenticated` | `reactor_id` is the caller |

Grants to `authenticated`: `select (shot_id, prompt_key)`, `insert (shot_id, prompt_key)` and `delete`. There is no
grant on `reactor_id` or `created_at`, no update grant, and `anon` has no privilege. Policies may still read
`reactor_id`; clients cannot select, filter, order by or write it, so selecting it answers `42501`. The reactor is
always the column default, and nobody learns who reacted or when.

In plain words: the Shot's owner sees which prompts were given on their Shot, in any visibility; a reactor sees only
their own Reactions, and only while the Shot is on Everyone. Nobody else reads anything, and walls carry no reaction
data. A Reaction cannot be added to a private, hidden or own Shot (`42501`). A reactor can retract only their own.

Delete works only on rows the caller can see, so a reactor cannot retract after the Shot leaves Everyone: the delete
removes nothing, without an error, until the Shot is shared again. A definer retract was rejected (DL-0037).

Accepted limit (G10, LOW): `ownerReactions` returns distinct prompts, so the app never shows a count. The owner's raw
API still returns one row per reactor, so it gives a per-prompt count of reactors. Rows come in arrival or
primary-key order, so a request can also show that one unnamed person gave two prompts. No name, time or `reactor_id` is reachable. A definer function returning distinct prompts would close
this; the owner can ask for it. Tests: `tests/db/reactions-rls.test.ts`.

## Learning progress tables

Owned by the learning context ([README](../../src/domains/learning/README.md)). Both were created in
`20261016172212_learning_progress.sql` (L7). The migration is additive: nothing existed to backfill.

- **Completion is sticky** (DL-0013 in the [Learn Blueprint](../planning/completed/261015b_learn.md)). A row is never
  updated or deleted by the user: deleting a Shot does not un-complete an Assignment, and the timestamp is the first
  time it happened. Only deleting the account removes rows (`on delete cascade`).
- **Slugs** have the catalog shape `<course>/<stem>`, the same CHECK as `shot_links.assignment_slug`: at most 100
  characters and `^[a-z0-9]+(-[a-z0-9]+)*/[a-z0-9]+(-[a-z0-9]+)*$`. A bad slug fails with errcode `23514`.
- **Writes are idempotent.** The app writes with `upsert(rows, { onConflict, ignoreDuplicates: true })`, which is
  `on conflict do nothing` and needs only the insert privilege. A repeat leaves one row and the first timestamp.
- **No extra index.** The primary key `(user_id, <slug>)` serves the owner's select and the user cascade.
- **`anon` has no privileges** on either table.

### `public.lesson_progress`

One row per Lesson a user marked read (an explicit action, not scroll or time on page).

| Column | Type | Rules |
|---|---|---|
| `user_id` | `uuid` | Primary key part; not null; foreign key to `auth.users(id)`, `on delete cascade` |
| `lesson_slug` | `text` | Primary key part; not null; slug CHECK above |
| `read_at` | `timestamptz` | Not null, default `now()`; not insertable, so a client cannot backdate it |

### `public.assignment_progress`

One row per Assignment a user completed: the confirm route records it once the user's own Shots linked to the
Assignment reach its `shots_required`. The database does not check the link count; a user writing a row directly
through the API only changes their own progress, which no one else can read.

| Column | Type | Rules |
|---|---|---|
| `user_id` | `uuid` | Primary key part; not null; foreign key to `auth.users(id)`, `on delete cascade` |
| `assignment_slug` | `text` | Primary key part; not null; slug CHECK above |
| `completed_at` | `timestamptz` | Not null, default `now()`; not insertable, so a client cannot backdate it |

### Row Level Security and grants

Each table has the same two policies, where `<table>` is `lesson_progress` or `assignment_progress`:

| Policy | Operation | Rule |
|---|---|---|
| `<table>: owner reads` | select, `authenticated` | `user_id = (select auth.uid())` |
| `<table>: owner inserts as self` | insert, `authenticated` | `with check` same rule |

No update or delete policy and no such privilege. Grants to `authenticated`: select on all three columns, insert on
`user_id` and the slug column only. Everything is revoked from `anon`.

In plain words: a user can read and add only their own progress rows, and cannot change or remove them. Another
user and a signed-out visitor see nothing and can write nothing.

Tests: `tests/db/progress-rls.test.ts`.

## `public.lesson_bookmarks`

Owned by the learning context ([README](../../src/domains/learning/README.md)). Created in
`20261016185010_lesson_bookmarks.sql` (N3). One row per Lesson a learner saved to return to (a Bookmark). Additive:
nothing existed to backfill. Lessons only; an Assignment bookmark would be a separate additive table.

| Column | Type | Rules |
|---|---|---|
| `user_id` | `uuid` | Primary key part; not null; foreign key to `auth.users(id)`, `on delete cascade` |
| `lesson_slug` | `text` | Primary key part; not null. Check: a catalog slug `<course>/<stem>` of at most 100 characters (DL-0018), the same as `lesson_progress` |
| `created_at` | `timestamptz` | Not null, default `now()`; not insertable, so a client cannot backdate it and "newest first" cannot be forged |

Unlike progress, a Bookmark is **not sticky**: the owner can delete it (un-bookmark). There is still no update: a toggle
is an insert or a delete. The app inserts with `on conflict do nothing`, so a repeat keeps one row and the first
`created_at`. Rows whose lesson later leaves the catalog are ignored when rendering, not cascaded.

No extra index: the primary key `(user_id, lesson_slug)` serves the owner's select and the user cascade.

| Policy | Operation | Rule |
|---|---|---|
| `lesson_bookmarks: owner reads` | select, `authenticated` | `user_id = (select auth.uid())` |
| `lesson_bookmarks: owner inserts as self` | insert, `authenticated` | `with check` same rule |
| `lesson_bookmarks: owner deletes` | delete, `authenticated` | `user_id = (select auth.uid())` |

No update policy and no update privilege. Everything is revoked from `anon` and `authenticated`, then granted to
`authenticated`: select on all three columns, insert on `user_id` and `lesson_slug` only, delete.

In plain words: a user can read, add and remove only their own Bookmarks. Another user and a signed-out visitor see
nothing and can write nothing. The database checks the slug format, not catalog membership, so a signed-in user can
insert a well-formed slug for a lesson that does not exist; the row is private to them and ignored at render.

Tests: `tests/db/bookmarks-rls.test.ts`.

## Challenges tables

Owned by the challenges context ([README](../../src/domains/challenges/README.md)). All three were created in
`20261017024502_challenges.sql` (S3, [PRD 4](../prd/04-spin.md), [ADR 0030](../adr/0030-decks-as-content-and-spin-snapshots.md)).
The migration is additive: nothing existed to backfill, and a later migration can drop all three.

- **Built-in decks are not rows.** They stay in `content/decks/*.yml`, so `decks.owner_id` is never null and no policy
  ever lets one user read another's deck.
- **A spin is a snapshot.** It stores `prompt_ref` plus `prompt_text` (and the same pair for the modifier) with no
  foreign key to `prompts`. Deleting a deck or a Prompt leaves past spins intact.
- **Every `authenticated` policy is owner-scoped.** `anon` has no privileges on any of the three tables.
- **Limits are also constants** in `src/domains/challenges/domain/limits.ts`; change both together.

### `public.decks`

A user's own prompt or modifier deck.

| Column | Type | Rules |
|---|---|---|
| `id` | `uuid` | Primary key, default `gen_random_uuid()`; not insertable |
| `owner_id` | `uuid` | Not null; foreign key to `auth.users(id)`, `on delete cascade` |
| `name` | `text` | Not null. Check: 1 to 60 characters |
| `kind` | `text` | Not null. Check: `prompt` or `modifier` |
| `copied_from` | `text`, null | A built-in deck slug (`^[a-z0-9]+(-[a-z0-9]+)*$`, at most 100 characters). Not a foreign key: built-ins are content |
| `created_at` | `timestamptz` | Not null, default `now()`; not insertable |

| Policy | Operation | Rule |
|---|---|---|
| `decks: owner reads` | select, `authenticated` | `owner_id = (select auth.uid())` |
| `decks: owner inserts as self` | insert, `authenticated` | `with check` same rule |
| `decks: owner renames` | update, `authenticated` | Same rule in `using` and `with check` |
| `decks: owner deletes` | delete, `authenticated` | `owner_id = (select auth.uid())` |

Grants to `authenticated`: select, delete, insert on `(owner_id, name, kind, copied_from)` and update on `(name)` only,
so a deck's owner, kind and origin are fixed once inserted. No `decks` policy reads `prompts`, so the `prompts` policies
(which read `decks`) cannot recurse.

### `public.prompts`

The Prompts of a user deck. There is no `owner_id`: ownership is the deck's.

| Column | Type | Rules |
|---|---|---|
| `id` | `uuid` | Primary key, default `gen_random_uuid()`; not insertable |
| `deck_id` | `uuid` | Not null; foreign key to `decks(id)`, `on delete cascade` |
| `text` | `text` | Not null. Check: 1 to 120 characters |
| `position` | `int` | Not null, default `0` |
| `created_at` | `timestamptz` | Not null, default `now()`; not insertable |

| Policy | Operation | Rule |
|---|---|---|
| `prompts: deck owner reads` | select, `authenticated` | An `exists` on `decks` where the deck is this Prompt's and its `owner_id` is the caller |
| `prompts: deck owner inserts` | insert, `authenticated` | `with check` same rule |
| `prompts: deck owner edits` | update, `authenticated` | Same rule in `using` and `with check` |
| `prompts: deck owner deletes` | delete, `authenticated` | Same rule in `using` |

Grants to `authenticated`: select, delete, insert on `(deck_id, text, position)` and update on `(text, position)` only.
`deck_id` is not updatable, so a Prompt never moves to another deck, and the per-deck cap only has to watch inserts.

### `public.spins`

One row per spin. Immutable once stored.

| Column | Type | Rules |
|---|---|---|
| `id` | `uuid` | Primary key, no default: the client generates it (the offline queue), so a sync retry is `on conflict (id) do nothing` |
| `owner_id` | `uuid` | Not null; foreign key to `auth.users(id)`, `on delete cascade` |
| `prompt_ref` | `text` | Not null. Check: `private.is_prompt_ref` |
| `prompt_text` | `text` | Not null. Check: 1 to 120 characters. The snapshot shown for this spin |
| `modifier_ref` | `text`, null | Check: `private.is_prompt_ref` |
| `modifier_text` | `text`, null | Check: 1 to 120 characters |
| `spun_at` | `timestamptz` | Not null. Device time of the spin; its window is checked by the trigger below |
| `timer_ends_at` | `timestamptz`, null | Check: after `spun_at` and at most 24 hours after it |
| `created_at` | `timestamptz` | Not null, default `now()`; not insertable, so the hourly limit counts server time |

A table check requires `modifier_ref` and `modifier_text` to be both set or both null (`num_nonnulls(...) in (0, 2)`).

**Prompt ref format.** `private.is_prompt_ref(text)` accepts the same formats as `parsePromptRef` in
`src/domains/challenges/domain/decks.ts`: a lowercase user Prompt uuid, or `<deck>/<key>` where the deck is a
slug that is not uuid-shaped and the key is a slug (a generated lesson key carries `--`). Total length is capped at
200 characters (`MAX_PROMPT_REF_LENGTH`), a limit enforced only in the database: `parsePromptRef` has none, so S4's Zod
schema must apply it before a spin is queued. The database checks the format only, not that the deck or key exists. It is
immutable SQL, `security invoker`; a CHECK runs with the inserting role's privileges, so execute is granted to
`authenticated` and `service_role` (revoked from `public` and `anon`).

| Policy | Operation | Rule |
|---|---|---|
| `spins: owner reads` | select, `authenticated` | `owner_id = (select auth.uid())` |
| `spins: owner inserts as self` | insert, `authenticated` | `with check` same rule |

No update or delete policy and no such grant: a spin is immutable. Grants to `authenticated`: select, and insert on
`(id, owner_id, prompt_ref, prompt_text, modifier_ref, modifier_text, spun_at, timer_ends_at)`.

Since S5, `shot_links.spin_id` references this table with `on delete cascade`: a Shot's spin links go when the account
(and so its spins) is deleted. Which Shots are on a spin is read from `shot_links`; `spins` holds no Shot columns.

### Indexes

| Index | Serves |
|---|---|
| `decks (owner_id, created_at)` | The owner's deck list (oldest first), the owner policy, the per-owner cap count and the user cascade |
| `prompts (deck_id, position)` | A deck's Prompts in order, the policies' deck lookup, the per-deck cap count and the deck cascade |
| `spins (owner_id, spun_at desc)` | Past spins (newest first), the owner policy and the user cascade |
| `spins (owner_id, created_at)` | The hourly limit count; without it each insert scans the owner's whole spin history |

### Triggers

All three trigger functions are `security definer` in `private` with `search_path = ''`, and execute is revoked from
`public`, `anon` and `authenticated`. They are `before insert ... for each row` triggers and fire for every role, the
service role included. Security definer makes each count cover every row, whatever the caller's select policy shows. Each
takes a transaction advisory lock first, so concurrent inserts for the same key cannot overshoot; rows of the same
statement are counted, so an oversized bulk insert fails as a whole.

| Trigger | On | Lock | Rule |
|---|---|---|---|
| `enforce_deck_limit` | `decks` | Per owner | Rejects the insert when the owner already has 50 decks. Errcode `53400` |
| `enforce_prompt_limit` | `prompts` | Per deck | Rejects the insert when the deck already has 200 Prompts. Errcode `53400` |
| `enforce_spin_rules` | `spins` | Per owner | See below |

`enforce_spin_rules`:

1. If a spin with this `id` already exists it returns at once, so an idempotent retry (`on conflict (id) do nothing`)
   skips both checks and needs the insert privilege only.
2. `spun_at` must be within 30 days back and 5 minutes ahead of server time, else errcode `23514` (a check violation,
   not a quota: a queued spin outside the window will never be accepted, so the client drops it and does not retry).
3. Rejects the insert when the owner already has 60 spins in the last hour, counted by server `created_at`. A client
   cannot backdate `spun_at` to escape the limit. Errcode `53400`.

Constants: `MAX_DECKS_PER_OWNER`, `MAX_PROMPTS_PER_DECK`, `SPINS_PER_HOUR`, `SPUN_AT_MAX_PAST_DAYS`,
`SPUN_AT_MAX_FUTURE_MINUTES`, `TIMER_MAX_HOURS`, `MAX_DECK_NAME_LENGTH`, `MAX_PROMPT_TEXT_LENGTH`,
`MAX_PROMPT_REF_LENGTH`, `MAX_DECK_SLUG_LENGTH`.

**Known trade-off.** The cap triggers run before the RLS `with check`, so a signed-in user who inserts a row with another
user's `owner_id` gets a cap error (`53400`) or a policy error (`42501`) and so learns whether that user is at a cap.
It needs the victim's uuid and leaks one bit; see [ADR 0030](../adr/0030-decks-as-content-and-spin-snapshots.md). The
same pattern applied to `upload_grants`, `shot_links` and `shots`; E1 closed it for those three (see
[Triggers](#triggers) under Shots tables). The decks, prompts and spins triggers are unchanged.

In plain words: a user can read, add, rename and delete only their own decks and Prompts, and read and add only their own
spins. Another user and a signed-out visitor see nothing and can write nothing.

Tests: `tests/db/decks-rls.test.ts`, `tests/db/prompts-rls.test.ts`, `tests/db/spins-rls.test.ts`,
`tests/db/challenges-bounds.test.ts`, `tests/db/challenges-catalog-refs.test.ts`.

## Boards tables

Owned by the challenges context ([README](../../src/domains/challenges/README.md)). The first four were created in
`20261017101202_boards.sql` (B2, [PRD 5](../prd/05-boards.md), [ADR 0036](../adr/0036-board-membership-and-board-reads.md)).
The migration is additive: nothing existed to backfill, and a later migration can drop the RPCs, helpers and tables.
`board_prompts` and `board_swaps` were added in `20261017155848_board_targets.sql` (B5, also additive).
`technique_guesses` and `private.shot_guessable` were added in `20261017222500_technique_guesses.sql` (B8, additive;
fix forward by a later migration that drops them).

- **Members are the audience.** Every read goes through the `private` helpers below, so "a non-member sees nothing"
  is one function's truth table.
- **Targets are drawn in SQL** (B5, DL-0049). `set_board_pool` snapshots the Board's Prompt pool into `board_prompts`;
  `set_member_target` draws from it and `start_swap` pairs the members, so no caller supplies a target's text.
- **Prompts on a Board are snapshots** (`*_ref` plus `*_text`, no foreign key to `prompts`), so members never read the
  creator's decks ([ADR 0030](../adr/0030-decks-as-content-and-spin-snapshots.md)).
- **Writes go through the RPCs below.** The only direct write is the owner setting `closed_at` on an open Board.
- **Closed is derived** (DL-0046): `closed_at` is set or `ends_at` has passed. No column stores a status, and the
  timer (`timer_minutes`) is display only.
- **`anon` has no privileges** on any of the four tables.
- **Limits are also constants** in `src/domains/challenges/domain/limits.ts` and `domain/boards.ts`
  (`validateBoardSettings`); change both together. `tests/fixtures/board-settings.ts` pins them against each other.
  `MAX_DECK_REF_LENGTH` (100) mirrors the `deck_refs` CHECK.

### `public.boards`

One row per Board.

| Column | Type | Rules |
|---|---|---|
| `id` | `uuid` | Primary key, default `gen_random_uuid()` |
| `owner_id` | `uuid` | Not null; foreign key to `auth.users(id)`, `on delete cascade` |
| `name` | `text` | Not null. Check: 1 to 60 characters with a non-space character |
| `template` | `text` | Not null. Check: `plain`, `weekly`, `bingo` or `blind_swap` |
| `target_mode` | `text` | Not null. Check: `same`, `separate` or `grid` |
| `assign_mode` | `text`, null | Check: `spin`, `creator`, `self` or `swap`. Set exactly when `target_mode` is `separate`; `swap` exactly on `blind_swap` |
| `shared_target_ref`, `shared_target_text` | `text`, null | The shared target as a snapshot. Both set exactly when `target_mode` is `same`; text at most 120 characters, ref checked by `private.is_prompt_ref` |
| `extra_credit_ref`, `extra_credit_text` | `text`, null | The Weekly Extra credit twist as a snapshot; both or neither; only on `weekly` |
| `deck_refs` | `text[]` | Not null. Check: 1 to 11 entries, each a deck slug or user deck uuid of 1 to 100 characters, no repeats (`private.valid_deck_refs`) |
| `pool_size` | `int` | Not null. Check: greater than 0. The distinct Prompts across the chosen decks, counted by the create action because built-in decks are content. On a `separate` Board `set_board_pool` overwrites it with the stored pool's row count (B5). A creator who lies about it through PostgREST only affects their own Board |
| `grid_size` | `smallint`, null | Check: 3 or 5. Set exactly when `target_mode` is `grid`, and `pool_size` must be at least `grid_size` squared |
| `shots_required` | `smallint` | Not null, default `3`. Check: 1 to 10 |
| `timer_minutes` | `int`, null | Check: 5 to 1440. Display only |
| `ends_at` | `timestamptz`, null | Check: after `created_at` and at most 31 days after it |
| `closed_at` | `timestamptz`, null | Set by `close_board` or the owner's update |
| `swap_started_at` | `timestamptz`, null | Set once by `start_swap` (B5), never by a user. Members read it (the table select grant) because they cannot read other members' `board_swaps` rows; the page shows "swap started" from it. Once set, joining fails and a member cannot be removed or leave |
| `created_at` | `timestamptz` | Not null, default `now()`; not writable by users |

Table checks tie the modes together: Plain is `same` or `separate`, Weekly is any, Bingo is `grid`, Blind Swap is
`separate`.

| Policy | Operation | Rule |
|---|---|---|
| `boards: members read` | select, `authenticated` | `private.is_board_member(id)` |
| `boards: owner closes while open` | update, `authenticated` | `using`: the caller owns it and `private.board_is_open(id)`; `with check`: the caller owns it and `closed_at` is not null |

Grants to `authenticated`: select, and update on `(closed_at)` only (so `swap_started_at` is not writable). There is no insert policy (`create_board`) and no
delete policy (a Board is closed, not deleted). A closed Board cannot be reopened.

### `public.board_members`

Who is on a Board. The creator is added by trigger `add_board_creator_as_member` (`private`, definer, after insert on
`boards`) for every insert path.

| Column | Type | Rules |
|---|---|---|
| `board_id` | `uuid` | Primary key part; foreign key to `boards(id)`, `on delete cascade` |
| `user_id` | `uuid` | Primary key part; foreign key to `auth.users(id)`, `on delete cascade` |
| `target_ref`, `target_text` | `text`, null | The member's Target as a snapshot; both or neither. Written only by `set_member_target` (B5), with the text copied from `board_prompts` |
| `modifier_ref`, `modifier_text` | `text`, null | The member's twist as a snapshot; both or neither |
| `target_source` | `text`, null | Check: `spin`, `creator`, `self` or `swap` |
| `joined_at` | `timestamptz` | Not null, default `now()` |

No unique index on `target_ref`: a repeat is allowed once the pool is exhausted. B5's draw enforces "no repeats while
prompts remain": it prefers a Prompt no other member holds and repeats only when every Prompt is held. A creator-set
target (`creator` mode) is not checked for repeats.

| Policy | Operation | Rule |
|---|---|---|
| `board_members: members read` | select, `authenticated` | `private.is_board_member(board_id)` |

Grant to `authenticated`: select only. No insert, update or delete policy: `join_board` and `accept_board_invite` insert (through `private.add_board_member`), B5's
`set_member_target` updates, and `remove_board_member` deletes. A member's own target is readable by them, since the
row is theirs to read; the Blind Swap rule that hides *who spun it* lives in `board_swaps`.

### `public.board_codes`

The join secret ([DL-0045](../ai-methodology/decision-log.md)), in its own table because column grants are per role, not
per user: a code column on `boards` would be readable by every member.

| Column | Type | Rules |
|---|---|---|
| `board_id` | `uuid` | Primary key; foreign key to `boards(id)`, `on delete cascade` |
| `code` | `text` | Not null, unique. Check: `^[0-9a-f]{20}$` (10 random bytes as hex, 80 bits) |
| `created_at` | `timestamptz` | Not null, default `now()`; reset when the code is replaced |

| Policy | Operation | Rule |
|---|---|---|
| `board_codes: owner reads` | select, `authenticated` | `private.is_board_owner(board_id)` |

Grant to `authenticated`: select only. **No write policy and no write grant, not even for the owner**: a chosen code
would not be random, so `regenerate_board_code` is the only way to change one. The unique index serves `join_board`'s
lookup.

### `public.board_cells`

A Bingo card, written only by `create_board`.

| Column | Type | Rules |
|---|---|---|
| `id` | `uuid` | Primary key, default `gen_random_uuid()` |
| `board_id` | `uuid` | Not null; foreign key to `boards(id)`, `on delete cascade` |
| `position` | `smallint` | Not null. Check: 0 to 24 |
| `prompt_ref`, `prompt_text` | `text` | Not null; the cell's Prompt as a snapshot, text at most 120 characters |

Unique `(board_id, position)`, `(board_id, prompt_ref)` and `(id, board_id)`. The last is the target of B3's composite
foreign key from `shot_links`, so a link can never point at a cell of another Board.

| Policy | Operation | Rule |
|---|---|---|
| `board_cells: members read` | select, `authenticated` | `private.is_board_member(board_id)` |

Grant to `authenticated`: select only. A grid Board gets exactly grid size squared cells (so at most 25), positions
from the array order; any other Board gets none.

### `public.board_prompts`

The Board's Prompt pool, snapshotted once (B5, DL-0049). Every drawn target and every creator-set target takes its
text from here, so a target's text is never caller-supplied. Written only by `set_board_pool`.

| Column | Type | Rules |
|---|---|---|
| `board_id` | `uuid` | Primary key part; foreign key to `boards(id)`, `on delete cascade` |
| `ref` | `text` | Primary key part. Check: `private.is_prompt_ref(ref)`, the same as the `board_members` ref |
| `text` | `text` | Not null. Check: at most 120 characters with a non-space character |

| Policy | Operation | Rule |
|---|---|---|
| `board_prompts: members read` | select, `authenticated` | `private.is_board_member(board_id)` |

Grant to `authenticated`: select only. No insert, update or delete policy. At most 2000 rows per Board (the built-in
pools are a few hundred). Members read it so the creator's editor can list the pool in `creator` mode; the deck
content itself is public in the repo, so this reveals nothing new. A Board whose pool failed to store has no rows, and a
drawn target then fails with `pool_empty`.

### `public.board_swaps`

Who spins for whom on a started Blind Swap Board (B5). One row per member, written once by `start_swap`.

| Column | Type | Rules |
|---|---|---|
| `board_id` | `uuid` | Primary key part; foreign key to `boards(id)`, `on delete cascade` |
| `member_id` | `uuid` | Primary key part: the member who receives the target. Composite foreign key `(board_id, member_id)` to `board_members(board_id, user_id)`, `on delete cascade` |
| `spinner_id` | `uuid` | Not null: the member who spins it. Unique per Board (each member spins exactly once). Composite foreign key to `board_members`, `on delete cascade`. Check: not equal to `member_id` |
| `created_at` | `timestamptz` | Not null, default `now()` |

| Policy | Operation | Rule |
|---|---|---|
| `board_swaps: spinner reads own` | select, `authenticated` | `spinner_id = (select auth.uid())` |

Grant to `authenticated`: select only. No write policy. **Nobody reads a pair they are not the spinner of, not the
creator and not the recipient, and not after the Board closes (G4).** A member reads only the one row that says who
they spin for. Accepted limit: with 2 or 3 members the pairing can be worked out by elimination, so G4 holds for 4 or
more (DL-0049).

### `public.technique_guesses`

A member's one guess at the technique of another member's tagged Board Shot (B8, DL-0047). The database never decides
right or wrong: it stores any well-formed lesson slug and the UI compares it with the Shot's tags.

| Column | Type | Rules |
|---|---|---|
| `shot_id` | `uuid` | Primary key part; foreign key to `shots(id)`, `on delete cascade` |
| `guesser_id` | `uuid` | Primary key part; foreign key to `auth.users(id)`, `on delete cascade` |
| `technique` | `text` | Not null. Check `private.valid_techniques(array[technique])`: a lesson slug of the same `<course>/<stem>` shape as `shot_links.techniques` |
| `created_at` | `timestamptz` | Not null, default `now()` |

The primary key `(shot_id, guesser_id)` is the one-guess rule: a second guess fails `23505`.

| Policy | Operation | Rule |
|---|---|---|
| `technique_guesses: guesser reads own` | select, `authenticated` | `guesser_id = (select auth.uid())` |
| `technique_guesses: member guesses a guessable shot` | insert, `authenticated` | `guesser_id = (select auth.uid())` and `private.shot_guessable(shot_id)` |

Grant to `authenticated`: select and insert only; `anon` has nothing. **No update or delete policy and no grant for
either, so a guess is final. There is no owner policy: a Shot's owner reads zero guess rows, so no counts and no
guessers.** The insert grant covers every column, so a member can set their own `created_at`; nothing reads it.

In plain words: a member can guess once on a co-member's tagged Board Shot and read only their own guess. The owner,
other members, non-members, removed members and signed-out visitors read none. A guess that is refused answers `42501`.

The spoiler is UI-only (DL-0047): `shot_links.techniques` and the Shot's EXIF stay readable by co-members through the
API under the existing policies. The table holds the guess; it does not guard the answer.

### Indexes

| Index | Serves |
|---|---|
| `boards (owner_id)` | The open-Board cap count in `create_board` and the user cascade |
| `board_members` primary key `(board_id, user_id)` | `private.is_board_member`, the per-Board member count and the Board cascade |
| `board_members (user_id)` (B3) | The user cascade; the primary key leads with `board_id` and cannot serve it |
| `board_codes (code)` unique | `join_board`'s lookup |
| `board_cells (board_id, position)` unique | The member read in grid order and the Board cascade |
| `board_prompts` primary key `(board_id, ref)` | The member read, the draw, the creator's "ref in the pool" lookup and the Board cascade |
| `board_swaps` primary key `(board_id, member_id)` | The member cascade, the spinner lookup in `set_member_target`'s `swap` rule and the "swap started" test |
| `board_swaps` unique `(board_id, spinner_id)` | One swap per spinner and the spinner cascade |
| `technique_guesses` primary key `(shot_id, guesser_id)` | The guesser's per-Shot read, the one-guess rule and the Shot cascade |
| `technique_guesses_guesser_id_idx` `(guesser_id)` (B8) | The `auth.users` cascade and the guesser's unfiltered read; the primary key leads with `shot_id` and cannot serve them |

### Helpers in `private`

| Function | Does |
|---|---|
| `is_board_member(p_board_id)` | `security definer`, `stable`: the caller (read from `auth.uid()` inside) has a `board_members` row for the Board. Definer so a `board_members` policy can ask about `board_members` without recursing |
| `is_board_owner(p_board_id)` | The caller owns the Board |
| `board_is_open(p_board_id)` | `closed_at` is null and `ends_at` is null or in the future (DL-0046). `can_post_to_board` reuses it |
| `can_post_to_board(p_board_id)` (B3) | `security definer`, `volatile`: the caller is a member and the Board is open. Takes `FOR KEY SHARE` on the caller's `board_members` row so a concurrent removal waits. Used by the `shot_links` insert policy and `create_shot` |
| `shot_on_my_board(p_shot_id)` (B3) | `security definer`, `stable`: the Shot has a link to a Board the caller is a member of. Reads `shot_links` and `board_members` without RLS, so the `shots` policy can use it without recursing |
| `shot_guessable(p_shot_id)` (B8) | `security definer`, `stable`: true only when all four hold: the caller is signed in; the Shot exists and is not the caller's; some `shot_links` row of the Shot is on a Board the caller is a member of; and some link of the Shot (possibly another one, such as an assignment link) has non-empty `techniques`. Membership only, never "open", so members keep guessing on a closed Board. Reads `shots`, `shot_links` and `board_members` without RLS. Used by the `technique_guesses` insert policy. No row lock against a concurrent `remove_board_member`: a guess that commits in the same instant is harmless, the removed member already read the Shot |
| `valid_deck_refs(p_refs)` | `immutable`, `security invoker`: every element is 1 to 100 characters and none repeats. A CHECK cannot hold a subquery. Execute is granted to `authenticated` and `service_role` because an update re-checks every CHECK as the updating role |

All are `search_path = ''`. The Board helpers revoke execute from `public` and `anon` and grant it to
`authenticated`, because a policy runs them as the querying role.

#### The `private` schema grant

B2 adds `grant usage on schema private to authenticated`, so policies can call the helpers. That exposes every
`private` function a role has execute on, so the rule is: **every `private` function revokes execute from
`authenticated` unless a policy or CHECK needs it.**

| `private` function | `authenticated` can execute | Why |
|---|---|---|
| `is_board_member`, `is_board_owner`, `board_is_open` | yes | Board policies |
| `can_post_to_board` | yes | `shot_links: shot owner inserts` policy (B3); `create_shot` runs as the invoker |
| `shot_on_my_board` | yes | `shots: board members read` policy (B3) |
| `shot_guessable` | yes | `technique_guesses: member guesses a guessable shot` policy (B8); revoked from `public` and `anon` |
| `valid_deck_refs` | yes | `boards.deck_refs` CHECK |
| `valid_techniques` | yes | `shot_links.techniques` CHECK |
| `is_prompt_ref` | yes | Ref CHECKs on `spins`, `boards`, `board_members`, `board_cells` and `board_prompts` |
| `is_admin` | yes | `shots: admin reads shared` and `reports: admin reads` policies (E4) |
| `add_board_creator_as_member`, `handle_new_user`, `enforce_*` trigger functions | no | Only triggers call them; a trigger fires whatever the inserting role can execute |

`public.private_function_privileges()` returns, for each function in `private`, whether it is a trigger and whether
`authenticated` and `anon` can execute it. It reads the catalog, no table data, and only `service_role` can execute
it. `tests/db/board-rpcs.test.ts` uses it to pin the exact list of `private` functions `authenticated` may execute, so
a new `private` function must update that list (and its grants) in the same change.

### RPCs

Each RPC is `security definer` with `search_path = ''`, reads `auth.uid()` itself and takes no owner argument. Execute
is revoked from `public` and `anon` (Supabase's default privileges grant it to `anon` directly, so revoking from
`public` alone is not enough) and granted to `authenticated`. Parameters carry a `p_` prefix, so a `code` parameter
never shadows the column. The typed wrappers are in `src/domains/challenges/server/boards.ts`.

| RPC | Returns | Does |
|---|---|---|
| `create_board(p_settings jsonb, p_cells jsonb default '[]')` | `uuid` | Creates the Board, its code and (grid mode) its cells. Reads only the listed snake_case keys of `p_settings`, so `id`, `owner_id`, `closed_at` and `created_at` cannot be smuggled in. `p_cells` is `[{ ref, text }]` in grid order. At most 20 open Boards per creator (advisory lock per creator) |
| `join_board_preview(p_code text)` | `(board_id, name)` rows | The Board a code would let the caller join, or no row. A row only when `join_board` would succeed for the caller, so closed, full and swap-started (B5) look like a wrong code |
| `join_board(p_code text)` | `uuid` | Joins the caller; idempotent for a member. At most 12 members. Reads the code row `for share`, so a rotation (regenerate, or the owner removing a member) cannot let an in-flight join succeed with the dead code. Since B5 it then takes the Board row lock (see below) instead of the B2 advisory lock, and fails `board_code_invalid` for everyone, a current member included, once `swap_started_at` is set. Since F3 the Board-row part (open, swap, 12 members, insert) is `private.add_board_member`; the code lookup, the `for share` and the one `board_code_invalid` stay here, and joining by the link deletes the caller's pending [Board invite](#board-invites-tables) |
| `regenerate_board_code(p_board_id uuid)` | `text` | The owner replaces the code; the old one stops working at once |
| `remove_board_member(p_board_id uuid, p_user_id uuid)` | `void` | The owner removes another member, or a member passes their own id to leave. The creator cannot leave. Since B3 it also deletes that member's `shot_links` to the Board in the same transaction, for removal and leave alike; the Shots and their other links stay. The member row is deleted first (see "Posting vs removing" under `shot_links`). Since B5 it takes the Board row lock (after the code row on an owner's removal, matching `join_board`), and fails `P0001` `swap_started` while an open Board's swap has started (owner removal and leave alike), because deleting a member would orphan a `board_swaps` pair and leave a recipient with nobody to spin; a closed Board can still be left. B6 decides the UI for it |
| `close_board(p_board_id uuid)` | `void` | The owner closes the Board; closing again keeps the first `closed_at` |
| `set_board_pool(p_board_id uuid, p_prompts jsonb)` (B5) | `void` | The owner snapshots the Board's pool once: `[{ "ref", "text" }]`, 1 to 2000 entries, distinct refs, the `board_prompts` ref and text checks. Requires an open Board. Also sets `boards.pool_size` to the count. A second call fails `pool_set`. `createBoardAction` calls it right after `create_board` for a `separate` Board and retries it once on failure |
| `set_member_target(p_board_id uuid, p_member_id uuid, p_source text, p_ref text default null)` (B5) | `void` | Sets one member's target from `board_prompts`; the only writer of `board_members` targets. `p_source` must equal the Board's `assign_mode`. For `creator`, `p_ref` is the owner's pick and must be in the pool. For `spin`, `self` and `swap`, `p_ref` must be null and SQL draws a random Prompt no other member holds (any Prompt once all are held). Who may call: `creator`, the owner; `spin`, the owner or the member themselves; `self`, the member; `swap`, the member's `board_swaps` spinner. Only on an open `separate` Board |
| `start_swap(p_board_id uuid)` (B5) | `void` | The owner starts a Blind Swap: SQL shuffles the current members (`gen_random_uuid()` order) and pairs each with the next in the cycle, so nobody spins for themselves and no caller chooses the pairs. Writes the `board_swaps` rows and sets `swap_started_at`. Needs 2 or more members |
| `board_member_names(p_board_id uuid)` (B5) | table `(user_id, username, display_name)` | The Board's members in join order with their `profiles.display_name` (null when unset) and a `username` (the local part of `auth.users.email` when the domain is `users.invalid`, else null; `20261018114707_board_member_usernames.sql`, DL-0055, [ADR 0039](../adr/0039-board-members-see-usernames.md)); no rows for a caller who is not a member. `stable`, definer, because `profiles` is owner-only. Returns nothing else from `profiles` (DL-0049) |

Errors:

| Errcode | Meaning |
|---|---|
| `42501` | Not allowed: signed out, not the owner, or not a member. The same for a Board that does not exist |
| `23514` | A bound: bad settings, cells that do not fill the grid exactly, a pool that is not 1 to 2000 distinct `{ ref, text }`, a creator ref outside the pool, a ref sent for a drawn source, or a swap with fewer than 2 members |
| `53400` | A cap: 20 open Boards per creator (a full Board — 12 members — answers `board_code_invalid` instead) |
| `P0001` `board_code_invalid` | Every join failure: wrong, regenerated, closed or full. One error so a code cannot be probed (DL-0045) |
| `P0001` `board_owner_cannot_leave` | The creator tried to leave; they can only close |
| `P0001` `pool_set` | `set_board_pool` on a Board that already has a pool |
| `P0001` `pool_empty` | A drawn target on a Board with no `board_prompts` rows |
| `P0001` `target_locked` | A creator or owner-spin edit after the member has a Board Shot, or a self, swap or member-spin draw once the member has a target |
| `P0001` `swap_started` | `start_swap` a second time, or `remove_board_member` while an open Board's swap has started |

**Code rotation.** The owner removing a member rotates the Board code in the same transaction, exactly as
`regenerate_board_code` does, because the removed member still holds the link. A member who leaves does not rotate
it, so they can rejoin with the link they have (DL-0045). Both paths delete the member's Board links (B3, G3, G12).

**Board row lock (B5).** `set_board_pool`, `set_member_target`, `start_swap`, `join_board` and `remove_board_member`
take `FOR NO KEY UPDATE` on the Board row before they read or write members. That serialises joins for the 12-member
cap, stops a join slipping in between `start_swap`'s member read and its pairs, stops a join or removal racing the swap
start, and stops two draws picking the same free Prompt. It does not block the `FOR KEY SHARE` that foreign-key
inserts (`board_members`, `shot_links`) take on the same row. `join_board` takes the code row `for share` first, then
the Board lock; the owner's `remove_board_member` takes the code row first too (it rotates the code), so the two never
deadlock. A member's leave touches no code row and takes the Board lock first. Any other `40P01` is reported by the
actions as "unavailable" (retry), never as a partial write.
`tests/db/board-code-race.sh` covers a join racing `start_swap` and a join held behind the lock.

In plain words: a member reads their Board, its members, its cells and its Prompt pool, and only their own Blind Swap
row. Only the owner reads the Board code and only the RPCs change anything. A member sees co-members' names and usernames only
through `board_member_names`. A non-member, a removed member and a signed-out visitor read nothing, and a removed member
loses every read at once.

Tests: `tests/db/boards-rls.test.ts`, `tests/db/board-members-rls.test.ts`, `tests/db/board-codes-rls.test.ts`,
`tests/db/board-rpcs.test.ts`, and for B5 `tests/db/board-targets-rls.test.ts`, `tests/db/board-swaps-rls.test.ts`,
`tests/db/board-prompts-rls.test.ts`, `tests/db/board-member-names-rls.test.ts`, `tests/db/board-code-race.sh`, and for B8
`tests/db/technique-guesses-rls.test.ts`.

## Friendships tables

Created in `20261018001442_friendships.sql` (F1, [ADR 0038](../adr/0038-friends-and-direct-board-invites.md),
[DL-0052](../ai-methodology/decision-log.md)). The stamp is local time, so a later migration must sort after it
(`./run db:migration` stamps UTC; rename if needed).

### `public.friendships`

One row per unordered pair of users.

| Column | Type | Notes |
|---|---|---|
| `user_low`, `user_high` | `uuid` | Primary key together; both reference `auth.users` and cascade on delete |
| `requester_id` | `uuid` | Who asked; one of the two |
| `status` | `text` | `pending`, `accepted` or `declined` |
| `created_at` | `timestamptz` | Default `now()`; reset when a withdrawn request is sent again |
| `responded_at` | `timestamptz` | Null until accepted or declined |
| `withdrawn` | `boolean` | Default false: the requester withdrew a declined request |

Checks: `user_low < user_high`, `requester_id` is one of the two, and `withdrawn` only on a `declined` row. Index
`friendships_user_high_idx` on `(user_high)` (the primary key serves `user_low`).

In plain words: RLS is on and there is **no policy**, and `anon` and `authenticated` hold no privilege on the table.
Nobody reads or writes it directly, because a select policy would hand a party the other user's id, and ids are
attributable through `shots.owner_id` on shared Shots. Everything goes through the RPCs below, which run as the owner.
`service_role` keeps its grants so tests can read state back.

### `private.friend_lookups`

`(user_id, at)`: one row per well-formed `send_friend_request` call, holding no username. Index on `(user_id, at)`.
RLS on, no grants. The RPC deletes rows older than a day, so there is no cron. It backs the 30-per-hour limit.

### Helpers in `private` (friends)

| Function | Does |
|---|---|
| `friend_target(p_username)` | Validates the trimmed input against `^[A-Za-z0-9_]{3,20}$` before lower-casing (`22023`, message `USERNAME_INVALID`, never echoing the input), then returns the id of the user whose email equals `<username>@users.invalid`, or null |
| `are_friends(a, b)` | True when an accepted row exists for the pair. Used by `my_board_invites` (the invite and accept RPCs lock the friendship row directly); no user can execute it |
| `check_pending_cap(p_uid)` | Raises `53400` when the user already has 20 outgoing rows they see as requested (pending or declined, not withdrawn) |

All three are `security definer` (`stable`) with `search_path = ''`, and execute is revoked from `public`, `anon` and
`authenticated`.

### Audit function

`public.private_table_privileges()` returns, for each table in `private`, whether `anon` and `authenticated` hold any
privilege on it. It reads the catalog only and only `service_role` can execute it. `tests/db/friendships-rls.test.ts`
uses it to prove `private.friend_lookups` is closed (a client read cannot, because PostgREST does not expose
`private`).

### RPCs

All are `public`, `security definer`, `search_path = ''`, and executable by `authenticated` only. A signed-out call
raises `42501`. Errors never echo the username. Usernames are exact match, never ids.

| RPC | Returns | Rules in plain words |
|---|---|---|
| `send_friend_request(p_username)` | `sent`, `not_found`, `self`, `already_friends`, `already_requested` or `accepted` | Malformed input raises `22023` before the lookup and is not logged. Each well-formed call is logged; the 31st in an hour raises `53400` (not-found and self count). A new request, a withdrawn resend and a decliner takeover each need fewer than 20 outgoing (`53400`). An opposite pending request becomes accepted. The requester's repeat on a pending or declined row is `already_requested` and changes nothing. A decliner who sends on a declined row makes the pair friends. A withdrawn row sent again by its requester is revived and returns `sent` with a fresh `created_at` and no new incoming request; the decliner sending on a withdrawn row starts a fresh pending request with them as requester |
| `respond_friend_request(p_username, p_accept)` | nothing | Only the addressee of a pending row; accepts or declines it. Anything else raises `P0001` `friend_request_invalid` |
| `undo_decline(p_username)` | nothing | Only the decliner of a declined, not withdrawn row; the request becomes pending (incoming) again. Otherwise `P0001` |
| `remove_friend(p_username)` | nothing | Either party ends a friendship. The requester withdraws their own request: a pending row is deleted, a declined row is marked `withdrawn`, with the same empty success. The addressee cannot remove a request, and a withdrawn row is removable by nobody (`P0001`). Since F3, ending an **accepted** friendship also deletes the `board_invites` between the two in both directions; membership of a Board already joined stays |
| `my_friends()` | `username`, `display_name`, `state`, `since` | The caller's rows only, ordered by state then username (byte order). `state` is `friend`, `incoming` (pending, caller is addressee), `requested` (pending or declined, caller is requester) or `declined` (caller declined). `display_name` is set only for `friend` and `incoming`. `since` is `created_at` for the requester's view of any unaccepted row, else `coalesce(responded_at, created_at)`. Withdrawn rows are hidden from both sides. Never an id or email |
| `incoming_friend_request_count()` | integer | The caller's pending incoming requests |

A decline is silent (DL-0052): nothing in `my_friends`, the count or any outcome changes for the requester.

Tests: `tests/db/friendships-rls.test.ts`, `tests/db/friend-rpcs.test.ts`, and the scripts `tests/db/friend-request-race.sh` and
`tests/db/friend-lookup-deleted.sh` (manual, like `board-code-race.sh`; not part of `./run test:db`).

## Board invites tables

Created in `20261018054606_board_invites.sql` (F3, [ADR 0038](../adr/0038-friends-and-direct-board-invites.md),
[DL-0053](../ai-methodology/decision-log.md)). The migration is expand-only: one table, new functions, and
same-signature bodies of `join_board` and `remove_friend` (their grants are kept).

### `public.board_invites`

One pending invite per Board and invitee.

| Column | Type | Notes |
|---|---|---|
| `board_id` | `uuid` | References `boards`, cascades on delete |
| `invitee_id` | `uuid` | References `auth.users`, cascades on delete |
| `inviter_id` | `uuid` | References `auth.users`, cascades on delete; the Board's creator when invited |
| `created_at` | `timestamptz` | Default `now()`; not changed when the same friend is invited again |

Primary key `(board_id, invitee_id)` serves the per-Board cap count and the Board cascade. Index
`board_invites_invitee_id_idx` on `(invitee_id)` serves `my_board_invites`, `remove_friend` and the invitee cascade.

In plain words: RLS is on and there is **no policy**, and `anon` and `authenticated` hold no privilege on the table,
for the same reason as `friendships`: a select policy would hand the creator the invitee's id. Everything goes through
the RPCs below, which run as the owner. `service_role` keeps its grants so tests can read state back. Accepting,
declining, cancelling, joining by the link and unfriending delete the row. A closed Board or an ended friendship only
hides it from `my_board_invites`; the stale row stays.

### `private.add_board_member(p_board_id uuid, p_user_id uuid)`

Returns `boolean`. It is the one place that holds the open, swap-started, 12-member and Board-lock rules for both join
paths (`join_board` and `accept_board_invite`, DL-0053). It takes the Board row `FOR NO KEY UPDATE`, then:

- returns `false` and changes nothing when there is no such Board, the Board is closed, its swap has started, or the
  user is not a member and the Board already has 12 members;
- returns `true` for a user who is already a member (idempotent), or after inserting the `board_members` row;
- on `true`, deletes the `board_invites` row for that Board and user.

It returns `false` instead of raising so each caller raises its own error without an exception-catching subtransaction.
`security definer`, `search_path = ''`, execute revoked from `public`, `anon` and `authenticated`
(`tests/db/board-rpcs.test.ts` pins it in the private list).

### RPCs

All are `public`, `security definer`, `search_path = ''`, executable by `authenticated` only. A signed-out call raises
`42501`. Errors never echo the username. Usernames are exact match, resolved with `private.friend_target`
(malformed input raises `22023`). Unknown username and non-friend give the same `board_invite_invalid`, so the answer
confirms nothing about whether a username exists, and F1's 30-per-hour lookup limit is not involved. Only the Board's
creator invites (G6).

| RPC | Returns | Rules in plain words |
|---|---|---|
| `invite_to_board(p_board_id, p_username)` | nothing | `42501` unless the caller created the Board (also when it does not exist). `P0001` `board_invite_invalid` for an unknown username, a non-friend, oneself, a current member, a closed Board, a started swap, or 11 pending invites already on the Board (with the creator that fills 12). Inviting someone already invited succeeds and changes nothing. A removed member can be invited again (G7) |
| `accept_board_invite(p_board_id)` | Board id (`uuid`) | `P0001` `board_invite_invalid`, changing nothing, when the caller has no invite row, the inviter is no longer the creator, the caller and the creator are no longer accepted friends, or `add_board_member` says no (closed, swap started, 12 members). Otherwise the caller is a member and the invite is gone |
| `decline_board_invite(p_board_id)` | nothing | Deletes the caller's invite; no invite is a successful no-op |
| `cancel_board_invite(p_board_id, p_username)` | nothing | `42501` unless the caller created the Board. Deletes that friend's invite; no invite or an unknown username is a successful no-op |
| `board_invitable_friends(p_board_id)` | `username`, `display_name`, `state` | The caller's accepted friends who are not members, `state` `invited` or `invitable`, ordered by username (byte order). Empty unless the caller created the Board and it is open with no swap started. Never an id |
| `my_board_invites()` | `board_id`, `board_name`, `inviter_username`, `inviter_display_name`, `created_at` | The caller's invites only, newest first, where the Board is open and its swap has not started, the inviter is still the Board's creator, the inviter and caller are still accepted friends, and the caller is not already a member |
| `pending_board_invite_count()` | integer | The number of rows `my_board_invites` returns; 0 for none |

**Lock order.** Every F3 function that takes more than one lock takes them in the order friendships, `board_codes`,
boards, then `board_members` and `board_invites`, so they cannot deadlock with each other or with
`remove_board_member` (code row, then Board row). `invite_to_board` and `accept_board_invite` take the friendship row
`FOR SHARE` first, which closes the race with `remove_friend`: one that commits first leaves no row to invite or
accept on, and one that starts later waits and then deletes the invite. `invite_to_board` then takes the Board row
(serialising invites per Board for the cap, and against close, `start_swap` and joins). `accept_board_invite` takes the
Board row, then the invite row `FOR UPDATE`, so a concurrent decline or cancel either wins or waits. `join_board` takes
the code row `FOR SHARE`, then the Board row inside the helper. `remove_friend` changes the friendship row first, then
`board_invites`.

Tests: `tests/db/board-invites-rls.test.ts`, `tests/db/board-invite-rpcs.test.ts` (fixtures in
`tests/db/board-invites-fixtures.ts`; it also covers `remove_friend` deleting invites), and the private list in
`tests/db/board-rpcs.test.ts`.

## Notifications tables

Created in `20261019141057_notifications.sql` (N1, [ADR 0041](../adr/0041-web-push-notifications.md),
[DL-0052](../ai-methodology/decision-log.md), [DL-0058](../ai-methodology/decision-log.md)). The migration is
expand-only: four public tables, one private table, new functions and triggers on existing tables. Nothing is
backfilled, because no notification exists for past events.

### `public.push_subscriptions`

One row per device that opted in to Web Push. The endpoint and keys are device secrets.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | Primary key, server-set |
| `user_id` | `uuid` | References `auth.users`, cascade on delete; index `push_subscriptions_user_id_idx` |
| `endpoint` | `text` | Unique, at most 2048 characters, no whitespace, control character or backslash; must be `https` on one of four push-service hosts (below) |
| `p256dh`, `auth` | `text` | The device's keys, 1 to 200 and 1 to 100 characters |
| `user_agent` | `text` | Null, at most 500 characters |
| `created_at` | `timestamptz` | Server-set |

In plain words: the owner can read, insert and delete their own rows; nobody else can read them, and there is no
client update. The dispatcher reads them with the service role (ADR 0041 operation 2). Insert is column-granted
(`user_id`, `endpoint`, keys, `user_agent`).

- **Host allowlist:** the sender POSTs to the endpoint, so it is an SSRF target. A CHECK accepts only
  `fcm.googleapis.com`, `updates.push.services.mozilla.com`, any subdomain of `push.apple.com` and
  `*.notify.windows.com`, followed directly by an optional `:443` and `/` or the end. Userinfo, prefix hosts, an apex
  `push.apple.com`, other ports and a host name in the path never match. Apple's clause was widened in
  `20261019202003_push_subscription_hardening.sql` ([DL-0065](../ai-methodology/decision-log.md)); the other hosts still
  need checking against vendor docs.
- **Cap:** at most 10 rows per user (`23514`, `push subscription limit exceeded: 10`), enforced by trigger
  `enforce_push_subscription_cap` under a per-user advisory lock on every path that gives a user a row. The count
  leaves out the row's own endpoint. A direct insert at 10 still raises `23514`; `register_push_subscription` instead
  evicts the caller's oldest rows so a lost phone never locks a member out ([DL-0066](../ai-methodology/decision-log.md)).

### `public.notifications`

One row per event for its recipient. Written only by the triggers below.

| Column | Type | Notes |
|---|---|---|
| `id` | `uuid` | Primary key |
| `user_id` | `uuid` | The recipient; references `auth.users`, cascade |
| `kind` | `text` | `friend_request`, `friend_accepted`, `board_invite` or `board_shot` |
| `actor_id` | `uuid` | Who caused it; references `auth.users`, cascade. Never granted to clients |
| `board_id` | `uuid` | Null; set for `board_invite` and `board_shot`; references `boards`, cascade |
| `shot_id` | `uuid` | Null; set for `board_shot` only. References `shots`, `deferrable initially deferred`, no cascade (below). Never granted to clients |
| `push_due` | `boolean` | Default true; set once at insert (batching, below) |
| `pushed_at` | `timestamptz` | Null; the dispatcher's claim (ADR 0041 operation 1) |
| `read_at` | `timestamptz` | Null until the recipient marks it read |
| `created_at` | `timestamptz` | Default `now()` |

Checks: `board_id` is set exactly for `board_invite` and `board_shot`; `shot_id` is set exactly for `board_shot`.
Friend rows have no subject column, because `friendships` has a composite key; a pair's rows are found by recipient,
actor and kind. Indexes: `(user_id, created_at)`, `(actor_id)`, and partial indexes on `board_id` and `shot_id`.

In plain words: the recipient may select every column except `actor_id` and `shot_id`, and may update `read_at` only.
There is no insert or delete grant, so `select *` fails for a client and rows go with the event they refer to.
Recipients read names through `my_notifications()`, never ids.

- **`shot_id` key:** the `shot_links` delete trigger must save the batching window before it removes a row. An
  `on delete cascade` could run first and erase the window, so the key is only a deferred safety net checked at
  commit.

### `public.notification_prefs`

`user_id` (primary key, references `auth.users`, cascade) and three booleans, `friends`, `board_invites` and
`board_shots`, all default true. No row means every kind is on (G4). The owner can read, insert, update the three
booleans and delete their own row; `user_id` is not updatable, so a row cannot be handed to another user. Because
`authenticated` has no `UPDATE` on `user_id`, the app saves a switch as update-then-insert, never as an upsert.

### `public.notification_board_mutes`

`(user_id, board_id)`, primary key together, both cascade on delete; index on `board_id` for the Board cascade. The
owner can read and delete their own rows. Insert needs `user_id` to be the caller **and** the caller to be a Board
member (`private.is_board_member`), so the foreign key cannot probe which Board ids exist. A mute outlives leaving the
Board (harmless).

### `private.board_push_windows`

`(user_id, board_id, due_at)`, primary key `(user_id, board_id)`, both cascade; index on `board_id`. RLS on, no
grants: only the definer functions read or write it. It keeps the 30-minute window of a due `board_shot` row that a
cleanup deletes, so unlink and repost, Shot delete, or leave and rejoin cannot buy a second push ([DL-0064](../ai-methodology/decision-log.md)).
The normal flow reads nothing here.

### Triggers

All trigger functions are `security definer`, `search_path = ''`, in `private`, with execute revoked from `public`,
`anon` and `authenticated`. The actor is `(select auth.uid())`; a null uid (service role, admin, plain SQL) raises
nothing, and the helper skips a recipient equal to the actor.

| Table | Event | Effect |
|---|---|---|
| `friendships` | insert `pending`; or update where the requester changes and the row is `pending` | `friend_request` to the addressee |
| `friendships` | update to `accepted` from another status (respond, or the mutual send) | `friend_accepted` to the requester |
| `friendships` | delete; or update where `withdrawn` becomes true | Deletes the pair's friend rows, both directions |
| `board_invites` | insert | `board_invite` to the invitee |
| `board_invites` | delete (accept, decline, cancel, join by code, unfriend) | Deletes that invitee's row for that Board |
| `shot_links` | insert with a `board_id` | `board_shot` to every other current Board member (direct insert or `create_shot`) |
| `shot_links` | delete with a `board_id` (unlink, Shot delete, Board delete) | Saves the windows of the due rows, then deletes the `board_shot` rows for that Shot and Board |
| `board_members` | delete (leave or removal) | Saves the windows of the due `board_shot` rows it deletes, then deletes that Board's rows where the leaver is recipient or actor |

A decline, `undo_decline` and a withdrawn resend that stays declined raise nothing (silent decline, DL-0052).

**Batching (DL-0058):** `private.raise_notification` sets `push_due = false` on a `board_shot` row when a due
`board_shot` for the same recipient and Board was created in the last 30 minutes, or when `board_push_windows` holds a
window inside that period. Rows that were not due do not extend the window. Two Shots at the same instant can both be
due (accepted, ADR 0041).

### Functions

| Function | Who can run it | Does |
|---|---|---|
| `private.raise_notification(recipient, kind, actor, board_id, shot_id)` | Nobody; triggers only | The one writer of `notifications`; applies the skip rules and batching above |
| `public.my_notifications()` | `authenticated` | `security definer`. The caller's rows, newest first: `id`, `kind`, `actor_name`, `board_name`, `target_path`, `read_at`, `created_at`. `actor_name` is the Display name, then the Username (the `users.invalid` rule of ADR 0039), then `A member`. `target_path` is `/boards`, `/boards/<id>` or `/friends`. Never `actor_id` |
| `public.mark_notifications_read(p_id uuid default null)` | `authenticated` | `security invoker`. Sets `read_at` on one of the caller's unread rows, or all of them when `p_id` is null. A foreign id matches nothing; the first read time is kept |
| `public.register_push_subscription(p_endpoint, p_p256dh, p_auth, p_user_agent)` | `authenticated` | `security definer`. Upsert by endpoint for the caller. The same user refreshes the keys; another user on the same browser **takes the row over** only with the row's stored `p256dh` and `auth` (the same browser holds the same keys); any mismatch raises `42501` and leaves the owner's row alone ([DL-0063](../ai-methodology/decision-log.md)). A new row or takeover evicts the caller's oldest rows beyond their 9 newest, so they end at 10 at most. The table CHECKs apply as for a direct insert. Signed out raises `42501` |
| `public.actor_username(p_user_id)` | `service_role` only | `security definer`. The Username by the `users.invalid` rule, else null. For the dispatcher's payload (ADR 0041 operation 3). Execute is revoked from `public`, `anon` and `authenticated` by name |

All public functions have `search_path = ''` and execute revoked from `public` and `anon`.

Tests: `tests/db/notifications-rls.test.ts`, `push-subscriptions-rls.test.ts`, `push-subscriptions-validation.test.ts`,
`notification-prefs-rls.test.ts`, `notification-triggers.test.ts` and `notifications-rework.test.ts`.

## Functions

### `public.keepalive()`

Created in `20261015210108_add_keepalive_function.sql` (4.7). Returns the integer `1`. It reads no table. The daily
cron route calls it through the publishable-key client so the hosted Supabase Free project sees a successful
database call ([deployment.md](deployment.md#keep-alive)).

- **Grants:** execute is revoked from `public`, `anon` and `authenticated`, then granted to `anon` only.
  `service_role` keeps the Supabase default execute. Supabase's default privileges grant execute on new functions
  directly to each role, so each is revoked by name.
- **Must stay:** `security invoker`, `stable`, `search_path = ''` and a constant body. The anon grant is safe only
  because it exposes nothing. A change that makes it read data or run as definer needs a security review.
- **Not confirmed:** whether this call counts as activity for pausing is verification required (day 8 check).

Tests: `tests/db/keepalive.test.ts`.
