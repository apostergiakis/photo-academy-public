# Boards — Task Blueprint

> **Type:** Task Blueprint (AI-Assisted Development Methodology)
> **Created:** 2026-10-16
> **Status:** Completed. B1–B10 merged; B10 is the PRD's E2E subtask. B3–B6 reached `main` in #115 and B7–B10 in #128. Fix PRs #124 and #125
> came from B10's findings. Owner approved every recommended gate G1–G12 2026-10-17.
> **PRD:** [docs/prd/05-boards.md](../../prd/05-boards.md)
> **Plan task:** none — Phase 5 of spec §8

## 1. Problem Statement

Spin gives one learner a reason to go out; Boards lets the group go out together. A friend creates a Board (name,
decks, mode, optional timer and end date, optional twist, or a template: Weekly, Photo Bingo, Blind Swap), shares an
invite link, and everyone who joins shoots for a target and posts to one wall that only members can see. Boards is
the first feature where a Shot becomes readable by specific other people because of a membership, so **board
membership is a new privacy boundary**: a non-member must see nothing, and a removed member must lose access at once.

### Constraints

- Privacy lives in RLS only; every new or changed table ships with an RLS test that proves owner can, other member
  can (where allowed), **non-member cannot** (ADR 0004, 0009, 0022). Board reads are a third permissive `shots`
  select policy beside Community's; it ignores `is_hidden` (Community Blueprint, planned ADR 0032).
- **Recursion trap** ([data-model.md](../../engineering/data-model.md)): a `shots` policy that reads `shot_links`
  (or a `board_members` policy that reads `board_members`) must go through a `private.` security-definer helper with
  an empty `search_path`. No policy helper exists yet, and nothing grants `usage on schema private` (B2 adds it, or
  Community E1/E3 if it lands first; whichever lands first owns that line).
- Prompts on boards are **snapshots** (`*_ref` + `*_text`, ADR 0030 planned in Spin S3): members never read the
  creator's decks. Spec §4's `shared_prompt_id`, `board_cells.prompt_id`, `target_prompt_id`, `modifier_prompt_id`
  and `extra_credit_modifier_id` change to ref/text pairs, and `deck_ids[]` becomes `deck_refs text[]`.
- One link table: board Shots are `shot_links` rows (ADR 0008; PRD 7 Rhythm counts any link). Changes to
  `shot_links` are expand-only and deploy migration-first. `create_shot` is drop-and-recreate, starting from the
  latest signature (Community E1 adds `p_is_shared`).
- Signed URLs: `shotImageUrls` signs only the Shots the caller's RLS returns, so the board read policy extends images
  with no storage change. A URL already issued outlives a removal by up to 60 minutes (ADR 0020 TTL, Community G9).
- Built-in decks live in `content/` (Spin G1), so the database cannot draw from them: draws run in a server action
  with `challenges/domain/draw.ts`, and the database enforces only what it can see (uniqueness, mode rules, open
  board).
- Bounds live in the database (CHECKs, triggers, definer RPCs), because a member's JWT can call PostgREST directly.
- Contexts (ADR 0014): `challenges` owns boards, members, codes, cells, swaps, targets, guesses and their pages;
  `shots` owns `shot_links`, walls, the upload sheet and the lightbox; `identity` owns `profiles.display_name`.
  Cross-context calls go through `index.ts` only.
- Testing (ADR 0022; unit first, E2E thin): unit and RLS tests are each subtask's gate; only B10 writes or runs
  Playwright. UI logic that needs a test lives in a pure `.ts` model (precedent:
  `shots/domain/upload-sheet-model.ts`). The verifier checks 390 px, 1440 px, light, dark and the keyboard path by
  hand.
- Phone and laptop first-class; WCAG 2.2 AA; free tiers (no cron, no new hosted service). Visual bans apply.
- **Assumption:** Boards starts after Spin S1, S3, S4 and S5 and Community E1 have merged; none of them is on `main`
  today (`main` at `9b47469`). B1 can start as soon as Spin S1 and S4 merge.
- **Assumption:** "Invite code" in the glossary is the sign-up secret (ADR 0018). The board's join secret is a new
  term, **Board code**; the UI says "Invite link" (G2).
- **Assumption:** member names are needed on a board ("Maria · blue 3/3", "which member had which target"). If
  Community G2 is "no", `profiles.display_name` is added here (G5).

### Prior Art

- ADRs 0004, 0005, 0008, 0009, 0014, 0018 (constant-time code compare), 0020, 0022; planned ADR 0030 (Spin) and ADR
  0032 (Community); DL-0019 (queue tagged with the verified user), DL-0022 (journey, records, PRD close).
- [Spin Blueprint](../completed/261016d_spin.md) §5 "For PRD 5 (Boards)": snapshots, `draw.ts` with `exclude`, `Wheel.tsx`,
  `timerEndsAt` / `outsideTime`, the `shot_links` target pattern, the `Destination` kind, the profiles caveat.
- [Community Blueprint](../completed/261016e_community.md): one permissive policy per audience; a report hides from Everyone only;
  `shot_links` columns are readable by Everyone viewers unless left out of the select grant; `lightboxModel.viewer`;
  `display_name` via a definer function (E3b).
- [Progress Blueprint](../completed/261016f_progress.md): owner-only `shot_notes` / `shot_pairs` use their own `owner_id`, so a
  board read cannot leak them; owner filter on every "my shots" query.
- Code precedents: `supabase/migrations/20261016054504_shots.sql` (policies, column grants, definer triggers with
  `search_path = ''`, `create_shot`); `identity/server/sign-up.ts` + `src/lib/safe-equal` (check the code first,
  constant time); `shots/server/shot-urls.ts`; `tests/db/helpers.ts`, `tests/db/shots-fixtures.ts`,
  `tests/db/shot-links-rls.test.ts`.
- `/boards` placeholder page and the **Boards** nav entry already exist (`src/app/(app)/boards/page.tsx`,
  `src/app/(app)/_components/nav.tsx`).
- Mockups: `03-spin-board.html` (board half, laptop and phone), `04-board-modes.html` (new board form, same and
  separate). No mockup exists for the boards list, join screen, invite sheet, member management, wall tabs, Bingo
  grid, Blind Swap, Weekly or Guess the Technique: the ui-designer specs cover them from the visual direction.
- **Numbering:** this Blueprint reserves **ADR 0036–0037** and **DL-0045–DL-0049** (shared planning notes,
  `prd5-boards-numbers.md`). Subtask ids are **B1–B10**.

## 2. Decision Summary

**Chosen approach:** "Members are the audience" — a Board is one `boards` row with CHECKed mode columns; membership
rows decide every read through `private` definer helpers; the join secret lives in a creator-only `board_codes` table
and is redeemed through a definer `join_board(code)`; targets are server-drawn snapshots written through one
mode-checked definer RPC and kept unique by the database; board Shots are `shot_links` rows with `board_id` (and
`board_cell_id` for Bingo); closed is derived from `closed_at` / `ends_at`, never stored by a job.

**Rationale:** one membership predicate in one definer helper is the smallest surface that can be RLS-tested
exhaustively ("non-member sees nothing" is one function's truth table), avoids both recursion traps, and makes
removal immediate. A separate codes table is the only way to hide the code from members, because column grants are
per role, not per user. Server draws keep built-in decks in content (ADR 0030) while the RPC and a unique index stop
a member writing an arbitrary or duplicate target through PostgREST. Derived closed status needs no cron on the free
tier.

**Reversibility:**

- Easy: domain rules, the UI, the timer display, the Guess spoiler (UI only), template defaults.
- Moderate: `boards` / `board_members` / `board_cells` / `board_swaps` / `technique_guesses` shapes (new, additive),
  `join_board` and `set_member_target` signatures.
- **Hard once production has data:** the board read policy on `shots` (friends will rely on "only members see it")
  and the `shot_links` change (`board_id`, `board_cell_id`, the extended exactly-one check).

**Human discussion required before implementation:** **Yes** — B2, B3, B4, B5 and B8 are on the strongest-tier list
(new tables and RLS, definer functions, a migration changing `shot_links` and `create_shot`, a sign-in redirect).
The owner answers G1–G12 below and confirms each strongest-tier subtask when its run starts.

**Rejected alternatives:**

- **Inline `exists (select … from board_members)` in policies** — recursion on `board_members` itself and through
  `shot_links` → `shots`.
- **App-side filtering of board walls** — breaks ADR 0004.
- **`invite_code` column on `boards`** (spec §4) — every member could read it (grants are per role), or nobody; a
  definer getter adds surface. A separate creator-only table is simpler.
- **Codes derived by HMAC from an env secret** — adds a secret whose rotation kills every board link.
- **Client-side draw with only a unique index** — a member could write any snapshot text through PostgREST.
- **Mirroring built-in decks into the database to draw in SQL** — rejected by ADR 0030 (two sources of truth).
- **Foreign keys from boards to prompts** (spec §4) — ADR 0030; members would need to read the creator's decks.
- **One flat `mode` enum** — fewer invalid states but drifts from PRD and spec wording; CHECKs give the same safety.
- **Stored `status` column** — needs a cron to close Weekly boards.
- **A blocking timer** — a learner on weak signal whose upload lands a minute late loses the shot; the timer is a
  display (like Spin's outside-time flag), `ends_at` / `closed_at` are what block.
- **Hiding techniques and EXIF in the database until a guess** — splits `shot_links` and EXIF columns per audience
  and conflicts with Community's EXIF on Everyone; Guess is game state, not access control.
- **A profiles view for member names** (Spin §5 note) — an invoker view still needs a co-member policy on
  `profiles`, which would expose `home_timezone` on the base table; a definer RPC returning names only is safer.
- **A `boards` bounded context** — ADR 0014 fixes four contexts; the glossary places Board in `challenges`.

**Decision record:**

- New **ADR 0036 — Board membership and board reads** (written in B2, amended in B3 if a detail changes before
  merge): a Board is one `boards` row; members are the audience; every board read goes through `private` definer
  membership helpers; Shots on a board are readable by its members whether private or shared, and a report does not
  hide them (extends ADR 0009 and ADR 0032); the Board code lives in a creator-only table and is redeemed through
  `join_board`; targets are server-drawn snapshots written through a mode-checked RPC and kept unique by index;
  closed is derived. Extends ADRs 0008, 0009, 0030 and 0032 without superseding them.
- **DL-0045** — Board code: term, `board_codes` storage, 80-bit hex, regenerate kills the old code, one generic join
  error (B2).
- **DL-0046** — Timer is display-only; closed = `closed_at` or `ends_at` passed, derived on read (B1, B2).
- **DL-0047** — Guess spoiler hidden in the UI only; guesses readable by the guesser only (B8).
- **DL-0048** — `shot_links.board_id` / `board_cell_id` are select-granted; an Everyone viewer sees an opaque id
  their RLS cannot resolve (B3).
- **DL-0049** — Member names through a definer `board_member_names(board_id)`, not a profiles view (B5).
- ADR 0037 is spare.

**Unresolved risks:**

- **Definer helpers are the whole boundary.** A wrong `is_board_member` leaks every board. Mitigation: B2's RLS
  suite is a truth table (creator, member, removed member, non-member, signed-out) for every table and RPC, written
  red-first; `security-auditor` reviews B2, B3, B4, B5 and B8.
- **`grant usage on schema private`** exposes every `private` function a role has execute on. Today all definer
  triggers have execute revoked; `private.valid_techniques` is granted on purpose. Mitigation: B2 lists every
  `private` function's grants in the PR and adds an RLS test that `authenticated` cannot call the trigger functions.
- **Spin S5 and Community E1 both change `shot_links` / `create_shot` before B3.** Mitigation: B3 starts from
  `origin/main` after both merge, drops and recreates `create_shot` from the latest signature, and its contract test
  calls the RPC with every link shape (assignment, spin, board, board cell).
- **Queued upload to a board that closed or removed the member while the phone was offline.** Mitigation:
  `create_shot` raises a distinct errcode for "board closed or not a member", confirm maps it to a permanent,
  labelled failure ("This board is closed"), and the Shot is kept on My shots by posting it without the board link
  (B3; G9).
- **"No repeats while prompts remain" needs the pool size, which the database cannot count from YAML.** Mitigation:
  the create action stores `pool_size` (distinct prompts across the chosen decks); `set_member_target` rejects a
  duplicate spun ref unless every pool prompt is already taken. A creator who lies about `pool_size` through
  PostgREST only affects their own board (accepted).
- **Signed-out friend opens an invite link.** Today `src/proxy.ts` redirects to `/login` and drops the path.
  Mitigation: B4 adds a `next` parameter allowlisted to `/boards/join/<code>` only; any other value is ignored.
- **Board code in a URL** may land in browser history or a chat preview. Accepted: it is a group-invite secret, the
  creator can regenerate it, and joining only exposes the board.
- **Member cap and free tier.** Mitigation: ≤ 12 members per board, ≤ 20 open boards per creator, ≤ 25 cells
  (G7), enforced in the RPCs and triggers.
- **Removed member's Shots.** If removal keeps their links, their Shots stay on others' walls. Mitigation: removal
  deletes their links to that board (G3), in the same definer RPC.

### Owner gates (answer before the subtask that needs them)

| # | Question | Needed by | Recommended default |
|---|---|---|---|
| G1 | Board prompts are snapshots (`*_ref` + `*_text`), no foreign keys to prompts; `deck_ids[]` becomes `deck_refs text[]`. Spec §4 changes accordingly | B2 | accept |
| G2 | New glossary term **Board code** (the join secret, challenges context); "Invite code" stays the sign-up secret; UI copy says "Invite link" | B2 | accept |
| G3 | Removing a member also removes their Shots from that board's wall (the Shots stay in their own archive) | B2 | yes |
| G4 | Blind Swap never shows who spun your target (not even after the board closes) | B5 | never shown |
| G5 | Member names on boards use `profiles.display_name` (Community E3b's column). If Community G2 is "no", B5 adds the column and a Me field; members without a name show "Member 1, 2…" | B5 | add here if E3b is not built |
| G6 | Keep the mockup's **Shots each** (`shots_required`, 1–10, default 3) | B2 | keep |
| G7 | Bounds: name ≤ 60 chars; ≤ 12 members per board; ≤ 20 open boards per creator; timer 5 min–24 h; `ends_at` ≤ 31 days ahead; Bingo 3×3 or 5×5 needs ≥ 9 / 25 distinct prompts in the chosen decks | B2 | accept |
| G8 | Timer: counts from the board's creation for everyone, display only ("Time's up", posting still allowed); only `ends_at` and Close stop posting | B1 | accept |
| G9 | A queued Shot whose board closed or removed the poster before it synced: post it to My shots without the board, and say so ("Board closed — saved to My shots") | B3 | accept |
| G10 | Board Shots default to **private** in the upload sheet (members see them anyway); Community's share-by-default stays assignment-only | B3 | private |
| G11 | Blind Swap: the creator taps **Start the swap** once members have joined; joining closes when the swap starts | B5 | accept |
| G12 | A member can **Leave** a board (their Shots leave its wall, as G3); the creator cannot leave, only close | B6 | allow |

## 3. Learner journey

Required by [DL-0022](../../ai-methodology/decision-log.md): first use by friends in the group, phone first, and the
**script for the PRD 5 demo**. At PRD close the owner walks it on their phone in production, a second friend walks
Part B on theirs, and both repeat the laptop pass. Each finding becomes a follow-up subtask or an explicit "won't
do".

Questions a friend would ask are marked **[now what?]** (next step unclear), **[who sees?]** (audience unclear) and
**[where?]** (cannot find something). Gaps the walk found are tagged **(journey)** in the subtask that covers them.

### 3.1 Before the demo

1. Two accounts in production: **Anna** (the owner, phone, installed app) and **Ben** (a friend, a second phone or a
   private window). A third account, **Cleo**, is signed in on the laptop and is never invited.
2. Spin is live (built-in decks exist); neither Anna nor Ben has a board.
3. Both have a display name set (or G5's "Member N" fallback is what the demo checks).

### 3.2 Part A — Anna creates a Board and invites (phone)

1. Anna taps **Boards** in the tab bar.
   - Expect: an empty state — one line on what a board is ("Shoot the same challenge with friends. Only members see
     the shots.") and **New board**. [now what?] answered by B4 (journey).
2. She taps **New board**.
   - Expect: a template step first: **Weekly board** (pre-selected, "7 days, optional extra credit"), **Plain
     board**, **Photo Bingo**, **Blind Swap**, each with one line. [now what?] answered by B4 (journey).
3. She keeps Weekly and fills the form: name "Saturday walk", decks Colours + Subjects, Shots each 3, no timer.
   - Expect: Challenge **Same for everyone** selected; **Ends** pre-filled to seven days from now; **Add extra
     credit (optional)** off. B4.
4. She switches Challenge to **Separate per member**.
   - Expect: three options — "Spin for each member, no repeats" (selected), "I'll set each member's target", "Members
     spin their own when they join" (mockup 04). B4, B5.
5. She switches back to **Same for everyone**, taps **Spin** for the shared target, gets "Something red", then
   **Create and invite**.
   - Expect: the board page opens with an **Invite** sheet: the invite link, **Share** (system share sheet) and
     **Copy**, and the line "Anyone with this link can join. Only members see the board." [who sees?] answered by
     B4 (journey).
6. She shares the link to Ben in a chat app.
   - Expect: the link is `/boards/join/<code>`; no board name or photo leaks in the link preview (the join page has
     no Open Graph data for signed-out viewers). B4.
7. She closes the sheet.
   - Expect: board header with name, "1 member · same target · 3 shots each", **Ends Sat 23 Oct**, **Invite**,
     **Post shot**; the target in large serif; her empty frame slots. B6.
8. She taps **Post shot** and posts two photos.
   - Expect: the upload sheet opens with this board pre-selected and the share switch off; the line "Board members
     see this shot." [who sees?] answered by B3 (journey). Both Shots fill her slots ("2 of 3"). B3, B6.
9. Later, Anna opens the board's menu. **[where?]** "How do I remove someone or end it early?"
   - Expect: **Invite link**, **Regenerate link**, **Members** (remove), **Close board**. B6 (journey).
10. She taps **Regenerate link**.
    - Expect: a confirm ("The old link stops working. People already in stay in."); a new link. B4, B6.

### 3.3 Part B — Ben joins (his phone)

1. Ben, signed out, taps the old link Anna shared before step A10.
   - Expect: sign-in, then "This invite link doesn't work any more. Ask for a new one." — the same message for a
     wrong, regenerated or closed code. B4.
2. Anna sends the new link; Ben taps it while signed out.
   - Expect: sign-in; after it he lands back on the join page (not on Learn). B4 (journey).
3. The join page.
   - Expect: "Join **Saturday walk**? Members see each other's board shots and targets." and **Join board**.
     [who sees?] answered by B4 (journey). (The name is shown only after sign-in, through `join_board_preview`.)
4. He taps **Join board**.
   - Expect: the board page with **Your target** first ("Something red"), Anna in the Members list ("Anna · 2/3"),
     and her two Shots on the **Members** tab. B5, B6.
5. **[where?]** "Where are my shots for this board?"
   - Expect: **My** and **Members** tabs; **My** is empty with **Post shot**. B6.
6. He posts one shot from the Learn tab's camera button.
   - Expect: the destination list shows "Saturday walk" above assignments (open boards first). B3 (journey).
7. He opens Anna's Shot in the lightbox, then Back.
   - Expect: the lightbox names the board; no share switch, no self-critique (not his Shot); Back returns to the
     board wall. B6.
8. He reopens the app the next day. **[where?]** "Where is that board?"
   - Expect: **Boards** lists "Saturday walk" with "Ends Sat · your target: Something red · 1 of 3". B4, B6.
9. In My shots, he filters by **Board**.
   - Expect: his board Shot only (spec §7 "archive board filter"). B6 (journey).
10. He taps **Leave board** (G12), confirms.
    - Expect: the board disappears from his list; his Shot is gone from Anna's wall but stays in his My shots. B6.

### 3.4 Part C — templates (phone, Anna and Ben)

1. Anna creates a **Photo Bingo** board, 3×3, from Subjects + Textures, invites Ben (he rejoins).
   - Expect: a 3×3 grid of prompts. B7.
2. Ben taps a cell and posts a Shot to it.
   - Expect: the cell shows his thumbnail; Anna's grid does not show it as marked for her. B7.
3. Ben fills a row.
   - Expect: "Line!" on his grid; at nine cells, "Full card". Anna's card is unchanged. B7.
4. Anna creates a **Blind Swap** board, Ben joins, Anna taps **Start the swap** (G11).
   - Expect: each sees "Spin a target for a member" (without seeing whose target until it is spun — the recipient's
     name is shown, who spun for you is not); before their spinner spins, a member sees "Waiting for your target".
     B5.
5. Ben spins for Anna; Anna spins for Ben.
   - Expect: neither ever gets their own spin; once assigned, both targets show in Members. B5.
6. On a board Shot of Ben's that carries technique tags (a capstone Shot also posted to the board), Anna taps
   **Guess the technique**.
   - Expect: the technique tags and EXIF are hidden until she guesses; after one guess she sees right/wrong and the
     answer. On her own Shots and on Shots without tags there is no Guess button; Ben never sees that she guessed.
     B8.

### 3.5 Part D — privacy check (laptop, 1440 px, keyboard only)

1. Repeat A2–A7 and B3–B5 on the laptop with the keyboard only: focus order, visible focus ring, the invite sheet as
   a dialog, Escape closes it. B4, B6.
2. Cleo (never invited) opens the board URL and a board Shot's lightbox URL.
   - Expect: a 404 for both; Boards list empty. B2, B3.
3. Anna removes Ben (Members → Remove); Ben reloads the board.
   - Expect: a 404 at once; Ben's Shots no longer on Anna's wall (G3). B2, B6.
4. Anna closes the board.
   - Expect: "Closed" on the board; **Post shot** gone; the board stays readable to members; the destination list no
     longer offers it. B2, B6.

### 3.6 Out of scope (explicit "won't do" in PRD 5)

- Public discovery of boards, chat, comments (PRD 5 Out of scope).
- Push or email notifications (no push in the product; no email, ADR 0018).
- Board targets in the offline deck pack (Spin §5 note): a learner opens the board online first; the queued upload
  still works offline. Revisit after the demo.
- Editing a board's decks or mode after creation; transferring a board to another creator; deleting a board (Close
  only).
- Board Shots on Everyone are governed by Community, not by this PRD (a Shot both shared and on a board follows both
  policies).

B10's E2E automates A1–A8, B2–B7, C2–C3, C5 and D2–D3.

## 3a. Context for Agents

**Required reading before implementation:**

| Category | Documents |
|---|---|
| Product | PRODUCT.md, docs/prd/05-boards.md, docs/prd/04-spin.md, docs/prd/06-community.md, docs/prd/07-progress.md (Rhythm counts board links) |
| Spec | docs/superpowers/specs/2026-10-15-photo-academy-design.md §2 (lines 24–35), §4 (boards rows, read rules), §7 (Boards screens, archive board filter) |
| Decisions | ADR 0004, 0005, 0008, 0009, 0014, 0018, 0020, 0022; planned ADR 0030 (Spin) and 0032 (Community); ADR 0036 (this Blueprint); DL-0019, DL-0022 |
| Plans | [Spin Blueprint](../completed/261016d_spin.md) §2, §5 "For PRD 5"; [Community Blueprint](../completed/261016e_community.md) §2 and §6 overlap; [Progress Blueprint](../completed/261016f_progress.md) contracts |
| Engineering | docs/engineering/practices.md, docs/engineering/data-model.md (recursion trap, private helpers), docs/engineering/glossary.md |
| Design | docs/design/visual-direction.md; mockups 03-spin-board.html (board half), 04-board-modes.html, 01-navigation.html |
| Standards | AGENTS.md |

**Resolved skill paths:**

- `.agents/skills/supabase-migrations/SKILL.md` — B2, B3, B5, B8
- `.agents/skills/rls-testing/SKILL.md` — B2, B3, B5, B8
- `.agents/skills/secure-coding/SKILL.md` — B2–B5, B8
- `.agents/skills/nextjs-supabase-patterns/SKILL.md` — B1, B3–B8
- `.agents/skills/ui-implementation/SKILL.md` and `.agents/skills/react-best-practices/SKILL.md` — B4, B6, B7, B8
- `.agents/skills/e2e-verification/SKILL.md` — B10, plus manual width and keyboard checks everywhere
- `.agents/skills/slicing-pull-requests/SKILL.md` — if a subtask grows past ~500 production lines
- `.agents/skills/writing-lint-clean-markdown/SKILL.md` — every docs change

**Key patterns to follow:**

- Definer function shape (`security definer`, `set search_path = ''`, revoke from `public, anon`, grant to
  `authenticated` only where a policy or client calls it) — `supabase/migrations/20261016054504_shots.sql`.
- Column grants per role, never `revoke all` again (Community notes).
- Server action: authenticate with `getUser()`, Zod-validate, call the RPC, map errcodes —
  `identity/server/update-gear-profile.ts`.
- Constant-time secret compare and "check the code before anything else" — `identity/server/sign-up.ts`.
- Pure UI model in `domain/` with unit tests — `shots/domain/upload-sheet-model.ts`.
- Draw with `exclude` — `challenges/domain/draw.ts` (Spin S4).

**Key files in the codebase:**

- `src/app/(app)/boards/page.tsx` — placeholder, replaced in B4.
- `src/domains/shots/domain/upload-sheet-model.ts` — `Destination` type and `destinationFromPath`.
- `src/domains/shots/server/shot-urls.ts` — signs only RLS-readable Shots.
- `src/proxy.ts` — sign-in redirect (B4 adds the `next` allowlist).
- `tests/db/helpers.ts`, `tests/db/shots-fixtures.ts` — `makeUser`, `ownShot`, errcode constants.

## 4. Subtasks

### B1 — Board domain rules (pure)

**What:** `src/domains/challenges/domain/boards.ts` and `bingo.ts`, exported through `challenges/index.ts`:

- `BoardSettings` Zod schema and `validateBoardSettings` (template → mode rules: Weekly = any mode; Bingo = grid;
  Blind Swap = separate + swap; Plain = same or separate; assign mode only for separate; shared target only for same;
  bounds from G7).
- `templateDefaults(template, now)` — Weekly `ends_at = now + 7 days`; Bingo grid 3; Blind Swap assign `swap`.
- `boardStatus({ closedAt, endsAt, timerEndsAt }, now)` → `open | closed` plus `timeUp` (display only, G8).
- `poolSize(decks)` — distinct prompt refs across the chosen decks.
- `drawMemberTarget(decks, taken, random)` — `draw.ts` with `exclude`; repeats only when the pool is exhausted.
- `derangement(memberIds, random)` — Blind Swap pairing, nobody gets themselves, works for 2 members. Sattolo's
  algorithm: one random cycle, so for 4+ members two members never swap with each other.
- `bingoProgress(cells, links, memberId, size)` → marked cells, completed lines (rows, columns, diagonals), full card.
  It takes every link and the `memberId`, so one member's marks never count for another by construction.

**Verify:** `./run test tests/unit/challenges`

**Required skills:** Implementation, Test Generation — `.agents/skills/nextjs-supabase-patterns/SKILL.md`

**Agent:** implementer (precedent: Spin S4 `draw.ts` / `timer.ts`)

**Branch:** `feat/board-domain`

**Base:** `main` after Spin S1 and S4; G8 answered

**Status:** merged (#90, into `feat/boards`)

**Acceptance criteria:**

- [x] Every invalid template/mode/assign combination is rejected; every valid one passes
- [x] Spun targets never repeat while the pool has unused prompts (property test over 1,000 seeded draws)
- [x] `derangement` never maps a member to themselves (property test, 2–12 members)
- [x] Bingo: lines and full card are correct for 3×3 and 5×5; one member's marks never count for another (PRD
  criterion "unit test")
- [x] Weekly defaults `ends_at` to seven days (PRD criterion)
- [x] Tests pass: `tests/unit/challenges/{board-settings,board-status,board-draw,derangement,bingo}.test.ts`

**Design spec:** none — no user-visible change

**Docs to update (ADR 0015):** `src/domains/challenges/README.md` (board rules exports); glossary (Plain board,
Weekly board — G2 lands with B2)

**Context pointers:** PRD 5 Scope and acceptance; Spin S4 `draw.ts`; spec §4 boards row

**Testing requirements:**

- Positive: each template's defaults; bingo line in each direction; derangement for 2, 3, 12
- Negative: Bingo with `same`; swap outside Blind Swap; shared target in separate mode; grid 4; timer 0 / 25 h
- Red first: modules absent
- RLS: none
- E2E: none
- Contract: challenges domain ↔ B2 schema — the CHECK rules in B2 mirror `validateBoardSettings`; pinned by a shared
  fixture list `tests/fixtures/board-settings.ts` used by this unit test and B2's RLS test (each invalid fixture is
  rejected by both). It exports `VALID_BOARD_SETTINGS`, `INVALID_BOARD_SETTINGS` (both replayed by B2 against its
  CHECKs, triggers and `create_board`) and `INVALID_BOARD_INPUT` (parse-only), plus `boardSettingsFixtures(now)`
  to rebuild the lists for another clock

**Security considerations:**

- Pure code; the database re-checks every rule (B2), so this layer is for messages, not enforcement

---

### B2 — Boards schema, membership RLS and board codes

**What:** Migration via `./run db:migration boards`:

- `public.boards (id uuid pk default gen_random_uuid(), owner_id → auth.users on delete cascade, name text check 1–60,
  template text check in (plain, weekly, bingo, blind_swap), target_mode text check in (same, separate, grid),
  assign_mode text null check in (spin, creator, self, swap), shared_target_ref/_text, extra_credit_ref/_text,
  deck_refs text[] not null check cardinality 1–11, pool_size int not null check > 0, grid_size smallint null check in
  (3, 5), shots_required smallint not null default 3 check 1–10, timer_minutes int null check 5–1440, ends_at
  timestamptz null check ≤ created_at + 31 days, closed_at timestamptz null, created_at)` with the mode CHECKs from
  B1's fixture list (each ref/text pair `num_nonnulls` in (0, 2)).
- `public.board_members (board_id → boards cascade, user_id → auth.users cascade, target_ref/_text,
  modifier_ref/_text, target_source text null check in (spin, creator, self, swap), joined_at, pk (board_id, user_id))`;
  a trigger adds the creator as a member on board insert. No unique index on `target_ref`: a repeat is allowed once
  the pool is exhausted, so `set_member_target` (B5) enforces "no repeats while prompts remain" against `pool_size`.
- `public.board_codes (board_id pk → boards cascade, code text unique not null, created_at)` — code from
  `encode(extensions.gen_random_bytes(10), 'hex')` (verify pgcrypto's schema; fall back to two `gen_random_uuid()`).
- `public.board_cells (id uuid pk, board_id → boards cascade, position smallint, prompt_ref, prompt_text, unique
  (board_id, position), unique (board_id, prompt_ref), unique (id, board_id))` — written only by `create_board`.
- Helpers (`private`, definer, `search_path = ''`, execute to `authenticated` only): `is_board_member(board_id)`,
  `is_board_owner(board_id)`, `board_is_open(board_id)`. `grant usage on schema private to authenticated` (if not
  already granted).
- Policies: `boards` select `is_board_member(id)`, update (closed_at only, column grant) owner while open, no
  delete; `board_members` select `is_board_member(board_id)`, no direct insert/update; delete own row (Leave, not the
  creator) or owner deletes others — both through `remove_board_member` so links go too (G3, G12);
  `board_codes` select owner only and **no direct update, insert or delete for anyone** (shipped; stricter than
  "select/update owner only": `regenerate_board_code` is the only way to change a code, so a chosen code is
  impossible); `board_cells` select `is_board_member(board_id)`.
- RPCs (`public`, definer, `search_path = ''`, parameters `p_`-prefixed): `create_board(p_settings jsonb, p_cells
  jsonb) returns uuid` (bounds, ≤ 20 open boards per creator, writes code and cells; a grid board takes exactly
  size² cells), `join_board_preview(p_code) returns (board_id, name)` (a row only when `join_board` would succeed),
  `join_board(p_code) returns uuid` (idempotent; one generic error `P0001 'board_code_invalid'` for wrong,
  regenerated, closed or full; swap-started is deferred to B5), `regenerate_board_code(p_board_id) returns text`,
  `remove_board_member(p_board_id, p_user_id)` (**owner removal also rotates the Board code; Leave does not**,
  DL-0045), `close_board(p_board_id)`. Errcodes: `42501` not allowed, `23514` bounds, `53400` caps, `P0001`
  `board_code_invalid` / `board_owner_cannot_leave`.
- Also shipped: `private.valid_deck_refs` (CHECK helper, granted to `authenticated`), `boards (owner_id)` index,
  `public.private_function_privileges()` (service role only; pins which `private` functions `authenticated` can
  execute), `MAX_DECK_REF_LENGTH` (100) in `domain/limits.ts`, `domain/board-rpc.ts` (RPC argument mappers).
- Deferred with comments in the migration: link deletion inside `remove_board_member` and the `board_members
  (user_id)` index (B3, needs `shot_links.board_id`); swap-started join failure (B5, needs `board_swaps`).
- `src/domains/challenges/server/boards.ts` — typed wrappers; `./run db:types`.
- ADR 0036 and DL-0045, DL-0046 (technical-writer).

**Verify:** `./run db:reset && ./run test:db && ./run checks`

**Required skills:** Database & RLS, Security Review, Test Generation —
`.agents/skills/supabase-migrations/SKILL.md`, `.agents/skills/rls-testing/SKILL.md`,
`.agents/skills/secure-coding/SKILL.md`

**Agent:** supabase-migration-engineer; review by security-auditor and code-reviewer

**Branch:** `feat/boards-schema`

**Base:** `main` after Spin S3 (challenges schema exists) and B1; G1, G2, G3, G6, G7 answered

**Status:** merged (#100, into `feat/boards`)

**Acceptance criteria:**

- [x] **Non-member cannot read** any `boards`, `board_members`, `board_cells` or `board_codes` row, and
  `join_board_preview` with a wrong code returns nothing (PRD criterion, RLS test)
- [x] A member reads the board, members and cells, but **not** `board_codes`; the creator reads the code
- [x] Join with a valid code works and is idempotent; a wrong, regenerated or closed-board code fails with the same
  error (PRD criterion)
- [x] A removed member loses every read at once (PRD criterion); a member who leaves likewise; the creator cannot
  leave
- [x] Nobody can insert into `board_members`, `board_cells` or `board_codes` directly, or update `boards` beyond
  `closed_at`; a non-owner cannot close, regenerate or remove
- [x] Bounds from G7 hold (13th member, 21st open board, 26 cells, timer out of range) with CHECK or RPC errors
- [x] `authenticated` cannot execute any `private` trigger function after the schema usage grant
- [x] Tests pass: `tests/db/{boards-rls,board-members-rls,board-codes-rls,board-rpcs}.test.ts`

**Design spec:** none — no user-visible change

**Docs to update (ADR 0015):** `docs/engineering/data-model.md` (four tables, helpers, RPCs, the private schema
grant); spec §4 (snapshot refs, `board_codes`, `shots_required`, `pool_size`, `closed_at`); PRD 5 Scope (table list:
add `board_codes`, `board_cells`, `board_swaps`, `technique_guesses`); glossary (Board code, Board member, Plain
board, Weekly board); `src/domains/challenges/README.md` (owned tables); new ADR 0036 + README row; DL-0045, DL-0046

**Context pointers:** ADR 0009; data-model recursion trap; shots migration definer pattern; `sign-up.ts` order of
checks

**Testing requirements:**

- Positive: creator creates, reads code, regenerates; member joins and reads; owner removes; member leaves
- Negative: non-member (every table, every RPC); signed-out (anon key); removed member; old code after regenerate;
  closed board join; direct inserts through PostgREST; a member calling `close_board`
- Red first: tables and RPCs absent (every test fails with relation or function missing)
- RLS: `boards`, `board_members`, `board_codes`, `board_cells` as creator, member, removed member, non-member, anon
- E2E: none
- Contract: challenges server ↔ database — `server/boards.ts` wrappers typed from `./run db:types`; pinned by
  `tests/db/board-rpcs.test.ts` calling each RPC through the typed wrapper's argument shape and by `./run checks`
  (typecheck against generated types)

**Security considerations:**

- Every definer function: empty `search_path`, schema-qualified names, `auth.uid()` checked inside, execute revoked
  from `public` and `anon`
- One generic join error, so a code cannot be probed for "exists but closed"
- Code generated in the database (CSPRNG), never in the client; never logged; never in a member-readable row

---

### B3 — Board Shots: `shot_links.board_id`, board read policy, upload destination

**What:**

- Migration `./run db:migration shot_links_board`: `shot_links.board_id uuid null → boards on delete cascade`,
  `board_cell_id uuid null`, composite FK `(board_cell_id, board_id) → board_cells (id, board_id)`, extend the
  exactly-one check to `num_nonnulls(assignment_slug, spin_id, board_id) = 1`, check `board_cell_id is null or
  board_id is not null`, partial unique `(shot_id, board_id) where board_id is not null`, indexes on `board_id` and
  `board_members (user_id)`; insert policy clause `board_id is null or private.can_post_to_board(board_id)` (member
  and open); select grant on both columns (DL-0048).
- `private.shot_on_my_board(shot_id)` (definer, joins `shot_links` ↔ `board_members` without RLS) and the policy
  `shots: board members read` (`using (private.shot_on_my_board(id))`, ignores `is_hidden`).
- Extend `enforce_link_limit` and drop-and-recreate `create_shot` from the latest signature (after Spin S5 and
  Community E1) to accept `{ board_id, board_cell_id? }` link elements; raise errcode `PB001` for "board closed or
  not a member".
- `shots/domain/upload-sheet-model.ts`: `Destination` kind `board` (`boardId`, `cellId?`, `title`), parsing
  `/boards/<uuid>` and `?post&board=…&cell=…`; open boards listed first (journey B6); default share off (G10); the
  line "Board members see this shot." (journey A8).
- `shots/client/flush.ts` / confirm: map `PB001` to G9 — retry the post without the board link, then mark the item
  "Board closed — saved to My shots".
- `shots/server` wall query `boardWall(boardId)` (Members and My) using the existing wall shape.
- `remove_board_member` (B2 left a comment marking the spot): delete the removed member's links to the board in the
  same transaction (G3, G12), and add the `board_members (user_id)` index for the user cascade, unless B2's migration
  already has them. B2 also made the owner's removal rotate the Board code (DL-0045); the links deletion must not
  change that.
- DL-0048 (technical-writer).

**Verify:** `./run db:reset && ./run test:db && ./run test tests/unit/shots && ./run checks`

**Required skills:** Database & RLS, Security Review, Implementation, Test Generation —
`.agents/skills/supabase-migrations/SKILL.md`, `.agents/skills/rls-testing/SKILL.md`,
`.agents/skills/secure-coding/SKILL.md`, `.agents/skills/nextjs-supabase-patterns/SKILL.md`

**Agent:** supabase-migration-engineer (migration, policy, `create_shot`), then implementer (sheet model, flush,
wall query); review by security-auditor and code-reviewer

**Branch:** `feat/board-shots`

**Base:** `main` after B2, Spin S5 and Community E1; G9, G10 answered

**Status:** merged (#107, into `feat/boards`)

**Acceptance criteria:**

- [x] **Non-member cannot read a board Shot, its links or its signed URL** (PRD criterion, RLS test); a member can,
  whether the Shot is private or shared, and after a report hides it from Everyone
- [x] A removed member loses the Shots at once (PRD criterion); their own Shots leave the wall (G3); a member who
  leaves has their links to the board deleted the same way (G12); `board_members (user_id)` is indexed
- [x] A member cannot link a Shot to a board they are not in, to a closed board, or to a cell of another board
- [x] A board read never exposes the poster's `shot_notes` or `shot_pairs` (PRD 7 G9 ask)
- [x] `create_shot` accepts assignment, spin, board and board-cell links; the link cap still counts all of them
- [x] A queued Shot to a closed board posts without the board and says so (G9)
- [x] Tests pass: `tests/db/{shots-board-rls,shot-links-board-rls}.test.ts`,
  `tests/unit/shots/{upload-sheet-model,flush}.test.ts` (extended)

**Design spec:** `docs/design/specs/B3-board-destination.md` from `L5-upload-sheet.md` — board rows in the
destination list, the members-see line, the closed-board failure message

**Docs to update (ADR 0015):** `docs/engineering/data-model.md` (`shot_links` columns, checks, board read policy,
`create_shot` signature); ADR 0036 (amended if needed); `src/domains/shots/README.md` (board destination, wall);
DL-0048; `docs/engineering/architecture.md` if it lists `shot_links` targets

**Context pointers:** data-model recursion trap; Spin S5 migration; Community E1 `create_shot`; L5 spec

**Testing requirements:**

- Positive: member reads co-member Shots and images; poster links to an open board and a cell
- Negative: non-member (Shot, links, `shotImageUrls`); removed member; closed board; foreign cell; anon; a member
  reading `shot_notes` of a board Shot
- Red first: columns and policy absent
- RLS: `shots`, `shot_links` as poster, member, removed member, non-member, anon
- E2E: none
- Contract: shots ↔ database (`create_shot` link elements) and challenges ↔ shots (`Destination` board kind built
  from `challenges` board summaries via `index.ts`); pinned by `tests/db/shot-links-board-rls.test.ts` calling
  `create_shot` with every link shape and by `upload-sheet-model.test.ts` parsing the board destination from the
  same fixture ids

**Security considerations:**

- The board policy is a definer helper call only; no `shot_links` query in a `shots` policy
- Select grant on `board_id` reveals an opaque uuid to Everyone viewers (DL-0048, accepted)
- `PB001` carries no board detail in its message

---

### B4 — Create, list and join boards (UI)

**What:**

- `src/app/(app)/boards/page.tsx` — boards list (open first, then closed), empty state (journey A1), read by
  `challenges/server/board-queries.ts` (`myBoards`, `boardDetail`, `boardInviteCode`).
- `src/app/(app)/boards/new/page.tsx` + `challenges/ui/BoardForm.tsx` — template step (journey A2), name, decks
  (reuse Spin's deck picker), Challenge same/separate (separate options become active in B5; Bingo and Blind Swap
  templates are added to the picker by B7 and B5), shots each, timer, ends, Spin for the shared target
  (`Wheel.tsx`), **Create and invite**. Extra credit is left to B9 (B4 sends `null`).
- `challenges/server/create-board.ts` (`createBoardAction`, `joinBoardAction`, `regenerateBoardCodeAction`: `getUser()`,
  Zod via `validateBoardSettings`, server-side draw, `pool_size`, the `create_board` RPC). The actions return values
  and the client navigates, so the form can show field rules.
- `src/app/(app)/boards/[id]/page.tsx` — a minimal Board page (name, members, Ends or Closed, **Invite** for the
  creator) so create and join have somewhere to land; B6 replaces it.
- `challenges/ui/InviteSheet.tsx` — link, Share (Web Share API with copy fallback), Copy, regenerate; copy from
  journey A5, A10.
- `src/app/(app)/boards/join/[code]/page.tsx` — preview after sign-in (`join_board_preview`), **Join board**, generic
  invalid message (journey B1, B3); no Open Graph data.
- `src/proxy.ts` + `src/app/login` — `next` parameter accepted only when it matches `^/boards/join/[0-9a-f]{20}$`
  (journey B2).

**Verify:** `./run test tests/unit/challenges && ./run test tests/unit/identity && ./run checks`; verifier (manual):
390 and 1440 px, keyboard, light and dark

**Required skills:** Implementation, Security Review, Test Generation —
`.agents/skills/nextjs-supabase-patterns/SKILL.md`, `.agents/skills/secure-coding/SKILL.md`,
`.agents/skills/ui-implementation/SKILL.md`, `.agents/skills/react-best-practices/SKILL.md`

**Agent:** implementer for the pages and form (precedent: Spin S4/S6 pages); the `proxy.ts` / login `next` change is
strongest tier — written by implementer under security-auditor review, or by refactoring-specialist if the owner
prefers an opus author

**Branch:** `feat/board-create-join`

**Base:** `main` after B2

**Status:** merged (#105, into `feat/boards`)

**Acceptance criteria:**

- [x] Creating a Weekly or Plain board (same target) works end to end; Weekly pre-fills Ends to seven days
- [x] Join via invite works; an invalid or regenerated code shows the generic message (PRD criterion)
- [x] A signed-out friend lands back on the join page after sign-in; any other `next` value is ignored (open-redirect
  test)
- [x] The join page shows nothing about the board before sign-in
- [x] Tests pass: `tests/unit/challenges/{board-form-model,create-board}.test.ts`,
  `tests/unit/identity/login-next.test.ts`

**Design spec:** `docs/design/specs/B4-board-create-join.md` from mockups `04-board-modes.html` (form) and
`03-spin-board.html` (board header) — boards list, template step, form, invite sheet, join page, every state

**Docs to update (ADR 0015):** `src/domains/challenges/README.md` (actions, pages); `docs/engineering/architecture.md`
(sign-in `next` allowlist); spec §7 (Boards list → New → Join routes)

**Context pointers:** mockup 04; Spin deck picker and `Wheel.tsx`; `sign-up.ts`; `src/proxy.ts`

**Testing requirements:**

- Positive: form model for each template; create action calls the RPC with drawn snapshot and `pool_size`; `next`
  round-trip for a valid join path
- Negative: invalid settings rejected before the RPC; `next=https://evil.example`, `next=//evil`,
  `next=/boards/join/../me`; unauthenticated action call
- Red first: pages, models and the allowlist absent
- RLS: covered by B2 (the action only calls RPCs)
- E2E: none (B10)
- Contract: challenges UI ↔ server action ↔ RPC — the form's `BoardSettings` is the same Zod schema the action
  parses and B2's fixtures exercise; pinned by `create-board.test.ts` running every B1 fixture through the action
  with a stubbed RPC

**Security considerations:**

- Server action authenticates and Zod-validates; drawn target text comes from the server, not the form
- `next` allowlist is a strict regex; no partial-prefix match
- The code never appears in logs or analytics; the join page is `noindex`

---

### B5 — Targets in every mode, Blind Swap and member names

**What:**

- Migration `./run db:migration board_targets`: `public.board_swaps (board_id → boards cascade, spinner_id,
  member_id, pk (board_id, member_id), unique (board_id, spinner_id), check spinner_id <> member_id)`, select only
  where `spinner_id = auth.uid()` (G4); RPCs `set_member_target(board_id, member_id, ref, text, source)` (rules per
  mode: creator while the member has no board Shot; self once while null; swap only the assigned spinner; spin by
  the creator or at join; rejects a duplicate spun ref unless every pool prompt is taken), `start_swap(board_id,
  pairs jsonb)` (owner, derangement checked in SQL, closes joining), `board_member_names(board_id) returns (user_id,
  display_name)` (co-members only).
- If Community E3b has not merged (G5): `profiles.display_name text null` (1–30 chars, no control characters, select
  and update grants) and a Me field.
- `challenges/server/targets.ts` — server actions: spin for each member at join (`spin` mode), set by hand
  (`creator`), spin my own (`self`), spin for my swap member (`swap`); each draws server-side with B1.
- UI: separate-mode options active in the form; Blind Swap template in the picker; "Waiting for your target",
  "Spin a target for {name}", "set by you" / "spun" labels (mockup 04).
- `join_board` and `join_board_preview`: add "swap started" to the failures (same `P0001 'board_code_invalid'`, so
  nothing new leaks) once `board_swaps` exists; B2 left a comment marking the spot.
- Resolve user decks only through the owner's RLS, or check deck ownership, before drawing for members: B2's
  `create_board` accepts any user-deck uuid in `deck_refs` (LOW finding from B2 review).
- DL-0049 (technical-writer).

**Verify:** `./run db:reset && ./run test:db && ./run test tests/unit/challenges && ./run checks`

**Required skills:** Database & RLS, Security Review, Implementation, Test Generation —
`.agents/skills/supabase-migrations/SKILL.md`, `.agents/skills/rls-testing/SKILL.md`,
`.agents/skills/secure-coding/SKILL.md`, `.agents/skills/nextjs-supabase-patterns/SKILL.md`

**Agent:** supabase-migration-engineer (migration, RPCs), then implementer (actions, UI); review by
security-auditor and code-reviewer

**Branch:** `feat/board-targets`

**Base:** `main` after B2 and B4 (and B3 for the "no board Shot yet" check); G4, G5, G11 answered

**Status:** merged (#109, into `feat/boards`)

**Acceptance criteria:**

- [ ] Spun per-member targets never duplicate while prompts remain (PRD criterion, RLS test with a 3-prompt pool and
  4 members: the 4th may repeat, the first 3 may not)
- [ ] Creator-set targets can be edited until the member posts their first board Shot, then the RPC refuses (PRD
  criterion)
- [ ] Blind Swap: nobody is assigned their own spin; a member reads no target for themselves until their spinner
  assigns it, and cannot read `board_swaps` rows where they are not the spinner (PRD criterion, RLS test)
- [ ] A member cannot set another member's target outside the mode's rule (direct RPC call)
- [ ] Once the swap has started, `join_board` and `join_board_preview` fail like a wrong code; a user deck a member
  does not own is never drawn from (the draw reads decks through the owner's RLS)
- [ ] `board_member_names` returns names only to co-members; a non-member gets nothing; `home_timezone` is never
  returned
- [ ] Tests pass: `tests/db/{board-targets-rls,board-swaps-rls,board-member-names-rls}.test.ts`,
  `tests/unit/challenges/targets.test.ts`

**Design spec:** `docs/design/specs/B5-board-targets.md` from `04-board-modes.html` — separate-mode options, set by
hand, spin my own, Blind Swap start and waiting states

**Docs to update (ADR 0015):** `docs/engineering/data-model.md` (`board_swaps`, RPCs, `display_name` if added here);
glossary (Blind Swap wording if it changes); `src/domains/challenges/README.md`; `src/domains/identity/README.md`
(if `display_name` lands here); DL-0049

**Context pointers:** PRD 5 user stories (separate modes, Blind Swap); B1 `derangement`, `drawMemberTarget`;
Community E3b `display_name`

**Testing requirements:**

- Positive: each assign mode; swap start with 2 and 5 members; edit before first Shot
- Negative: edit after first Shot; self-assignment in swap; non-spinner writes; non-member calls; duplicate spun ref
  while the pool has room; start_swap by a member; names for a non-member
- Red first: table, RPCs and actions absent
- RLS: `board_members` targets, `board_swaps`, `board_member_names` as creator, spinner, recipient, other member,
  non-member
- E2E: none
- Contract: challenges server ↔ database (`set_member_target` source values match B1's `AssignMode`) and identity ↔
  challenges (`display_name` read only through `board_member_names`); pinned by `board-targets-rls.test.ts` using
  B1's enum list and by `board-member-names-rls.test.ts`

**Security considerations:**

- Who spun for whom is stored only in `board_swaps`, readable by the spinner only (G4)
- Target text written only by the server action's draw or the creator's own choice, never by a member through
  PostgREST

---

### B6 — Board page, wall and member management

**What:**

- `src/app/(app)/boards/[id]/page.tsx` + `challenges/ui/BoardHeader.tsx`, `BoardWall.tsx`, `MemberList.tsx`:
  header (name, members, mode, shots each, countdown from `boardStatus`, Ends, Closed), **Your target** first on
  phone, member cards on laptop (mockup 03), **My** / **Members** tabs, grouping by target when separate, "2 of 3"
  progress, **Post shot** (hidden when closed).
- Board menu: Invite link, Regenerate, Members (remove with confirm), Close board (confirm), Leave (members only,
  G12) (journey A9).
- Lightbox: board name and Back to the board wall via the `?from` allowlist; `viewer: 'other'` hides owner-only
  sections (uses Community's `lightboxModel.viewer`).
- My shots: a **Board** filter (spec §7, journey B9).
- Boards list rows: "Ends Sat · your target · 1 of 3" (journey B8).
- `challenges/domain/board-page-model.ts` — pure model for tabs, grouping, progress and which actions show.

**Verify:** `./run test tests/unit/challenges && ./run test tests/unit/shots && ./run checks`; verifier (manual): 390
and 1440 px, keyboard, light and dark

**Required skills:** Implementation, Test Generation — `.agents/skills/nextjs-supabase-patterns/SKILL.md`,
`.agents/skills/ui-implementation/SKILL.md`, `.agents/skills/react-best-practices/SKILL.md`

**Agent:** implementer (precedent: Spin S5 spin wall, L6 wall and lightbox, L8 My shots filter)

**Branch:** `feat/board-page`

**Base:** `main` after B3 and B5 (and Community E3 for `lightboxModel.viewer`; if E3 has not merged, B6 adds `viewer`
and E3 rebases); G12 answered

**Status:** merged (#114, into `feat/boards`)

**Acceptance criteria:**

- [ ] Members see every member's board Shots on the Members tab, grouped by target when separate, and which member
  had which target (PRD user story)
- [ ] The countdown shows when a timer is set and reads "Time's up" without blocking posting (G8)
- [ ] The creator can remove members and close the board; a member can leave; each confirms first
- [ ] A closed board hides **Post shot** and stays readable
- [ ] Non-member and removed member get a 404 page, not an error (server reads return nothing under RLS)
- [ ] Tests pass: `tests/unit/challenges/board-page-model.test.ts`, `tests/unit/shots/{lightbox-model,my-shots-filter}.test.ts`
  (extended)

**Design spec:** `docs/design/specs/B6-board-page.md` from `03-spin-board.html` (board half, laptop and phone) —
tabs, grouping, countdown, menu, confirms, closed, 404, empty states

**Docs to update (ADR 0015):** `src/domains/challenges/README.md`; `src/domains/shots/README.md` (Board filter,
lightbox `from=board`); spec §7 (Board screen)

**Context pointers:** mockup 03; L6 lightbox `?from` allowlist; L8 My shots filter; Spin S5 spin wall

**Testing requirements:**

- Positive: model for same, separate, closed, time's up, creator vs member actions; Board filter
- Negative: removed member and non-member render the 404 path; owner-only lightbox sections hidden for others;
  `from=board` with a foreign id falls back
- Red first: model and filter absent
- RLS: covered by B2/B3 (reads only)
- E2E: none (B10)
- Contract: challenges ↔ shots — the board wall is `shots/server` `boardWall` called through `@/domains/shots`, and
  the lightbox `from=board:<id>` value is produced by challenges and parsed by shots; pinned by
  `lightbox-model.test.ts` with the same fixture id

**Security considerations:**

- Pages read only through the user's RLS client; no service role
- Confirm dialogs for destructive actions; the server actions re-check owner/member inside the RPCs

---

### B7 — Photo Bingo

**What:** Bingo template in the picker (grid 3×3 / 5×5, ≥ 9 / 25 distinct prompts, G7); the create action draws the
cells server-side (`draw.ts`, no repeats) and passes them to `create_board`; `challenges/ui/BingoGrid.tsx` (cells as
a grid of buttons, my marks from my links, **Line!** and **Full card** from `bingoProgress`); posting to a cell opens
the upload sheet with `board` + `cell` (B3); the wall's grid view shows each member's card on the Members tab.

**Verify:** `./run test tests/unit/challenges && ./run checks`; verifier (manual): 390 and 1440 px, keyboard

**Required skills:** Implementation, Test Generation — `.agents/skills/nextjs-supabase-patterns/SKILL.md`,
`.agents/skills/ui-implementation/SKILL.md`

**Agent:** implementer (precedent: B6 board page, B1 `bingoProgress`)

**Branch:** `feat/board-bingo`

**Base:** `main` after B6

**Status:** merged (#120, into `feat/boards`)

**Acceptance criteria:**

- [x] Marking cells, a completed line and a full card show correctly per member; one member's marks are not another's
  (PRD criterion; unit test in B1 plus the grid model here)
- [x] A Bingo board cannot be created from decks with too few distinct prompts
- [x] The grid is keyboard-operable (arrow keys or tab order) and each cell has an accessible name ("Something red,
  marked")
- [x] Tests pass: `tests/unit/challenges/{bingo-grid-model,create-bingo}.test.ts`

**Design spec:** `docs/design/specs/B7-bingo.md` — no mockup; from visual direction (frame slots as cells)

**Docs to update (ADR 0015):** `src/domains/challenges/README.md`; glossary (Bingo board — "grid" mode wording); also done at step 7, which the field missed: `src/domains/shots/README.md` (`cellId`, `:card`, `#card-<uuid>`) and the B7 design spec's scroller note

**Context pointers:** PRD 5 Photo Bingo; B1 `bingo.ts`; B3 cell links

**Testing requirements:**

- Positive: 3×3 and 5×5 creation; marks, lines, full card per member
- Negative: too few prompts; a cell link from another board (covered by B3's FK test)
- Red first: grid model and template absent
- RLS: covered by B2/B3
- E2E: none (B10)
- Contract: challenges ↔ shots — the cell id carried by `?post&board&cell` is produced here and parsed by B3's sheet
  model; pinned by a shared fixture in `bingo-grid-model.test.ts` and `upload-sheet-model.test.ts`

**Security considerations:**

- Cells written only by the `create_board` RPC; members cannot add or edit cells

---

### B8 — Guess the Technique

**What:**

- Migration `./run db:migration technique_guesses`: `public.technique_guesses` with `shot_id` (→ `shots`, cascade),
  `guesser_id` (→ `auth.users`, cascade), `technique` (a slug checked like `private.valid_techniques`), `created_at`
  and primary key `(shot_id, guesser_id)`; select `guesser_id = auth.uid()`; insert when `guesser_id = auth.uid()` and
  `private.shot_guessable(shot_id)` (on my board, not mine, some link has non-empty `techniques`); no update or
  delete; no owner policy (no counts to the owner).
- `challenges/server/guess.ts` (action) and `challenges/ui/GuessTechnique.tsx` in the lightbox for `viewer: 'other'`
  on a board Shot with techniques; techniques and EXIF hidden in the UI until the viewer has guessed (DL-0047);
  after one guess: right / wrong and the answer.
- DL-0047 (technical-writer).

**Verify:** `./run db:reset && ./run test:db && ./run test tests/unit/challenges && ./run checks`

**Required skills:** Database & RLS, Security Review, Implementation, Test Generation —
`.agents/skills/supabase-migrations/SKILL.md`, `.agents/skills/rls-testing/SKILL.md`,
`.agents/skills/secure-coding/SKILL.md`, `.agents/skills/ui-implementation/SKILL.md`

**Agent:** supabase-migration-engineer (table, helper), then implementer (action, UI); review by security-auditor
and code-reviewer

**Branch:** `feat/guess-technique`

**Base:** `main` after B6

**Status:** merged (#119, into `feat/boards`)

**Acceptance criteria:**

- [ ] Guess is unavailable on my own Shots and on Shots without technique tags (PRD criterion; RLS insert refused and
  no button) — RLS refusal met (`technique-guesses-rls.test.ts`); the hidden button is unit-covered (`guessView`) and
  not browser-checked, so left unticked until the owner demo or B10
- [x] A non-member cannot guess (PRD criterion, RLS test)
- [x] No guess counts or guessers are shown to the Shot owner; the owner reads zero guess rows (PRD criterion)
- [ ] One guess per Shot per member; the answer shows after it — the one-guess RLS part is met; the answer showing
  is unit-covered only (`guess-model.test.ts`), not browser-checked, so left unticked
- [x] Tests pass: `tests/db/technique-guesses-rls.test.ts`, `tests/unit/challenges/guess-model.test.ts`

**Design spec:** `docs/design/specs/B8-guess-technique.md` — no mockup; inline lightbox section at every width
(DL-0047), hidden and revealed states

**Docs to update (ADR 0015):** `docs/engineering/data-model.md` (`technique_guesses`, helper);
`src/domains/challenges/README.md`; glossary (Guess the Technique: tags and EXIF hidden in the UI until the guess);
DL-0047

**Context pointers:** PRD 5 Guess the Technique; spec §4 line 102; Community note on techniques/EXIF spoilers

**Testing requirements:**

- Positive: a co-member guesses a tagged board Shot once and reads their guess
- Negative: own Shot; untagged Shot; non-member; removed member; second guess; the owner selecting guesses; anon
- Red first: table and helper absent
- RLS: `technique_guesses` as guesser, Shot owner, other member, non-member
- E2E: none (B10)
- Contract: shots ↔ challenges — the guess component reads technique slugs from the shots lightbox model and checks
  them against the curriculum technique list; pinned by `guess-model.test.ts` using the shots fixture and
  `private.valid_techniques` in the RLS test

**Security considerations:**

- The spoiler is UI-only by design (DL-0047): a member can read techniques through the API; this is game state, not
  privacy
- Guesses never expose the guesser to the owner

---

### B9 — Weekly extra credit and timer polish

**What:** Extra credit on Weekly boards: an optional hard twist drawn server-side from a modifier deck at creation
(`extra_credit_ref/_text`, B2 columns), with an **Add extra credit (optional)** switch in the form and an "Extra
credit (optional)" line on the board header. Extra credit is display-only in PRD 5: members see it and may shoot it,
but no link records which Shot answered it (glossary: "never required"). The board countdown reuses Spin's countdown
component.

**Verify:** `./run test tests/unit/challenges && ./run checks`; verifier (manual): 390 and 1440 px

**Required skills:** Implementation, Test Generation — `.agents/skills/nextjs-supabase-patterns/SKILL.md`,
`.agents/skills/ui-implementation/SKILL.md`

**Agent:** implementer (precedent: Spin S4 twist reel and countdown)

**Branch:** `feat/board-extra-credit`

**Base:** `feat/boards` (after B6)

**Status:** merged (#118, into `feat/boards`)

**Acceptance criteria:**

- [x] Weekly template defaults `ends_at` to seven days; extra credit is optional and off by default (PRD criterion)
- [x] Extra credit shows on the board when set and never counts toward "shots each"
- [x] The countdown matches Spin's component and announces "Time's up" politely to screen readers (verified from code and unit tests; the announcement was not observed in a browser)
- [x] Tests pass: `tests/unit/challenges/{board-form-model,create-board,board-queries,board-page-model,board-page-ui,board-form-extra-credit-ui}.test.ts` (extended; `weekly-board.test.ts` was never created)

**Design spec:** `docs/design/specs/B9-weekly-extra-credit.md` — extra-credit line on the board header and form

**Docs to update (ADR 0015):** `src/domains/challenges/README.md`; glossary (Extra credit: display only)

**Context pointers:** PRD 5 Weekly Board + Extra Credit; Spin twist reel

**Testing requirements:**

- Positive: Weekly with and without extra credit; countdown states
- Negative: extra credit on a non-Weekly template rejected (B1 rule)
- Red first: form option and header line absent
- RLS: none (columns from B2)
- E2E: none (B10)
- Contract: none — reads B2 columns through the existing board summary; no new boundary

**Security considerations:**

- Snapshot text rendered as text only

---

### B10 — Boards E2E (PRD closing subtask)

**What:** Playwright specs under `tests/e2e/boards/` with axe, against the local stack, two and three users created
through sign-up with the invite code (e2e-verification skill): create → invite second user → both upload → both see
both (PRD criterion); invalid / regenerated code; non-member 404 on board and Shot; removal; Bingo line; Blind Swap
assignment; Guess unavailable on own Shot. Journey steps listed under §3.2–3.5. Phase-end docs sweep; decisions digest
for PRD close.

**Verify:** `./run test:e2e` (PR labelled `e2e`)

**Required skills:** Test Generation — `.agents/skills/e2e-verification/SKILL.md`

**Agent:** test-writer, then verifier

**Branch:** `test/boards-e2e`

**Base:** `main` after B1–B9

**Status:** in review (this PR)

**Acceptance criteria:**

- [x] E2E: create → invite second user → both upload → both see both (PRD criterion).
  `tests/e2e/boards/create-and-join.spec.ts`
- [x] The journey steps named in §3.2–3.5 pass at 390 and 1440 px with no axe violations. `tests/e2e/boards/` covers them
  with axe in both schemes; the keyboard-only pass is partial (New board form, Invite sheet, Join). The final-head
  gate counts are in the [B10 record](../records/261016g_boards/B10.md).
- [x] PRD 5 checkboxes match the evidence ([05-boards.md](../../prd/05-boards.md#acceptance-criteria))

**Design spec:** none — tests only

**Docs to update (ADR 0015):** phase-end sweep (PRD 5 checkboxes, spec §7, README feature list, "What's new" note
per PRD close)

**Context pointers:** ADR 0022; e2e-verification; Spin S10 and Learn L9

**Testing requirements:**

- E2E: the flows above; a failing flow is fixed in this PR or reported as a defect
- Contract: none — the E2E exercises the whole stack; each boundary is pinned by the subtask that created it (B1–B9)

**Security considerations:**

- Playwright traces hold typed test credentials: not uploaded as CI artifacts
- `R2_*` stays in `.env.test.local`

---

> Gates and verification run inside every subtask (Stages 4 and 6 of autonomous-execution.md).

## 5. Execution Plan

**Estimated scope:** ~3,000–3,600 lines of production code across 9 code PRs (B1–B9), plus tests and docs; one E2E
PR (B10).

**One subtask = one run of autonomous execution = one draft PR.** Every subtask branches from `main` once the
subtasks it needs have merged.

- **Order:**

  | Subtask | Needs merged first | Can run in parallel with | Strongest tier |
  |---|---|---|---|
  | B1 board rules | Spin S1, S4 (G8) | Spin S5–S9 | no |
  | B2 schema and membership | Spin S3, B1 (G1–G3, G6, G7) | — | **yes** |
  | B3 board Shots | B2, Spin S5, Community E1 (G9, G10) | B4 | **yes** |
  | B4 create and join | B2 | B3 | **yes** (sign-in `next`) |
  | B5 targets and swap | B2, B3, B4 (G4, G5, G11) | — | **yes** |
  | B6 board page | B3, B5, Community E3 (G12) | — | no |
  | B7 Bingo | B6 | B8, B9 | no |
  | B8 Guess | B6 | B7, B9 | **yes** |
  | B9 extra credit | B6 | B7, B8 | no |
  | B10 E2E | B1–B9, Spin S10 | — | no |

- **Shared local stack:** `./run db:reset` drops other branches' unmerged migrations, so B2, B3, B5 and B8 reset
  immediately before `./run test:db` and never run concurrently with other migration subtasks (Spin S3/S5/S8,
  Community E1–E5, Progress P1). The shared Docker disk was full on 2026-10-16 (session notes); the owner frees it.
- **Production pushes:** each migration is pushed after its PR merges, under the standing Supabase push grant;
  B3's push precedes the Vercel deploy (`create_shot` signature).
- **Owner gates:** G1–G12 (§2).
- **Cut from scope:** offline board targets; board editing, transfer and delete; extra-credit tracking (B9 decision:
  display only); notifications; public discovery, chat, comments.
- **Cleanup owed:** move this Blueprint `upcoming/` → `current/` → `completed/`; phase-end docs sweep in B10; replace
  spec §4's prompt foreign keys and `invite_code` column (B2).

## 6. Execution Record

One status line per subtask ([DL-0022](../../ai-methodology/decision-log.md)). Each run writes its run record,
quality gates, revisions, deviations and findings to `docs/planning/records/261016g_boards/<subtask-id>.md` (tables
per [task-blueprint-template.md](../../ai-methodology/task-blueprint-template.md) §6) and updates its line here.

| Subtask | Status | PR | Record |
|---|---|---|---|
| B1 Board rules | merged | #90 | `docs/planning/records/261016g_boards/B1.md` |
| B2 Schema and membership | merged | #100 | `docs/planning/records/261016g_boards/B2.md` |
| B3 Board Shots | merged | #107 | `docs/planning/records/261016g_boards/B3.md` |
| B4 Create and join | merged | #105 | `docs/planning/records/261016g_boards/B4.md` |
| B5 Targets and Blind Swap | merged | #109 | `docs/planning/records/261016g_boards/B5.md` |
| B6 Board page | merged | #114 | `docs/planning/records/261016g_boards/B6.md` |
| B7 Photo Bingo | merged | #120 | `docs/planning/records/261016g_boards/B7.md` |
| B8 Guess the Technique | merged | #119 | `docs/planning/records/261016g_boards/B8.md` |
| B9 Weekly extra credit | merged | #118 | `docs/planning/records/261016g_boards/B9.md` |
| B10 Boards E2E | in review | #127 (fix PRs #124 and #125 came from its findings) | `docs/planning/records/261016g_boards/B10.md` |

---

## Appendix

### Planning record

| Step | Agent requested | Actual executor | Notes |
|---|---|---|---|
| Investigation | Explore ×2 | Explore ×2 | (1) Data and RLS: `shots` / `shot_links` policies and helpers, recursion trap, Spin and Community plans, signed URLs, invite-code precedent, RLS test helpers. (2) Docs and design: mockups 03/04, spec §2/§4/§7, glossary, data model, routes and nav, `Destination`, challenges context state, ADRs |
| 1–4 Dissect / Brainstorm / Analyse / Decide | architect | architect (opus) | Ten questions: table shapes, join and code storage, RLS shape, target assignment, Bingo/Weekly/closing, Guess, `shot_links` extension, slicing, owner questions, decision record |
| Learner journey | — | self (session) | DL-0022: creator (Anna) and joiner (Ben) phone-first scripts, templates, laptop privacy pass; gaps tagged (journey) in B3–B6 |
| 5 Decompose | — | self (session) | Accepted the architect's design with two changes: no-repeat checked against a stored `pool_size` instead of "pool ≥ member cap" (a 12-prompt deck stays usable), and extra credit split into B9 as display-only; gates G1–G12 with defaults; numbers reserved in the shared notes |

Evidence used: code and docs on `main` at `9b47469`. No screenshots or logs apply: this is new behaviour, not a
defect.

### Analysis summary

| Question | Options | Chosen | Reversibility |
|---|---|---|---|
| Board prompts | FK to prompts · ref + snapshot | ref + snapshot (G1) | Moderate |
| Mode model | flat enum · three CHECKed columns | three columns + CHECKs | Moderate |
| Board code storage | column on `boards` · HMAC · creator-only table | `board_codes` table (G2) | Easy |
| Join | invoker insert · definer `join_board` | definer RPC, one generic error | Easy |
| Board reads | inline `exists` · app filter · definer helpers | `private` definer helpers | Hard once in prod |
| Target writes | client draw + index · server draw + RPC | server draw + `set_member_target` | Moderate |
| No repeats | pool ≥ cap · stored `pool_size` | stored `pool_size` | Easy |
| Closed | stored status + cron · derived | derived (DL-0046) | Easy |
| Timer | blocking · display | display (G8) | Easy |
| Guess spoiler | DB column split · UI only | UI only (DL-0047) | Easy |
| Member names | profiles view · definer RPC | `board_member_names` (DL-0049) | Easy |
| `board_id` grant | withheld · granted | granted (DL-0048) | Easy |

### Control mapping

These tags are for analysis only. They are not a compliance sign-off.

- SOC2-CC6.1: RLS on every board table; membership as the only widened read.
- SOC2-CC6.3: creator-only management actions; removal revokes access at once.
- ISO-A.8.3: information access restriction (non-member sees nothing).
- ISO-A.5.15: access control (board codes, regeneration).
- GDPR-Art.25: data protection by design (codes hidden from members, names via a narrow RPC, no `home_timezone`).
- GDPR-Art.32: security of processing (definer helpers with empty `search_path`, CSPRNG codes).
