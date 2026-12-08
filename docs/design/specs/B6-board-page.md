# B6 Board page, wall and member management — design spec

## 1. Subtask and sources

- Blueprint: [261016g_boards.md, B6](../../planning/completed/261016g_boards.md), "Board page, wall and member
  management"; learner journey §3.2 steps A7–A9, §3.3 steps B4–B5 and B7–B10, §3.5 steps D1–D4; gate G12 (a member may
  Leave, the creator cannot)
- Rebuilds B4's minimal `/boards/[id]` page ([B4-board-create-join.md](B4-board-create-join.md) §2 "`/boards/[id]`
  (minimal, B6 replaces)") around B5's `MemberTargets` ([B5-board-targets.md](B5-board-targets.md)). Everything B4 and
  B5 pin about the form, the invite sheet, the join page, the target cards, the swap panel and their copy stands; this
  spec adds to them and never restyles them.
- Mockup: [03-spin-board.html](../mockups/03-spin-board.html), board half only. "Laptop: Board": breadcrumbs, serif
  `h1`, meta line, header right side (timer box, **Invite** ghost with `Link`, **Post shot** primary with `Camera`), a
  3-column grid of member cards (name, serif target, "from a low angle · 2 of 3", three 4 : 3 frame slots, own card
  outlined), the members-only line under the cards. "Phone: Board": breadcrumbs, `h1`, timer, own card first, then the
  other members as compact rows ("Maria · *blue* · 3/3").
- Walls and lightbox extended, not restyled: [L6-wall-lightbox.md](L6-wall-lightbox.md) (grid, thumb, unavailable tile,
  lightbox, `?from` allowlist, `FocusFromHash`), [L8-my-shots.md](L8-my-shots.md) (archive filter form),
  [S5-spin-shots.md](S5-spin-shots.md) (Post frame, decorative frames, spin wall ref), [E3-everyone-wall.md](E3-everyone-wall.md)
  (tab links with counts, figcaption under thumbs, other-viewer lightbox, `ShotGone`), [B3-board-destination.md](B3-board-destination.md)
  (`?post` preselects the Board from the path)
- Code read: `challenges/ui/{BoardHeader,BoardList,InviteSheet,MemberTargets,EndsLabel,SpinTimer}.tsx`,
  `challenges/domain/{boards,member-targets-model}.ts` (`boardStatus`, `boardTimerEndsAt`), `challenges/server/boards.ts`
  (`BoardError`, `removeBoardMember`, `closeBoard`), `shots/server/walls.ts` (`boardWall(boardId, 'members' | 'mine')`),
  `shots/domain/{lightbox-model,archive}.ts`, `shots/ui/{Lightbox,ArchiveView,SpinWall}.tsx`,
  `app/(app)/boards/[id]/{page,not-found}.tsx`, `app/(app)/shots/[id]/page.tsx`, migrations `boards`, `board_shots`
  (`remove_board_member` deletes the leaver's links and rotates the code on an owner removal), `board_targets`
  (`swap_started_at`)
- [PRD 05](../../prd/05-boards.md) stories (countdown, which member had which target, remove, close, wall with My /
  Members tabs grouped by target); spec §7 (Boards: Board screen; My shots board filter); PRODUCT.md principles 1–3;
  glossary: Board, Board member, Board code (UI "invite link"), Target, Wall, Shot, Blind Swap
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

Fixed decisions of this spec (reasons in §10):

- **Board options is a disclosure, not a modal.** An **Options** button opens an inline panel under the header (S4
  "Change decks" pattern). Nothing in it needs protected focus; destructive rows confirm in place, like B4's
  Regenerate link.
- **Member management is its own page**, `/boards/[id]/members` (`MemberList.tsx`), reached from Options → Members.
  It avoids a list of Remove buttons on the board page and a dialog inside a dialog.
- **Cards summarise, the wall lists.** Member cards carry progress and frame slots (mockup); their filled frames are
  decorative. The wall under them (tabs) holds every Shot as a lightbox link. Keyboard users get each Shot once.
- **Phone keeps the mockup's header**: no **Post shot** button in the phone header. The own card's dashed frame and
  the tab bar camera post to this Board (B3 preselects it from the path).
- **Blind Swap lock on leaving and removing** lasts while the swap is running *and the Board is open*. Once closed,
  nobody spins any more, so the block lifts (§10, 1).

## 2. Layout

Mobile-first. B4 shell, `--bg` page, 880 px content column, `h1` 36 px (phone) / 46 px (from 768 px) Instrument
Serif. Widths checked at 390, 768 and 1440 px.

### 2.1 `/boards/[id]` DOM order (= focus order)

breadcrumbs "Boards › *name*" → `h1` → meta line → status line → [time's up line] → [closed note] → header actions
(Invite · Post shot · Options) → [Options panel] → targets section (`h2` "Targets" for separate, "Members" for same)
→ wall section (`h2` "Board shots", help line, tabs, groups or grid) → page end.

The countdown readout sits in the header row but is not a tab stop.

### 2.2 Header

| Region | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Title block | `h1` (wraps), meta 13 px `--muted` 6 px under, status 14 px 500 `--fg` (B4) | left of the action group (mockup `.bhead`, `align-items: flex-end`) | same as tablet |
| Countdown | under the status line, 8 px above, inline-flex (mockup phone) | first item of the action group | same as tablet |
| Countdown box | S4 readout class: `Timer` 18 px, label 20 px 500 tabular "42:17 left"; 1 px `--line` border, 10 px radius, 0 12 px padding, 44 px high | 42 px high (mockup) | 42 px |
| Time's up line | 13 px `--muted`, 4 px under the box: "Posting stays open." | under the action group, right-aligned | same as tablet |
| Closed note | 14 px `--fg`, 12 px under the status line, max 48ch | under the title block | same |
| Actions | one row under the countdown, 12 px above: **Invite** and **Options** ghost, auto width, 44 px, 8 px gap; no **Post shot** | one row right of the title: countdown · **Invite** · **Post shot** · **Options**, 10 px gap, 42 px (44 px min target incl. padding) | same as tablet |
| Post shot | not in the header (own card frame + tab bar camera) | primary, `Camera` 18 px | same |
| Options | ghost, `Ellipsis` 18 px + "Options" | same | same |

At tablet width the action group wraps under the title block when it does not fit (flex-wrap, `margin-left: auto`
on the group); no horizontal scroll at 768 px with a 60-character name.

### 2.3 Options panel

A `div` directly after the actions row in the DOM, full content width on phone, `max-width: 360px` and right-aligned
from 768 px (under the Options button). 12 px above; 1 px `--line` border, 10 px radius, 6 px padding, `--bg`; no
shadow. Rows are `<li>` in a `<ul>`: each 48 px (phone) / 44 px, 10 px side padding, Lucide 18 px + 15 px 500 `--fg`
text, 8 px radius; hover tint `color-mix(in srgb, var(--fg) 4%, var(--bg))` (U1). Rows that navigate end with
`ChevronRight` 16 px `--muted`. A 1 px `--line` rule separates the navigation rows from Close board / Leave board.

Rows by viewer (§3.3 has the full table): **Invite link** (`Link`), **Regenerate link** (`RefreshCw`), **Members**
(`Users`), **Close board** (`CircleStop`), **Leave board** (`LogOut`).

**Inline confirm** (Close, Leave): replaces the row in place; 15 px `--fg` text (max 44ch), then a row of two buttons
48 px (phone, each half width) / 44 px (auto width): the confirm button is the Ink primary (`--fg` fill, `--bg` text,
as the L8 dialog's Delete shot), then **Cancel** ghost. DOM order: confirm, Cancel; initial focus Cancel.

**Blocked row** (Leave during a running swap): the row renders as an `aria-disabled` button with the reason under it,
13 px `--muted`, 10 px side padding.

### 2.4 Targets section

Same component (`MemberTargets`) for every non-grid Board. Bingo boards (`target_mode = 'grid'`) render no targets
section in B6; B7 adds the grid there.

**Same for everyone:** B4's shared target paragraph (Instrument Serif, `promptSize` scale, hidden "Target: " prefix)
stays directly under the header. The section `h2` reads "Members"; cards carry no target, how line or action.

**Separate per member:** B5 cards unchanged (`h2` "Targets", swap panel, cards, inline editor). B6 appends to each card:

1. Progress: " · *k* of *n*" appended to the how line (mockup "spun · 2 of 3"). A card with no how line (no target
   yet, or same mode) gets its own 13 px `--muted` line "*k* of *n*".
2. Frame slots: *n* = Shots each, filled with that member's first *n* board Shots in posting order, then dashed
   frames. The viewer's first empty frame is the **Post** frame (open Board only).

| Region | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Card list | own card first, full card; every other member as a **compact row** | 2 columns of full cards, 12 px gap | 3 columns (mockup `.members`), 12 px gap |
| Own card | B5 card, 2 px `--fg` outline; slots row under the progress, 10 px above | same | same |
| Compact row (others) | no border; 1 px `--line` rule under each; 12 px vertical padding; line 1: name 13 px 500 · target in Instrument Serif 17 px (mockup) on the left, "*k* of *n*" 13 px `--muted` tabular on the right; how / lock / hint lines and the B5 action under it; no slots | full card | full card |
| Slots | CSS grid, `min(n, 5)` equal columns, 6 px gap; frames 4 : 3, 5 px radius (mockup `.slots`) | same | same |
| Filled frame | `<img alt="">` `object-fit: cover`; unsigned: 1 px `--line` border + `ImageOff` 14 px `--muted` | same | same |
| Empty frame | 1.5 px dashed `--muted`, `aria-hidden` | same | same |
| Post frame | dashed `--muted`, `Plus` 18 px `--fg` centred; a link (§4); hover tint (U1) | same | same |
| Members-only line | not here (it is the wall help line, §2.5) | — | — |

A closed Board shows no Post frame: every missing frame is plain dashed.

### 2.5 Wall section

`<section id="wall" aria-labelledby>` 32 px under the targets section.

| Region | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| `h2` "Board shots" | Instrument Serif 28 px, 12 px below | 30 px | 30 px |
| Help line | 13 px `--muted`, max 62ch (mockup's line under the cards) | same | same |
| Tabs | E3 tab links: one row, 12 px under the help line; 44 px high; active = 2 px `--fg` bar under it + weight 500 | same | same |
| Grid | 2 columns, 8 px gap (L6) | 3 columns, 10 px gap | 4 columns, 10 px gap (`Wall columns={4}`) |
| Thumb | L6 thumb: 4 : 3, `object-fit: cover`, 6 px radius, lazy; own Shots carry the owner's `ShareBadge` | same | same |
| Caption (same mode, Members tab) | E3 figcaption under the thumb, outside the link: member name ("You" for own), 12 px `--muted` | same | 13 px |
| Group (separate, Members tab) | 24 px above each group; `h3` = the target, Instrument Serif 24 px; line under it 13 px `--muted` "*name* · *k* of *n*"; grid 10 px under | `h3` 26 px | `h3` 26 px |
| Empty / error line | 14 px `--muted`, 12 px under the tabs; action link 44 px min height under it | same | same |

### 2.6 `/boards/[id]/members`

breadcrumbs "Boards › *name* › Members" → `h1` "Members" → count line → [swap block line] → list. One column, max
560 px.

| Region | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Count line | 14 px `--muted` tabular, 4 px under `h1` | same | same |
| Swap block line | 14 px `--fg`, `Lock` 16 px, 16 px under the count, max 48ch (creator, swap running, open) | same | same |
| List | `<ul>`, 24 px below; 1 px `--line` top rule; rows divided by 1 px `--line` | same | same |
| Row | min 64 px, 12 px vertical padding; name 15 px 500 `--fg`; sub line 13 px `--muted` ("Creator · 2 of 3" or "2 of 3"); **Remove** ghost (`UserMinus` 18 px) on the right, 44 px | same | same |
| Inline confirm | under the row's text, full row width: text 15 px (max 48ch), then **Remove** (Ink primary) · **Cancel** (ghost), 48 px each half width | auto width, 44 px | same |

The viewer's own row reads "You"; the creator's row never has Remove.

### 2.7 Boards list row (`/boards`)

B4 row unchanged; the meta line grows (13 px `--muted`, tabular figures, wraps on phone):
"*m* members · Ends *Sat 23 Oct* · your target: *Something red* · *k* of *n*". Closed rows put "Closed" in the Ends
slot. Bingo rows (B7) keep the B4 line.

### 2.8 Lightbox (`/shots/<id>` from a board wall)

L6 / E3 layout unchanged. Changes are text and which sections render (§3.6).

### 2.9 My shots filter

L8 / E1 form: a **Board** select after **Assignment**, before **Device**, same field class (phone stacked full width;
tablet `flex: 1 1 180px`; laptop 220 px). Rendered only when the learner is a member of at least one Board.

## 3. States

### 3.1 Board page

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Open, no timer | member, `boardStatus` open, `timer_minutes` null | header without countdown; Ends line if `ends_at` | Post shot (frame or header) |
| Open, timer running | `timerEndsAt` in the future | countdown "42:17 left", ticking each second | Post shot |
| Time's up | `boardStatus.timeUp` true, still open (G8) | countdown "Time's up" + "Posting stays open."; Post shot, Post frame and the sheet unchanged | Post shot |
| Closed | `closed_at` set or `ends_at` passed | status "Closed"; closed note; no countdown, no Post shot, no Post frame, no Invite; Options keeps Members (and Leave for members); wall and cards readable | open a Shot |
| Swap running | `swap_started_at` set, open | B5 swap panel; no Invite (B5); Options has no Invite link / Regenerate link; Leave blocked with reason | Spin a target for *name* (B5) |
| Separate, own target null | B5 states | B5 waiting text in the own card; slots and Post frame still shown (posting is allowed before a target lands) | B5 action or Post frame |
| Not found | non-uuid, non-member, removed member, no such Board (RLS returns nothing) | B4 `not-found.tsx`, HTTP 404, same page for every case | Back to Boards |
| Error | board, targets or names read throws | B4 `error.tsx` | Try again |
| Loading | navigation pending | §3.7 skeleton | none |
| Offline | navigation without network | 4.6 offline page | as 4.6 |

### 3.2 Wall

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Members, same mode | default tab (`view` absent or `members`), same | one grid of every member's Shots, posting order, name caption under each | open a Shot |
| Members, separate | default tab, separate | one group per member in card order (viewer first, then `joined_at`): `h3` target ("No target yet" when null), line "*name* · *k* of *n*", grid | open a Shot |
| Group empty | that member has 0 board Shots | the group heading and line, then "No shots yet." | none |
| Members empty, open | 0 Shots on the Board | "No shots yet. When members post, their shots show here." + link **Post the first shot** (`?post`) | Post the first shot |
| Members empty, closed | 0 Shots, closed | "Nobody posted to this board." | none |
| My shots | `view=mine` | the viewer's board Shots, posting order, `ShareBadge`, no captions | open a Shot |
| My shots empty, open | 0 own | "No shots yet. Post your first shot for this board." + link **Post your first shot** (`?post`) | Post your first shot |
| My shots empty, closed | 0 own, closed | "You didn't post to this board." | none |
| Bad `view` | any other value | treated as `members` | — |
| Image unavailable | signed URL null | L6 tile, still a link | open the lightbox |
| Wall failed | `boardWall` throws | under the tabs: `AlertCircle` + "Couldn't load the board's shots." + link **Try again** (same URL); header and cards render; card slots show dashed only and no progress numbers | Try again |
| Tab loading | a tab link pressed | tabs render at once; grid area is a static skeleton (4 tiles, 2 on phone), `<Suspense>` keyed on `view` | none |
| Queued upload | Shot posted from the sheet, not confirmed | not on the wall; the sheet's Posting list shows it (L5); after confirm, `router.refresh()` adds it | sheet Retry when failed |
| Board closed while queued | G9 | B3 row "Board closed — saved to My shots"; the wall never shows it | none |

Private vs shared: every board Shot is visible to every member whether private or shared (ADR 0036). The help line
says so on every tab. The owner's `ShareBadge` shows on their own thumbs only, on both tabs; others' thumbs carry no
badge.

### 3.3 Header actions and Options rows

| Control | Creator, open | Creator, open, swap running | Creator, closed | Member, open | Member, open, swap running | Member, closed |
|---|---|---|---|---|---|---|
| Post shot (header, from 768 px) | shown | shown | hidden | shown | shown | hidden |
| Post frame (own card) | shown | shown | hidden | shown | shown | hidden |
| Invite (header) | shown | hidden | hidden | hidden | hidden | hidden |
| Options → Invite link | shown | hidden | hidden | hidden | hidden | hidden |
| Options → Regenerate link | shown | hidden | hidden | hidden | hidden | hidden |
| Options → Members | shown | shown | shown | shown | shown | shown |
| Options → Close board | shown | shown | hidden | hidden | hidden | hidden |
| Options → Leave board | hidden (G12) | hidden | hidden | shown | blocked + reason | shown |

### 3.4 Options panel actions

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Collapsed | default | Options button `aria-expanded="false"` | Options |
| Expanded | Options | the rows for this viewer (§3.3) | a row |
| Confirm close | Close board row | close confirm text, **Close board** · **Cancel**; focus Cancel | Close board |
| Closing | Close board in the confirm | "Closing…", both buttons `aria-disabled` | wait |
| Closed | `{ ok }` | `router.refresh()`; panel collapses; status "Board closed. Members can still see every shot."; focus to the header status "Closed" | none |
| Close error | `{ ok: false }` or offline | `role="alert"` line under the confirm (§5); confirm stays | per alert |
| Confirm leave | Leave board row | leave confirm, **Leave board** · **Cancel**; focus Cancel | Leave board |
| Leaving | Leave board in the confirm | "Leaving…", both `aria-disabled` | wait |
| Left | `{ ok }` | `router.push('/boards')`; the Board is gone from the list; their Shots stay in My shots | none |
| Leave blocked | swap running, open | the Leave board row `aria-disabled` with the reason under it; no confirm opens | none |
| Leave error | `{ ok: false }` or offline | alert under the confirm (§5); `forbidden` (already removed) shows "You're no longer on this board." + **Go to Boards** | per alert |

### 3.5 Members page

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Creator | owner, any status | rows; **Remove** on every row except the creator's | Remove |
| Creator, swap running | open, `swap_started_at` set | swap block line; every Remove `aria-disabled`, described by it | Close board (on the board page) |
| Creator, closed swap | closed, swap had started | Remove enabled again (block lifted) | Remove |
| Member | not owner | rows only, no buttons | none |
| Confirm remove | Remove | inline confirm under that row; focus Cancel | Remove |
| Removing | Remove in the confirm | "Removing…", both `aria-disabled` | wait |
| Removed | `{ ok }` | `router.refresh()`; row gone; count line updates; status "*name* removed. The invite link has changed."; focus to the next row's Remove, else the previous row's, else the `h1` | none |
| Remove error | `{ ok: false }` or offline | alert under the confirm (§5); `forbidden` also refreshes | per alert |
| Only the creator | 1 member | the creator's row; no Remove anywhere | Invite (board page) |
| Not found, error, loading | as the board page | B4 not-found and error pages; skeleton: crumb bar, `h1` bar 160 × 36, count bar 80 × 14, three 64 px rows | — |

### 3.6 Lightbox

| State | Trigger | What shows |
|---|---|---|
| Owner, from the board | `from=board:<id>` (or `board:<id>:mine`), the Shot is linked to that Board | Back "Back to *board name*" → `/boards/<id>#shot-<id>` (`?view=mine` for `:mine`); owner sections as today; that Board not in "Also on" |
| Owner, from elsewhere | other or no `from` | Back as today; "Also on: *board name*" link → `/boards/<id>#shot-<id>` |
| Other viewer, from the board | as above, `viewer: 'other'` | Back "Back to *board name*"; line "Shot by *name*"; photo alt "Shot by *name* for *board name*, *date*"; device and EXIF; **no** share switch, Self-check, Self-critique, Pairs, Also on, Delete shot; no "Try this drill"; reaction chips and Report only when the Shot is also shared and not hidden (E3/E5 rules) |
| Other viewer, no valid `from` | `from` missing, malformed or a Board this Shot is not on | Back to the first Board wall of this Shot the viewer can read; else the E3 fallback (assignment Everyone tab, else `/learn`); line "Shot by a member" |
| Foreign Board id | `from=board:<uuid>` of a Board the viewer cannot read, or the Shot is not on it | ignored, as the row above (owner: `/shots`) |
| Unreadable Shot | non-member, removed member (E3 `ShotGone`, HTTP 200, same page for every unreadable id) | "This shot is no longer shared" page; with a `from=board:` value the link reads **Go to Boards** (`/boards`), never the board name |

### 3.7 Loading skeleton (`boards/[id]/loading.tsx`)

Static `--line` blocks: crumb bar 120 × 14; `h1` bar 60 % × 36; meta bar 220 × 13; action bars (phone: two 96 × 44;
from 768 px: three on the right); target block 70 % × 48; card blocks (phone: one 100 % × 200 then three 44 px rows;
tablet two, laptop three 100 % × 220 cards); `h2` bar 160 × 28; tab bar 220 × 44; 4 thumb tiles in the grid columns.

### 3.8 My shots and the Boards list

| State | Trigger | What shows |
|---|---|---|
| Board filter | `board=<uuid>` in the viewer's Board allowlist | select shows it; count "*m* of *n* shots"; grid of own Shots linked to that Board; Clear filters |
| Unknown board value | not in the allowlist (left, removed, foreign, malformed) | dropped; "All boards" |
| No boards | member of none | no Board select |
| Row, target set | list row | "… · your target: *text* · *k* of *n*" |
| Row, target null | separate, waiting (or swap not run) | "… · waiting for your target · *k* of *n*" |
| Row, progress read fails | count query fails | B4 meta line only |

## 4. Interactions

- **Post shot** (header, from 768 px): `<Link href="?post" scroll={false}>`; the B3 sheet opens with this Board
  selected (path match), share switch off (G10). Close returns focus to Post shot (L5). **Post frame** in the own card
  and **Post the first shot** / **Post your first shot** links do the same; focus returns to the pressed link.
- **Invite** and Options → **Invite link**: `?invite` (B4 sheet). Options → **Regenerate link**: `?invite=regenerate`,
  which opens the B4 sheet with the regenerate confirm already expanded and focus on its **Cancel** (B4 safe choice);
  `?invite` alone is unchanged. Closing the sheet focuses **Invite** (B4), which exists whenever these rows exist.
- **Options:** `button aria-expanded aria-controls="board-options"`. Opening moves no focus (S4 Change decks); Tab
  continues into the panel. Escape inside the panel, or pressing Options again, collapses it and focuses Options.
  Following a navigation row collapses it. Only one confirm is open at a time; Cancel restores the row and focuses it.
- **Close board** → `closeBoardAction(boardId)` → refresh. After close, the header status "Closed" (`tabIndex={-1}`)
  takes focus because the Close row is gone. No undo: a Board cannot reopen (B2, journey §3.6); the confirm says what
  stays.
- **Leave board** → `leaveBoardAction(boardId)` (calls `removeBoardMember(boardId, me)`) → `router.push('/boards')`;
  the route announcer reads "Boards". No optimistic removal.
- **Members page Remove** → `removeMemberAction({ boardId, userId })` → refresh. The RPC also rotates the Board code
  (DL-0045); the status line says so. Focus moves as §3.5. No undo: the member needs the new invite link to rejoin.
- **Blocked controls** (swap running): `aria-disabled="true"`, focusable, `aria-describedby` to the reason; pressing
  them does nothing.
- **Errors** clear on the next press of the same control. `forbidden` on Close or Remove also calls `router.refresh()`,
  so a removed creator-to-be or a changed role shows the real state (or the 404).
- **Countdown:** `SpinTimer` with `endsAt = boardTimerEndsAt(created_at, timer_minutes)` and `initialNow` from the
  server; it ticks, re-syncs on `visibilitychange`, and announces "Time's up." once through its own status region when
  the client saw it running. The "Posting stays open." line appears with the "Time's up" state on the client, without
  a reload. The countdown never disables anything (G8). It is hidden once the Board is closed.
- **Tabs:** links `?view=members#wall` and `?view=mine#wall`, `aria-current="page"` on the active one; focus stays on
  the pressed link after the navigation (E3). No arrow-key handling (they are links, not `role="tab"`).
- **Open a Shot:** each thumb is `<a id="shot-<id>" href="/shots/<id>?from=board:<boardId>">` on the Members tab and
  `…?from=board:<boardId>:mine` on My shots. Back and Escape return to `/boards/<id>[?view=mine]#shot-<id>`;
  `FocusFromHash` focuses that thumb.
- **Card frames** are decorative and not links; the wall holds each Shot's link once.
- **Live updates:** none. Other members' new Shots appear on reload or after the viewer's own post refresh.
- **Dates** ("Ends Sat 23 Oct") use `EndsLabel` (device zone after hydration).
- **Motion:** none added. The panel and confirms appear without transition; B5's 200 ms target fade is unchanged.

Keyboard paths:

- Board, laptop: nav → breadcrumb "Boards" → Invite → Post shot → Options → [panel rows → confirm buttons] → swap panel
  (B5) → each card's B5 action and editor → own Post frame → tab Members → tab My shots → thumbs in order (each own
  thumb followed by its badge control, E1) → Try again / empty-state link when shown.
- Board, phone: nav → breadcrumb → Invite → Options → [panel] → swap panel → own card (action, Post frame) → compact
  rows' actions → tabs → thumbs. The tab bar camera stays in the shell order.
- Members page: breadcrumbs → each row's Remove → [Cancel → Remove] → next row.
- My shots: Course → Assignment → **Board** → Device → Shared only → Apply filters → Clear filters → thumbs.

## 5. Copy

Constants live in `src/domains/challenges/domain/board-page-model.ts` as `BOARD_PAGE_COPY` (Board page, Options,
Members page, list row) and in `shots/domain` for the lightbox (`lightbox-model.ts`) and the filter (`archive.ts`).
Key names are the implementer's call; the strings are fixed. *Italics* are inserted values; board names, member names
and targets render as text, never HTML. Plurals: "1 member" / "*m* members". *k* is capped at *n* (L6 rule: "3 of 3"
with extras on the wall).

### 5.1 Header

| Key | Where | String |
|---|---|---|
| — | meta line | B4/B5 `boardMeta` unchanged |
| — | status | Ends *Sat 23 Oct* · Closed (B4) |
| `countdown` | readout | *42:17* left · *3:12:05* left · Time's up (`countdownLabel`, unchanged) |
| `timeUpLine` | under the readout when time is up | Posting stays open. |
| `timeUpStatus` | `SpinTimer` status | Time's up. (unchanged) |
| `closedNote` | under the status, closed | This board is closed. Members can still see every shot. |
| `invite` | header button | Invite (B4) |
| `postShot` | header button visible / name | Post shot / Post shot to *board name* |
| `options` | button | Options |
| `optionsLabel` | panel `aria-label` | Board options |

### 5.2 Options panel

| Key | Where | String |
|---|---|---|
| `inviteLink` | row | Invite link |
| `regenerateLink` | row | Regenerate link |
| `members` | row | Members |
| `closeBoard` | row and confirm button | Close board |
| `closeConfirm` | confirm text | Close *board name*? Nobody can post to it after this. Members can still see every shot. |
| `closing` | pending | Closing… |
| `closedStatus` | status | Board closed. Members can still see every shot. |
| `leaveBoard` | row and confirm button | Leave board |
| `leaveConfirm` | confirm text | Leave *board name*? Your shots leave this board and stay in My shots. To come back, you need an invite link. |
| `leaving` | pending | Leaving… |
| `leaveBlocked` | reason under the row | You can't leave while the swap is running, because a member is spinning your target. You can leave once the board closes. |
| `cancel` | button | Cancel |

### 5.3 Targets section additions

| Key | Where | String |
|---|---|---|
| `membersHeading` | same-mode section `h2` | Members |
| — | separate-mode `h2` | Targets (B5) |
| `progress` | card, compact row, group line, list row, members row | *k* of *n* |
| — | how line with progress | *how* · *k* of *n* (e.g. "spun · 2 of 3") |
| `postFrameName` | own Post frame accessible name | Add shot *k + 1* of *n* |

### 5.4 Wall

| Key | Where | String |
|---|---|---|
| `wallHeading` | `h2` | Board shots |
| `wallHelp` | help line (mockup) | Board shots are visible to members only, unless a member shares them to Everyone. |
| `tabsLabel` | `nav` `aria-label` | Shots |
| `tabMembers` | tab | Members · *N* (count unreadable: Members) |
| `tabMine` | tab | My shots · *n* (count unreadable: My shots) |
| `groupLine` | under each group `h3` | *name* · *k* of *n* (own: You · *k* of *n*) |
| `noTarget` | group `h3` when null | No target yet |
| `groupEmpty` | group with no Shots | No shots yet. |
| `membersEmpty` | Members, 0, open | No shots yet. When members post, their shots show here. |
| `postFirst` | link after it | Post the first shot |
| `membersEmptyClosed` | Members, 0, closed | Nobody posted to this board. |
| `mineEmpty` | My shots, 0, open | No shots yet. Post your first shot for this board. |
| `postYourFirst` | link after it | Post your first shot |
| `mineEmptyClosed` | My shots, 0, closed | You didn't post to this board. |
| `wallFailed` | wall error | Couldn't load the board's shots. |
| `tryAgain` | link after it | Try again |
| `listMembers` | flat grid `aria-label` (same mode) | Members' shots |
| `listGroup` | group grid `aria-label` | Shots by *name* (own: Your shots) |
| `listMine` | My shots grid `aria-label` | Your shots on this board |
| — | thumb link name (`alt`) | Your shot, *date* · Shot by *name*, *date* (L6 date "12 October 2026"; unavailable: + ", image unavailable") |
| — | caption (same mode, Members tab) | *name* · You |

### 5.5 Options actions: errors

| Error | Close board | Leave board |
|---|---|---|
| `forbidden` | Only the board's creator can close it. | You're no longer on this board. · link "Go to Boards" |
| `owner_cannot_leave` | — | The board's creator can't leave. Close the board instead. |
| `invalid`, `server_error` | Couldn't close the board. Try again in a moment. | Couldn't leave the board. Try again in a moment. |
| `unauthenticated` | You're signed out. Sign in, then try again. · link "Sign in" | same |
| offline | You're offline, so the board wasn't closed. | You're offline, so you're still on this board. |

### 5.6 Members page

| Key | Where | String |
|---|---|---|
| — | `<title>` | Members · *board name* · Photo Academy |
| — | breadcrumbs | Boards › *board name* › Members |
| `membersH1` | `h1` | Members |
| — | count line | 1 member · *m* members |
| `you` | own row name | You |
| `creatorSub` | creator's sub line | Creator · *k* of *n* |
| — | other sub line | *k* of *n* |
| `remove` | button visible / name | Remove / Remove *name* |
| `removeConfirm` | confirm text | Remove *name*? Their shots leave this board and stay in their My shots. The invite link changes too, so send the new one to anyone who hasn't joined yet. |
| `removing` | pending | Removing… |
| `removedStatus` | status | *name* removed. The invite link has changed. |
| `removeBlocked` | swap block line | You can't remove members while the swap is running, because each member is spinning someone's target. Close the board first to remove someone. |
| errors | `forbidden` / `invalid`, `server_error` / `unauthenticated` / offline | Only the board's creator can remove members. / Couldn't remove *name*. Try again in a moment. / You're signed out. Sign in, then try again. · Sign in / You're offline, so *name* wasn't removed. |

### 5.7 Boards list, lightbox, My shots

| Where | String |
|---|---|
| List row meta | *m* members · Ends *Sat 23 Oct* · your target: *text* · *k* of *n* (no end date: drop the Ends part; closed: Closed in its place; target null: waiting for your target) |
| Lightbox Back | Back to *board name* |
| Lightbox other-viewer line, from a board | Shot by *name* |
| Lightbox photo alt | Your shot for *board name*, *date* · Shot by *name* for *board name*, *date* |
| Lightbox Also on | Also on: *board name* (with the shot's other walls, existing pattern) |
| `ShotGone` link with a `board:` `from` | Go to Boards |
| My shots select label / first option | Board / All boards |
| My shots options | *board name* · *board name* · Closed (open Boards first, then closed; newest first in each, B4 order) |

*name* is `board_member_names` (B5 D7: "Member *N*" when null; since DL-0055 the username comes first). No counts beyond the Board's real members and Shots,
no error codes, and nothing ever names who spun a swap target (G4).

## 6. Accessibility

- **Structure.** One `h1` per page. Header actions are plain buttons and links in DOM order. The Options panel is
  `<div id="board-options" role="group" aria-label="Board options">` holding a `<ul>`; rows are links or buttons, not
  `role="menuitem"` (no menu semantics, no arrow keys). Targets keep B5's `section` / `h2` / `ul` / `h3`; same mode uses
  the same structure with `h2` "Members". The wall is `<section aria-labelledby>` "Board shots"; tabs are
  `<nav aria-label="Shots">` with two links; each grid is `<ul aria-label>` (§5.4); thumbs are `<li><figure>` with the
  link around the `img` and the caption in `figcaption` outside the link (E3). Groups are `h3` + line + list.
- **Names.** Post shot: "Post shot to *board name*" (visible text first, WCAG 2.5.3). Post frame: "Add shot *k + 1*
  of *n*". Remove: "Remove *name*". Options: visible "Options", `aria-expanded`. Icons are `aria-hidden`; card frames
  are `alt=""` inside an `aria-hidden` slots row, and the progress text carries the count.
- **Live regions.** One visually hidden `role="status"` in the header (close result) and one on the Members page
  (removed). `SpinTimer` keeps its own polite region; `MemberTargets` keeps its own. Errors are `role="alert"` lines
  with `AlertCircle`. The time's-up line and the closed note are plain text, not live.
- **Focus.** Global 2 px `--accent` ring, 2 px offset; on the tab links the ring sits outside the active bar. Focus
  moves: Options confirm → Cancel; after close → status "Closed"; after remove → next Remove (§3.5); after Leave → the
  route announcer on `/boards`; Back from the lightbox → the thumb (`FocusFromHash`). Focus never lands on `<body>`.
- **Targets.** Every control ≥ 44 × 44 px: header buttons, panel rows (48 px on phone), confirm buttons, tabs, thumbs
  (phone ≥ 170 px wide), Post frame (≥ 100 × 75 px on phone in a 3-slot row), Remove, empty-state links.
- **Not by colour alone.** Active tab: bar + weight + `aria-current`. Own card: outline + "You". Closed: the word
  "Closed" and the note. Time's up: words. Blocked controls: `aria-disabled` plus a visible reason. Progress: numbers.
- **Disabled.** `aria-disabled="true"` (focusable) with `aria-describedby` to the reason; never the `disabled`
  attribute on these.
- **Reduced motion.** Nothing added; the countdown changes text only.
- **Reflow.** At 320 px and 200 % text: header actions wrap, compact rows wrap the target under the name, the members
  page confirm buttons stack, grids stay 2 columns; no horizontal scroll.

Contrast (tokens from `src/app/tokens.css`, ratios as B4 §6 and B5 §6; no new pairs beyond these):

| Pair | Ink light | Vermilion light | Cobalt light | Dark (Ink / vermilion / cobalt) | Needs |
|---|---|---|---|---|---|
| `--fg` on `--bg` (titles, countdown, closed note, rows, confirm text) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--muted` on `--bg` (meta, help line, progress, captions, reasons, time's-up line) | 5.3:1 | same | same | 6.7:1 | 4.5:1 |
| `--bg` on `--accent` (Post shot primary) | 18.9:1 | 5.1:1 | 7.1:1 | 18.9 / 6.65 / 6.85:1 | 4.5:1 |
| `--bg` on `--fg` (Close board, Leave board, Remove confirm buttons) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--fg` active tab bar, own card outline | 18.9:1 | same | same | 18.9:1 | 3:1 |
| `--muted` dashed frames | 5.3:1 | same | same | 6.7:1 | 3:1 |
| `--accent` focus ring on `--bg` | 18.9:1 | 5.1:1 | 7.1:1 | 18.9 / 6.65 / 6.85:1 | 3:1 |

`--line` (panel border, countdown box, rules, unsigned frame) is never the only cue.

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-title`, `--font-body`. No new tokens.
- **Icons** (`lucide-react`, stroke 1.75, `aria-hidden`): `Camera` (Post shot), `Link` (Invite, Invite link),
  `Ellipsis` (Options), `RefreshCw` (Regenerate link), `Users` (Members), `CircleStop` (Close board), `LogOut` (Leave
  board), `UserMinus` (Remove), `Lock` (swap block line), `Timer` (countdown, via `SpinTimer`), `Plus` (Post frame),
  `ChevronRight` (navigation rows), `ImageOff`, `AlertCircle`. All ship with `lucide-react`.
- **Reused:** `SpinTimer`, `countdownLabel`, `EndsLabel`, `boardStatus`, `boardTimerEndsAt`, `boardMeta`,
  `promptSize`, `InviteSheet` (one new prop: open with the regenerate confirm expanded), `MemberTargets` and
  `member-targets-model` (cards, swap panel, `memberName`, `orderCards`), `boards.module.css` (`btn`, `ghost`,
  `primary`, `confirmRow`, `alert`, `srOnly`, card classes), the learning `Breadcrumbs`, B4 `not-found.tsx` /
  `error.tsx`; shots `ThumbLink` / `ThumbGrid` markup, `ShareBadge`, `FocusFromHash`, `EscapeTo`, `ShotGone`, the E3
  tab and figcaption styles, L8 filter field styles. Cross-context reuse goes through each `index.ts`.
- **Changed:**
  - `challenges/ui/BoardHeader.tsx` — rebuilt: countdown, time's-up line, closed note, Post shot, Options button and
    panel (client island for the panel only), header status region; the wall placeholder line is removed.
  - `challenges/ui/MemberTargets.tsx` — progress, frame slots, Post frame, phone compact rows, same-mode cards.
  - `challenges/ui/BoardList.tsx` — row meta with target and progress.
  - `challenges/ui/InviteSheet.tsx` — `confirmFirst` (implementer names it) for `?invite=regenerate`.
  - `shots/domain/lightbox-model.ts` — `boardWallRef({ id, name })` → `{ href: '/boards/<id>', title: name,
    selfCheck: null }`; `from` values `board:<uuid>` and `board:<uuid>:mine` matched only against this Shot's own
    board refs; other-viewer back to a board wall; `memberName` for the line and alt when known.
  - `shots/ui/Lightbox.tsx` — "Shot by *name*"; Report only for shared, not-hidden Shots.
  - `shots/domain/archive.ts` — `board` filter (allowlist of the viewer's Board ids), `archiveFilterHref` keeps it.
  - `shots/ui/ArchiveView.tsx` — the Board select.
  - `app/(app)/shots/[id]/page.tsx` — composes board wall refs and the member name through `@/domains/challenges`;
    `ShotGone` gets the Go to Boards link for a `board:` `from`.
- **New, pure:** `challenges/domain/board-page-model.ts` — `BOARD_PAGE_COPY`; `parseBoardView(value)`;
  `boardActions({ viewerId, ownerId, closed, swapStarted })` → which header controls and Options rows show and which
  are blocked with which reason (§3.3); `progressLabel(count, required)`; `wallGroups({ mode, members, shots, viewerId,
  required })` → same: one flat list with captions; separate: groups in card order with heading, line, items;
  `boardRowMeta({ members, endsAt, closed, targetText, mine, required, mode })` → the row's text parts; `closeErrorCopy`,
  `leaveErrorCopy`, `removeErrorCopy`.
- **New UI:** `challenges/ui/BoardWall.tsx` (server: section, help line, tabs, groups or grid, empty and failed states;
  thumbs via shots' exported `ThumbLink`), `challenges/ui/BoardOptions.tsx` (client: disclosure, rows, inline
  confirms, alerts), `challenges/ui/MemberList.tsx` (client: rows, Remove, inline confirm, status).
- **New routes:** `boards/[id]/members/{page,loading}.tsx` (not-found and error inherit from `boards/[id]`).
- **New server actions** (`challenges/server`): `closeBoardAction`, `leaveBoardAction`, `removeMemberAction`; each
  authenticates, Zod-parses, and calls the B2 RPCs; the swap-running check is also enforced in the database: `remove_board_member` raises `P0001` `swap_started` (§10, 1), which `BoardError` maps to `swap_started`.

## 8. Bans respected

- Emoji icons: none; Lucide only.
- Kicker or eyebrow labels: none. "Board shots", "Targets", "Members" are real headings; the help line sits under its
  heading; group lines sit under their `h3`.
- Breadcrumbs for wayfinding: "Boards › *name*" and "Boards › *name* › Members"; the lightbox Back link names the
  Board.
- Decorative monospace: none; counts and the countdown use Inter tabular figures.
- Glass and backdrop blur: none; the Options panel is a flat bordered box.
- Gradient text: none; emphasis is serif size.
- Craft floor: no new modal (Options is a disclosure, confirms are inline, the invite sheet is B4's); cards are not
  nested (the slots row is content inside a card, not a card); no coloured side borders; no hero metrics (progress is
  "2 of 3" text, no rings or bars); skeletons, not spinners; errors name the problem and the recovery; one authored
  motion stays B5's target fade.

## 9. Test hooks

### Pure models

`tests/unit/challenges/board-page-model.test.ts` (each positive with its negative):

- `boardActions`: every column of §3.3 (creator / member × open / swap running / closed); Leave hidden for the
  creator; Leave and Remove blocked with the §5 reasons only while swap running **and** open; Post shot hidden when
  closed and shown after time's up.
- `parseBoardView`: absent, `members` → `members`; `mine` → `mine`; `everyone`, `''`, an array → `members`.
- `progressLabel(2, 3)` "2 of 3"; `(5, 3)` "3 of 3"; `(0, 1)` "0 of 1".
- `wallGroups`: same → one flat list, posting order, captions "You" / name; separate → viewer's group first, then
  `joined_at`; heading = target or "No target yet"; line "Anna · 2 of 3" / "You · 0 of 3"; a member with no Shots has
  an empty group; a removed member's Shots are not passed in, so never grouped.
- `boardRowMeta`: target set, target null ("waiting for your target"), closed, no end date, grid board (B4 line only).
- Error copy functions: each `BoardError` and `offline` per action equals §5.5 / §5.6.
- `BOARD_PAGE_COPY` equals §5.

`tests/unit/shots/lightbox-model.test.ts` (extended; one shared fixture Board id with the challenges tests):

- Owner, `from=board:<id>` with the Shot on that Board → back `/boards/<id>`, Board not in `alsoOn`; `board:<id>:mine`
  → `/boards/<id>?view=mine`; another Board's id, a malformed value, `board:` alone → `/shots`, Board in `alsoOn`.
- Other viewer, valid board `from` → back `/boards/<id>`, `tryHref` null, `alsoOn` empty, `selfCheck` null; no `from`
  → first board ref; no board ref → E3 fallback unchanged.

`tests/unit/shots/my-shots-filter.test.ts` (extended): `board` kept only when in the allowlist; a repeated, empty or
foreign value dropped; `archiveFilterHref({ board })` keeps it beside the other filters.

### Accessible handles

| Hook | Query |
|---|---|
| Board heading | `getByRole('heading', { level: 1, name: <board name> })`; `getByRole('navigation', { name: 'Breadcrumb' })` |
| Countdown | `getByRole('timer')` text `/ left$/` or "Time's up"; text "Posting stays open." only when time is up |
| Closed | text "Closed"; text "This board is closed. Members can still see every shot."; `queryByRole('link', { name: /^Post shot/ })` null; `queryByRole('link', { name: /^Add shot/ })` null |
| Post shot | `getByRole('link', { name: 'Post shot to <board name>' })` href ends `?post` (from 768 px); `getByRole('link', { name: 'Add shot 3 of 3' })` |
| Options | `getByRole('button', { name: 'Options' })` with `aria-expanded`; `getByRole('group', { name: 'Board options' })`; rows `getByRole('link', { name: 'Invite link' })`, `'Regenerate link'`, `'Members'`; `getByRole('button', { name: 'Close board' })`, `'Leave board'` |
| Confirms | text /^Close .+\? Nobody can post/ and /^Leave .+\? Your shots leave/; `getByRole('button', { name: 'Cancel' })` focused; pending `'Closing…'` / `'Leaving…'` |
| Leave blocked | `getByRole('button', { name: 'Leave board' })` `aria-disabled="true"` with description starting "You can't leave while the swap is running" |
| Close status | `getByRole('status')` "Board closed. Members can still see every shot." |
| Targets | B5 hooks; same mode `getByRole('heading', { level: 2, name: 'Members' })`; card text "spun · 2 of 3" |
| Wall | `getByRole('region', { name: 'Board shots' })`; text "Board shots are visible to members only, unless a member shares them to Everyone."; `getByRole('navigation', { name: 'Shots' })` → `getByRole('link', { name: /^Members/ })` `aria-current="page"` by default, `getByRole('link', { name: /^My shots ·/ })` |
| Groups | `getByRole('heading', { level: 3, name: 'Something red' })`; text "Anna · 2 of 3"; `getByRole('list', { name: 'Shots by Anna' })`; same mode `getByRole('list', { name: "Members' shots" })` |
| Thumbs | `getByRole('link', { name: /^Shot by Anna, / })` href `/shots/<id>?from=board:<boardId>`; own `getByRole('link', { name: /^Your shot, / })`; on My shots `getByRole('list', { name: 'Your shots on this board' })`, href ends `:mine` |
| Empty | texts in §5.4; `getByRole('link', { name: 'Post the first shot' })` / `'Post your first shot'` |
| Wall failed | text "Couldn't load the board's shots."; `getByRole('link', { name: 'Try again' })` |
| Members page | `getByRole('heading', { level: 1, name: 'Members' })`; `getByRole('button', { name: 'Remove Ben' })`; no `Remove <creator>` button; confirm text /^Remove Ben\? Their shots leave/; `getByRole('status')` "Ben removed. The invite link has changed."; blocked: each Remove `aria-disabled="true"`, text starting "You can't remove members while the swap is running" |
| Not found | removed member or non-member at `/boards/<id>` and `/boards/<id>/members`: status 404, `getByRole('heading', { level: 1, name: 'Board not found' })` |
| Lightbox | `getByRole('link', { name: 'Back to <board name>' })` href `/boards/<id>#shot-<shotId>`; other viewer: text "Shot by Anna", `queryByRole('switch')`, `queryByRole('button', { name: 'Delete shot' })`, `queryByRole('list', { name: 'Self-check' })`, `queryByText(/^Also on/)` all null; Report absent on a private board Shot |
| Gone page | non-member with `from=board:<id>`: `getByRole('heading', { level: 1, name: 'This shot is no longer shared' })`, `getByRole('link', { name: 'Go to Boards' })`, board name absent |
| My shots | `getByRole('combobox', { name: 'Board' })` with first option "All boards"; absent with no Boards |
| Boards list | row text "your target: Something red · 1 of 3" |

Manual verifier checks: 390, 768 and 1440 px; light and dark with all three accents; keyboard paths in §4; a 1-minute
timer reaching "Time's up" with a post after it; close as creator (Post shot gone, wall readable); leave as a member
(Shot gone from the creator's wall, still in My shots); remove from the Members page (404 on the removed member's
reload, invite link changed); Blind Swap after Start the swap: Leave and Remove blocked, unblocked after Close; Reduce
Motion on; a 60-character board name at 768 px.

## 10. Open questions — Defaults chosen

The owner said "just go"; these defaults apply and can be overridden at PR review.

1. **The swap lock is enforced in the database; the UI block is a courtesy.** B5's migration makes
   `remove_board_member` fail with `P0001` `swap_started` while an open Board's swap has started (`swap_started_at`
   set, `closed_at` null), so a member cannot leave or be removed through PostgREST and orphan a recipient. B6 maps
   that to `BoardError` `swap_started` and blocks the Leave and Remove controls with the reason, so nobody hits the
   refusal by accident. The lock lifts once the Board closes, so nobody is stuck on a Board for good (principle 3: a
   member can always take their Shots off a Board in the end).
2. **Removing someone during a running swap also needs Close first.** The alternative is re-pairing (B5 open question
   5), which is more work. Default: Close first, then remove.
3. **Member names in the lightbox.** Default: when it is opened from a board wall, another member's Shot reads "Shot by
   *name*". Members already see each other's names on the cards. Opened from Everyone it stays "Shot by a member".
   Alternative: "Shot by a member" everywhere.
4. **Card frames are not links.** Default: decorative, so each Shot is one tab stop on the wall. Tapping a photo in a
   card on the laptop does nothing. Alternative: links with `tabIndex={-1}` (pointer only).
5. **Default tab is Members.** The viewer's own frames are already at the top, so the wall opens on everyone else's
   Shots. Alternative: My shots first.
6. **Posting order on every wall view**, including the flat same-mode grid (L6 and S5 rule). E3's Everyone grid is
   newest first; the board follows the slots instead.
7. **Members management is a page** (`/boards/[id]/members`), not a section inside the Options panel or a dialog.
8. **Own card heading stays "You"** (B5) at every width. The mockup's phone label "Your target" comes from placing the
   card first and from the hidden "Target: " prefix. Renaming would break B5's tests for little gain.
9. **No Post shot in the phone header** (mockup). Phone posts through the own card's Post frame and the tab bar camera.
   Once every frame is filled, only the camera is left. Alternative: a full-width Post shot under the own card.
10. **No message after Leave.** `/boards` simply no longer lists the Board (L8 open question 3 precedent). Alternative: a
    one-time "You left *board name*." line, which needs a URL flag.
11. **A non-member's lightbox URL is not a 404.** Journey D2 expects 404, but the E3 `ShotGone` page (HTTP 200, the same
    page for every unreadable id) ships today and leaks nothing. Default: keep it and only add the Go to Boards link.
    A 404 only for board Shots would need to know the Shot is a board Shot, and the page must never reveal that.
12. **Regenerate from Options opens the invite sheet** with its confirm already open (`?invite=regenerate`), so the
    regenerate flow stays in one place. Alternative: confirm inside the panel.
