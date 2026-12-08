# Micro-blueprint: Board member names fall back to the username

- **Date:** 2026-10-18
- **Context:** `challenges` (Boards), with one read of `auth.users` in SQL
- **Owner report:** "when in a board i do not see the name of the other user, just 'member'."

## Problem

`public.board_member_names(p_board_id)` returns `user_id, display_name`. Sign-up asks only for a username
(ADR 0018), so most members have no `display_name`, and `memberName()` shows "Member N" (Boards Blueprint D7).
Since Friends (ADR 0038) the username is the shared handle between people, so a numbered label on a Board feels
anonymous for no reason.

## Change

1. New migration: drop and re-create `board_member_names` returning `(user_id, username, display_name)`. The
   username is the local part of `auth.users.email`, and only when the domain is `users.invalid`; any other email
   gives `null`, so a real address can never leak. Same membership check, same grants, empty `search_path`.
2. `TargetMember` gains `username: string | null`. `boardTargets` and `boardRoster` fill it; `boardMemberName`
   returns the display name, else the username, else `null`.
3. `memberName()`: "You" for the viewer, else the trimmed display name, else the username, else "Member N".
4. DL-0055 records the D7 change. No ADR: the username is already disclosed to friends and in invites (ADR 0038).

## Acceptance

- [ ] A member gets each co-member's username and display name; a member with no display name still has a username.
- [ ] A non-member, a removed member and anon get nothing; no row contains an email or `@`.
- [ ] `memberName` order: You → display name → username → Member N.
- [ ] A Board with two members shows the co-member's username at 390 px and 1440 px.
- [ ] `./run checks` and `./run test:db` green on the final head.

## Tests

- `tests/db/board-member-names-rls.test.ts` (extended): username column, no email, negatives unchanged.
- `tests/unit/challenges/member-targets-model.test.ts`: fallback order.
- `tests/unit/challenges/board-queries.test.ts`, `board-page-queries.test.ts`: username mapped through.

## Docs

`docs/engineering/data-model.md`, `src/domains/challenges/README.md`, `src/domains/identity/README.md`,
`docs/design/specs/B5-board-targets.md`, `docs/design/specs/B6-board-page.md`, decision log.
