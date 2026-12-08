# PRD 5 — Boards (shared challenges)

Depends on: PRD 4 · Estimate: ~1-2 weeks

## Goal

Shared challenge boards with friends: same target or per-member targets, optional timer, shared wall.

## User stories

- As a creator, I make a board: name, deck(s), optional end date, optional timer.
- As a creator, I share an invite link/code; friends join with it.
- As a creator, I invite an accepted friend to my board from the invite sheet (**Invite friends**), see who is invited, and cancel an invite (F4).
- As an invited friend, I see my pending Board invites at the top of **Boards** and a count on the Boards nav item, and I **Join** (the board opens) or **Decline** (F4).
- By default everyone gets the same spun target (mode **same**).
- The creator can choose mode **separate**: each member gets their own target, assigned by (a) spinning for each member without repeats (default), (b) the creator setting each member's target by hand, or (c) members spinning their own when they join.
- A modifier ("twist") is optional and off by default.
- As a member, I upload shots to the board; all members see them (even if not shared publicly).
- As a member, I see a countdown when a timer is set, and which member had which target.
- As a creator, I can remove members and close the board.
- As a creator, I start from a template: **Photo Bingo**, **Blind Swap**, **Weekly Board + Extra Credit**, or a plain board.
- As a member of a Bingo board, I see a grid of prompts, mark a cell by posting a shot to it, and see when I complete a line or the full card.
- As a member of a Blind Swap board, I spin targets for another member, and another member spins mine; I see my target only once it is assigned.
- As a creator of a Weekly Board, I get a 7-day board with an optional Extra Credit twist; the board closes after seven days.
- As a member, I can guess which technique another member's shot uses (Guess the Technique) and see the answer.

## Scope

- Tables: `boards`, `board_members`, `board_codes`, `board_cells`, `board_swaps`, `technique_guesses` with RLS (members read; creator manages; the Board code is readable by the creator only), and `board_invites` (added by the Friends work, F3: RLS on with no policy, read and written only through RPCs).
- Shot RLS extended: readable if linked to a board I'm a member of.
- Invite code: random, unguessable, regenerable by creator.
- Second join path (Friends Blueprint, F3): the creator invites an accepted friend by username; the friend accepts or declines. Both paths share one member-insert helper (`private.add_board_member`), so the open, swap-started and 12-member rules are the same. The invite link stays the path for people who are not friends yet ([data model](../engineering/data-model.md#board-invites-tables), [ADR 0038](../adr/0038-friends-and-direct-board-invites.md)). The Board invite UI (F4) is the invite sheet's **Invite friends** section, the **Invites** section on `/boards` and the count badge on Boards; a stale invite reads "This invite is no longer valid." ([F4 spec](../design/specs/F4-board-invites.md)).
- Spin-without-repeats for per-member targets.
- Board wall with My / Members tabs, grouped by target when per-member.
- Board templates set defaults only; a board is still one `boards` row:
  - **Photo Bingo**: `template = bingo`, grid 3x3 or 5x5 drawn from the chosen decks into `board_cells`; shots link to a cell; line and full-card status are derived, not stored. Grid view on the wall.
  - **Blind Swap**: `assign_mode = swap`; each member spins a target for another member, never themselves, no repeated target while prompts remain.
  - **Weekly Board + Extra Credit**: `ends_at` = start + 7 days (default template); optional extra-credit modifier (a Twist).
- Guess the Technique: only on board shots the viewer does not own that carry technique tags (capstone shots); the guess is stored in `technique_guesses`, shown to the guesser only.

## Out of scope

Public discovery of boards, chat, comments.

## Acceptance criteria

Ticked at B10 ([Execution Record](../planning/records/261016g_boards/B10.md)). Evidence paths are from the repo
root. The E2E specs in `tests/e2e/boards/` need the R2 dev bucket, so they run locally only (G5); their final-head
gate counts are in the B10 record.

- [x] Join via invite works; invalid/regenerated code rejected. Evidence: `tests/db/board-rpcs.test.ts` (join,
  wrong, regenerated, closed and full codes all fail with the one generic error), `tests/db/board-codes-rls.test.ts`;
  `tests/e2e/boards/create-and-join.spec.ts`, `invite-link.spec.ts` (a regenerated, wrong or garbled link says the
  same thing, and sign-in returns to the join page).
- [x] Non-member cannot read board or its shots (RLS test). Evidence: `tests/db/boards-rls.test.ts`,
  `tests/db/shots-board-rls.test.ts`, `tests/db/board-members-rls.test.ts`; `tests/e2e/boards/isolation.spec.ts`
  (two boards, members, non-members and signed-out visitors).
- [x] Spun per-member targets never duplicate while prompts remain. Evidence: `tests/db/board-targets-rls.test.ts`
  (a 3-prompt pool and 4 members: the first three draws are distinct, the fourth repeats).
- [x] Creator-set targets can be edited until the member posts their first shot. Evidence:
  `tests/db/board-targets-rls.test.ts` (the first board Shot locks the target, `target_locked`).
- [x] Removed member loses access immediately. Evidence: `tests/db/shots-board-rls.test.ts` (removal and Leave take a
  member's Shots off the Board at once), `tests/db/board-members-rls.test.ts`;
  `tests/e2e/boards/members-and-closing.spec.ts`.
- [x] E2E: create → invite second user → both upload → both see both. Evidence:
  `tests/e2e/boards/create-and-join.spec.ts`.
- [x] Bingo: marking cells, a completed line and a full card show correctly per member (unit test); one member's marks
  are not another's. Evidence: `tests/unit/challenges/bingo.test.ts`, `bingo-grid-model.test.ts`;
  `tests/e2e/boards/photo-bingo.spec.ts` (Ben reaches Line! and Full card, Anna's card stays unmarked).
- [x] Blind Swap: nobody is assigned their own spin, and a member cannot see their target until the swap is assigned
  (RLS test). Evidence: `tests/db/board-swaps-rls.test.ts` (a recipient reads nothing about who spins for them),
  `tests/unit/challenges/derangement.test.ts`; `tests/e2e/boards/blind-swap.spec.ts`.
- [x] Weekly template defaults `ends_at` to 7 days; extra credit is optional. Evidence:
  `tests/unit/challenges/board-settings.test.ts`; `tests/e2e/boards/weekly-extra-credit.spec.ts`.
- [x] Guess the Technique is unavailable on my own shots and on shots without technique tags; a non-member cannot
  guess (RLS test); no guess counts are shown to the shot owner. Evidence: `tests/db/technique-guesses-rls.test.ts`
  (no owner policy, so only the guesser reads a guess), `tests/unit/challenges/guess-model.test.ts`;
  `tests/e2e/boards/guess-the-technique.spec.ts`.

Second join path (Friends Blueprint, ticked at F5, [Execution Record](../planning/records/261017c_friends/F5.md)):

- [x] The creator invites an accepted friend from the Board; the friend sees the invite, joins or declines, and both see
  each other on the Board. A non-friend, a closed Board or a started swap cannot be invited. Evidence:
  `tests/db/board-invite-rpcs.test.ts`, `tests/db/board-invites-rls.test.ts`, `tests/unit/challenges/board-invite-model.test.ts`;
  `tests/e2e/friends/board-invites.spec.ts` (invite, Boards badge, Join, Decline, both see each other, 390 and 1440 px,
  axe).
- [x] An invite obeys the same rules as the invite link, and a stale invite is refused. Evidence:
  `tests/db/board-invite-rpcs.test.ts` (the 13th member, a closed Board and a started swap fail with
  `board_invite_invalid`; unfriending deletes pending invites); `tests/e2e/friends/board-invites.spec.ts` ("This invite
  is no longer valid.").
- [x] A non-member reads no invite, Board name or user id. Evidence: `tests/db/board-invites-rls.test.ts` (no direct
  read or write of `board_invites`); `tests/e2e/friends/board-invites.spec.ts` (an outsider sees nothing, and no user id
  reaches the invite sheet, `/boards` or the invitee's pages).
