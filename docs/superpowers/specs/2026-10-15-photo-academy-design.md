# Photo Academy — Design Spec

> Related: [docs map](../../README.md) · [architecture](../../engineering/architecture.md) · [ADRs](../../adr/README.md) · [visual direction](../../design/visual-direction.md) · [practices](../../engineering/practices.md)

Status: approved in brainstorming (2026-10-15). Implementation not started.

## 1. Purpose

A PWA that teaches photography through short lessons and **gets the learner outside to shoot**. Every lesson leads to practical assignments; photos are posted to walls you can revisit. A challenge wheel and shared boards make practice playful and social.

- **Primary user:** total beginner with a mirrorless camera (Nikon Z30, 16-50 + 50-250) — but the product is generic: any camera or a phone.
- **v1 audience:** 4-5 users (friends), real accounts.
- **Success:** the user goes out and completes assignments regularly; can look back and see progress.

## 2. Decisions log

| Topic | Decision |
|---|---|
| Starting product | Learning paths (curriculum) first |
| Assignment granularity | Drill (1 lesson) · Checkpoint (2-4 lessons) · Capstone (1 or more lessons of its own course; DL-0020) — one model with a `covers` list |
| Path ordering | Open: read anything, assignments tracked, nothing gated |
| Content source | Markdown in repo; Claude drafts, owner reviews; original text only |
| Curriculum scope | Curriculum v1 (owner-approved 2026-10-15): Courses 0-10 incl. new Lenses & Perspective and Seeing & Storytelling, ~69 lessons ([curriculum](../../curriculum.md)) |
| Feature batch | "Add now": new decks, golden/blue hour card, offline deck pack (PRD 4); Bingo, Blind Swap, Weekly Board, Guess the Technique (PRD 5); learning-prompt Reactions (PRD 6); Progress PRD 7. Replaces the earlier "no likes" scope |
| Reactions | Fixed set of learning prompts, visible only to the shot owner, no counts anywhere |
| Golden/blue hour location | Sun times computed on-device. Location is EITHER read from the device at that moment (rounded, never stored, logged or sent) OR typed as a city/place by the user and stored only if saved as their home place. Device location is never saved as home place |
| Progress | Own PRD 7: before/after pairs, "a year ago" revisit (in-app only, no push), optional self-critique, rhythm dots with no streak reset and no guilt copy |
| Device support | Lessons tagged `any / camera / phone`; gear profiles add optional per-device tip boxes |
| Accounts | Real accounts + shared walls in v1 |
| Login | Username + password; sign-up needs an invite code; no email sent or stored ([ADR 0018](../../adr/0018-username-password-invite.md)) |
| Shot visibility | Private by default; one-tap share toggle on upload and on each thumbnail; per-user "share by default" setting |
| Board visibility | Board shots visible to all members of that board |
| Challenge sessions | One-off spins; optional timer (off by default) per spin or board |
| Board targets | Mode **same** (one target for all, default) or **separate** per member. Separate assignment: spin for each member without repeats (default), creator sets each target, or members spin their own on joining. Modifier ("twist") is optional |
| Joining boards | Invite link / code, or an in-app invite from the creator to an accepted friend ([ADR 0038](../../adr/0038-friends-and-direct-board-invites.md)) |
| Platform | PWA (responsive site + installable + offline upload queue) |
| Stack | Next.js on Vercel Hobby + Supabase Free (auth, Postgres, RLS) + Cloudflare R2 (photos) |
| Photo storage | Resized only (1600px + 400px thumb); originals stay on the user's device |

## 3. Architecture

```text
Next.js PWA  ──hosted on──►  Vercel Hobby
   │
   ├── Supabase Free ──► auth + Postgres (RLS enforces privacy)
   │
   └── Cloudflare R2 ──► private bucket; signed PUT/GET URLs issued by Next.js API routes
```

- Content (courses, lessons, assignments, gear tips, built-in decks) lives in `content/` and is read at runtime by `loadCatalog`, then validated at build by the content check (DL-0012).
- Images are processed **in the browser** (EXIF read → resize → re-encode). The server never handles image bytes.
- A daily cron ping keeps the Supabase free project from pausing (7-day inactivity rule).

### Free-tier limits (checked 2026-10-15)

| Service | Limit that matters | Our usage (5 users, ~30 photos/week each) |
|---|---|---|
| Supabase Free | 500 MB DB, pauses after 7 idle days | Metadata only, a few MB/year |
| R2 | 10 GB storage, zero egress | ~3.4 GB/year resized → ~3 years free |
| Vercel Hobby | Non-commercial use only | Private hobby app — OK. Revisit if monetized. |

Upgrade path: R2 pay-as-you-go (~$0.015/GB-month); Supabase Pro $25/mo only if pausing hurts.

## 4. Data model

```text
profiles        id, name, display_name? (B5, shown to Board co-members only through board_member_names), gear_profile, share_by_default, is_admin,
                theme_accent (ink|vermilion|cobalt), theme_scheme (system|light|dark),
                home_timezone? (IANA zone name; coordinates come from the bundled tzdb list)
shots           id, owner_id, taken_at, device_type (camera|phone),
                aperture, shutter, iso, focal_mm, lens (typed EXIF columns, all nullable), created_at
                (is_shared, is_hidden were added in E1, PRD 6)
shot_links      shot_id, assignment_slug?, board_id?, spin_id?, prompt_id?, board_cell_id?, techniques[]
upload_grants   shot_id, user_id, issued_at (server-issued shot ids; hourly limit)
lesson_progress user_id, lesson_slug, read_at
assignment_progress user_id, assignment_slug, completed_at
decks           id, owner_id, name, kind (prompt|modifier), copied_from?, created_at   (user decks only; built-in decks are content files)
prompts         id, deck_id, text, position, created_at      (user prompts only)
boards          id, owner_id, name, ends_at?, timer_minutes?, closed_at?, created_at,
                template (plain|weekly|bingo|blind_swap), target_mode (same|separate|grid),
                assign_mode? (spin|creator|self|swap), deck_refs[], pool_size, shots_required (1-10, default 3),
                shared_target_ref?/_text?, grid_size? (3|5), extra_credit_ref?/_text?, swap_started_at? (B5)
                (closed is derived: closed_at set or ends_at passed; no status column)
board_codes     board_id, code, created_at   (the join secret; owner select only, no direct write)
friendships     user_low, user_high, requester_id, status (pending|accepted|declined), created_at, responded_at?, withdrawn   (F1: one row per pair; no client access, RPC-only, usernames never ids)
board_invites   board_id, invitee_id, inviter_id, created_at   (F3: one pending invite per Board and invitee; no client access, RPC-only, usernames never ids)
board_cells     id, board_id, position, prompt_ref, prompt_text
board_members   board_id, user_id, target_ref?/_text?, modifier_ref?/_text?, target_source?, joined_at
board_prompts   board_id, ref, text   (B5: the Board's Prompt pool snapshot; members read, RPC writes)
board_swaps     board_id, spinner_id, member_id   (B5: a member reads only the row where they are the spinner)
spins           id, owner_id, prompt_ref, prompt_text, modifier_ref?, modifier_text?, spun_at, timer_ends_at?, created_at
reports         id, shot_id, reporter_id, reason, created_at, resolved_at?
reactions       shot_id, reactor_id, prompt_key, created_at
technique_guesses shot_id, guesser_id, technique, created_at
shot_pairs      id, owner_id, before_shot_id, after_shot_id, created_at
shot_notes      shot_id, owner_id, self_critique (<= 280 chars)
```

- `profiles` lands additively, per PRD, as each column is first used. Shipped so far (4.4): `id`, `gear_profile`, `created_at`; see [data model](../../engineering/data-model.md).
- `shots` and `shot_links` (`assignment_slug`, `techniques`) are built (L3); `spin_id` was added in S5 (PRD 4), and `board_id` and `board_cell_id` in B3 (PRD 5). A link targets exactly one of an assignment, a spin or a Board (CHECK `num_nonnulls(assignment_slug, spin_id, board_id) = 1`), so `assignment_slug` is nullable and the primary key became unique constraints; the rest of the `shot_links` columns arrive with their PRDs. EXIF is typed columns, not a json blob (DL-0014); there is no GPS column. R2 keys are derived from `(owner_id, id)` as `u/<owner_id>/<shot_id>/{full,thumb}` and never stored, so there are no `image_key` or `thumb_key` columns ([ADR 0020](../../adr/0020-upload-and-storage-contract.md)). Share columns (`is_shared`, `is_hidden`) were added in E1 (`20261017062634_shots_sharing.sql`, PRD 6); the Everyone read policy and `reports` were built in E3 (`20261017091224_everyone_and_reports.sql`, [ADR 0032](../../adr/0032-community-visibility-and-moderation.md)). Details: [data model](../../engineering/data-model.md).
- Built-in decks are not rows: they live in `content/decks/*.yml` (G1, [Spin Blueprint](../../planning/completed/261016d_spin.md)). A spin stores a **Prompt ref** (`<deck>/<key>` for a built-in Prompt, a uuid for a user Prompt) plus a `prompt_text` snapshot, with no foreign key, so editing or deleting a deck never rewrites history; a modifier is stored the same way. Built: [data model](../../engineering/data-model.md#challenges-tables), [ADR 0030](../../adr/0030-decks-as-content-and-spin-snapshots.md). See the [challenges README](../../../src/domains/challenges/README.md).
- Boards (B2, `20261017101202_boards.sql`) follow the same snapshot rule: a target, an extra-credit twist and a Bingo cell store a ref plus text with no foreign key to `prompts`, and `deck_ids[]` became `deck_refs text[]`, so members never read the creator's decks. The join secret is a **Board code** in `board_codes`, not an `invite_code` column on `boards`: column grants are per role, so a column would be readable by every member. Built: [data model](../../engineering/data-model.md#boards-tables), [ADR 0036](../../adr/0036-board-membership-and-board-reads.md).
- Friends (F1, `20261018001442_friendships.sql`): `friendships` is one row per unordered pair with RLS on and no policy, because a select policy would hand a party the other user's id and `shots.owner_id` is readable on shared Shots. Six definer RPCs speak usernames only; a decline is silent and undoable. Built: [data model](../../engineering/data-model.md#friendships-tables), [ADR 0038](../../adr/0038-friends-and-direct-board-invites.md).
- Board invites (F3, `20261018054606_board_invites.sql`): `board_invites` is one row per Board and invitee with RLS on and no policy, for the same reason as `friendships`. Seven definer RPCs let the Board's creator invite an accepted friend by username and the friend accept or decline. `private.add_board_member` is shared by `join_board` and `accept_board_invite`, so both join paths enforce the same open, swap-started and 12-member rules; the invite link stays for non-friends. Built: [data model](../../engineering/data-model.md#board-invites-tables), [ADR 0038](../../adr/0038-friends-and-direct-board-invites.md).
- Lessons and assignments are referenced by **slug** (`composition/leading-lines`); they are not DB rows.
- A shot can link to multiple walls (e.g. capstone + the technique's lesson wall).
- **RLS read rule for shots:** `owner = me OR (is_shared AND NOT is_hidden) OR shot is linked to a board I'm a member of`. The first two terms are built (policies `shots: owner reads` and `shots: everyone reads shared`, E3); the board term arrives with PRD 5's boards. Reading an Everyone Shot does not make owner-only reads wider: queries for "my" Shots filter `owner_id` ([shots README](../../../src/domains/shots/README.md)).
- Assignment completion is automatic when linked shots reach `shots_required`, and it is **stored and sticky** (DL-0013). The confirm route records a row in `assignment_progress` when the user's own Shots linked to the Assignment reach `shots_required`; the row is never updated or deleted by the user, so deleting a Shot later does not un-complete it. Only links to an assignment slug count, not capstone covers or Techniques.
- A Lesson is **read** only when the user presses "Mark as read" (a row in `lesson_progress`); viewing a page never writes. Progress rows are owner-only (select and insert, no update or delete), and slugs are permanent.
- **New tables and [ADR 0009](../../adr/0009-privacy-model.md):** the shot read rule above is unchanged. Each new table is gated on its own rows:
  - `reactions`: insert only on shots the reactor can read via Everyone (shared, not hidden) and not own; select for the reactor and the shot owner only; no aggregate endpoint.
  - `technique_guesses`: insert only for board shots the guesser can read via board membership, not own; select own rows only.
  - `shot_pairs`: owner only, and both shots must be owned by that user.
  - `shot_notes`: owner only. A separate table so a shared shot's row never carries the self-critique.
  - `board_cells`: readable by board members; Bingo marks are derived from `shot_links.board_cell_id`.
  - `home_timezone`: lives on the user's own `profiles` row. Any shared read of profiles must exclude it. Display names reach Board co-members through the definer function `board_member_names` (B5, DL-0049), which returns only `user_id` and `display_name`.
  - All of these need RLS tests (ADR 0022) before merge.

## 5. Content

```text
content/
  courses/NN-slug/course.md, NN-lesson.md, assignments/*.md
  gear/<profile>/profile.md, tips/<course>/<lesson>.md
  decks/*.yml
  reactions/prompts.md
```

Slugs are not frontmatter fields; the loader derives them from the path with the `NN-` prefix stripped: a lesson is `<course>/<lesson>` (`courses/01-composition/02-leading-lines.md` is `composition/leading-lines`), an assignment is `<course>/<file stem>`, a Course is its directory name. A `---js` frontmatter block is refused.

Course frontmatter: `title, order, summary`.
Lesson frontmatter: `title, device, order, assignments[], figures[]?`. Reading time is computed from the body (`reading_minutes` is rejected). `figures[]` credits each body image (`src, caption, width, height, credit`); see the [learning README](../../../src/domains/learning/README.md#figures).
Assignment frontmatter: `title, kind (drill|checkpoint|capstone), covers[], device, shots_required, objective, constraint, brief, hard_mode?, self_check[]`. `objective` = what the drill trains (one line); `constraint` = the single rule that makes it a drill (e.g. "walk back, keep the subject the same size").

- Schema-validated at build; broken references fail the build.
- A capstone covers 1 or more lessons of its own course, never another course's. Most cover the whole course;
  the Genres course has one mini-capstone per genre (DL-0020).
- Device filter hides non-matching lessons and shows "N camera-only lessons hidden".
- Gear tip box shown only if the tip file exists for the user's profile.
- Built-in decks are loaded from `content/decks/<slug>.yml` (slug = file stem), not seeded into the database. A deck sets `title`, `kind`, `summary` and `prompts[]` (`key`, `text`, optional `phoneText`); a `source: lessons` deck generates one Prompt per catalog lesson. Rules: [challenges README](../../../src/domains/challenges/README.md#deck-files).
- Licensing: original text only. Research sources used for structure/inspiration. Wikibooks (CC BY-SA) and MIT OCW (CC BY-NC-SA) are **not** adapted; if that changes, licensing must be reviewed first. Not a legal sign-off.

Curriculum outline: see [`docs/curriculum.md`](../../curriculum.md).

## 6. Upload & privacy

1. Pick photos (multi-select).
2. Read EXIF client-side (aperture, shutter, ISO, focal length, lens, taken_at).
3. Resize to 1600px JPEG + 400px thumbnail ([ADR 0021](../../adr/0021-jpeg-upload-output.md): Safari cannot encode WebP). Re-encoding removes all embedded metadata.
4. Queue in IndexedDB (survives offline / app close). The queue flushes while the app is open (on reconnect, on becoming visible, after adding Shots); there is no Background Sync. Whether iOS flushes on reopen: not yet confirmed, owner field test.
5. Online: `POST /api/uploads` → server checks auth, quota, type, rate limit → creates a grant per item and returns signed R2 PUT URLs (10 min, bound to content type and length). An expired URL means a new request.
6. PUT to R2.
7. `POST /api/uploads/confirm` → server HEADs both objects, then inserts `shots` row (whitelisted EXIF fields, **no GPS ever**) + `shot_links`.

- R2 bucket is private. Walls get signed GET URLs (30–60 min, signed in 30-minute windows) only for shots the user may read (after RLS query).
- Limits: 20 MB max input, image MIME only, 2,000 shots/user quota (warn at 80%), 60 upload URLs/hour/user.
- Delete removes DB row and both R2 objects.
- Report → shot immediately hidden from Everyone until admin resolves.
- Timer validation: EXIF `taken_at` within window; fallback to upload time if missing.
- Golden/blue hour card: sun times computed on-device from the browser's timezone (principal city coordinates from tzdb `zone1970.tab`, bundled; no prompt; labelled approx.). The user may pick another zone (stored only as `home_timezone` on request) or read exact device location once (rounded, never stored, logged or sent). DL-0005. Implemented in S9 ([challenges README](../../../src/domains/challenges/README.md#golden-hour-card)). Details and acceptance criteria: [PRD 4](../../prd/04-spin.md).
- iOS PWA may not background-sync; queue flushes when app reopens (verification required).
- Offline deck pack (S7, [DL-0030](../../ai-methodology/decision-log.md)): the service worker caches only the public `/offline` page, fetched without cookies, and its static scripts and styles, never app HTML, API answers or personal data. `/offline` spins the built-in decks with no session; the last signed-in learner's own decks come from IndexedDB, tagged with their account and cleared on Log out. A spin made offline is queued on the device and synced to `POST /api/spins` before any upload, and the server still checks that the spin's owner is the signed-in user. A cold-open spin carries the last account that signed in on that device. Shots for an unsynced spin are posted from the open app, where the queued spin is a "Not synced yet" destination in the upload sheet; the cold `/offline` page has no upload sheet.

## 7. Screens

**Responsive, desktop and mobile are both first-class.** Studying (reading lessons, reviewing walls) happens mostly on a laptop; shooting and uploading mostly on a phone.

- **Desktop (≥1024px):** left sidebar (Learn / Spin / Boards / Friends / My shots, Up-next card with frame slots, avatar → Me), course outline column, lesson reading column, right rail with the current drill and its wall. Details: `docs/design/visual-direction.md`.
- **Tablet (768–1023px):** outline collapses into a drawer; rail moves under the lesson.
- **Phone:** bottom tab bar (Learn / Spin / camera button / Boards / My shots); one column; upload sheet is the primary action. Friends is not a fifth tab: the top bar carries a Friends link beside Me, and Me has a Friends row (F2).

| Tab | Screens |
|---|---|
| Learn | Home (resume, Continue, bookmarks, "Recently shared by friends" strip of the newest shared Shots, courses) → Course → Lesson → Assignment wall (My / Everyone tabs, device filter) |
| Spin | Deck pick → spin → optional modifier → optional timer → shoot; golden/blue hour card |
| Boards | List (rows show Ends, your target and "k of n"; an **Invites** section above it lists pending Board invites with Join and Decline, and a badge on Boards counts them, F4) → New (Weekly, Plain, Photo Bingo or Blind Swap; Weekly can add an extra-credit twist) → Board (B6: header with countdown, Invite (opens the invite sheet: **Invite friends** from your accepted friends, with Cancel for invited ones, above "Or share the invite link", F4), Post shot and an Options panel; targets or members cards with progress and frame slots, or on Bingo your card of prompts with each member's small card on the wall; wall with Members and My shots tabs, grouped by target when separate; Guess the Technique in the lightbox of a co-member's tagged Shot) → Members (creator removes; Leave and Close in Options); Join (`/boards/join/<code>`, from an invite link) |
| Friends | `/friends` (F2): Add a friend by Username, then Requests (Accept, Decline), Declined (Undo), Friends (Remove) and Requested (Withdraw); each section only when it has rows. A badge counts incoming requests in the sidebar, the top bar and the Me row. A decline is silent: the requester keeps seeing "Requested" |
| My shots | Archive (filters by course, assignment, board and device; the Board filter shipped in B6); before/after pairs, "a year ago", rhythm dots |
| Me (avatar) | Gear profile, appearance (scheme + accent), share default, Name on boards (B5), quota, log out |
| ➕ | Upload sheet, context pre-selected, share toggle |

Wall lightbox shows EXIF; on assignment walls, self-check questions sit next to own shots.

## 8. Build phases

| # | PRD | Outcome |
|---|---|---|
| 1 | [Foundation](../../prd/01-foundation.md) | Login, gear profile, installable PWA, infra |
| 2 | [Learn](../../prd/02-learn.md) | Courses 0-1 readable, uploads to assignment walls, progress |
| 3 | [Content](../../prd/03-content.md) | Courses 2-10 written (parallel, ongoing) |
| 4 | [Spin](../../prd/04-spin.md) | Solo wheel, decks, modifiers, timer, golden/blue hour card, offline decks |
| 5 | [Boards](../../prd/05-boards.md) | Shared boards, invites, per-member targets, Bingo, Blind Swap, Weekly Board, Guess the Technique |
| 6 | [Community](../../prd/06-community.md) | Everyone tab, sharing, reports, learning-prompt Reactions |
| 7 | [Progress](../../prd/07-progress.md) | Before/after pairs, "a year ago", self-critique, rhythm (needs PRD 2; schedule after 6) |

## 9. Testing

- Content schema validation in build.
- RLS tests: user A cannot read user B's private shots or non-member board shots (highest priority).
- Unit tests: EXIF parsing, resize, offline queue, timer window.
- One E2E flow per phase.
- Manual field test per phase: real phone, real Z30 photos via SnapBridge, weak signal.

## 10. Open questions

- Does SnapBridge preserve EXIF on transferred files? (fallback exists either way)
- Current iOS PWA background-sync support.
- Does R2 require a card at signup?
- Bundled place list for typed golden-hour places: which dataset and licence (verification required).
- Do Reactions show the reactor's name to the shot owner, or the prompt only? Default in PRD 6: prompt only.
- Owner approval for the golden-hour device-location read (privacy check from the research).

## 11. Later / rejected

**Later** (not scheduled; each needs its own PRD or Blueprint):

- Ghost overlay for reshoots (phone camera; iOS PWA camera quirks).
- Critique circle: opt-in per shot, structured template, gentle mode.
- Weather-aware spin (Open-Meteo, free non-commercial, attribution, rounded coordinates).
- Season or year recap collage.
- Photo walk mode: wall reveals after a timer; free-text meeting place, no maps.

**Rejected** (for now): public leaderboards, voting contests, streak freezes and guilt mechanics, push notifications.
Reasons are in [the feature research](../../research/2026-10-15-fun-features.md).
Push for social events was accepted later in [ADR 0041](../../adr/0041-web-push-notifications.md); reminders,
streaks and nudges stay rejected.
