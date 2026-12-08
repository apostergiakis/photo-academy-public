# Community — Task Blueprint

> **Type:** Task Blueprint (AI-Assisted Development Methodology)
> **Created:** 2026-10-16
> **Status:** Completed. E1–E7 merged; E6, the PRD's E2E subtask, in #110. E3b was not built (G2 default).
> Owner approved every recommended gate 2026-10-16.
> **PRD:** [docs/prd/06-community.md](../../prd/06-community.md)
> **Plan task:** none — Phase 6 of spec §8

## 1. Problem Statement

Every Shot is owner-only today. PRD 6 lets a learner share a Shot to **Everyone**. Shared Shots show up on an
assignment wall's Everyone tab, with EXIF, so friends learn from each other's settings. A report hides a Shot at
once, and an admin reviews it. Viewers can leave fixed learning-prompt **Reactions** that only the Shot's owner
sees.

This is the first time one user can read another user's Shots, rows, images and EXIF. Privacy is the deciding
factor. A mistake here is a policy that reads correctly and leaks photos. It is not a visible error.

### Constraints

- **Privacy lives in RLS only** ([ADR 0004](../../adr/0004-supabase-auth-postgres-rls.md),
  [ADR 0009](../../adr/0009-privacy-model.md)).
  - New read paths are **extra permissive policies**. `shots: owner reads` is never rewritten (DL-0014; Learn
    constraint).
  - App filters are belt and braces, never the gate.
  - Every new or changed table ships with an RLS test: owner can, other user cannot, signed out cannot
    ([ADR 0022](../../adr/0022-e2e-at-prd-completion.md)).
- **A non-shared Shot never leaks.** RLS tests prove three things for private Shots, and for hidden Shots seen by a
  non-admin:
  - no `shots` or `shot_links` row;
  - no signed URL from `shotImageUrls`;
  - no EXIF, because `shotDetail` returns `null`.
- **Private by default** (ADR 0009). The database default for `is_shared` stays `false`. "Share by default" only
  pre-selects the switch in the upload sheet. A Shot already queued keeps the choice it was queued with.
- **Private R2 bucket.** Signed GET URLs are issued only through `shotImageUrls`, after an RLS re-select
  ([ADR 0005](../../adr/0005-cloudflare-r2-for-photos.md),
  [ADR 0020](../../adr/0020-upload-and-storage-contract.md)).
  - A signed URL lives 30 to 60 minutes. Unsharing or hiding removes the row at once, but a URL already issued
    keeps working until it expires. The PRD's "unshare takes effect immediately (signed URLs are 1h max)" is read
    with that limit (G9).
- **Never store GPS** ([ADR 0006](../../adr/0006-client-side-image-processing.md)). Everyone viewers get only
  the whitelisted EXIF columns. PRD 6 adds no EXIF field.
- **No service-role use.** The admin works through `private.is_admin()` in policies plus one definer RPC. The
  service-role client stays sign-up only (ADR 0019).
- **Bounded context** ([ADR 0014](../../adr/0014-ddd-light-bounded-contexts.md)):
  - **`shots`** owns sharing, Everyone walls, reports, reactions and admin review. The glossary already puts
    *Shared* and *Reaction* there.
  - **`identity`** owns the two new `profiles` columns (`share_by_default`, `is_admin`) and exports `isAdmin`.
  - There is no new `community` context: that would need its own ADR.
- **Testing** (ADR 0022). Unit and RLS tests gate each subtask. E2E is written and run only in E6 (`e2e` label).
  - Vitest runs in Node with no DOM, so UI logic goes in pure `domain/` modules.
  - The verifier checks 390 px, 1440 px, light, dark and keyboard by hand.
- **Strongest tier.** E1–E5 and E3b each touch RLS policies, grants, definer functions, migrations on existing tables or
  signed URL scope. They stay with opus agents for those parts, and `security-auditor` reviews every subtask that
  changes visibility (E1, E3, E3b, E4, E5).
- **Lesson from Learn L3 (LOW, owed to PRD 6).** The three cap triggers run before RLS, so a caller holding a
  foreign id can tell errcode `53400` from `42501`. E3 exposes owner ids to other users, so the triggers must
  return early for a foreign owner first (E1).
- **Assumptions:**
  - Everyone appears on **assignment walls only**, which is what the PRD and spec §7 name. Lesson walls and
    My shots stay owner-only.
  - The PRD's "tap the share icon on any thumbnail" means every thumbnail **of my own Shots**.

### Prior Art

- ADR 0004, 0005, 0006, 0009, 0014, 0019, 0020, 0021, 0022. DL-0014 deferred the share columns to here, and
  DL-0019 is the queue shape.
- [Learn Blueprint](../completed/261015b_learn.md):
  - L3 is the migration shape: column grants, `private.` definer triggers, `create_shot`.
  - L6 is the walls and lightbox.
  - L8 is the archive and delete action, in progress.
  - Its "cut from scope" list hands PRD 6 the share toggle, the share columns, the Everyone tab and the device
    segment.
- Code:
  - `src/domains/shots/server/{walls.ts,shot-urls.ts,delete-shot.ts,uploads.ts}`
  - `src/domains/shots/domain/lightbox-model.ts`, `src/domains/shots/ui/{Wall,Lightbox,UploadSheet}.tsx`
  - `src/domains/shots/client/queue.ts`
  - `src/domains/identity/server/{update-gear-profile.ts,gear-profiles.ts}`, the precedents for a profile setting
    and a content-backed fixed set
- Migrations: `supabase/migrations/20261016054504_shots.sql` and `20261015183657_create_profiles.sql`.
- Tests: `tests/db/{helpers.ts,shots-fixtures.ts,shots-rls.test.ts,walls-rls.test.ts,profiles-rls.test.ts}`.
- Mockups:
  - [02-wall-lightbox-upload.html](../../design/mockups/02-wall-lightbox-upload.html): Shared and Private badges,
    the Everyone and My shots tabs, the All / Camera / Phone segment, the lightbox share switch and the upload
    sheet switch.
  - [05-learn-home-me.html](../../design/mockups/05-learn-home-me.html): the Me "Sharing" section.
  - No mockup shows the report control, Reactions or the admin screen. `ui-designer` specs them from the
    visual direction.
- The Foundation plan once planned `share_by_default` and `is_admin`, but neither shipped. They are added here.

## 2. Decision Summary

**Chosen approach:** "Grant-gated sharing, moderation goes live with visibility".

- **Sharing columns.**
  - `shots.is_shared` and `is_hidden` are booleans that default to `false`.
  - The owner changes `is_shared` only, through a column-scoped update grant and an owner update policy.
    `is_hidden` is never granted to users.
- **Widened reads.** Two extra permissive select policies on `shots`: `everyone reads shared`
  (`is_shared and not is_hidden`) and `admin reads shared` (`is_shared and private.is_admin()`).
- **Reports** hide a Shot through a definer trigger on insert. The admin restores or removes it through one definer
  RPC, `resolve_shot_reports`.
- **Reactions** are owner-blind to the reactor: `reactor_id` is not select-granted. The prompt set lives in
  `content/`.
- **Slicing.** The Everyone read policy ships in the same PR as reports (E3). No Shot is visible to others before a
  way to hide it exists.

**Rationale:**

- A column grant is the smallest mechanism that lets the owner flip one flag and makes `is_hidden` and the EXIF
  columns impossible to write. This follows the supabase-migrations R4 precedent.
- Separate permissive policies widen reads without touching the owner policy. They also leave room for PRD 5's
  board policy.
- The definer pieces are the only places that cross users (trigger, `is_admin`, resolve). Each one is small and
  RLS-tested.

**Reversibility:**

- **Hard**, once friends have shared or reported Shots in production: the read rule (ADR 0009 amended) and the
  `reports` and `reactions` shapes. Users will rely on "private means private" and on owner-only Reactions.
- **Moderate:** the `create_shot` signature change, the column grants and the admin RPC.
- **Easy:** the UI, tab order, device filter and prompt copy.

**Human discussion required before implementation:** **Yes.**

- E1–E5 and E3b are on the strongest-tier list: RLS policies, grants, definer functions, migrations that change existing
  tables, and signed URL scope.
- The owner answers G1–G10 below, and confirms each subtask when its run starts.

**Rejected alternatives:**

- **Definer RPC `set_shot_shared(id, bool)` for the toggle.** It is a public definer function where invoker RLS
  plus a column grant is enough. More surface, no gain.
- **Admin update grant on `is_hidden`.** Grants are per role, not per user, so owners could clear their own hide.
- **Widening reads in the share-toggle PR (E1).** Shared Shots would be visible with no way to hide them until a
  later PR.
- **Applying `share_by_default` at confirm time.** A Shot queued offline would become shared against what the user
  saw in the sheet.
- **`create or replace` with a new argument list for `create_shot`.** It leaves an ambiguous overload. Drop and
  recreate instead.
- **Free-text report reasons.** That text would need moderation of its own (secure-coding X1). A fixed enum is
  enough for about five friends.
- **Owner reads `reactor_id`.** It identifies the reactor, which breaks the owner decision of 2026-10-15
  ("without the reactor's name").
- **A DB check listing the reaction prompt keys.** Every copy edit would become a migration. The DB checks the
  format, and the server action checks membership, as `gear_profile` does.
- **A new `community` bounded context.** ADR 0014 fixes four contexts, the glossary puts Shared and Reaction in
  `shots`, and the gain is nil.
- **Shorter signed URLs for other users' Shots, or proxying images through Vercel.** Both amend ADR 0020 and lose
  cache reuse. The proxy also adds function cost and gives up R2's zero egress. The 60-minute ceiling is
  accepted (G9).
- **Destructive admin delete** (other people's R2 objects and rows). Under the default for G1 it is replaced by
  "remove from Everyone". It stays available if the owner picks it at G1.

**Decision record:**

- **New ADR 0032**, "Community visibility and moderation", amending ADR 0009. Written in E3, the PR where
  visibility widens.
  - A Shot is also readable when `is_shared and not is_hidden`, and by an admin when `is_shared`.
  - An admin never reads a private Shot.
  - Owners change `is_shared` only.
  - `is_hidden` is set by the report trigger and cleared only by `resolve_shot_reports`.
  - A report hides a Shot from Everyone only, not from boards (PRD 5).
  - A Reaction is readable by its reactor while the Shot is on Everyone, and by the Shot's owner, never with
    `reactor_id`.
  - A signed URL already issued outlives an unshare by up to 60 minutes.
- **DL-0035** (E1): the share choice travels with the queued item; the DB default is private; `create_shot` takes
  `p_is_shared`; old queue items post private.
- **DL-0036** (E4): admin "remove from Everyone" instead of delete, per G1.
- **DL-0037** (E5): reaction prompts in `content/`, keys checked for format in the DB and for membership in the
  action; the owner's view is deduplicated on the server.
- **DL-0038** (E3): Everyone is anonymous unless G2 picks names; own Shots stay off the Everyone tab.
- Numbers are reserved in the shared planning notes (PRD 4 holds DL-0030–0034 and ADR 0030–0031; PRD 7 is
  suggested DL-0040–0044 and ADR 0034–0035). ADR 0033 and DL-0039 are spare.

**Unresolved risks:**

- **RLS policies referencing a column that is not select-granted** (`reactor_id`). Postgres checks column
  privileges against the query, not the policy expression, so the policies should work while a client filter on
  `reactor_id` fails with `42501`. **Verification required.** Mitigation: E5's red-first RLS tests prove it before
  any UI. If it fails, fall back to two definer read RPCs (the G10 alternative).
- **`owner_id` is select-granted.** Everyone viewers can tell which Shots share an author, even without names.
  `shotImageUrls` and the owner filter on walls need the column. Mitigation: accepted and documented in ADR 0032.
  A view without `owner_id` is a later option.
- **`shot_links` follows the visibility of its Shot.** Columns that PRD 4 and 5 add (`spin_id`, `board_id`,
  `board_cell_id`) will be readable by every Everyone viewer unless they are left out of the select grant.
  `techniques` and EXIF on Everyone can spoil PRD 5's Guess the Technique. Mitigation: recorded in ADR 0032 and in
  the shared notes for PRD 4 and 5 to decide per column.
- **Report abuse.** One friend could keep hiding Shots, and can report again after a restore. Accepted for about
  five invited users: the admin restores, and a per-reporter cap is added if it happens (G4).
- **The owner can count Reactions through the raw API** (one row per reactor). The PRD only forbids counts to
  non-owners; the glossary says "never counted". Mitigation: the server deduplicates. G10 offers the stricter
  definer-RPC variant.
- **`create_shot` deploy order.** New code calls the new parameter, so the migration must reach production before
  the code deploys. The old code keeps working because of the default. Mitigation: E1's PR notes the order, and
  the push follows the standing Supabase push grant.
- **Parallel work in the same files.**
  - Learn L8 (in progress) edits the lightbox and archive thumbnails.
  - PRD 4 extends the upload sheet with a Spin destination.
  - PRD 7 adds owner-only lightbox sections.
  - Mitigation: E1 starts after L8 merges. `lightboxModel` gains `viewer: 'owner' | 'other'` (E3), which PRD 7
    builds on.
- **Admin access before E4.** Between E3 and E4 there is no admin screen. Mitigation: E3 documents a two-statement
  SQL runbook for the owner (restore, or keep hidden) in `docs/engineering/data-model.md`.

### Owner gates (answer before the subtask that needs them)

**Owner approval, 2026-10-16:** "Accept every recommended option in the Spin, Community and Progress G-gate tables,
including the yaml dependency, the shot_links production change and ADR 0032. Start S1, E1 and P1 in parallel."
Every gate below is answered with its default column. G3 (ADR 0032) is approved; the ADR is still written in E3,
where visibility widens.

| # | Question | Needed by | Default if unanswered |
|---|---|---|---|
| G1 | Admin "delete" on a reported Shot: **remove from Everyone** (it stays hidden, the owner keeps it privately and can delete it), or **destroy** the row and both R2 objects through an admin delete policy? | E4 | Remove from Everyone (non-destructive, no new R2 path) |
| G2 | Show the author's name on Everyone thumbnails and in the lightbox? Mockup 02 shows names, but no public name exists. "Yes" adds a `profiles.display_name` (user-set, never the Username login id) read through a definer `author_names(shot_ids)` that returns names only for Shots the caller can read. That is subtask E3b, about 200 lines | E3 | Anonymous ("A member"); E3b not built |
| G3 | Approve ADR 0032 amending ADR 0009: the admin reads shared Shots, including hidden ones, never private ones; a report hides from Everyone only, not from boards (PRD 5) | E1 (written in E3) | Blocks E3 |
| G4 | Reports: fixed reasons (`off_topic`, `personal_or_private`, `offensive`, `other`); reporter cannot read reports back; the owner never learns who reported; reporting again after a restore is allowed (abuse accepted) | E3 | As stated |
| G5 | Everyone tab: own Shots left out (they are on My shots); tab order as mockup 02 (Everyone first, frame slots stay above) or PRD order (My first)? | E3 | Own Shots left out; mockup order; `ui-designer` confirms in the E3 spec |
| G6 | Reaction prompt copy: 6–8 short original prompts, drafted in the E5 design spec ("Great light", "Try a lower angle", …) | E5 | Owner approves the spec's list; blocks E5 merge |
| G7 | Who is admin: you run one SQL statement on production after E4 merges (`update public.profiles set is_admin = true where id = '<your id>'`). No migration hard-codes an id | E4 | Owner action; until then nobody is admin |
| G8 | "Share by default" scope: pre-select the switch for **assignment** destinations only (mockup 05 copy, "assignment shots"), leaving Spin and boards to PRD 4/5 | E2 | Assignment destinations only |
| G9 | Accept that a signed image URL already issued keeps working up to 60 minutes after unshare or hide (the row disappears at once) | E1 | Accepted, documented in ADR 0032 |
| G10 | Reactions: the owner's raw API returns one row per reactor (the server deduplicates for display), or use definer read RPCs so even the raw API cannot count? | E5 | Server-side dedupe (meets the PRD criterion; stricter variant ~80 lines) |

## 3. Context for Agents

**Required reading before implementation:**

| Category | Documents |
|---|---|
| Product | PRODUCT.md, [PRD 06](../../prd/06-community.md); PRD 04, 05, 07 for overlap (do not pre-empt them) |
| Spec | docs/superpowers/specs/2026-10-15-photo-academy-design.md §2 (Shot visibility, Reactions), §4 (read rule, new tables), §6, §7 |
| Decisions | ADR 0004, 0005, 0006, 0009, 0014, 0019, 0020, 0022 (+ 0032 once written); DL-0014, DL-0019 |
| Engineering | [practices.md](../../engineering/practices.md), [glossary.md](../../engineering/glossary.md), [data-model.md](../../engineering/data-model.md), [architecture.md](../../engineering/architecture.md) |
| Design | [visual-direction.md](../../design/visual-direction.md); mockups 02 and 05; specs [L6-wall-lightbox.md](../../design/specs/L6-wall-lightbox.md), [L5-upload-sheet.md](../../design/specs/L5-upload-sheet.md), [4.4-gear-picker.md](../../design/specs/4.4-gear-picker.md) (Me grid "arrives with Sharing") |
| Context | [shots README](../../../src/domains/shots/README.md) (note the "PRD 6 trap"), [identity README](../../../src/domains/identity/README.md) |
| Standards | AGENTS.md; [specialist-team.md](../../ai-methodology/specialist-team.md); [autonomous-execution.md](../../ai-methodology/autonomous-execution.md) |

**Skills (resolved paths):**

- `.agents/skills/supabase-migrations/SKILL.md`: migrations, column grants, definer helpers with empty
  `search_path`, policy per operation
- `.agents/skills/rls-testing/SKILL.md`: real users with the anon key; the service role only to arrange
- `.agents/skills/secure-coding/SKILL.md`: RLS, server actions, signed URLs, EXIF, user-rendered text
- `.agents/skills/nextjs-supabase-patterns/SKILL.md`: `getUser()`, Zod in every action, `server-only`, context
  `index.ts`
- `.agents/skills/ui-implementation/SKILL.md`: tokens, Lucide icons, frame slots, states, bans
- `.agents/skills/react-best-practices/SKILL.md`: server components, no waterfalls
- `.agents/skills/content-authoring/SKILL.md`: E5 prompt file shape only, not lesson rules
- `.agents/skills/e2e-verification/SKILL.md`: E6, plus manual width and keyboard checks everywhere
- `.agents/skills/code-reviewer/SKILL.md`, `.agents/skills/writing-lint-clean-markdown/SKILL.md`,
  `.agents/skills/slicing-pull-requests/SKILL.md`

**Key patterns to follow:**

- Column grants per column, re-issued in the same migration as the column: `20261015183657_create_profiles.sql`,
  data-model "Grants".
- Definer helpers in `private`, execute revoked from `public`, `anon` and `authenticated` unless a policy needs
  it. A policy that calls a helper needs `grant usage on schema private` plus execute for `authenticated`:
  data-model "Row lifecycle".
- Profile setting action with Zod and `getUser()`, and a unit test with Supabase stubbed:
  `identity/server/update-gear-profile.ts`, `tests/unit/identity/update-gear-profile.test.ts`.
- Fixed set from `content/` with a loader that names the bad file: `identity/server/gear-profiles.ts`. The content
  check runs it in `scripts/check-content.ts`.
- Signing only through `shotImageUrls`, after an RLS re-select: `shots/server/shot-urls.ts`.
- Owner filter kept on owner-only walls; Everyone queries filter `is_shared`, `not is_hidden` and
  `owner_id <> me` on top of RLS, so an admin's Everyone tab never shows hidden Shots.
- Pure UI state in `domain/` with unit tests: `shots/domain/{lightbox-model.ts,upload-sheet-model.ts}`.

**Key files:**

- `supabase/migrations/*_shots_sharing.sql` (E1), `*_share_by_default.sql` (E2), `*_everyone_and_reports.sql`
  (E3), `*_admin_review.sql` (E4), `*_reactions.sql` (E5)
- `src/domains/shots/server/{sharing.ts,everyone.ts,reports.ts,admin-review.ts,reactions.ts,reaction-prompts.ts}`
- `src/domains/shots/domain/{sharing.ts,report-reasons.ts,reactions.ts}`, `lightbox-model.ts` (`viewer`)
- `src/domains/shots/ui/{ShareSwitch,ShareBadge,EveryoneTabs,DeviceFilter,ReportControl,ReactionChips,OwnerReactions,ReportQueue}.tsx`
- `src/domains/identity/server/{update-share-by-default.ts,is-admin.ts}`
- `src/app/(app)/admin/reports/page.tsx`; Learn home strip `shots/ui/RecentlyShared.tsx` (E7)
- `content/reactions/prompts.md` (frontmatter list; no YAML dependency)
- `tests/db/{sharing,everyone,reports,admin-review,reactions}-rls.test.ts`

## 4. Learner journey

The owner asked for this section on 2026-10-16. The first real use of Learn showed missing basics, because the PRDs
were written feature-down. It is also the **PRD demo script** ([DL-0022](../../ai-methodology/decision-log.md)): at
PRD close, the owner walks it on a phone in production.

Each step says what to do on the phone, what to expect, and what changes on the laptop. Questions a user would ask
are marked:

- **[now what?]** the user doesn't know the next step;
- **[who sees?]** the user can't tell who can see something;
- **[where?]** the user can't find something.

Each step names the subtask that answers it, or says it is out of scope. Gaps the walkthrough found (J1–J11) are
listed in [§4.3](#43-gaps-found-and-where-they-went).

### 4.1 Before the demo

1. Two accounts:
   - **Anna** is the owner's own account on their phone. It is admin (G7).
   - **Ben** is a second account, on a friend's phone or a private window.
2. Anna has no shared Shots, and "Share by default" is off.
3. The laptop pass at the end uses the same two accounts at 1440 px, keyboard only.

### 4.2 Demo script

**Part A: Anna shares (phone).**

1. Anna opens a drill's assignment page and taps **Post shot**.
   - Expect: the "Share to Everyone" switch is off, with the subtitle "Friends with a Photo Academy account can
     see it. Location is always removed."
   - Raises: [who sees?] "Who is Everyone?" Answered by E1 (J1).
   - Laptop: the same sheet, as a dialog.
2. She posts with the switch off.
   - Expect: the Shot fills a frame slot with a **Private** lock badge.
   - Raises: [now what?] "Can I share it later?" Answered by E1: the badge is a toggle named "Private. Share to
     Everyone".
3. She taps the badge.
   - Expect: it turns **Shared** (globe), and a toast says "Shared. Friends see it on this assignment's Everyone
     tab."
   - Raises: [who sees?] Answered by E1 (J2).
   - Laptop: a click, with a visible focus ring.
4. She opens the Shot.
   - Expect: a share switch whose help text says viewers see "the photo and its camera settings (aperture,
     shutter, ISO, focal length). Never your location."
   - Raises: [who sees?] Answered by E1 (J3).
   - Laptop: the switch is in the side column.
5. She goes to **Me → Sharing** and turns on "Share assignment shots by default".
   - Expect: the subtitle "On: Share to Everyone starts on when you post to an assignment. Shots you already
     posted stay as they are." and the line "1 shot shared · Show it".
   - Raises: [who sees?] "Does this share my old shots?" Answered by E2 (J4, J5).
6. She taps **Show it**.
   - Expect: My shots opens with the **Shared** filter on, showing one Shot.
   - Raises: [where?] Answered by E1 (J5).
7. She opens the upload sheet again.
   - Expect: for an assignment destination, the switch is already on.
   - Answered by E2 (G8).

**Part B: Ben finds it (phone).**

1. Ben opens Learn home.
   - Expect: a "Recently shared by friends" strip with Anna's Shot. There is no name unless G2 says yes.
   - Raises: [where?] "Where are my friends' shots?" Answered by E7 (J8).
   - Laptop: the strip is in the main column.
2. He opens the lesson for that drill.
   - Expect: "See what friends shot (1)" in the drill section.
   - Raises: [where?] Answered by E3 (J9).
   - Laptop: the link is in the right rail.
3. He taps the link and lands on the assignment's **Everyone** tab.
   - Expect: Anna's Shot is there and his own Shots are not. The help text says "Shared by friends. Your shots
     are under My shots." The All / Camera / Phone segment wraps at 390 px.
   - Raises: [who sees?] Answered by E3 (G5).
4. He switches the filter between Phone and Camera.
   - Expect: the list filters by device. Answered by E3.
5. He opens Anna's Shot.
   - Expect: "Shot by a member", the EXIF, "Try this drill", the Reaction chips and Report. There is no share
     switch, no delete and no self-check.
   - Raises: [now what?] Answered by E3.
6. He taps **Great light**.
   - Expect: the chip is pressed, with the help text "Only the photographer sees this, never with your name."
     Tapping again retracts it. He taps once more to leave it on.
   - Raises: [who sees?] Answered by E5.
7. He looks for a way to comment.
   - Expect: there is none. Free-text comments are out of scope (PRD 6).

**Part C: Anna sees the feedback (phone).**

1. Anna opens her wall or My shots.
   - Expect: a **Feedback** marker on the Shot, with no count. There is no notification: push notifications are
     rejected in spec §11.
   - Raises: [where?] "Did anyone react?" Answered by E5 (J6).
2. She opens the Shot.
   - Expect: "Feedback on this shot: Great light", and "Only you see feedback. Names are never shown." There is no
     name and no count.
   - Answered by E5.

**Part D: Unshare (phone, both accounts).**

1. Anna unshares from the thumbnail.
   - Expect: the toast "Removed from Everyone. Anyone who has it open right now may still see it for up to an
     hour."
   - Raises: [who sees?] Answered by E1 (J2, G9).
2. Ben reloads the Shot's lightbox.
   - Expect: "This shot is no longer shared", with a link back. The Shot is gone from Everyone and from the home
     strip. Ben can no longer see his Reaction, but Anna still can.
   - Answered by E3 and E5 (J10).

**Part E: Report and review (phone, both accounts).**

1. Anna shares the Shot again. Ben opens it and taps **Report**.
   - Expect: a dialog with reasons and the text "Only the admin sees reports. The photographer isn't told who
     reported." After he confirms, a toast appears and the Shot leaves his Everyone tab.
   - Raises: [who sees?] Answered by E3.
2. Anna looks at her Shot.
   - Expect: "Hidden from Everyone after a report". The share switch can only be turned off (never on), with
     "An admin will look at it. You can keep it private or delete it."
   - Raises: [now what?] Answered by E3 (J7).
3. Anna, as admin, opens **Me**.
   - Expect: "Review reports (1)".
   - Raises: [where?] Answered by E4 (J11).
4. She opens the queue.
   - Expect: the reason is shown and the reporter is not.
   - She taps **Restore**, and the Shot is back on Ben's Everyone tab.
   - Then she reports and reviews again with **Remove**: the Shot stays hidden, and Anna still has it privately.
   - Answered by E4 (G1). Why a Shot was removed is not explained to its owner (out of scope: no notifications).
5. Anna deletes a shared Shot.
   - Expect: the confirm says "It will also leave Everyone".
   - Answered by L8 and E1.

**Part F: Laptop pass.**

1. Repeat Part B steps 1–6 and Part E steps 3–4 on the laptop with the keyboard only. Check the focus order,
   visible focus, and the Escape key in the dialogs.

**Out of scope, seen during the demo:** comments (Part B step 7), notifications (Part C step 1), why a Shot was removed (Part E step 4), and counts
of Reactions.

### 4.3 Gaps found and where they went

| Gap | Fix | Subtask |
|---|---|---|
| J1 Audience unclear on the share switch | Subtitle names who sees it and that location is removed | E1 |
| J2 No confirmation after a one-tap share or unshare | Toasts, including the honest "up to an hour" line on unshare | E1 |
| J3 What viewers see is unclear | Switch help text listing what is visible | E1 |
| J4 Share by default looks retroactive | Subtitle "applies to new shots" | E2 |
| J5 Can't find all my shared Shots | Shared filter on My shots; count and link on Me | E1, E2 |
| J6 No sign that a Reaction arrived | "Feedback" marker on own thumbnails (a flag, no count) | E5 |
| J7 Hidden Shot leaves the owner stuck | Off-only switch with a reason and the next steps | E3 |
| J8 Everyone is undiscoverable | "Recently shared by friends" strip on Learn home | **E7 (new)** |
| J9 Lessons don't point to friends' Shots | "See what friends shot (N)" link in the lesson rail | E3 |
| J10 Bare 404 when a Shot stops being shared | "No longer shared" state in the lightbox | E3 |
| J11 The admin can't tell there are reports | Open-report count on the admin's Me link | E4 |

Out of scope and confirmed by the walkthrough: free-text comments, notifications (push or in-app), telling the
owner why a Shot was removed, and Reaction counts.

## 5. Subtasks

### E1 — Share toggle on own Shots (nobody else can read yet)

**What:**

- **Migration `shots_sharing`** (new; never edit `20261016054504_shots.sql`):
  - `alter table public.shots add column is_shared boolean not null default false, add column is_hidden boolean not null default false`.
  - Grants: `select (is_shared, is_hidden)`, `insert (is_shared)` and `update (is_shared)` to `authenticated`.
    Nothing on `is_hidden` beyond select. Nothing to `anon`.
  - Policy `shots: owner updates sharing`: for update to `authenticated`, `using` and `with check`
    `owner_id = (select auth.uid())`.
  - `drop function public.create_shot(uuid, text, timestamptz, numeric, text, int, numeric, text, jsonb)`, then
    recreate it with `p_is_shared boolean default false` before `p_links`. Keep it `security invoker`, keep the
    body, and insert `is_shared`. Re-issue the revoke from `public` and `anon` and the grant to `authenticated`.
  - **Cap-trigger hardening (Learn L3 LOW).** `private.enforce_shot_quota`, `enforce_link_limit` and
    `enforce_upload_grant_limit` return early, leaving the insert to RLS, when the row's owner or user is not
    `auth.uid()` and the caller is `authenticated`. The service role still gets the cap.
- **Server:**
  - `shots/server/sharing.ts`: `setShotShared(prev, formData)` (`'use server'`). It checks `instanceof FormData`,
    Zod `{ shotId: uuid, shared: boolean }`, `getUser()`, then an update with `.eq('owner_id', user.id)` on top of
    RLS, then `revalidatePath`. Results: `ok`, `not_found` when 0 rows, `unauthenticated` or `server_error`.
  - `confirmSchema` gains `isShared: z.boolean().default(false)`, passed to `create_shot` as `p_is_shared`.
  - Wall and detail queries select `is_shared` and `is_hidden`.
- **Client:** the queue item gains optional `isShared`. Items already in IndexedDB without it post private.
- **UI:**
  - Upload sheet: "Share to Everyone" switch, off, with the subtitle from mockup 02.
  - Lightbox (own Shot): share switch, plus "Hidden from Everyone while a report is reviewed" when `is_hidden`.
  - Own thumbnails on the assignment wall, the lesson wall and the My shots archive: a Shared or Private badge
    with a one-tap toggle (Lucide `Globe` / `Lock`). These are progressive-enhancement forms that work without
    JS.
  - Pure `shots/domain/sharing.ts` holds the labels and the next state.
- **Tests:** update `tests/db/shots-rls.test.ts` lines 25 and 141, which assert that no share column exists.

**Verify:** `./run db:reset && ./run test:db && ./run checks`

**Required skills:** Database & RLS, Implementation, Test Generation, Security Review, Code Review, Design.
Skill files: `.agents/skills/supabase-migrations/SKILL.md`, `.agents/skills/rls-testing/SKILL.md`,
`.agents/skills/secure-coding/SKILL.md`, `.agents/skills/nextjs-supabase-patterns/SKILL.md`,
`.agents/skills/ui-implementation/SKILL.md`.

**Agent:** supabase-migration-engineer (migration, grants, `create_shot`, triggers), then implementer (action, sheet,
badges; precedent `identity/server/update-gear-profile.ts` and L8's delete action); security-auditor at review

**Branch:** `feat/share-toggle`

**Base:** `main` after Learn **L8** merges (same lightbox and archive files)

**Status:** merged — #81

**Acceptance criteria:**

- [x] A new Shot is private: `create_shot` without `p_is_shared` stores `is_shared = false` (PRD: "defaults to
  private")
- [x] The upload sheet switch is off; ticking it posts the Shot shared; a queued item with no `isShared` field posts
  private
- [x] One tap on an own thumbnail or the lightbox switch flips `is_shared`, and the badge reflects it after the
  action
- [x] RLS: the owner updates `is_shared`; updating `is_hidden`, `aperture`, `owner_id` or any other column gives
  `42501` and leaves the row unchanged; another user's update affects 0 rows; signed out gets `42501`
- [x] RLS: a shared Shot is still **not** readable by another user in E1 (no row, no signed URL, `shotDetail`
  `null`), because the read policy arrives in E3
- [x] Cap triggers: inserting a Shot or link with a foreign owner id gives `42501` (RLS), never `53400`; the service
  role still hits the caps
- [x] `create_shot` retry stays idempotent; the first `is_shared` value wins
- [x] Journey ([§4](#4-learner-journey)):
  - the sheet switch subtitle names the audience and says location is always removed (J1);
  - share and unshare show toasts, and the unshare toast says an open copy may stay visible for up to an hour (J2, G9);
  - the lightbox switch help text lists what viewers see (J3);
  - My shots has a **Shared** filter (J5);
  - L8's delete confirm adds "It will also leave Everyone" for a shared Shot.
- [x] Tests pass: `tests/db/sharing-rls.test.ts`, updated `shots-rls.test.ts`, `create-shot.test.ts`;
  `tests/unit/shots/{sharing,set-shot-shared,uploads}.test.ts`

**Design spec:** `docs/design/specs/E1-share-toggle.md`, from mockup 02 (badges, lightbox switch, sheet switch) and
the L5 and L6 specs

**Docs to update (ADR 0015):**

- `docs/engineering/data-model.md`: columns, grants, update policy, new `create_shot` signature, trigger change
- `src/domains/shots/README.md`: `setShotShared`; rules (share via column grant; `is_hidden` never user-writable)
- DL-0035
- [PRD 06](../../prd/06-community.md) checkbox evidence

**Context pointers:** PRD 06 user story 1; ADR 0009; ADR 0020 (confirm contract); mockup 02 lines around the badges
and switches; Learn L3 "findings not acted on"

**Testing requirements:**

- Positive: the owner shares and unshares; upload with `isShared: true`
- Negative:
  - another user's toggle;
  - an owner writing `is_hidden` or EXIF;
  - a forged `owner_id` in the form;
  - `shared` not a boolean;
  - signed out;
  - a body with extra keys.
- Red first: the columns, the policy and the `p_is_shared` parameter do not exist; `setShotShared` is not exported
- RLS: `shots` (update path); `create_shot`; triggers with a foreign owner
- E2E: none (E6)
- Contract (shots ↔ database, and client queue ↔ confirm route):
  - `confirmUpload` calls `create_shot` with `p_is_shared`. `create-shot.test.ts` pins the database signature and default, and `uploads.test.ts` asserts the RPC arguments;
  - a queue item without `isShared` reaches `confirmSchema` as `false`. `uploads.test.ts` parses a pre-E1 queue body;
  - the My shots `shared=1` filter passes through L8's `parseArchiveFilters` allow-list. `archive.test.ts` covers it.

**Security considerations:**

- The column grant is the only gate on what an owner can change; check it with `\dp`-style inspection in review
- The server never trusts a client `owner_id`; the update is keyed on the session user plus RLS
- The confirm route still never sets anything but `is_shared`; `is_hidden` is not in `confirmSchema`
- The trigger early return must not open a path past the caps for the owner's own rows

---

### E2 — Share by default (Me setting)

**What:**

- Migration `share_by_default`: `profiles.share_by_default boolean not null default false`, with `select` and
  `update (share_by_default)` granted to `authenticated` in the same migration. No `revoke all`, so other columns'
  grants stay.
- `identity/server/update-share-by-default.ts`, a server action: `FormData`, Zod boolean, `getUser()`, own row.
  `currentShareByDefault()` is exported from `@/domains/identity`.
- Me page: a "Sharing" section with the switch "Share assignment shots by default" and the subtitle "Off: new shots
  stay private until you share them" (mockup 05). This brings in the two-column Me grid that the 4.4 spec deferred.
- The `(app)` layout passes `shareByDefault` to `UploadSheet`, which pre-selects the switch when the destination is
  an assignment (G8).
- Changing the setting never changes Shots that already exist or are queued.

**Verify:** `./run db:reset && ./run test:db && ./run checks`

**Required skills:** Database & RLS, Implementation, Test Generation, Design.
Skill files: `.agents/skills/supabase-migrations/SKILL.md`, `.agents/skills/rls-testing/SKILL.md`,
`.agents/skills/nextjs-supabase-patterns/SKILL.md`, `.agents/skills/ui-implementation/SKILL.md`.

**Agent:** supabase-migration-engineer (column and grants), then implementer (precedent
`identity/server/update-gear-profile.ts` and the 4.5 appearance section)

**Branch:** `feat/share-by-default`

**Base:** E1 (the sheet switch exists)

**Status:** merged (#89)

**Acceptance criteria:**

- [x] With the setting on, the upload sheet opens with "Share to Everyone" on for an assignment destination; with it
  off (the default), off (PRD: "unless profile default is on")
- [x] The switch state at the moment of posting is what gets stored, even if the setting changes while the item is
  queued
- [x] RLS: the owner reads and updates `share_by_default`; another user cannot read or update it; signed out cannot
- [x] `select('*')` on own profile still works (column grant present)
- [ ] Journey ([§4](#4-learner-journey)):
  - the setting's subtitle says it applies to new shots only (J4);
  - the Sharing section shows "N shots shared · Show them", linking to the My shots Shared filter (J5).
- [x] Tests pass: `tests/db/profiles-rls.test.ts` (extended); `tests/unit/identity/update-share-by-default.test.ts`;
  `tests/unit/shots/upload-sheet-model.test.ts` (preselect)

**Design spec:** `docs/design/specs/E2-share-by-default.md`, from mockup 05 "Sharing" and the 4.4 and 4.5 specs

**Docs to update (ADR 0015):** `data-model.md` (profiles column and grant); `src/domains/identity/README.md`
(export, column)

**Context pointers:** PRD 06 user story 2; mockup 05; DL-0009 (column grants)

**Testing requirements:**

- Positive: on and off round-trip; preselect
- Negative: another user's row; non-boolean input; forged `is_admin` field ignored
- Red first: no column, no action, no preselect prop
- RLS: `profiles`
- E2E: none
- Contract (identity ↔ shots): `currentShareByDefault()` from `@/domains/identity` feeds the `UploadSheet` prop `shareByDefault`. `update-share-by-default.test.ts` pins the identity side, `upload-sheet-model.test.ts` pins the preselect, and `profiles-rls.test.ts` pins the column grant behind `select('*')`.

**Security considerations:**

- Never derive `is_shared` on the server from this setting (rejected alternative)
- The update grant lists `share_by_default` only; `is_admin` (E4) is never updatable

---

### E3 — Everyone tab, device filter and reports (visibility goes live with moderation)

**What:**

- **Migration `everyone_and_reports`:**
  - Policy `shots: everyone reads shared`: for select to `authenticated` using `is_shared and not is_hidden`.
    It uses only `shots` columns, with no subquery on `shot_links`, so it does not recurse.
  - The `public.reports` table:
    - columns `id uuid pk default gen_random_uuid()`, `shot_id` (FK to shots, on delete cascade) and
      `reporter_id` (default `auth.uid()`, FK to `auth.users`, on delete cascade);
    - `reason text not null`, checked to be one of the G4 enum;
    - `created_at timestamptz not null default now()`, `resolved_at timestamptz null`, and `resolution text null`
      checked to be `restored` or `removed`;
    - a partial unique index on `(shot_id, reporter_id)` where `resolved_at is null`.
  - Policy `reports: reporter inserts on Everyone shots`, with check:
    - `reporter_id = (select auth.uid())`;
    - `exists (select 1 from public.shots s where s.id = shot_id and s.is_shared and not s.is_hidden and s.owner_id <> (select auth.uid()))`.
  - Grants: `insert (shot_id, reason)` only. No select, update or delete grant yet (E4 adds the admin's read).
  - Trigger `after insert on reports`: `private.hide_reported_shot()` (definer, `search_path = ''`, execute revoked)
    sets `shots.is_hidden = true` for `new.shot_id`.
- **Server:**
  - `shots/server/everyone.ts`, `everyoneWall(assignmentSlug, device)`. Join `shot_links` to `shots` for the slug,
    with `.eq('is_shared', true).eq('is_hidden', false).neq('owner_id', user.id)` on top of RLS. Filter
    `device_type` when `device` is `camera` or `phone`. Order newest first. Signed thumbs come through
    `shotImageUrls`. Signed out returns `[]`.
  - `shots/server/reports.ts`, `reportShot(prev, formData)`: Zod `{ shotId: uuid, reason: enum }`, `getUser()`,
    then insert. As shipped, a repeat report gets `42501` (the first one hid the Shot), which maps to `gone` ("no
    longer on Everyone"); `23505` stays "already reported", reachable only if a Shot is un-hidden while its report is
    open. `everyoneWall` items also carry `deviceType`, `aperture`, `shutter` and `focalMm` for the settings caption.
- **Domain:**
  - `lightboxModel` gains `viewer: 'owner' | 'other'`, from `owner_id === user.id`.
  - For `other`: the label is "Shot by a member" (or the G2 name), with no share switch, no delete, no self-check
    and no technique editing. EXIF is shown, back goes to the Everyone tab, and there is a Report control.
  - A Shot the viewer cannot read renders "This shot is no longer shared" with HTTP 200 (not `notFound()`), so it
    can carry the Back link. The owner's share switch for a hidden Shot can only be turned off (not "disabled"), so
    "You can keep it private" is true.
  - `shots/domain/report-reasons.ts` holds the reasons and their labels.
- **UI:**
  - On the assignment wall, frame slots (own) stay as they are. Below them are "Everyone" and "My shots" tabs
    (G5), held in the URL as `?view=everyone&device=camera|phone` so they survive a reload and work without JS.
  - The All / Camera / Phone segment shows on Everyone.
  - Empty state: "No one has shared a shot here yet."
  - The report control is a native `<dialog>` with radio reasons, confirm, then a toast "Reported. It's hidden
    while an admin looks."
- **Runbook (until E4):** two SQL statements in `data-model.md` for the owner to restore or keep a reported Shot
  hidden.
- **ADR 0032** written here, with its row in the ADR README.

**Verify:** `./run db:reset && ./run test:db && ./run checks`

**Required skills:** Database & RLS, Implementation, Test Generation, Security Review, Code Review, Design,
Documentation.
Skill files: `.agents/skills/supabase-migrations/SKILL.md`, `.agents/skills/rls-testing/SKILL.md`,
`.agents/skills/secure-coding/SKILL.md`, `.agents/skills/nextjs-supabase-patterns/SKILL.md`,
`.agents/skills/ui-implementation/SKILL.md`, `.agents/skills/react-best-practices/SKILL.md`.

**Agent:** supabase-migration-engineer (policy, `reports`, trigger), then implementer (queries, lightbox model,
tabs; precedent `assignmentWall` and `Wall`); security-auditor at review; technical-writer for ADR 0032

**Branch:** `feat/everyone-wall`

**Base:** E1 (E2 not required)

**Status:** merged (#97)

**Acceptance criteria:**

- [x] **RLS: a private Shot never leaks.** For another user, a private Shot gives no `shots` row, no `shot_links`
  row, `[]` from `shotImageUrls` and `null` from `shotDetail`. That covers no row, no signed URL and no EXIF
  (PRD: "private shots never in Everyone").
- [x] RLS: a shared, not-hidden Shot is readable by another signed-in user (row, links, signed thumb, EXIF), and
  not by `anon`.
- [x] RLS: a hidden Shot is readable by its owner only in E3; the admin's read arrives in E4 (PRD: "hidden shots
  visible only to owner and admin").
- [x] Share and unshare show on the Everyone tab on the next load: unshared means no row for others (PRD: "one
  tap and reflected on Everyone tab").
- [x] Reporting hides the Shot from Everyone for every user at once, the reporter included (PRD: "reported shot
  disappears").
- [x] Reports cannot be made on your own Shot, on a private Shot or on a hidden Shot (RLS `42501`), and the same
  reporter cannot report twice while a report is open (`23505`).
- [x] No role but the trigger can set `is_hidden`. Reporters and owners cannot read `reports` (`[]` or `42501`).
- [x] The device segment filters by `device_type`. Own Shots are not on the Everyone tab (G5).
- [x] The lightbox for another user's Shot shows EXIF and Report, and no share switch, delete or self-check. For
  an own Shot it is unchanged (PRD: "see others' EXIF settings").
- [x] **No GPS re-verified:** the Everyone row as served has only whitelisted columns (`select('*')` keys
  asserted), and there is no new EXIF field.
- [x] Journey ([§4](#4-learner-journey)):
  - a reported own Shot shows "Hidden from Everyone after a report", and its share switch can only be turned off (never on), with "An admin will look at it. You can keep it private or delete it." (J7);
  - the lesson rail and the drill section link "See what friends shot (N)" to the Everyone tab (J9);
  - a lightbox for a Shot the viewer cannot read shows "This shot is no longer shared" with a link back (J10);
  - the Everyone tab help text points own Shots to My shots;
  - the other-viewer lightbox links "Try this drill";
  - the report dialog says "Only the admin sees reports. The photographer isn't told who reported."
- [x] Tests pass: `tests/db/{everyone,reports}-rls.test.ts`, updated `walls-rls.test.ts`;
  `tests/unit/shots/{everyone-wall,report-shot,lightbox-model,report-reasons}.test.ts`.

**Design spec:** `docs/design/specs/E3-everyone-wall.md`, from mockup 02 (tabs, segment, captions without names
unless G2) and the L6 spec. It adds the report dialog, the empty states and the other-viewer lightbox, none of
which is in a mockup.

**Docs to update (ADR 0015):**

- ADR 0032 and its README row
- `data-model.md`: policy, `reports`, trigger, runbook
- `src/domains/shots/README.md`: replace the "PRD 6 trap" with the owner-aware rule; new exports
- `glossary.md`: **Everyone**, **Report**
- DL-0038
- spec §4 (the read rule now built)

**Context pointers:** PRD 06 stories 3–5; ADR 0009; spec §4 read rule; shots README "PRD 6 trap"; L6 spec

**Testing requirements:**

- Positive: user B sees A's shared Shot on the Everyone tab and in the lightbox with EXIF; B reports it; it is gone
  for B and C
- Negative:
  - B on A's private Shot (row, links, URL, detail);
  - B reports a private, hidden or own Shot;
  - a double report;
  - `anon`;
  - a bad reason;
  - a forged `reporter_id`;
  - A trying to clear `is_hidden`.
- Red first: no read policy (B gets `[]`), no `reports` table, no `everyoneWall` or `viewer`
- RLS: `shots`, `shot_links` (follows), `reports`; signing through `shotImageUrls` as B
- E2E: none (E6)
- Contract: **this is the share-visibility seam**:
  - **RLS policy ↔ walls, lightbox and signed URLs.** `everyoneWall`, `shotDetail` and `shotImageUrls` see exactly the Shots the policies allow, and no more. `everyone-rls.test.ts` asserts the database side (rows as B, A, admin and anon). `walls-rls.test.ts` drives the server functions as B against the real stack, so the app side is signed through RLS, not stubbed. The same private and hidden fixtures are used in both;
  - **report trigger ↔ Everyone filter.** `reports-rls.test.ts` inserts a report as B, then asserts that C's `everyoneWall` and `shotImageUrls` return nothing for that Shot;
  - **shots ↔ learning.** The lesson rail count comes from a new `everyoneCount(assignmentSlug)` export of `@/domains/shots`, called by the lesson route, never a `shots/server` import. A unit test pins it, and the route test asserts the link;
  - **`lightboxModel.viewer` ↔ PRD 7.** `lightbox-model.test.ts` pins that every owner-only field is absent for `other`.

**Security considerations:**

- This PR is the visibility change. `security-auditor` reviews the policy, the trigger, the grants and every query
  that drops the owner filter. Only `everyoneWall` and `shotDetail` may read other users' rows.
- `deleteShot` keeps its owner filter: a reader must never remove the owner's objects (test it)
- `reports.reporter_id` is never exposed to the owner or the reporter
- The trigger is definer: an empty `search_path`, a fully qualified table and execute revoked
- `from` in the lightbox stays allow-listed to the Shot's own walls (no open redirect)

---

### E3b — Author names on Everyone (only if G2 = yes)

**What:**

- `profiles.display_name text null`, checked to 1–30 characters with no control characters. It gets `select` and
  `update` grants, and a Me field.
- `public.author_names(p_shot_ids uuid[])` is a `stable security definer` function with `search_path = ''`. It
  returns `(shot_id, display_name)` only for ids the caller can read under the `shots` policies, re-checked inside
  as `is_shared and not is_hidden`, or own. It never returns the Username, `home_timezone` or other columns.
- The Everyone thumb captions and the other-viewer lightbox show the name, or "A member" when it is null.

**Verify:** `./run db:reset && ./run test:db && ./run checks`

**Required skills:** Database & RLS, Implementation, Test Generation, Security Review, Design.
Skill files: as E3.

**Agent:** supabase-migration-engineer, then implementer; security-auditor at review

**Branch:** `feat/everyone-author-names` · **Base:** E3 · **Status:** not started (conditional on G2)

**Acceptance criteria:**

- [ ] The function returns nothing for a private or hidden Shot of another user, nothing to `anon`, and only the
  two columns
- [ ] Names render as text (no HTML); there is no name for a null
- [ ] Tests pass: `tests/db/author-names.test.ts`; unit test for the caption model

**Design spec:** `docs/design/specs/E3b-author-names.md` · **Docs to update (ADR 0015):** data-model, identity
README, DL-0038 superseded by a new entry

**Context pointers:** spec §4 `home_timezone` note; mockup 02 captions

**Testing requirements:**

- RLS positive and negative as above; red first: the function does not exist
- Contract (database ↔ shots ↔ identity): `author_names` returns `(shot_id, display_name)` and nothing else. `author-names.test.ts` asserts the column set and the visibility rule, and the caption-model unit test asserts a `null` name renders "A member"

**Security considerations:** a definer function that crosses users, so it re-checks visibility itself; a
user-supplied name is rendered by React as text only

---

### E4 — Admin review: restore or remove

**What:**

- **Migration `admin_review`:**
  - `profiles.is_admin boolean not null default false`, with a select grant and no update grant.
  - `private.is_admin()`: `stable security definer`, `search_path = ''`, returns
    `coalesce((select is_admin from public.profiles where id = (select auth.uid())), false)`.
    Execute goes to `authenticated`; there is no `grant usage on schema private` (policies are stored parsed, so
    execute is enough, DL-0036).
  - Policy `shots: admin reads shared`: for select using `is_shared and (select private.is_admin())`.
  - Policy `reports: admin reads`: using `(select private.is_admin())` and the Report's Shot is shared (narrower
    than first planned: a Shot made private leaves the queue), with `select (id, shot_id, reason, created_at,
    resolved_at, resolution)`. There is no grant on `reporter_id`.
  - `public.resolve_shot_reports(p_shot_id uuid, p_action text)`: `security definer`, `search_path = ''`. It raises
    `42501` unless `private.is_admin()`, then `22023` for a bad action, then `P0002` when the Shot is not shared.
    `restored` clears `is_hidden`; `removed` keeps it hidden (G1 default).
    Either way, every open report on the Shot gets `resolved_at = now()` and the resolution. Execute is revoked from
    `public` and `anon` and granted to `authenticated`. This is the first public definer function, recorded in
    ADR 0032.
  - If G1 = destroy: add policy `shots: admin deletes reported`, using
    `is_shared and is_hidden and private.is_admin()`, plus `adminDeleteShot`, a sibling of `deleteShot`, so the
    owner filter in `deleteShot` stays.
- **Identity:** `isAdmin()` reads the own row, and the Me page shows "Review reports" for admins only.
- **Shots:**
  - `server/admin-review.ts` (`server-only`): `reportQueue()` lists open reports grouped by Shot, with signed thumbs
    and reasons; `openReportCount()` is the Me count (Shots awaiting review).
  - `server/admin-review-action.ts` (`'use server'`): `resolveShotReports(prev, formData)` takes Zod
    `{ shotId, action }`. The reads and the action are separate modules, so the public endpoint is not mixed with
    server-only reads.
  - `ui/ReportQueue.tsx` and `ui/ReviewReportsLink.tsx`.
- **Route:** `src/app/(app)/admin/reports/page.tsx` stays thin and calls `notFound()` for non-admins. The access
  control is RLS plus the RPC check, not the page.
- **Owner action G7** after merge.

**Verify:** `./run db:reset && ./run test:db && ./run checks`

**Required skills:** Database & RLS, Implementation, Test Generation, Security Review, Code Review, Design.
Skill files: `.agents/skills/supabase-migrations/SKILL.md`, `.agents/skills/rls-testing/SKILL.md`,
`.agents/skills/secure-coding/SKILL.md`, `.agents/skills/nextjs-supabase-patterns/SKILL.md`,
`.agents/skills/ui-implementation/SKILL.md`.

**Agent:** supabase-migration-engineer (helper, policies, RPC), then implementer (queue page; precedent the L8
archive page); security-auditor at review

**Branch:** `feat/community-admin-review` · **Base:** E3 · **Status:** merged (#102)

**Acceptance criteria:**

- [x] RLS: the admin reads shared Shots including hidden ones (row, signed thumb). The admin **cannot** read a
  private, never-shared Shot (no row, no URL, `shotDetail` `null`). Non-admins still cannot read hidden Shots
  (PRD: "hidden shots visible only to owner and admin").
- [x] Restore: the Shot is back on Everyone for everyone, and its reports are resolved. Remove: it stays off
  Everyone, the owner still has it privately, and its reports are resolved (PRD: "admin reviews reports: restore
  or delete", per G1).
- [x] A non-admin calling `resolve_shot_reports` gets `42501`; a user cannot set `is_admin` on themselves (`42501`).
- [x] The admin reads report reasons but never `reporter_id` (`42501` on select).
- [x] The admin's Everyone tab still hides hidden Shots (app filter, tested).
- [ ] `/admin/reports` is a 404 for a non-admin; keyboard path and both widths verified.
- [ ] Journey ([§4](#4-learner-journey)): the admin's Me link shows the number of Shots with open reports (the rows the queue shows; design spec decision). It is visible only to admins, from the RLS-gated report read (J11)
- [x] Tests pass: `tests/db/admin-review-rls.test.ts`, extended `profiles-rls.test.ts`;
  `tests/unit/shots/admin-review.test.ts`; `tests/unit/identity/is-admin.test.ts`.

**Design spec:** `docs/design/specs/E4-admin-review.md` (no mockup; list of reported Shots, reason, Restore and
Remove with confirm)

**Docs to update (ADR 0015):** `data-model.md` (column, helper, policies, RPC; runbook replaced); shots and
identity READMEs; DL-0036; architecture.md (admin route)

**Context pointers:** PRD 06 story 6; spec §4 `profiles.is_admin`; data-model "Row lifecycle" (private schema
grants)

**Testing requirements:**

- Positive: the admin restores and removes
- Negative:
  - a non-admin RPC call;
  - a self-promotion update;
  - the admin on a private Shot;
  - the admin selecting `reporter_id`;
  - a bad action value;
  - signed out.
- Red first: no column, helper, policies or RPC
- RLS: `shots`, `reports`, `profiles`; the RPC as admin and non-admin (test users are arranged as admin through
  the service role, then queried with the anon key)
- E2E: none
- Contract (identity ↔ database ↔ shots):
  - `isAdmin()` (identity) and `private.is_admin()` (RLS) read the same `profiles.is_admin`. `is-admin.test.ts` pins the app side, and `admin-review-rls.test.ts` pins the database side, using the same arranged admin user;
  - the result codes of `resolve_shot_reports` (`42501`, unknown action) map to action results. `admin-review.test.ts` stubs each code, and the RLS test produces each code for real.

**Security considerations:**

- `private.is_admin()` reads `profiles` as definer. It must not recurse with the `profiles` policies, and must
  return `false` for `anon`.
- The admin never reads private Shots. This is the main promise of ADR 0032, and an auditor must check it.
- No service role. A destructive G1 path stays within the admin's own RLS and R2 credentials, never the
  service-role key.

---

### E5 — Reactions (owner-only, never counted, never named)

**What:**

- **Content:** `content/reactions/prompts.md`, with a frontmatter list of `{ key, label }`. There are 6–8 prompts
  in original text (G6). `shots/server/reaction-prompts.ts` loads and Zod-validates it, with an error that names
  the file (precedent `gear-profiles.ts`), and `scripts/check-content.ts` runs it.
- **Migration `reactions`:**
  - The `public.reactions` table:
    - `shot_id` (FK to shots, on delete cascade);
    - `reactor_id uuid not null default auth.uid()`, FK to `auth.users`, on delete cascade;
    - `prompt_key text not null`, checked as `^[a-z0-9]+(-[a-z0-9]+)*$` and at most 50 characters;
    - `created_at timestamptz not null default now()`;
    - primary key `(shot_id, reactor_id, prompt_key)`.
  - Select policies:
    - `reactions: reactor reads own on Everyone shots`: `reactor_id = (select auth.uid()) and exists (select 1 from public.shots s where s.id = shot_id and s.is_shared and not s.is_hidden)`;
    - `reactions: shot owner reads`: `exists (select 1 from public.shots s where s.id = shot_id and s.owner_id = (select auth.uid()))`.
  - Insert policy, with check: `reactor_id = (select auth.uid())` and the Shot is shared, not hidden and not own.
  - Delete policy: `reactor_id = (select auth.uid())`.
  - Grants: `revoke all` on this new table, then `select (shot_id, prompt_key)`, `insert (shot_id, prompt_key)` and
    `delete`. There is no grant on `reactor_id` or `created_at`.
- **Server:**
  - `shots/server/reactions.ts`, `toggleReaction(prev, formData)`: Zod `{ shotId, promptKey, on }`, where the key
    must be in the loaded set and `on` is `1` (set) or `0` (retract), the state the viewer wants, so a retry or
    double tap is safe (added in the E5 design spec; the Blueprint named only `{ shotId, promptKey }`). It inserts
    with `return=minimal`; `23505` means it is already set. Retract deletes on `(shot_id, prompt_key)`; after an
    unshare or hide it removes nothing, without an error (DL-0037).
  - `myReactions(shotId)` is the viewer's own keys.
  - `ownerReactions(shotId)` is the distinct keys on an own Shot, mapped to labels in prompt-file order. Unknown keys
    are dropped (G10 default).
  - `ownReactedShotIds(shotIds)` is the set of own Shot ids with any Reaction, for the Feedback marker (J6).
- **UI:**
  - Other-viewer lightbox: `ReactionChips`, toggle buttons with `aria-pressed`, no counts.
  - Own lightbox: `OwnerReactions`, "Feedback on this shot", a list of prompts with no counts and no names. The
    section is not rendered when there is no feedback.
  - Own thumbnail grids (My shots, the assignment My shots tab, the lesson's own wall, not frame slots): a
    "Feedback" marker, a yes/no with no count (J6).
  - Walls show no reaction data to anyone.

**Verify:** `./run db:reset && ./run test:db && ./run checks`

**Required skills:** Database & RLS, Implementation, Test Generation, Security Review, Code Review, Design, Content
(prompt file shape).
Skill files: `.agents/skills/supabase-migrations/SKILL.md`, `.agents/skills/rls-testing/SKILL.md`,
`.agents/skills/secure-coding/SKILL.md`, `.agents/skills/nextjs-supabase-patterns/SKILL.md`,
`.agents/skills/ui-implementation/SKILL.md`, `.agents/skills/content-authoring/SKILL.md`.

**Agent:** supabase-migration-engineer (table, policies, column grants), then implementer (loader, action, chips;
precedent `gear-profiles.ts`, `setShotShared`); security-auditor at review

**Branch:** `feat/community-reactions` · **Base:** E3 (parallel with E4) · **Status:** merged — #101

**Acceptance criteria:**

- [x] RLS: a Reaction is readable by the Shot's owner and by its reactor only. Other users get `[]`, and walls
  return no reaction rows (PRD).
- [x] RLS: the owner selecting `reactor_id` or `created_at` gets `42501`. The owner's select of `prompt_key`
  works, which proves policies may reference a column that is not granted (the risk in §2).
- [x] No response to a non-owner contains a count. `ownerReactions` returns distinct prompts.
- [x] A Reaction cannot be added to a private Shot, a hidden Shot or my own Shot (`42501`), nor with a key outside
  the set (action) or a malformed key (DB check) (PRD).
- [x] Unsharing or hiding the Shot makes the reactor's own Reactions unreadable to them, while the owner still sees
  them (PRD).
- [x] A reactor can retract their own Reaction and cannot delete anyone else's.
- [x] The content check fails on a duplicate key or a missing label, naming the file.
- [x] Journey ([§4](#4-learner-journey)): own thumbnails with any Reaction show a "Feedback" marker, a yes/no flag with no count (J6). The owner's section says "Only you see feedback. Names are never shown." The viewer's chips say "Only the photographer sees this, never with your name."
- [x] Tests pass: `tests/db/reactions-rls.test.ts`;
  `tests/unit/shots/{reaction-prompts,toggle-reaction,owner-reactions}.test.ts`.

**Design spec:** `docs/design/specs/E5-reactions.md` (no mockup). It includes the G6 prompt list for owner
approval.

**Docs to update (ADR 0015):** `data-model.md` (`reactions`); shots README; DL-0037; spec §5 content tree
(`content/reactions/`); `.agents/skills/content-authoring/SKILL.md` (prompt file shape); `local-development.md`
(the content check covers reactions)

**Context pointers:** PRD 06 stories 7–8 and the Reactions scope; spec §2 Reactions row; spec §4 reactions rule;
glossary **Reaction**

**Testing requirements:**

- Positive: B reacts to A's shared Shot; A sees the prompt; B sees their own; B retracts
- Negative:
  - C reads B's Reaction;
  - A reads `reactor_id`;
  - B reacts to a private, hidden or own Shot;
  - B reacts after unshare;
  - a forged `reactor_id` on insert;
  - an unknown or malformed key;
  - `anon`.
- Red first: no table and no prompt file
- RLS: `reactions`, with three users
- E2E: none
- Contract (content ↔ database ↔ server action ↔ column grant):
  - the keys in `content/reactions/prompts.md` must pass the DB `prompt_key` CHECK, and the action must accept exactly the content set. `reaction-prompts.test.ts` loads the real file and asserts every key matches the DB regex, and `reactions-rls.test.ts` asserts a malformed key gives `23514`;
  - the owner query selects only granted columns. `owner-reactions.test.ts` asserts the select list is `prompt_key`, and `reactions-rls.test.ts` asserts `reactor_id` gives `42501`.

**Security considerations:**

- The column grant is what keeps reactors anonymous. Review that no query, view or RPC returns `reactor_id` to
  anyone but the reactor, and not even to them unless needed.
- Prompt labels come from repo content and are rendered as text
- Timing (`created_at`) is not exposed either, so the owner cannot correlate Reactions to a viewer's visit

---

### E7 — Recently shared by friends (Learn home strip)

Added by the learner journey (gap J8). Without it, a friend finds Everyone only by opening the right
assignment.

**What:**

- `shots/server/everyone.ts` gains `recentlyShared(limit = 8)`. It uses the same filters as `everyoneWall`
  (`is_shared`, `not is_hidden`, `owner_id <> me`, on top of RLS) with no slug filter, newest first, signed thumbs
  through `shotImageUrls`, and returns `[]` when signed out. For each Shot it returns its first assignment link, so
  the strip can name the drill.
- `shots/ui/RecentlyShared.tsx`: a horizontal strip on Learn home titled "Recently shared by friends". Each thumb
  links to its lightbox (`from` = the assignment's Everyone tab), and the caption is the drill title from learning's
  catalog. The strip is not rendered when the list is empty; there is no empty-state block.
- The Learn home route composes it next to the existing sections and keeps reads in parallel (no waterfall).

**Verify:** `./run test:db && ./run checks`

**Required skills:** Implementation, Test Generation, Security Review, Design.
Skill files: `.agents/skills/nextjs-supabase-patterns/SKILL.md`, `.agents/skills/rls-testing/SKILL.md`,
`.agents/skills/secure-coding/SKILL.md`, `.agents/skills/ui-implementation/SKILL.md`,
`.agents/skills/react-best-practices/SKILL.md`.

**Agent:** implementer (precedent: `everyoneWall` from E3 and the L6 `Wall`); security-auditor at review, because
the query reads other users' rows

**Branch:** `feat/recently-shared` · **Base:** E3 (parallel with E4 and E5) · **Status:** merged (#103)

**Acceptance criteria:**

- [x] Learn home shows up to 8 of the newest shared, not-hidden Shots by other users, each opening its lightbox
- [x] There are no private, hidden or own Shots, even for an admin. An RLS-level test runs `recentlyShared` as
  user B and as the admin. The admin case runs against E4's admin read policy (see the
  [E7 record](../records/261016e_community/E7.md))
- [ ] No strip when nothing is shared; phone (scrolls sideways, keyboard reachable) and laptop layouts verified.
  Empty state met (unit); 390 px, 1440 px, keyboard and axe not evidenced (no local sign-in): carried to E6
- [x] Tests pass: `tests/db/everyone-rls.test.ts` (extended); `tests/unit/shots/recently-shared.test.ts`

**Design spec:** `docs/design/specs/E7-recently-shared.md`, from mockup 05 (Learn home) and the E3 spec

**Docs to update (ADR 0015):** shots README (export); spec §7 Learn row (home shows recent shared Shots)

**Context pointers:** §4.2 Part B step 1 and gap J8; spec §7; mockup 05

**Testing requirements:**

- Positive: B sees A's shared Shot
- Negative: A's private, hidden and own Shots never appear; signed out gets `[]`
- Red first: `recentlyShared` does not exist
- E2E: E6
- Contract (shots ↔ learning catalog, and shots ↔ database):
  - the strip names the drill through `assignmentOptions` from `@/domains/learning`, never a `learning/server` import. `recently-shared.test.ts` stubs the catalog, and a unit test asserts the import goes through the index;
  - the visibility seam is the same as E3: `everyone-rls.test.ts` runs `recentlyShared` as user B and as the admin against the real policies.

**Security considerations:** a second query that drops the owner filter. It must keep the `is_shared`, `not is_hidden`
and `owner_id <> me` filters on top of RLS, so an admin's view never shows hidden Shots.

---

### E6 — Community E2E (PRD closing subtask)

**What:** The PRD's one E2E pass (ADR 0022; precedent Learn L9 and Foundation 4.9). Playwright specs with users
created through sign-up with the invite code. The flows:

- A uploads two Shots with share off and one with share on. B sees exactly one on the assignment's Everyone tab,
  and the device filter works.
- A unshares; B no longer sees it on reload.
- B reacts; A sees the prompt with no name or count; C sees nothing.
- B reports; the Shot is gone for B and C. An admin (arranged through SQL) restores it; it is back.
- The GPS fixture uploaded by A and opened by B: the served row and the image carry no location.
- axe on the Everyone tab, the other-viewer lightbox, the report dialog, the admin queue and the Me sharing section,
  at 390 px and 1440 px, light and dark.
- R2 specs skip when `R2_*` is absent (Learn G5).

Then the phase-end docs sweep.

**Verify:** `./run test:e2e` locally with `R2_*` set; CI runs it because the PR has the `e2e` label

**Required skills:** Test Generation, Verification, Documentation.
Skill files: `.agents/skills/e2e-verification/SKILL.md`, `.agents/skills/writing-lint-clean-markdown/SKILL.md`.

**Agent:** test-writer, then verifier; technical-writer for the sweep

**Branch:** `test/community-e2e` · **Base:** `main` after E1–E5 and E7 (and E3b if built) · **Status:** in review (#110)

**Acceptance criteria:**

- [x] PR #110 opened with the `e2e` label; the `db-and-e2e` job passed (5m24s). The community spec skips there without R2 (G5), like `shots.spec.ts` and `progress.spec.ts`, so the local run is the evidence
- [x] Every PRD 06 acceptance criterion has E2E or RLS evidence, ticked in the PRD ([06-community.md](../../prd/06-community.md#acceptance-criteria))
- [ ] The two journeys in [§4](#4-learner-journey) (Anna shares, Ben sees) run as E2E flows on the phone and laptop projects, including the privacy copy at each [who sees?] step. `tests/e2e/community.spec.ts` covers both; the local run is pending (see the [E6 record](../records/261016e_community/E6.md))
- [ ] Two-user and three-user isolation flows pass; there is no foreign signed URL for a private Shot. RLS: `tests/db/everyone-rls.test.ts` (private Shot: no row, no signed URL for another user). E2E, pending the local run: Ben after an unshare and Cleo after a report both get "no longer shared"
- [ ] axe clean on every new screen and state, light and dark. Pending the local run
- [x] Phase-end docs sweep: README phase table, docs map, PRD 06 checkboxes

**Design spec:** none (E1–E5 specs are the reference)

**Docs to update (ADR 0015):** README phase table; `docs/README.md`; PRD 06 checkboxes; this Blueprint's record

**Context pointers:** ADR 0022; e2e-verification; Learn L9

**Testing requirements:**

- E2E: the flows above; a failing flow is fixed in this PR or reported as a defect
- Contract: none. The E2E exercises every seam end to end, and each seam is already pinned on both sides by E1–E5 and E7

**Security considerations:** Playwright traces hold typed test credentials, so they are not uploaded as CI
artifacts; `R2_*` stays in `.env.test.local`

---

> Gates and verification run inside every subtask (Stages 4 and 6 of autonomous-execution.md).

## 6. Execution Plan

**Estimated scope:** about 1,900–2,200 lines of production code across 5 PRs (E1 about 400, E2 about 150, E3 about
550, E4 about 350, E5 about 400), plus about 150 for E7 and about 200 for E3b if G2 is yes. The journey gaps (§4.3)
add roughly 150 lines spread over E1–E5. Tests and docs are on top. E6 is
tests-only. E3 is over the 300–500 target but stays one increment: visibility and moderation must ship together.
If it grows, the owner-aware `lightboxModel` (`viewer`, with no visible change while only owners can read) may
merge first as its own PR.

**One subtask = one run of autonomous execution = one draft PR.** Each subtask branches from `main` once the
subtasks it needs have merged.

- **Order:**
  - **Now:** nothing. E1 waits for Learn L8 (same lightbox and archive files) and for G3.
  - After L8: **E1**.
  - After E1: **E2** and **E3** in parallel (different files; separate migrations with different timestamps).
  - After E3: **E4**, **E5** and **E7** in parallel (separate migrations and files; E4 and E5 touch the lightbox
    only through different components). **E3b** too, if G2 is yes.
  - After all: **E6**.
- **Production pushes:**
  - Each migration is pushed after its PR merges, under the standing Supabase push grant.
  - For **E1**, the push must come before the Vercel deploy of the new code (`create_shot` signature).
  - **G7** follows E4.
- **Overlap with parallel plans:**
  - **PRD 4 (Spin):** extends the upload sheet (Spin destination) and `shot_links` (`spin_id`). E1's sheet switch
    and E2's preselect must exist first, or PRD 4 rebases on them. `spin_id` will be readable by Everyone viewers
    of shared spin Shots unless PRD 4 leaves it out of the select grant. Share-by-default for Spin is PRD 4's call
    (G8).
  - **PRD 5 (Boards):** adds `shots: board members read` through a `private` helper. That read ignores
    `is_hidden`, because a report hides from Everyone only (ADR 0032). It must handle the Guess the Technique
    spoiler from Everyone `techniques` and EXIF.
  - **PRD 7 (Progress):** builds on `lightboxModel.viewer`. Self-critique and pairs render for
    `viewer === 'owner'` only, and `shot_notes` stays a separate table so a shared Shot never carries it.
  - **Learn navigation Blueprint (261016c):** no shared tables. It changes lesson pages and Learn home; E3's "See
    what friends shot" rail link and E7's home strip land on the same pages, so they rebase on it if it merges first.
  - Reservations and the locked rules are in the shared planning notes (`prd6-community-numbers.md`).
- **Cut from scope** (from the PRD and spec):
  - Like or reaction counts, free-text comments, follows, public logged-out pages, critique circles.
  - Everyone on lesson walls and My shots.
  - A per-reporter report cap.
  - Author names unless G2 is yes.
  - Shorter signed URLs after unshare.
- **Cleanup owed:** move this Blueprint `upcoming/` → `current/` → `completed/`; the E6 phase-end sweep; replace the
  E3 SQL runbook in data-model once E4 merges.

## 7. Execution Record

Each subtask's run record, quality gates, revisions and deviations go in its own file under
`docs/planning/records/261016e_community/` ([DL-0022](../../ai-methodology/decision-log.md)). Execution creates each
file when its run starts. This section keeps one status line per subtask.

| Subtask | Status | PR | Record |
|---|---|---|---|
| E1 Share toggle | merged | #81 | `docs/planning/records/261016e_community/E1.md` |
| E2 Share by default | merged | #89 | `docs/planning/records/261016e_community/E2.md` |
| E3 Everyone tab and reports | merged | #97 | `docs/planning/records/261016e_community/E3.md` |
| E3b Author names (if G2) | not built (G2 default: anonymous) | — | `docs/planning/records/261016e_community/E3b.md` |
| E4 Admin review | merged | #102 | `docs/planning/records/261016e_community/E4.md` |
| E5 Reactions | merged | #101 | `docs/planning/records/261016e_community/E5.md` |
| E7 Recently shared | merged | #103 | `docs/planning/records/261016e_community/E7.md` |
| E6 Community E2E | in review | #110 | `docs/planning/records/261016e_community/E6.md` |

---

## Appendix

### Planning record

| Step | Agent requested | Actual executor | Notes |
|---|---|---|---|
| Investigation | Explore ×2 | Explore ×2 | (1) Every path by which a Shot row, image or EXIF reaches a user: migrations, policies, grants, signing, walls, delete, tests, content loader. (2) Docs and decisions sweep: DL-0014, ADR 0020 TTL, PRD 2/4/5/7 overlap, mockups 02 and 05, Learn deferrals, shared notes |
| 1–4 Dissect / Brainstorm / Analyse / Decide | architect | architect (opus) | Twelve questions: toggle mechanism, read policy, admin, reports, reactions vs column grants, attribution, context, URL ceiling, slicing, PRD 4/5/7 overlap, decision record, owner questions. Recommended moving the read policy out of E1 into the reports PR |
| Learner journey | — | self (session) | Owner request 2026-10-16: two first-use walkthroughs (sharer, viewer); 11 gaps J1–J11 folded into E1–E5 and the new E7 |
| 5 Decompose | — | self (session) | Accepted the architect's recommendations; kept owner-blocking choices as G gates with defaults rather than blocking questions; reserved numbers with the PRD 4 session's notes |

Evidence used: code and docs on `main` at `863305a`. No screenshots or logs apply: this is new behaviour, not a
defect.

### Analysis summary

| Question | Options | Chosen | Reversibility |
|---|---|---|---|
| Owner toggles sharing | column grant + update policy · definer RPC | column grant | Easy |
| Share choice at upload | applied at confirm from profile · carried in the queue item | carried in the queue, DB default private | Moderate (`create_shot` signature) |
| Widened read | rewrite owner policy · extra permissive policies | extra policies per audience | Hard once shared in prod |
| When reads widen | with the toggle (E1) · with reports (E3) | with reports | Easy (ordering) |
| Admin powers | update grant · `is_admin()` + definer RPC | helper + RPC; never private Shots | Moderate |
| Admin "delete" | destroy row + objects · remove from Everyone | remove (G1) | Easy vs Hard |
| Report reasons | free text · enum | enum | Easy |
| Reactor anonymity | app-side hiding · column grant · definer RPCs | column grant (RPC fallback) | Hard once in use |
| Prompt set | DB list · content file + format check | content file | Easy |
| Attribution | anonymous · `display_name` via definer function | anonymous (G2) | Easy to add later |
| Context | `shots` · new `community` | `shots` (+ identity columns) | Easy |
| URL after unshare | accept 60 min · shorter TTL · proxy | accept (G9) | Easy |

### Control mapping

These tags are for analysis only. They are not a compliance sign-off.

- SOC2-CC6.1: RLS, owner-only defaults, admin scope.
- SOC2-CC6.3: role-based admin, no self-promotion.
- ISO-A.8.3: information access restriction.
- ISO-A.5.15: access control.
- ISO-A.8.12: data leakage prevention (GPS, reactor identity, reporter identity).
- GDPR-Art.25: privacy by default, with Shots private unless shared.
- GDPR-Art.32: security of processing.
