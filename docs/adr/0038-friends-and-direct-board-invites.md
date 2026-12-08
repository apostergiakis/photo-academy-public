# 0038 — Friends and direct Board invites (extends 0009 and 0036)

- Status: Accepted · Date: 2026-10-18 · Extends [ADR 0009](0009-privacy-model.md) and
  [ADR 0036](0036-board-membership-and-board-reads.md); amends the glossary rule that only co-members see a display
  name. Supersedes nothing

## Context

Boards are joined by a Board code in a link ([ADR 0036](0036-board-membership-and-board-reads.md)). The
[Friends Blueprint](../planning/completed/261017c_friends.md) adds a second path: members befriend each other by exact
username and the creator then invites a friend directly. Friends are a new privacy boundary, because a username is
the only handle a member has for another member, and a user id must never reach a client
([ADR 0009](0009-privacy-model.md)). The owner approved gates G1, G2, G4 (with undo) and G11 on 2026-10-18. This ADR
is written by F1 (friendships) and was amended by F3 with the Board invite rules (the amendment this ADR announced).

## Options

1. A `friendships` table with select policies, queried by user id from the client.
2. A table with no client access, read and written only through definer RPCs that speak usernames.
3. **Option 2, with one row per unordered pair and a per-user lookup limit.**

## Decision

Option 3. Option 1 hands a party the other user's id, and `shots.owner_id` is readable on shared Shots, so an id
would attribute every Everyone Shot the other user posted. This is pinned by `tests/db/friendships-rls.test.ts`.

- **One row per pair.** `public.friendships (user_low, user_high, requester_id, status, created_at, responded_at,
  withdrawn)` with `user_low < user_high`, so "already friends", "pending either way" and two simultaneous opposite
  requests are one primary-key lookup. Status is `pending`, `accepted` or `declined`.
- **RPC-only access.** RLS is on, there are no policies, and `anon` and `authenticated` hold no table privilege. Six
  `security definer` RPCs with `search_path = ''` are the whole interface; none returns a user id, an email or a
  `profiles` column other than `display_name`. Details: [data model](../engineering/data-model.md#friendships-tables).
- **Usernames, never ids.** A request names its target by exact username. The RPCs derive the username from
  `auth.users.email` (`<username>@users.invalid`, [ADR 0018](0018-username-password-invite.md)); there is no
  username column to keep in step.
- **Lookup confirms existence.** `send_friend_request` answers `not_found` or a real outcome, so any signed-in member
  can learn that a username exists. Accepted because accounts need the invite code and the group is small. Exact
  equality only (never `LIKE`), signed-in only, 30 lookups per hour per user counting `not_found` and `self`,
  logged in `private.friend_lookups` (no username stored) and purged after a day by the RPC. Malformed input is
  rejected before the lookup and is not counted.
- **Visibility.** A friend, and the addressee of a request, see the other user's username and display name only
  (extends [ADR 0009](0009-privacy-model.md) and [ADR 0036](0036-board-membership-and-board-reads.md); amends the
  glossary "co-members only" rule for display name). The sender of a request sees no display name until the request
  is accepted, because they only typed a username.
- **Decline is silent and undoable** ([DL-0052](../ai-methodology/decision-log.md)). The requester keeps seeing
  "requested" and nothing they can call or read changes. A repeat from the requester is ignored. The decliner can
  undo or send their own request, which makes them friends. When the requester withdraws a declined request the row
  is marked `withdrawn` and hidden from both sides, so a resend looks like a new request to the requester and does not
  notify the decliner again. The pending cap (20 outgoing) counts what the requester sees as "requested" (pending or
  declined, not withdrawn), so a decline never frees a slot.

**Board invites (F3).** The Board's creator invites an accepted friend; the friend redeems it through the same
member-insert helper as `join_board`. Details: [data model](../engineering/data-model.md#board-invites-tables),
[DL-0053](../ai-methodology/decision-log.md).

- **Same boundary as friendships.** `public.board_invites (board_id, invitee_id, inviter_id, created_at)` has RLS on,
  no policy and no client grant, because a select policy would hand the creator the invitee's id. Seven `security
  definer` RPCs speak usernames and never return an id: `invite_to_board`, `accept_board_invite`,
  `decline_board_invite`, `cancel_board_invite`, `board_invitable_friends`, `my_board_invites` and
  `pending_board_invite_count`.
- **Creator only, friends only, no oracle.** Only the Board's creator invites (G6), and only an accepted friend who is
  not a member, on an open Board whose swap has not started, with at most 11 pending invites per Board. An unknown
  username and a non-friend both answer `board_invite_invalid`, so invites add no username-existence oracle and do not
  use F1's lookup limit. Inviting twice is a no-op; cancel and decline are no-ops on a missing row. A removed member
  can be invited again (G7).
- **One helper for both join paths.** `private.add_board_member(board, user) returns boolean` holds the open, swap,
  12-member and Board-lock rules. `join_board` keeps its signature and its one `board_code_invalid`; accepting an invite
  uses the same helper, so an invite never admits someone the link would refuse. Joining by the link deletes your
  pending invite. The helper is not executable by any client role.
- **Stale invites are hidden, not trusted.** `accept_board_invite` re-checks everything inside the locks (invite exists,
  inviter is still the creator and still a friend, helper accepts) and fails with one `board_invite_invalid`.
  `my_board_invites` hides invites on a closed or swap-started Board, from a non-creator inviter, from an ended
  friendship, or for a user who already joined. Ending an accepted friendship deletes the invites between the two
  (`remove_friend`); membership already gained stays.
- **Lock order** in every F3 function: friendships, `board_codes`, boards, then `board_members` and `board_invites`.

## Consequences

- \+ A client never holds another user's id; the table cannot be read through PostgREST at all.
- \+ A decline reveals nothing to the requester through any call, field or count.
- − The RPCs are the whole boundary, and they read `auth.users` as the table owner. A wrong `where` leaks emails
  (which are usernames). Mitigation: the RPCs return derived usernames for rows involving the caller only, and
  `tests/db/friendships-rls.test.ts` and `tests/db/friend-rpcs.test.ts` cover owner, other user and non-member.
- − The friend helpers in `private` (`friend_target`, `are_friends`, `check_pending_cap`) stay revoked from `authenticated` and `anon`, so the pinned list in `tests/db/board-rpcs.test.ts` is unchanged; `tests/db/friend-rpcs.test.ts` ("private function privileges") pins `are_friends` and `friend_target`, the exact-list test in `board-rpcs.test.ts` would fail if `check_pending_cap` were ever granted, and new `private` tables are checked through `public.private_table_privileges()`.
- − Username existence is confirmed to every signed-in member. Mitigation: the rate limit above.

**Accepted residual risks** (recorded LOW findings, no change planned):

- A timing difference on `P0001` between `respond_friend_request`, `undo_decline` and `remove_friend` could in
  principle separate "no such row" from "wrong state". Judged impractical to exploit.
- The lookup derives the email with `split_part` and does not check the domain. Production should hold only
  `@users.invalid` accounts (sign-up is server-only, [ADR 0019](0019-server-only-sign-up.md)); any other account
  would show its local part as a username.
- A requester declined by 20 people stays at the cap until they withdraw. That is the price of a silent decline.

**Verification items:**

- **(a) `shots.owner_id` readable on Everyone Shots.** Verified by test (`tests/db/friendships-rls.test.ts`); this is
  why ids never leave the database.
- **(b) A hosted `postgres`-owned definer reading `auth.users`.** Local proves it. The only production precedent is
  the `profiles` backfill. Verification required right after the production push: run
  `select has_column_privilege('postgres', 'auth.users', 'email', 'select')` (expect `true`), then, signed in as a
  member, call `send_friend_request('zz_nobody')` and expect `not_found`. Approver: Security, before F2 ships on top
  of it.
