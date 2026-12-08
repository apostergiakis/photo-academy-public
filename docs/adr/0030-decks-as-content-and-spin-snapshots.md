# 0030 — Decks as content and spin snapshots; one target per shot link (extends 0007 and 0008)

- Status: Accepted · Date: 2026-10-17 · Extends [ADR 0007](0007-content-as-markdown-in-repo.md) and
  [ADR 0008](0008-shot-as-single-entity.md)

## Context

[PRD 4](../prd/04-spin.md) adds decks, Prompts and Spins. The design spec first sketched `spins` with foreign keys to
`prompts` and built-in decks as rows. Built-in decks already live in `content/decks/*.yml`
([ADR 0007](0007-content-as-markdown-in-repo.md)), and "Find the Lesson in the Wild" must follow the curriculum. PRD 5
Boards will also store a target Prompt, and board members must see it without reading the creator's private decks.
The [Spin Blueprint](../planning/completed/261016d_spin.md) records the options.

## Options

1. Built-in decks seeded into database rows, spins with foreign keys to prompts.
2. YAML mirrored into the database.
3. **Built-in decks stay content; user decks are owner-only rows; a spin stores a Prompt ref plus a text snapshot.**

## Decision

Option 3. Option 1 needs a production write path for every content edit and bakes row ids into PRD 5. Option 2 has two
sources of truth. With foreign keys, deleting a user deck would have to restrict or null past spins.

- **Built-in decks are content.** They stay in `content/decks/*.yml` with stable keys. `decks.owner_id` is never null.
- **User decks and Prompts are owner-only rows** (`decks`, `prompts`): select, insert, delete, and edit of the name
  (decks) or text and position (Prompts) only.
- **A spin stores `prompt_ref` plus `prompt_text`**, and `modifier_ref` plus `modifier_text`, with no foreign key to
  `prompts`. Spins and, later, PRD 5 board rows are immune to deck edits and deletes, and no cross-user deck policy is
  ever needed.
- **Prompt ref format:** a built-in `<deck>/<key>` or a user Prompt uuid, checked by `private.is_prompt_ref` and capped
  at 200 characters. The formats match `parsePromptRef` in the challenges context, but that parser has no length limit:
  the 200-character cap is enforced only in the database, and S4's Zod schema must apply it before a spin is queued.
- **Spins are immutable and idempotent.** The id is client-generated so an offline queue can retry with
  `on conflict (id) do nothing`. A retry of a stored id skips the cap checks.
- **Caps live in triggers** (a JWT can insert straight through PostgREST): 50 decks per owner, 200 Prompts per deck, 60
  spins per owner per rolling hour counted by server `created_at`, errcode `53400`. `spun_at` must be within 30 days
  back and 5 minutes ahead of server time, errcode `23514`: a permanent rejection, never retried.
- **Shot links target exactly one wall** (decided now, built in S5, not by the S3 migration): `shot_links` gains a
  nullable `spin_id` (and PRD 5's `board_id`), `assignment_slug` becomes nullable, and a `num_nonnulls` check allows
  exactly one target, with per-target unique constraints. This keeps ADR 0008's single Shot entity and one link cap.
  S5 amends this ADR only if the S3 PR has not merged yet; after that, S5 supersedes it with a new ADR.

Data details: [data model](../engineering/data-model.md#challenges-tables).

## Consequences

- \+ A content edit or new lesson needs no migration; built-in ids are known offline.
- \+ Past spins keep their text whatever happens to a deck.
- − A snapshot can drift from the current deck text; this is intended.
- − The database checks the ref format only, not that the deck or key exists.
- − The `shot_links` change is hard to reverse once production has data.
- **Proposed risk acceptance: one bit about another user.** The cap triggers run before the RLS `with check`. A signed-in user who
  inserts with another user's `owner_id` gets `53400` or `42501` and so learns whether that user is at a cap. It
  needs the victim's uuid, reveals one bit and writes nothing. The `upload_grants` limit has the same pattern. Revisit
  if uuids become guessable or listable (for example in PRD 5 board membership). Identified by the S3 security review
  (LOW, same pattern as `upload_grants`). Approver: project owner (Security), at the S3 merge. Approval pending.
