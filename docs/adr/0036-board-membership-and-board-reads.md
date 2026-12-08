# 0036 — Board membership and board reads (extends 0008, 0009, 0030 and 0032)

- Status: Accepted · Date: 2026-10-17 · Extends [ADR 0008](0008-shot-as-single-entity.md),
  [ADR 0009](0009-privacy-model.md), [ADR 0030](0030-decks-as-content-and-spin-snapshots.md) and
  [ADR 0032](0032-community-visibility-and-moderation.md) without superseding any of them

## Context

[PRD 5](../prd/05-boards.md) adds Boards: shared challenge spaces where members see each other's Shots. That is a new
privacy boundary. [ADR 0009](0009-privacy-model.md) already says board members see board Shots; this ADR decides how
the database enforces it. The [Boards Blueprint](../planning/completed/261016g_boards.md) §2 records the options and the
owner gates G1 to G12.

## Options

1. Inline `exists (select … from board_members)` in each policy.
2. App-side filtering of board walls.
3. **One membership predicate in `private` security definer helpers, used by every board policy, with the join
   secret in a creator-only table.**

## Decision

Option 3. Option 1 recurses on `board_members` itself and, later, through `shot_links` and `shots`. Option 2 breaks
[ADR 0004](0004-supabase-auth-postgres-rls.md).

- **A Board is one `boards` row** with CHECKed mode columns (template, target mode, assign mode, grid size). Members
  are the audience: a non-member reads nothing about a Board.
- **Every board read goes through `private` definer helpers** (`is_board_member`, `is_board_owner`,
  `board_is_open`). "A non-member sees nothing" is one function's truth table, and removal takes effect at once.
- **Shots on a Board are readable by its members** whether the Shot is private or shared, and a report does not hide
  them from members (extends ADR 0009 and ADR 0032). The read policy on `shots` is added by B3, which amends this
  ADR if a detail changes before it merges.
- **The Board code lives in `board_codes`**, a table only the creator can read, because column grants are per role and
  a code column on `boards` would be readable by every member. No role can update it directly: the code comes from
  the database's CSPRNG (80 bits as hex) through `create_board`, `regenerate_board_code` and the owner's removal of a
  member ([DL-0045](../ai-methodology/decision-log.md)).
- **Joining is `join_board(p_code)`**, a definer function. Every failure (wrong, regenerated, closed or full) is the
  same error, `board_code_invalid`, so a code cannot be probed for "exists but closed". The preview returns a row
  only when joining would succeed.
- **Prompts on a Board are snapshots** (`*_ref` plus `*_text`, no foreign key to `prompts`), so members never read
  the creator's decks ([ADR 0030](0030-decks-as-content-and-spin-snapshots.md)). `deck_refs` is `text[]`.
- **Targets are server-drawn snapshots** written through a mode-checked RPC and kept unique by the database (B5), so a
  member cannot write an arbitrary target through PostgREST.
- **Closed is derived**, never stored by a job: `closed_at` is set or `ends_at` has passed
  ([DL-0046](../ai-methodology/decision-log.md)). The timer is display only.
- **`grant usage on schema private to authenticated`** is added so policies can call the helpers. Every `private`
  function revokes execute from `authenticated` unless a policy or CHECK needs it, and
  `public.private_function_privileges()` (service role only) lets the RLS suite pin that list.

Data details: [data model](../engineering/data-model.md#boards-tables).

## Consequences

- \+ One helper to audit and test exhaustively; no recursion on `board_members`.
- \+ Members cannot read the Board code, and a regenerated or rotated code stops working at once.
- \+ No cron: Weekly Boards close by being read after `ends_at`.
- − Definer helpers are the whole boundary: a wrong `is_board_member` leaks every Board. Mitigation: the RLS suite is
  a truth table (creator, member, removed member, non-member, signed out) for every table and RPC.
- − Exposing `private` to `authenticated` means a new `private` function must be added to the pinned list in
  `tests/db/board-rpcs.test.ts`, or the suite fails.
- − The `shots` read policy and the `shot_links` change (B3) are hard to reverse once production has data: friends
  will rely on "only members see it".
- − The Board code appears in an invite URL and may reach browser history or a chat preview. Accepted: it is a group
  invite secret, and the creator can regenerate it.
- **Open:** `create_board` accepts any user-deck uuid in `deck_refs`. B5 must resolve user decks only through the
  owner's RLS before drawing for members.
