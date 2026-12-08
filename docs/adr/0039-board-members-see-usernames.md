# 0039 — Board members see each other's usernames (supersedes the Visibility rule of 0038 for Board members)

- Status: Accepted (owner, 2026-10-18) · Date: 2026-10-18 · Supersedes only the "Visibility" bullet of
  [ADR 0038](0038-friends-and-direct-board-invites.md), and only for Board co-members. Extends
  [ADR 0036](0036-board-membership-and-board-reads.md). [ADR 0018](0018-username-password-invite.md) is unchanged

## Context

The owner reported: "when in a board i do not see the name of the other user, just 'member'". Sign-up asks only for
a username ([ADR 0018](0018-username-password-invite.md)), so most users have no `display_name`, and the Boards
fallback "Member N" ([DL-0049](../ai-methodology/decision-log.md), Boards Blueprint D7) shows for nearly every
co-member. ADR 0038 limited the username to friends and request addressees.

## Options

1. Keep "Member N" (the behaviour the owner reported).
2. Show usernames to friends only. This does not help a non-friend co-member with no display name.
3. **Show a co-member's display name, else their username, else "Member N".**

## Decision

Option 3. `public.board_member_names(p_board_id)` returns `(user_id, username, display_name)`. `username` is the
local part of `auth.users.email` only when the domain is `users.invalid`, otherwise null, so a real address never
leaves `auth`. The membership check and grants are unchanged. `memberName()` reads "You", then the trimmed display
name, then the username, then "Member N" (only when both are missing). Details:
[data model](../engineering/data-model.md#rpcs), [DL-0055](../ai-methodology/decision-log.md).

## Consequences

A Board's current members see each other's username, which is the sign-in identifier (ADR 0018), so anyone holding a
Board code learns up to eleven usernames; accepted because accounts need the invite code, display name is preferred
when set, and sign-in errors stay generic and rate-limited; `board_member_names` returns no row to a non-member or
removed member, proven in `tests/db/board-member-names-rls.test.ts`.

The sign-in rate-limit values are still "verification required" (ADR 0018); this ADR does not set them. The friends
and invite RPCs keep their own `split_part` username derivation and are not changed.

## Alternatives rejected

- Keep "Member N": the owner reported it as a defect.
- Friends-only usernames: leaves a non-friend co-member without a display name unnamed.
