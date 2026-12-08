# Friends and direct Board invites — Task Blueprint

> **Type:** Task Blueprint (AI-Assisted Development Methodology)
> **Created:** 2026-10-17
> **Status:** Completed. F1–F4 merged into `feat/friends`; F5 (the E2E and close subtask) in review. Owner approved
> every gate default on 2026-10-18 (G4 amended: undo).
> **PRD:** [docs/prd/05-boards.md](../../prd/05-boards.md) (scope change: a second way to join a Board, see §1) and
> [docs/prd/01-foundation.md](../../prd/01-foundation.md) (identity owns the new Friends relation)
> **Plan task:** none — owner feedback after trying the Boards prototype (2026-10-17)

## 1. Problem Statement

Today a friend joins a Board only through its invite link (the Board code, ADR 0036): the creator copies it and sends
it out of band, by chat or email. The owner tried the Boards prototype and dislikes this step. He wants a **Friends**
page where a member looks up another member by exact **Username** and sends a **Friend request** that the other
accepts or declines, and, once they are **Friends**, an **Invite** to a Board sent from the Board itself, which the
friend accepts in the app. No link copying.

This is a **new privacy relation**: until now one member learned about another only by sharing a Board. Friends
reveals that a username exists, and shows a friend's username and display name outside any Board. It must stay in
RLS and definer RPCs, never leak `home_timezone` (DL-0049), and must not weaken the Board boundary (ADR 0036).

**Scope change to PRD 5:** the user story "As a creator, I share an invite link/code; friends join with it" gains a
second path: "As a creator, I invite a friend from the Board; they accept in the app". The invite link stays (G3).
F4 updates the PRD; no separate PRD file is needed (the methodology requires a Learner journey, §3, not a PRD
addendum).

### Constraints

- Privacy lives in RLS and definer functions only (ADR 0004, 0009). Every new table ships with an RLS test: the
  owner (party) can, another user cannot, a signed-out client cannot (ADR 0022, `AGENTS.md`).
- **There is no `username` column.** The username exists only as the auth email `<username>@users.invalid`
  (ADR 0018/0019; `identity/domain/username.ts` validates and lower-cases it). A lookup reads `auth.users` inside a
  `security definer` function and returns nothing but the matching user's id to the RPC; no `profiles` change.
- `profiles` stays owner-only; `home_timezone`, `gear_profile`, `is_admin` and theme columns never reach another user.
  Names reach friends through a definer function returning `username` and `display_name` only (DL-0049 pattern).
- **No user ids to friends.** `shots.owner_id` is select-granted to `authenticated`
  (`20261016054504_shots.sql`), and Everyone is anonymous only in the UI (DL-0038). Anyone who can map a `user_id` to
  a name can attribute Everyone Shots. Co-members can already do so through `board_member_names`; friendship must not
  widen that. So the friend and invite RPCs take and return **usernames, never user ids**, and `friendships` and
  `board_invites` have **no direct select grant** (architect finding; verification required: an RLS test that a
  non-owner reads `owner_id` of a shared Shot, added in F1).
- Board rules are unchanged and must be reused, not re-implemented: member cap 12, open board (`board_is_open`), no
  join after `swap_started_at`, the per-board row lock (`FOR NO KEY UPDATE`) that serialises joins against
  `start_swap`, and `joinBoardAction`'s spin-mode target draw after a join.
- Only the **creator of an open Board whose swap has not started** can invite today (`boardActions().invite`,
  B6). Board invites keep that rule (G6).
- No email, no push, no cron, no realtime subscription (ADR 0018, free tiers). Notifications are in-app counts read
  on navigation.
- Contexts (ADR 0014): `identity` owns users, profiles and now friendships; `challenges` owns boards and board
  invites. TypeScript crosses only through `src/domains/<context>/index.ts`. In SQL, the challenges RPC calls one
  `private.are_friends(a, b)` helper owned by identity's migration.
- Testing (ADR 0022, owner rule "prefer unit over E2E"): unit and RLS tests per subtask; one Playwright flow in the
  closing subtask F5. **No GitHub Actions budget** (owner, 2026-10-17): every gate is local — `./run checks`,
  `./run test:db`, `./run test:e2e`; a PR is ready when they pass on its final head.
- Phone and laptop first-class; WCAG 2.2 AA; nav A (visual direction); visual bans (no emoji, no kicker labels, no
  glass).
- Migrations must sort after every migration on `main` **and** `feat/boards` (latest:
  `20261017222500_technique_guesses.sql`). `./run db:migration <name>` stamps the current time, so any migration
  created from now on sorts after it; F1 and F3 still check it before merge.
- **Assumption:** the group is small and invite-only (4–5 friends; every account needed the app Invite code), so
  "a signed-in member learns that a username exists" is a low risk, accepted with a rate limit (G1).
- **Assumption:** `feat/boards` (B7–B9) merges to `main` before F3 starts. F3 replaces `join_board` and
  `remove_friend` bodies and sits next to B7–B9 code (`InviteSheet`, the board page, `challenges/index.ts` and
  README); a later `create or replace` from an unmerged branch would silently undo it (G10). F1 and F2 touch only
  identity and the shell, so they can start before.

### Prior Art

- ADR 0018 (generic sign-in errors so usernames cannot be enumerated; Invite code for sign-up), ADR 0019 (server-only
  sign-up), ADR 0036 (definer membership helpers, creator-only Board code, one generic join error), DL-0045 (code
  rotation on removal), DL-0049 (`board_member_names` definer instead of a profiles view).
- `supabase/migrations/20261017101202_boards.sql` and `20261017155848_board_targets.sql`: definer RPC shape (empty
  `search_path`, `p_` parameters, `auth.uid()` inside, `revoke … from public, anon`), the `join_board` body, the
  pinned `private_function_privileges()` list.
- Rate-limit pattern: per-user `pg_advisory_xact_lock` + count in a window + errcode `53400`
  (`enforce_upload_grant_limit`, spins 60/hour).
- `src/domains/challenges/server/create-board.ts` `joinBoardAction` (join, then `drawSpinTargetForCaller`);
  `ui/InviteSheet.tsx` (B4 sheet, `?invite`); `ui/BoardList.tsx`; `boards/join/[code]/page.tsx`.
- `src/domains/identity/domain/username.ts` (`parseUsername`, `toAuthEmail`, `usernameFromAuthEmail`),
  `domain/display-name.ts`, `server/current-display-name.ts`.
- `src/app/(app)/_components/nav.tsx` (`ITEMS`, `Sidebar`, `TopBar`, `TabBar`; no badge exists yet),
  `src/app/(app)/layout.tsx` (already reads `openBoards()` per navigation with a fail-soft catch).
- `tests/db/helpers.ts` `makeUser()` (needs to return the username), `tests/db/boards-fixtures.ts` `castBoard()`.
- Mockups: none for Friends. `01-navigation.html` (nav A) and the B4 / B6 specs for the sheet and the board page.
- **Numbering:** this Blueprint reserves **ADR 0038** (0037 stays Boards' spare) and **DL-0052–DL-0054**; subtask
  ids **F1–F5**. The highest number on `main` and `feat/boards` today is DL-0051.

## 2. Decision Summary

**Chosen approach:** "Friends as one pair row, invites as owner-addressed rows". One `friendships` row per unordered
pair (`user_low < user_high`, `requester_id`, `status` pending / accepted / declined), written only through definer
RPCs that look the addressee up by exact username in `auth.users`; reads and writes are keyed by username and no
user id ever leaves the database. A `board_invites` row (board, invitee, inviter)
written by the Board's creator for an accepted friend, and redeemed by the invitee through a definer RPC that
shares one `private.add_board_member` helper with `join_board`, so the cap, open, swap and lock rules exist once.
Notifications are two counts read on navigation.

**Rationale:** one row per pair makes "already friends", "request pending either way" and "mutual request" a
primary-key lookup, and lets a unique key stop duplicates without app logic. Definer RPCs keep the username lookup,
the friend check and the name exposure in one auditable place. Sharing the member-insert helper with `join_board`
means an invite cannot bypass a rule the Board code obeys.

**Reversibility:**

- Easy: the Friends page, nav entry and badges, copy, the invite section in the sheet.
- Moderate: `friendships` and `board_invites` (new tables, additive), RPC signatures, the `join_board` refactor
  (same signature and behaviour, body moved into a helper).
- **Hard once friends rely on it:** what a friend can see about you (username and display name) and that a
  username lookup confirms an account exists (G1, G2). Narrowing it later changes a promise users saw.

**Human discussion required before implementation:** **Yes** — F1 and F3 are on the strongest-tier list (new
tables, RLS policies, definer functions reading `auth.users`, a change to `join_board`'s body). The owner answers
G1–G11 and confirms F1 and F3 when their runs start.

**Rejected alternatives:**

- **Separate `friend_requests` and `friendships` tables** — two tables to keep consistent for one relation; the
  status column on one pair row is enough for a group of five.
- **A `profiles.username` column** (copied at sign-up, backfilled) — a migration on an existing table plus a backfill
  to avoid one `auth.users` read inside a definer function; and a column on `profiles` is one grant away from being
  readable. Rejected for now; revisit if search beyond exact match is ever wanted.
- **Uniform "request sent" for unknown usernames** (no existence leak) — the sender never learns of a typo and the
  request vanishes; for an invite-only group of friends the confusion costs more than the leak (G1).
- **Prefix or fuzzy search** — enumerates the user list; exact match only.
- **Blocking** — no use case in a five-person group; a declined request already stops repeats from that person
  (G4). Add later with a new status value.
- **Invites redeemed through the Board code** (send the code to the friend in-app) — would hand a creator-only
  secret to a non-member (ADR 0036, DL-0045) and keep working after the friendship ends.
- **Any member can invite** — the Invite button and the Board code are creator-only today (B6); widening it is a
  separate decision (G6).
- **Inserting `board_members` directly in the accept RPC** — duplicates `join_board`'s cap, swap and lock rules; they
  would drift.
- **Realtime or polling for new requests** — free-tier and battery cost for a badge; counts on navigation are enough.
- **Friends in `challenges`** — friendship is about people, not challenges; `identity` owns users (ADR 0014).
- **Select policies on `friendships` / `board_invites` for the parties** — would hand a friend's `user_id` to the
  client, which de-anonymises their Everyone Shots through `shots.owner_id`.
- **Owner-only Board instead of a friend graph** (owner invites any member by exact username from the Board, no
  Friends page) — about half the code and also removes link copying, but the owner asked for a Friends page with
  accept and decline. Kept as the fallback if the owner prefers it at G11.
- **Rate-limit counter in two new `profiles` columns** (architect's option) — changes an existing table that holds
  `home_timezone`; a `private` log table is additive and has no grants.

**Decision record:**

- New **ADR 0038 — Friends and direct Board invites** (written in F1, amended by F3): one pair row; RPC-only writes;
  exact-match username lookup that confirms existence to signed-in users, rate limited; friends see username and
  display name only; a declined request is silent and blocks repeats; Board invites are creator-to-friend rows
  redeemed through the same member-insert helper as `join_board`. Extends ADR 0009 and ADR 0036, amends the glossary
  rule that only co-members see a display name.
- **DL-0052** — Decline is silent: the requester keeps seeing "Requested", the row stays `declined`, a repeat from
  the same requester is a no-op; the decliner can still send their own request, which makes them friends (F1).
- **DL-0053** — `private.add_board_member` holds the cap, open, swap and lock rules for both `join_board` and
  `accept_board_invite`; `join_board` keeps its signature and its one generic error (F3).
- **DL-0054** — In-app notifications are counts read on navigation (one RPC per context), no realtime, no push (F2).

**Unresolved risks:**

- **Username existence is confirmed to any signed-in member.** Mitigation: exact match only, signed-in only, a
  per-user limit on lookups (30 per hour, G1) counted in a `private` log table so a not-found answer still counts;
  the answer carries no profile data.
- **Definer functions read `auth.users`.** A wrong `where` leaks other users' emails (which are usernames).
  Mitigation: functions return `username` (derived) and `display_name` only for rows that involve the
  caller; the RLS suite asserts the column list and that a stranger gets zero rows; `security-auditor` reviews F1
  and F3.
- **`join_board` refactor regresses the race fixes** (`board-code-race.sh`, the swap lock). Mitigation: F3 keeps the
  code-row `FOR SHARE` in `join_board` and moves only the board-row lock and checks into the helper; it re-runs the
  existing `board-rpcs`, `board-members-rls` and race scripts unchanged, and they must pass before review.
- **A stale invite** (board closed, swap started, full, friendship ended, invitee already joined by link).
  Mitigation: `accept_board_invite` re-checks everything inside the lock and fails with one generic
  `board_invite_invalid`; `my_board_invites()` hides invites whose board is closed or swap-started; ending a
  friendship deletes pending invites between the two; joining by link deletes your pending invite for that board.
- **Re-inviting a removed member.** The B2 rule (removal rotates the code so the old link dies) is about the
  link. An invite is an explicit, named choice by the creator, so it is allowed (G7).
- **Usernames become visible to other users for the first time,** and a username is half of a login (sign-in
  rate limits accepted as they are, DL-0011). Mitigation: shown only to friends and to the addressee of your own
  request; generic sign-in errors unchanged; hard to take back once seen (G2).
- **An invitee who is not a member sees the Board name and the inviter** (widens ADR 0036's "a non-member reads
  nothing about a Board"). Precedent: `join_board_preview` already shows the name to a code holder. Recorded in
  ADR 0038.
- **Layout cost.** Two count reads per navigation. Mitigation: each is one indexed count; a failed read shows no
  badge (fail-soft, like `openBoards()` in the layout).

### Owner gates (answer before the subtask that needs them)

| # | Question | Needed by | Recommended default |
|---|---|---|---|
| G1 | Username lookup: **exact match**, signed-in only; it tells the sender "No member with that username" for an unknown name (confirms existence, unlike sign-in, ADR 0018); limited to **30 lookups per hour** per user | F1 | accept |
| G2 | Friends (and the receiver of a pending request) see the other person's **username and display name**; nothing else (no timezone, gear, shots, boards). The glossary rule "display name: co-members only" widens to "co-members and friends" | F1 | accept |
| G3 | Keep the **invite link** (Board code) as the fallback for people who are not friends yet | F3 | keep |
| G4 | **Decline is silent and undoable**: the requester keeps seeing "Requested"; repeats from them are ignored. The decliner sees the request under **Declined** on Friends and can **Undo**, which puts it back to an incoming request to accept or decline again (owner, 2026-10-18: "maybe i decline by accident"). The decliner can also send their own request. No blocking feature | F1 | accept (owner amended: undo) |
| G5 | **Not-yet-members are out of scope**: a friend needs an account first, which still needs the app Invite code from the owner (ADR 0018). The Friends empty state says so. No "share sign-up link" (it would put the Invite code in a URL) | F2 | out of scope |
| G6 | Only the **Board's creator** can invite friends (same rule as the invite link today) | F3 | creator only |
| G7 | The creator can invite a friend they **removed** earlier; the friend accepts like any invite | F3 | allow |
| G8 | **Friends in nav A**: laptop sidebar item "Friends" (Lucide `UserPlus` / `Users2`) after Boards; on the phone no fifth tab: a Friends icon button in the top bar beside the Me monogram, plus a "Friends" row on Me | F2 | accept |
| G9 | **Notifications are in-app counts only**: a count badge on Friends (incoming requests) and on Boards (pending Board invites), read on each navigation; Board invites listed at the top of `/boards` with Accept and Decline. No push, no email, no realtime | F2, F4 | accept |
| G10 | **Branching**: cut `feat/friends` from `main` now; F1–F5 PR into `feat/friends`; one PR to `main` (one deploy, owner's feature-branch rule). F1 and F2 start at once; **F3 starts only after `feat/boards` has merged to `main`** and `main` is merged into `feat/friends` | F1 | accept |
| G11 | **Product record**: treat Friends as a scope change to PRD 5 (second join path) plus PRD 1 (identity), updated by F3–F5, rather than a new `docs/prd/08-friends.md`. Alternative product scope: the smaller "owner invites any member by exact username" with no Friends page (§2 rejected alternatives) | F1 | amend PRD 5 and PRD 1; full Friends page |

## 3. Learner journey

Required by [DL-0022](../../ai-methodology/decision-log.md). First use by two friends, phone first; it is the demo
script at close. **[now what?]**, **[who sees?]** and **[where?]** mark the questions a friend would ask; each maps
to a subtask or an out-of-scope line.

### 3.1 Before the demo

1. Production accounts **Anna** (owner, phone, installed app), **Ben** (friend, second phone), **Cleo** (laptop,
   never befriended). Anna has a display name; Ben has none (shows his username).
2. Anna has an open Weekly board "Saturday walk" from the Boards demo.

### 3.2 Part A — Anna adds Ben as a friend (phone)

1. Anna looks for a way to invite Ben. **[where?]** "Where do I find friends?"
   - Expect: a Friends icon with a label in the top bar beside her monogram (G8); on Me, a **Friends** row. F2.
2. She opens Friends.
   - Expect: `h1` "Friends"; **Add a friend** field ("Username") with **Send request**; the empty state "No friends
     yet. Add a friend by their username. They need a Photo Academy account first; ask the owner for the invite
     code." [now what?] answered (G5). F2.
3. She types "ben " with a trailing space and a capital: "Ben ".
   - Expect: normalised to `ben` (same rule as sign-in); request sent; status "Request sent to ben"; Ben appears
     under **Requested**. F1, F2.
4. She types "benn" by mistake.
   - Expect: "No member with that username. Check the spelling." (G1). F1, F2.
5. **[who sees?]** "What does Ben see about me?"
   - Expect: one help line under the field: "Friends see your username and name on boards, nothing else. You can
     remove a friend at any time." F2.

### 3.3 Part B — Ben accepts (his phone)

1. Ben opens the app on Learn.
   - Expect: a count badge "1" on the Friends icon (accessible name "Friends, 1 request"). F2.
2. He opens Friends.
   - Expect: **Requests** first: "anna · Anna" with **Accept** and **Decline**. F2.
3. He taps **Accept**.
   - Expect: the row moves to **Friends**; the badge clears; status "You and anna are friends". F1, F2.
4. On Anna's phone, on her next navigation.
   - Expect: Ben under **Friends**; "Requested" gone. F2.

### 3.4 Part C — Anna invites Ben to a Board (phone)

1. Anna opens "Saturday walk" and taps **Invite**. **[now what?]** "Do I still need to copy a link?"
   - Expect: the sheet now leads with **Invite friends**: one row per friend who is not a member and not invited, with
     **Invite**; below it, "Or share the invite link" with the existing Share, Copy and Regenerate link (G3). F4.
2. She taps **Invite** on Ben's row.
   - Expect: the row says "Invited" (disabled); status "ben invited". F3, F4.
3. **[who sees?]** "Will Ben see the board now?"
   - Expect: help line "Friends you invite see the board name until they accept. Only members see the board." F4.
4. Anna invites from a closed board or after **Start the swap**.
   - Expect: no Invite button at all (B6 rule unchanged). F4.

### 3.5 Part D — Ben accepts the Board invite (his phone)

1. Ben opens the app.
   - Expect: a count badge "1" on **Boards** ("Boards, 1 invite"). F4.
2. He opens Boards.
   - Expect: an **Invites** section above his boards: "Saturday walk — from Anna" with **Join** and **Decline**. F4.
3. He taps **Join**.
   - Expect: the board page opens with his target drawn if the board spins per member (same as joining by link);
     Anna sees him in Members. F3, F4.
4. A second invite to a board that filled up or closed before he answered.
   - Expect: tapping **Join** shows "This invite is no longer valid." and the row disappears; stale invites to closed
     or swap-started boards never show. F3, F4.

### 3.6 Part E — ending things (laptop, 1440 px, keyboard only)

1. Repeat A2–A4, B2–B3 and C1–C2 with the keyboard only: focus order, visible focus, the sheet as a modal dialog,
   status messages announced. F2, F4.
2. Ben declines a second request from Cleo.
   - Expect: Cleo still sees "Requested"; sending again changes nothing (G4). F1, F2.
   - Ben opens **Declined**, taps **Undo** on Cleo's request; it is back under incoming requests and he accepts.
     Expect: Ben and Cleo are friends (G4). F1, F2.
3. Anna removes Ben as a friend (Friends → **Remove**, confirm).
   - Expect: Ben leaves both lists; he stays on boards he already joined; Anna's pending board invites to him are
     gone. F1, F3.
4. Cleo, never a friend, tries to reach Anna's or Ben's details.
   - Expect: nothing on any screen; RLS tests prove she reads no `friendships` or `board_invites` row. F1, F3.

### 3.7 Out of scope (explicit "won't do")

- Inviting someone without an account, or a sign-up link carrying the Invite code (G5).
- Blocking, reporting a person, friend suggestions, search by display name or prefix (G1, G4).
- Push, email or realtime notifications (G9, ADR 0018).
- Members other than the creator inviting (G6).
- A friend seeing your Shots, Boards or progress because you are friends: friendship grants names only (G2).

F5's E2E automates A2–A3, B2–B3, C1–C2 and D2–D3.

## 3a. Context for Agents

**Required reading before implementation:**

| Category | Documents |
|---|---|
| Product | PRODUCT.md, docs/prd/05-boards.md, docs/prd/01-foundation.md |
| Spec | docs/superpowers/specs/2026-10-15-photo-academy-design.md §4 (data model), §7 (screens) |
| Decisions | ADR 0004, 0009, 0014, 0018, 0019, 0022, 0036; DL-0022, DL-0045, DL-0049; ADR 0038 (this Blueprint) |
| Engineering | docs/engineering/practices.md, docs/engineering/glossary.md, docs/engineering/data-model.md |
| Design | docs/design/visual-direction.md, docs/design/mockups/01-navigation.html, docs/design/specs/B4-board-create-join.md, docs/design/specs/B6-board-page.md |
| Standards | AGENTS.md |

**Key patterns to follow:**

- Definer RPCs: `supabase/migrations/20261017101202_boards.sql` (`join_board`, grants, revokes) and
  `20261017155848_board_targets.sql` (`board_member_names`, row lock).
- Rate limit: advisory lock + windowed count + `53400` (`enforce_upload_grant_limit` in `20261016054504_shots.sql`).
- Typed RPC wrappers and `mapError`: `src/domains/challenges/server/boards.ts`.
- Pure copy and state models next to UI: `challenges/domain/board-form-model.ts`, `board-page-model.ts`.
- RLS tests: `tests/db/board-members-rls.test.ts`, `board-member-names-rls.test.ts`, `board-rpcs.test.ts` (pinned
  `private` function list — every new `private` function is added there).

**Key files in the codebase:**

- `src/domains/identity/domain/username.ts` — `parseUsername`, `toAuthEmail`, `usernameFromAuthEmail`.
- `src/domains/challenges/server/create-board.ts` — `joinBoardAction` and `drawSpinTargetForCaller`.
- `src/domains/challenges/ui/InviteSheet.tsx`, `BoardList.tsx`, `BoardHeader.tsx` — where invites surface.
- `src/app/(app)/_components/nav.tsx`, `src/app/(app)/layout.tsx`, `src/app/(app)/me/page.tsx`.
- `tests/db/helpers.ts` — `makeUser()`; F1 makes it also return `username`.

## 4. Subtasks

### F1 — Friendships schema, username lookup and RLS

**What:** Migration via `./run db:migration friendships`:

- `public.friendships (user_low uuid → auth.users on delete cascade, user_high uuid → auth.users on delete cascade,
  requester_id uuid not null, status text not null check in ('pending', 'accepted', 'declined'), created_at,
  responded_at null, primary key (user_low, user_high), check (user_low < user_high), check (requester_id in
  (user_low, user_high)))`; index on `(user_high)` for the reverse lookup.
- RLS enabled with **no policies and no grants** (`revoke all … from anon, authenticated`): every read and write
  goes through the RPCs below, so no client ever holds another user's id (§1 Constraints).
- `private.friend_lookups (user_id uuid, at timestamptz default now())` with an index on `(user_id, at)`; no grants
  (only definer functions write it). Rows older than a day are deleted by the RPC itself (no cron).
- `private.are_friends(a uuid, b uuid) returns boolean` (definer, empty `search_path`, execute **revoked** from
  `authenticated`; F3's definer RPC calls it as owner).
- RPCs (`public`, definer, `search_path = ''`, `p_` parameters, `auth.uid()` inside, execute to `authenticated`
  only):
  - `send_friend_request(p_username text) returns text` — lower-cases and checks `^[a-z0-9_]{3,20}$`; takes the
    per-user advisory lock, logs the lookup and raises `53400` past 30 in the last hour (G1); finds the user by
    `auth.users.email = p_username || '@users.invalid'`; returns one of `sent`, `not_found`, `self`,
    `already_friends`, `already_requested` (also for a declined repeat, G4), `accepted` (the other had already
    requested you: the row becomes accepted; the insert path catches the primary-key conflict of two simultaneous
    requests and re-reads). Returns, rather than raises, `not_found`, so the lookup log row commits. At most 20
    outgoing pending requests (`53400`).
  - `respond_friend_request(p_username text, p_accept boolean) returns void` — only the addressee of a pending row;
    sets `accepted` or `declined` and `responded_at`; anything else raises `P0001 friend_request_invalid`.
  - `undo_decline(p_username text) returns void` — only the addressee of a `declined` row; sets it back to `pending`
    and clears `responded_at`, so it shows as `incoming` again (G4); anything else raises `P0001 friend_request_invalid`.
  - `remove_friend(p_username text) returns void` — either party; deletes an accepted row, or withdraws your own
    pending request. F3 extends it to delete pending board invites between the two.
  - `my_friends() returns table (username text, display_name text, state text, since timestamptz)` — **no user id**;
    `state` in `friend`, `incoming`, `requested`, `declined`; a declined row shows as `requested` to its requester and
    as `declined` to the decliner, who can undo it (G4). `display_name` is returned for `friend` and `incoming` only (the sender of a request
    typed the username). `username` is derived from the email with `split_part`; `display_name` from `profiles`.
    Never any other column.
  - `incoming_friend_request_count() returns int`.
- `src/domains/identity/server/friends.ts` — typed wrappers with Zod (`parseUsername` for every username
  input), `mapError`; `domain/friends.ts` — outcome type and `FRIENDS_COPY` (status strings from §3); exports in
  `identity/index.ts`. `./run db:types`.
- `tests/db/helpers.ts` `makeUser()` also returns `username` (additive).
- ADR 0038 and DL-0052 (technical-writer).
- **Shipped refinements (F1 review rounds, see the Execution Record):** `friendships.withdrawn` — the requester's
  `remove_friend` on a declined row marks it withdrawn (hidden from both, same result as withdrawing a pending one);
  a resend revives it silently with a fresh `created_at` and no new incoming request; the decliner sending on a
  withdrawn row starts a fresh request. `my_friends.since` is `created_at` for the requester's view of any
  non-accepted row. The 20-request cap (`private.check_pending_cap`) counts pending and declined, not withdrawn,
  rows on every path. Malformed usernames raise `22023 USERNAME_INVALID` and are not counted. Helpers
  `private.friend_target` (validated exact lookup of live `@users.invalid` users) and a service-role audit
  `public.private_table_privileges()`. Manual scripts `tests/db/friend-request-race.sh` and
  `tests/db/friend-lookup-deleted.sh`. Migration `20261018001442_friendships.sql`.

**Verify:** `./run db:reset && ./run test:db && ./run checks`, plus `bash tests/db/friend-request-race.sh` and
`bash tests/db/friend-lookup-deleted.sh`

**Required skills:** Database & RLS, Security Review, Test Generation —
`.agents/skills/supabase-migrations/SKILL.md`, `.agents/skills/rls-testing/SKILL.md`,
`.agents/skills/secure-coding/SKILL.md`, `.agents/skills/nextjs-supabase-patterns/SKILL.md`

**Agent:** supabase-migration-engineer; review by security-auditor and code-reviewer

**Branch:** `feat/friendships` (orchestrator's name)

**Base:** `feat/friends` (cut from `main`, G10); G1, G2, G4, G11 answered

**Status:** merged (#126)

**Acceptance criteria:**

- [x] A sends to B by username (any case, trailing space): B sees an `incoming` row with A's username and display
  name; A sees `requested`; a third user C gets nothing from `my_friends()`; A, B and C all read zero rows from
  `friendships` directly
- [x] Accept makes both see `friend`; decline leaves A seeing `requested`, B seeing `declined`, and A's repeat returns
  `already_requested`; B can still send to A, which returns `sent` or `accepted` per DL-0052
- [x] `undo_decline` by B turns the declined row back into B's `incoming` request (then accept works); A cannot call
  it, and C gets `friend_request_invalid` (G4)
- [x] Mutual request: B sending to A while A→B is pending returns `accepted`
- [x] Unknown username returns `not_found`; own username returns `self`; the 31st lookup in an hour raises `53400`
  (including not-found lookups)
- [x] Nobody can insert, update or delete `friendships` directly; signed-out clients can call no RPC and read no row
- [x] `my_friends()` returns exactly the four columns and no value shaped like a uuid; no column of `profiles` other
  than `display_name` and no email is reachable; `home_timezone` never appears (assert on the row keys)
- [x] Verification test pinning the reason for the above: a non-owner can read `owner_id` of a shared Shot (if it
  fails, record that in ADR 0038 and keep the no-ids rule anyway)
- [x] `remove_friend` by either party deletes the row; a non-party gets `P0001` (refined: the requester's withdraw of a
  declined row marks it withdrawn, DL-0052)
- [x] `private.are_friends` and `private.friend_lookups` are not executable or readable by `authenticated`; the pinned
  list in `tests/db/board-rpcs.test.ts` is updated (no edit needed: it lists only executable helpers and still passes)
- [x] Tests pass: `tests/db/friendships-rls.test.ts`, `tests/db/friend-rpcs.test.ts`,
  `tests/unit/identity/friends.test.ts`

**Design spec:** none — no user-visible change (F2 builds the page)

**Docs to update (ADR 0015):** `docs/engineering/data-model.md` (`friendships`, `friend_lookups`, RPCs, helper);
`docs/engineering/glossary.md` (Friend, Friend request; Display name now "co-members and friends", G2); spec §4;
`src/domains/identity/README.md` (owned table, exports); new ADR 0038 + `docs/adr/README.md` row; DL-0052

**Context pointers:** ADR 0018/0019; DL-0049; `boards.sql` definer shape; `username.ts`

**Testing requirements:**

- Positive: send, accept, mutual accept, decline, withdraw, remove, list, count
- Negative: stranger reads nothing; signed-out (anon key) calls nothing; direct PostgREST insert/update/delete
  refused; responding to someone else's request; removing a pair you are not in; malformed usernames
  (`a`, 21 chars, `ann@x`, Unicode lookalikes) rejected before the lookup; rate limit
- Red first: table and RPCs absent (relation or function missing)
- RLS: `friendships` as requester, addressee, stranger, anon
- E2E: none (F5)
- Contract: identity server ↔ database — `server/friends.ts` typed from `./run db:types`; pinned by
  `friend-rpcs.test.ts` calling each RPC with the wrapper's argument shape and asserting the `my_friends()` row keys

**Security considerations:**

- Definer functions with an empty `search_path`, schema-qualified names, `auth.uid()` checked inside, execute revoked
  from `public` and `anon`
- The `auth.users` read is an equality on the derived email, never `like`; the result leaves the function only as
  the caller's own relation rows
- The lookup log counts not-found answers so the limit bounds enumeration; the log holds no username
- Errors and logs never echo the looked-up username

---

### F2 — Friends page, nav entry and request badge

**What:**

- Route `src/app/(app)/friends/page.tsx` (thin) rendering `identity/ui/FriendsPage.tsx`: **Add a friend** form
  (server action `sendFriendRequestAction`, Zod + `getUser()`), **Requests** (Accept / Decline), **Declined** (each with **Undo**, `undoDeclineAction`, G4), **Friends**
  (Remove with confirm), **Requested** (Withdraw); empty state and help lines from §3 (G2, G5). Server actions in
  `identity/server/friend-actions.ts`; `revalidatePath('/friends')` and the layout after each.
- Nav (G8): `Sidebar` item "Friends" after Boards; `TopBar` Friends icon link beside the Me monogram; a "Friends" row
  on `/me`. A small `CountBadge` component (shared shell, `src/app/(app)/_components/`) with the count in the
  accessible name ("Friends, 2 requests") and hidden at zero.
- `layout.tsx` reads `incomingFriendRequestCount()` with the fail-soft catch pattern (DL-0054).
- `domain/friends-page-model.ts` — pure grouping and copy, unit tested.

**Verify:** `./run checks`

**Required skills:** Implementation, Design, Test Generation — `.agents/skills/ui-implementation/SKILL.md`,
`.agents/skills/react-best-practices/SKILL.md`, `.agents/skills/nextjs-supabase-patterns/SKILL.md`,
`.agents/skills/secure-coding/SKILL.md`

**Agent:** ui-designer (spec), then implementer

**Branch:** `feat/friends-page`

**Base:** `feat/friends` after F1; G5, G8, G9 answered

**Status:** merged (#123)

**Acceptance criteria:**

- [ ] Every state in §3.2, §3.3 and §3.6 step 2 renders with the copy in the design spec (unit tests on
  `friends-page-model.ts`, component tests with `renderToStaticMarkup`)
- [ ] Each server action authenticates with `getUser()` and validates input with Zod; a forged username for a pair
  the caller is not in returns the generic error (unit test with a mocked client, plus F1's RLS tests)
- [ ] Friends is reachable from the sidebar (laptop), the top bar and Me (phone); the badge shows the incoming count,
  is hidden at zero, and its count is in the link's accessible name
- [ ] A failed count read renders the nav without a badge (no error page)
- [ ] 390 px and 1440 px, light and dark, keyboard path (verifier, by hand); no visual bans
- [ ] Tests pass: `tests/unit/identity/friends-page-model.test.ts`, component tests

**Design spec:** `docs/design/specs/F2-friends-page.md`, from `docs/design/mockups/01-navigation.html` (nav A) and
`05-learn-home-me.html` (Me rows) — written by `ui-designer`

**Docs to update (ADR 0015):** `src/domains/identity/README.md` (page, actions, UI exports); spec §7 (Friends
screen, nav); DL-0054; `docs/design/visual-direction.md` only if the nav description changes (laptop item list)

**Context pointers:** B4 spec (list rows, status regions); L8 / N3 specs (list states); visual-direction nav A

**Testing requirements:**

- Positive: send, accept, decline, withdraw, remove; badge counts
- Negative: unauthenticated action; malformed username; a `not_found` and a `53400` show their copy; offline submit
- Red first: page model and actions absent
- RLS: none new (F1)
- E2E: none (F5)
- Contract: identity UI ↔ identity server — action results typed by `domain/friends.ts`; pinned by the action unit
  tests

**Security considerations:**

- Server actions are public endpoints: `getUser()` and Zod in each; usernames come from the form, but the RPC decides
- No user id is rendered, put in a form field or a URL
- No username is written to logs; the status region is the only echo

---

### F3 — Board invites schema and a shared member-insert helper

**What:** Migration via `./run db:migration board_invites`:

- `public.board_invites (board_id → boards on delete cascade, invitee_id → auth.users on delete cascade, inviter_id
  → auth.users on delete cascade, created_at, primary key (board_id, invitee_id))`; index on `(invitee_id)`.
- RLS enabled with no policies and no grants: the owner would otherwise read the invitee's `user_id` (§1). Every
  read and write goes through the RPCs below.
- `private.add_board_member(p_board_id uuid, p_user_id uuid) returns boolean` — takes the board row `FOR NO KEY
  UPDATE`, checks `board_is_open`, `swap_started_at is null`, the 12-member cap, is idempotent for a member, inserts,
  and deletes any `board_invites` row for that pair. Returns `false` (changing nothing) when the board is missing,
  closed, swap-started or full for a non-member, and `true` otherwise; each caller raises its own error, so no
  exception-catching subtransaction is needed (shipped as boolean; the plan said `void` and raise). Not executable
  by any client role.
- `join_board(p_code)` — same signature, same `board_code_invalid` for every failure; keeps the code-row `FOR SHARE`
  and calls the helper (DL-0053). `join_board_preview` unchanged.
- RPCs (definer, `search_path = ''`, execute to `authenticated` only):
  - `invite_to_board(p_board_id uuid, p_username text) returns void` — caller is the owner (G6); board open and swap
    not started; resolves the username like F1; `private.are_friends(caller, invitee)`; not already a member; at
    most 11 pending invites per board; idempotent. Errors: `42501` not owner, `P0001 board_invite_invalid` otherwise (not a friend, closed,
    member).
  - `accept_board_invite(p_board_id uuid) returns uuid` — the invitee's row must exist and the inviter must still own
    the board and be a friend; calls `private.add_board_member`; any failure deletes nothing but raises
    `P0001 board_invite_invalid`.
  - `decline_board_invite(p_board_id uuid) returns void` — deletes the caller's row (the inviter sees the friend as
    invitable again).
  - `cancel_board_invite(p_board_id uuid, p_username text) returns void` — owner only.
  - `board_invitable_friends(p_board_id uuid) returns table (username text, display_name text, state text)` — owner
    of an open, not swap-started board only; the caller's accepted friends who are not members, `state` in
    `invitable`, `invited`. No user ids; feeds the F4 sheet.
  - `my_board_invites() returns table (board_id uuid, board_name text, inviter_username text, inviter_display_name
    text, created_at timestamptz)` — only the caller's invites on open, not swap-started boards.
  - `pending_board_invite_count() returns int` — same filter.
- `remove_friend` (F1) is replaced to also delete pending invites between the two (both directions). Keep F1's
  withdrawn rule intact (the requester's withdraw of a declined row sets `withdrawn`, DL-0052).
- Re-inviting a removed member is allowed (G7): nothing in `board_members` remembers removals.
- `src/domains/challenges/server/board-invites.ts` (typed wrappers, `mapError` adds `board_invite_invalid`;
  usernames validated with `parseUsername` from `@/domains/identity`), and
  `acceptBoardInviteAction` in `server/create-board.ts` mirroring `joinBoardAction` (accept, then
  `drawSpinTargetForCaller`). `./run db:types`.
- DL-0053; ADR 0038 amended with the invite rules (technical-writer).
- **Migration timestamp:** F1 is `20261018001442` (local-time stamp); F3's migration must sort after it. `./run db:migration` stamps UTC, so rename if needed.

**Verify:** `./run db:reset && ./run test:db && ./run checks` (includes the unchanged `tests/db/board-code-race.sh`
and `board-post-race.sh` if the suite runs them; otherwise run them by name as B2 did)

**Required skills:** Database & RLS, Security Review, Test Generation —
`.agents/skills/supabase-migrations/SKILL.md`, `.agents/skills/rls-testing/SKILL.md`,
`.agents/skills/secure-coding/SKILL.md`, `.agents/skills/nextjs-supabase-patterns/SKILL.md`

**Agent:** supabase-migration-engineer; review by security-auditor and code-reviewer

**Branch:** `feat/board-invites-schema`

**Base:** `feat/friends` after F1 (needs `private.are_friends`) **and after `feat/boards` has merged to `main` and
`main` is merged into `feat/friends`** (G10); G3, G6, G7 answered. Can run in parallel with F2.

**Status:** merged (#129)

**Acceptance criteria:**

- [x] The owner invites an accepted friend; the invitee reads their invite through `my_board_invites()` (board id,
  board name and inviter names only), the owner sees it as `invited` in `board_invitable_friends`; a third user, a
  board member who is not the owner, and a signed-out client read nothing of it; nobody reads `board_invites`
  directly and no RPC returns a user id
- [x] Inviting a non-friend, a pending-only friend, an existing member, on a closed board or after the swap started
  fails with `board_invite_invalid`; a non-owner member gets `42501`
- [x] Accept joins the board under the same rules as the code: the 13th member, a closed board and a started swap
  fail with `board_invite_invalid`; the invite row is gone after accept or decline
- [x] Accept after the friendship ended, or after the inviter no longer owns the board, fails; `remove_friend`
  deletes pending invites both ways
- [x] A removed member can be re-invited and accepted (G7); joining by link deletes your pending invite
- [x] Every existing board RLS test, `board-rpcs.test.ts` and the two race scripts pass unchanged; `join_board`'s
  error for each failure is still `board_code_invalid`
- [x] Nobody can insert, update or delete `board_invites` directly; the pinned `private` function list includes
  `add_board_member` (not executable by `authenticated`)
- [x] Tests pass: `tests/db/board-invites-rls.test.ts`, `tests/db/board-invite-rpcs.test.ts`, existing board suites

**Design spec:** none — no user-visible change (F4)

**Docs to update (ADR 0015):** `docs/engineering/data-model.md` (`board_invites`, helper, RPCs, `join_board`
note); `docs/engineering/glossary.md` (Board invite: an in-app invite from the creator to a friend; distinct from
the invite link); PRD 5 Scope (table list, second join path); spec §4; `src/domains/challenges/README.md`; ADR 0038
amendment; DL-0053

**Context pointers:** ADR 0036; DL-0045; `board_targets.sql` `join_board` (locks); `board-code-race.sh`

**Testing requirements:**

- Positive: invite, list, accept (with spin-mode draw in the action unit test), decline, cancel, re-invite after
  removal
- Negative: non-friend; stranger; member who is not the owner; signed-out; closed, full, swap-started board;
  stale invite after unfriend; direct writes
- Red first: table, helper and RPCs absent
- RLS: `board_invites` as owner, invitee, other member, stranger, anon
- E2E: none (F5)
- Contract: challenges server ↔ database (`board-invites.ts` typed from generated types; `board-invite-rpcs.test.ts`
  calls each RPC with the wrapper's shape); challenges SQL → identity SQL (`private.are_friends`): pinned by the
  "non-friend cannot be invited" and "unfriend kills the invite" tests

**Security considerations:**

- The helper is the one place membership is granted outside `create_board`; it is not executable by API roles
- `my_board_invites()` exposes the board name to a non-member invitee by design (the creator chose them); nothing
  else about the board (no members, targets, shots) until they join
- One generic error, so an invite cannot probe "full" vs "closed"

---

### F4 — Invite friends from the Board and answer invites

**What:**

- `InviteSheet.tsx` (B4): an **Invite friends** section above the link block, listing accepted friends who are not
  members and not invited (Invite), and invited ones (Invited, with Cancel); the link block below as "Or share the
  invite link" (G3). The board page passes the owner's
  invitable friends from `board_invitable_friends` (F3); the route reads it and passes props.
- `/boards`: an **Invites** section above the list (`BoardInvites.tsx`) with Join (`acceptBoardInviteAction`, then
  navigate to the board) and Decline; the stale-invite error copy (§3.5).
- Boards nav badge: `pendingBoardInviteCount()` in `layout.tsx`, reusing F2's `CountBadge` on the Boards item and
  tab ("Boards, 1 invite").
- `domain/board-invite-model.ts` — invitable-friends filter and copy, unit tested.

**Verify:** `./run checks`

**Required skills:** Implementation, Design, Test Generation — `.agents/skills/ui-implementation/SKILL.md`,
`.agents/skills/react-best-practices/SKILL.md`, `.agents/skills/nextjs-supabase-patterns/SKILL.md`

**Agent:** ui-designer (spec), then implementer

**Branch:** `feat/board-invite-ui`

**Base:** `feat/friends` after F2 (badge) and F3; G9 answered

**Status:** merged (#133)

**Acceptance criteria:**

- [ ] §3.4 and §3.5 render as specified: invitable friends, Invited state, Cancel, help line; no friends → the
  section says "Add friends to invite them here" with a link to Friends, and the link block still works
- [ ] Join from `/boards` lands on the board with the spin-mode target drawn (unit test on the action, mocking the
  RPCs, mirroring `joinBoardAction`'s test)
- [ ] A stale invite shows "This invite is no longer valid." and disappears after refresh
- [ ] The Boards badge counts pending invites; hidden at zero; fail-soft on error
- [ ] No Invite section for a non-owner, a closed board or after the swap started (B6 `boardActions` unchanged)
- [ ] 390 px, 1440 px, light, dark, keyboard path including focus inside the modal sheet (verifier)
- [ ] Tests pass: `tests/unit/challenges/board-invite-model.test.ts`, component tests

**Design spec:** `docs/design/specs/F4-board-invites.md`, extending `B4-board-create-join.md` (invite sheet) and
`B6-board-page.md` — written by `ui-designer`

**Docs to update (ADR 0015):** `src/domains/challenges/README.md` (UI and action exports); PRD 5 user stories
(second join path); spec §7 (Boards list invites, invite sheet); B4 spec gets a "superseded in part by F4" note

**Context pointers:** B4 and B6 specs; F2 design spec (badge); `InviteSheet.tsx`

**Testing requirements:**

- Positive: invite, cancel, join, decline, badge
- Negative: non-owner, closed, swap-started (no section); stale invite; offline submit
- Red first: model, section and actions absent
- RLS: none new (F3)
- E2E: none (F5)
- Contract: challenges UI ↔ challenges server (`board_invitable_friends` row shape from generated types): pinned by
  the model unit test using the exported type

**Security considerations:**

- Actions authenticate and Zod-validate; the board id and user id are checked again by the RPC
- The friend list comes from the owner-only `board_invitable_friends`; the sheet shows username and display name
  only, and no user id reaches the client

---

### F5 — Friends E2E and close

**What:** Playwright specs under `tests/e2e/friends/` with axe, two users plus a stranger created through sign-up
with the invite code (e2e-verification skill): A sends a request by username → B accepts → A invites B to a board
from the sheet → B sees the Boards badge, joins from `/boards` → both see each other on the board; a stranger reads
nothing. Journey steps listed in §3.7. Decisions digest (ADR 0038, DL-0052–0054) for the owner; feature-branch PR
`feat/friends` → `main` after local gates.

**Verify:** `./run test:e2e` (and `./run checks`, `./run test:db` on the final `feat/friends` head before the PR to
`main` is marked ready)

**Required skills:** Test Generation, Verification — `.agents/skills/e2e-verification/SKILL.md`

**Agent:** test-writer, then verifier

**Branch:** `test/friends-e2e`

**Base:** `feat/friends` after F1–F4

**Status:** in review (PR #136)

**Acceptance criteria:**

- [x] E2E: friend request → accept → board invite → join → both see each other (390 and 1440 px, no axe violations)
- [x] Local gate evidence (`checks`, `test:db`, `test:e2e`) recorded in the PR and the Execution Record (the full-suite
  line is for the owner to complete)
- [x] PRD 5 user stories and checkboxes match the evidence; "What's new" note for friends

**Design spec:** none — tests only

**Docs to update (ADR 0015):** feature docs sweep (PRD 5, spec §7, root README feature list, docs map if a new doc
appeared); "What's new" entry; Blueprint to `completed/`

**Context pointers:** ADR 0022; e2e-verification; B10 (Boards E2E) once written

**Testing requirements:**

- E2E: the flow above; a failing flow is fixed in this PR or reported as a defect
- Contract: none — the E2E covers the whole stack; each boundary is pinned by F1–F4

**Security considerations:**

- Playwright traces hold typed test credentials: not committed or uploaded
- Test users use generated usernames, never real ones

---

> Gates and verification run inside every subtask (Stages 4 and 6 of autonomous-execution.md).

## 5. Execution Plan

**Estimated scope:** about 1,300–1,600 lines of production code across four code PRs (F1 ~350 SQL + 120 TS, F2 ~350,
F3 ~300 SQL + 100 TS, F4 ~300), plus tests and docs; one E2E PR (F5).

**One subtask = one run of autonomous execution = one draft PR into `feat/friends`** (G10). `feat/friends` reaches
`main` as one PR after F5, so production gets one deploy and one migration push.

- **Order:**

  | Subtask | Needs merged first | Can run in parallel with | Migration | Strongest tier |
  |---|---|---|---|---|
  | F1 friendships | `feat/friends` cut from `main`; G1, G2, G4, G11 | — | yes | **yes** |
  | F2 Friends page | F1; G5, G8, G9 | F3 | no | no |
  | F3 board invites | F1, `feat/boards` merged to `main` (G10); G3, G6, G7 | F2 | yes | **yes** |
  | F4 invite UI | F2, F3 | — | no | no |
  | F5 E2E and close | F1–F4 | — | no | no |

- **Verification required before F1:** a hosted definer function owned by `postgres` can select from
  `auth.users` (local stack proves it; F1's PR notes the check against production after the push).
- **Shared local stack:** `./run db:reset` drops other branches' unmerged migrations, so F1 and F3 reset right before
  `./run test:db` and do not run their DB gates at the same time as each other or as Boards B10.
- **Migration order:** before the `feat/friends` → `main` PR, check that both new migrations sort after every
  migration on `main` (`ls supabase/migrations | sort | tail`).
- **Production push:** after the `feat/friends` PR merges to `main`, push both migrations (standing Supabase push
  grant), then the deploy.
- **Gates are local** (no GitHub Actions budget): `./run checks` every subtask; `./run test:db` for F1 and F3;
  `./run test:e2e` for F5. Retry a flaky local E2E once before treating it as real.
- **Cut from scope:** blocking, people search, invites by non-creators, sign-up links, push or realtime (§3.7).
- **Cleanup:** this Blueprint is in `completed/`; the B4 spec carries its "superseded in part by F4" note.

## 6. Execution Record

One status line per subtask ([DL-0022](../../ai-methodology/decision-log.md)). Each run writes its record to
`docs/planning/records/261017c_friends/<subtask-id>.md`.

| Subtask | Status | PR | Record |
|---|---|---|---|
| F1 Friendships schema | merged | #126 | `docs/planning/records/261017c_friends/F1.md` |
| F2 Friends page | merged | #123 | `docs/planning/records/261017c_friends/F2.md` |
| F3 Board invites schema | merged | #129 | `docs/planning/records/261017c_friends/F3.md` |
| F4 Invite UI | merged | #133 | `docs/planning/records/261017c_friends/F4.md` |
| F5 E2E and close | in review | #136 | `docs/planning/records/261017c_friends/F5.md` |

---

## Appendix

### Planning record

| Step | Agent requested | Actual executor | Notes |
|---|---|---|---|
| Investigation | Explore ×2 | Explore ×2 | (a) identity, `profiles`, username storage, RLS, rate-limit pattern, nav; (b) board membership end to end: tables, `join_board`, removal, names, actions, InviteSheet, tests, decision log |
| 1–4 Dissect / Brainstorm / Analyse / Decide | architect | architect (opus) | Eleven questions (model, lookup, visibility, invites, fallback, non-users, notifications, contexts, record, slicing, traps). Adopted: no user ids to clients (Everyone `owner_id` finding), no direct grants, shared `add_board_member`, F3 after `feat/boards`, ADR 0038. Diverged: decline keeps a silent `declined` row instead of deleting (G4, stops re-spam); lookup counter in a `private` table instead of `profiles` columns; 30 lookups/hour instead of 20/day |
| Learner journey | — | self (session) | DL-0022: requester (Anna) and friend (Ben), phone first; laptop keyboard pass; stranger (Cleo) |
| 5 Decompose | — | self (session) | Five subtasks; gates G1–G11 with defaults; numbers ADR 0038, DL-0052–0054 |

Evidence used: code and docs on `main` at `818494d` and `origin/feat/boards` at `eb6c900`. No screenshots or logs
apply: this is new behaviour requested by the owner.

### Analysis summary

| Question | Options | Chosen | Reversibility |
|---|---|---|---|
| Friend storage | requests + friendships · one pair row | one pair row with status | Moderate |
| Username lookup | `profiles.username` · definer read of `auth.users` | definer read, exact match | Easy |
| Unknown username | uniform "sent" · "not found" + rate limit | "not found" + 30/hour (G1) | Hard once relied on |
| Decline | delete · silent declined row · block | silent declined row, undoable by the decliner (G4) | Easy |
| Board join by invite | direct insert · shared helper with `join_board` | shared helper (DL-0053) | Moderate |
| Who invites | creator · any member | creator (G6) | Easy |
| Notifications | realtime · polling · counts on navigation | counts on navigation (G9) | Easy |
| Board code | remove · keep as fallback | keep (G3) | Easy |

### Control mapping

These tags are for analysis only. They are not a compliance sign-off.

- SOC2-CC6.1: RLS on `friendships` and `board_invites`; RPC-only writes.
- SOC2-CC6.3: creator-only invites; removal and unfriend revoke at once.
- ISO-A.8.3: information access restriction (friends see names only; strangers see nothing).
- ISO-A.5.15: access control (exact-match lookup, rate limit).
- GDPR-Art.25: data protection by design (no `profiles` widening, no email, `home_timezone` never exposed).
- GDPR-Art.32: security of processing (definer functions with empty `search_path`, generic errors).
