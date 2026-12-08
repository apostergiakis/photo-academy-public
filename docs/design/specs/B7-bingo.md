# B7 Photo Bingo — design spec

## 1. Subtask and sources

- Blueprint: [261016g_boards.md, B7](../../planning/completed/261016g_boards.md), "Photo Bingo"; learner journey §3.2
  step A2 (template step) and §3.4 steps C1–C3 (3 × 3 card, Ben's mark is not Anna's, "Line!", "Full card"); gate G7
  (Bingo 3 × 3 or 5 × 5 needs at least 9 / 25 distinct Prompts in the chosen decks)
- [PRD 05](../../prd/05-boards.md): "As a member of a Bingo board, I see a grid of prompts, mark a cell by posting a
  shot to it, and see when I complete a line or the full card"; scope "line and full-card status are derived, not
  stored. Grid view on the wall"; acceptance "one member's marks are not another's"
- Extends, never restyles: [B4-board-create-join.md](B4-board-create-join.md) (form, template cards, alerts),
  [B5-board-targets.md](B5-board-targets.md) (template grid, "B7 adds Photo Bingo as the fourth"; card, slot and
  frame classes), [B6-board-page.md](B6-board-page.md) (header, targets slot "B7 adds the grid there", wall, tabs,
  groups, lightbox `from=board:`), [B3-board-destination.md](B3-board-destination.md) §2.4 (`?post&board&cell`
  preselects the Board and carries the cell silently)
- No mockup. Derived from [visual-direction.md](../visual-direction.md) "Signature move — frame slots": a Bingo cell
  is a frame slot. Empty = dashed frame with the Prompt in it; marked = the learner's photo filling the frame. Nearest
  approved screen: [03-spin-board.html](../mockups/03-spin-board.html) board half (frame slots inside member cards)
- Code read: `challenges/domain/{bingo,boards,board-form-model,board-page-model,draw,limits}.ts`,
  `challenges/ui/{BoardForm,DeckPicker,MemberTargets,BoardWall}.tsx`, `challenges/server/{create-board,board-queries}.ts`,
  `app/(app)/boards/[id]/page.tsx`, `shots/domain/{upload-sheet-model,lightbox-model}.ts` (`cellFromSearch`,
  `linksFor`, `BOARD_FROM`), `shots/server/walls.ts` (`boardShotOwners`), `shots/ui/FocusFromHash.tsx`; migrations
  `20261017101202_boards.sql` (`board_cells`: `position` 0–24, `prompt_text` ≤ 120, unique per Board and ref;
  `create_board(p_settings, p_cells)` takes `[{ ref, text }]` in grid order and needs exactly `grid_size²` cells) and
  `20261017130137_board_shots.sql` (one link per Shot and Board, optional `board_cell_id`)
- Built-in Prompt texts measured for wrapping: the longest today is 75 characters ("Wait at a bus stop or beside a
  crossing, off the road, and shoot ten frames"); the column allows 120
- Glossary: Board, Board template, Bingo board, Prompt, Shot, Wall. On screen the grid is the **card** and its parts
  are **prompts**; "cell" stays a code word (glossary update for "grid" mode wording is the technical writer's, per
  the Blueprint)
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

Fixed decisions of this spec (reasons in §10):

- **Cells are links, in tab order, row by row.** No roving tabindex, no `role="grid"`. Every cell navigates (to the
  upload sheet or to the lightbox), the card renders on the server, and 9 or 25 stops is a bounded cost.
- **A marked cell shows the photo, not the Prompt.** The frame slot fills with the learner's Shot and a check badge;
  the Prompt stays in the cell's accessible name. Photos first (principle 2).
- **The card shows the viewer's marks only.** Marks come from the viewer's own links (`bingoProgress(…, viewerId, …)`).
  Other members' cards appear only on the wall's Members tab, small and read-only.
- **Lines are named in words, not drawn.** "Line!" plus "Row 2" under it. No outline on the line's cells, so nothing
  competes with the focus ring or the photos.
- **No header Post shot on a Bingo board.** Posting starts from a Prompt, so the Shot marks it. The tab bar camera
  still posts to the Board (unmarked), as on any page.
- **No "Shots each" on a Bingo board.** The card is the goal; the field is hidden and the Board stores the default.

## 2. Layout

Mobile-first. B4 shell, `--bg` page, 880 px content column. Widths checked at 390, 768 and 1440 px.

### 2.1 `/boards/new` with Photo Bingo

DOM order = focus order (bold = new for Bingo; the B5 order otherwise):

1. Template fieldset: Weekly board, Plain board, Blind Swap, **Photo Bingo** (fourth, as B5 pinned)
2. Name
3. **Card size** fieldset (in the Challenge slot; Challenge is not shown for Bingo)
4. Decks (deck line, Change decks, picker) and the **prompt count helper**
5. Timer
6. Ends
7. alert and **Create and invite**

No Target reel, no Spin, no Shots each for Bingo.

| Region | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Template cards | stacked, 8 px gap; Photo Bingo last | 2 × 2, 12 px gap; Photo Bingo fills row 2 right, beside Blind Swap | same as tablet |
| Card size cards | two B4 template-style radio cards stacked, 8 px gap | two side by side, 12 px gap, 560 px column | same as tablet |
| Card size card | 1 px `--line`, 10 px radius, 14 px padding, native radio 20 px `accent-color: var(--accent)`; title 15 px 500 `--fg`; line 13 px `--muted`; checked = 1 px `--fg` border + inset 1 px `--fg` (B4) | same | same |
| Prompt count helper | 13 px `--muted`, 8 px under the deck line, tabular figures, max 56ch | same | same |
| Card size error | B4 `fieldError` (13 px `--fg` + `AlertCircle` 16 px) under the Card size cards | same | same |
| Ends helper | B4 "Optional. Leave it empty to keep the board open." (Plain wording) | same | same |

### 2.2 `/boards/[id]` DOM order for a Bingo board (= focus order)

breadcrumbs "Boards › *name*" → `h1` → meta line → status line → [time's up line] → [closed note] → header actions
(Invite · Options; **no Post shot**) → [Options panel] → **card section** (`h2` "Your card", headline, summary, help
line, the card, [marks alert]) → wall section (`h2` "Board shots", help line, tabs, **grid view** on Members) → end.

The card section sits where B6 renders `MemberTargets` (the targets slot). Bingo boards render no `MemberTargets`
and no shared target paragraph.

### 2.3 Card section

`<section id="card" aria-labelledby="card-heading">`, 24 px under the header (B5 targets rhythm).

| Region | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| `h2` "Your card" | Instrument Serif 28 px, `tabIndex={-1}` (focus target of "Go to your card") | 30 px | 30 px |
| Headline ("Line!" / "Full card") | Instrument Serif 32 px `--fg`, 8 px under the `h2`; absent with no line | 36 px | 36 px |
| Summary | 14 px 500 `--fg`, tabular figures: "5 of 9 marked" or "5 of 9 marked · Row 2" | same | same |
| Help line | 13 px `--muted`, 4 px under the summary, max 62ch | same | same |
| Card | `<ol>`, CSS grid, `repeat(size, minmax(0, 1fr))`, 16 px under the help line, left-aligned | same | same |
| Card width, 3 × 3 | full content width (about 358 px) | max 480 px | max 520 px |
| Card width, 5 × 5 | full content width | full column (about 704 px) | max 760 px |
| Gap | 3 × 3: 6 px · 5 × 5: 4 px | 3 × 3: 8 px · 5 × 5: 6 px | 3 × 3: 10 px · 5 × 5: 8 px |
| Resulting cell | 3 × 3: about 115 px · 5 × 5: about 68 px | 3 × 3: about 155 px · 5 × 5: about 136 px | 3 × 3: about 167 px · 5 × 5: about 146 px |

**Cell box.** `aspect-ratio: 1` with the default `min-height: auto`, so a long Prompt grows its row instead of being
cut (§2.4). Radius 6 px (5 × 5 on phone: 4 px). Every cell in a row takes the row's height (grid stretch).

**Empty cell, open Board (a link).** 1.5 px dashed `--muted` border (the frame slot), `--bg` fill. The Prompt top-left,
Inter 500 `--fg`, `hyphens: auto`, `overflow-wrap: anywhere`; `Plus` bottom-right in `--muted`. Hover (pointer):
`color-mix(in srgb, var(--fg) 4%, var(--bg))` fill (U1). Pressed: none beyond the browser's.

| Cell text | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| 3 × 3 | 14 px / 1.3, padding 8 px, `Plus` 16 px | 16 px / 1.3, padding 12 px, `Plus` 18 px | 17 px / 1.3, padding 14 px, `Plus` 18 px |
| 5 × 5 | 12 px / 1.25, padding 5 px, no `Plus` (the text needs the width; the dashed frame carries the meaning) | 13 px / 1.3, padding 8 px, `Plus` 14 px | 14 px / 1.3, padding 10 px, `Plus` 16 px |

**Marked cell (a link).** No border. `<img alt="">` fills the cell, `object-fit: cover`, same radius. Check badge
bottom-right, 6 px inset: a 22 px disc of `--fg` with a 2 px `--bg` ring and `Check` 14 px in `--bg` (5 × 5 phone:
18 px disc, `Check` 12 px, 4 px inset). The two-tone ring keeps the badge visible on any photo. Unsigned thumb: 1 px
`--line` border, `ImageOff` 16 px `--muted` centred, badge kept. No Prompt text drawn; it is in the name (§6).

**Empty cell, closed Board (not a link).** Same dashed frame and Prompt, no `Plus`, no hover; `<li>` text only.

**Marks alert.** When the Shots read fails: B6 `wallState` line under the card: `AlertCircle` 16 px + text + **Try
again** link (§5).

### 2.4 Long Prompts at 390 px

Measured against the longest built-in Prompt (75 characters) and the 120-character limit:

| Card | Text box | About | 75 characters | 120 characters |
|---|---|---|---|---|
| 3 × 3 | 99 px at 14 px | 14 characters a line | 6 lines, row about 124 px | 9 lines, row about 180 px |
| 5 × 5 | 58 px at 12 px | 9 characters a line | 9 lines, row about 145 px | 14 lines, row about 220 px |

Rows grow, columns never. A long word ("condensation", 12 characters, about 70 px at 12 px) hyphenates (`lang="en"`
on `<html>`) and falls back to `overflow-wrap: anywhere`. Nothing is clamped or ellipsised: the learner reads the
whole Prompt before shooting. A 5 × 5 card of long Prompts is tall on a phone; that is accepted (§10, 4).

**Reflow (320 px, 200 % text).** The card is two-dimensional content (WCAG 1.4.10 exception): its `<ol>` keeps
`minmax(56px, 1fr)` columns and the card's wrapper scrolls sideways (`overflow-x: auto`) only when 5 columns no longer fit. The wrapper is always a
focusable region (`role="region"`, `tabIndex={0}`, named "Your card", focus ring), not only when it scrolls, because
the page cannot know when it will; it keeps 4 px of padding (2 px ring plus 2 px offset) around the cells, with an
equal negative margin so the layout does not move, since `overflow-x: auto` also clips the cells' own focus rings. The
page itself never scrolls sideways. Built this way in B7 (implementer deviation from "only when it scrolls",
accepted).

### 2.5 Wall: grid view on the Members tab

B6 wall section, help line and tabs unchanged. On a Bingo board the Members tab renders one **group per member**,
viewer first then `joined_at` (B6 `orderCards`):

| Region | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Group | 24 px above; stacked: `h3`, line, small card, thumbs | `h3` and line on top; small card left, thumbs right, 16 px gap, `align-items: start` | same as tablet |
| `h3` | member name ("You" for the viewer), Instrument Serif 24 px | 26 px | 26 px |
| Line | 13 px `--muted` tabular: "4 of 9 marked" / "5 of 9 marked · Line!" / "9 of 9 marked · Full card" | same | same |
| Small card | `<ol>`, 10 px under the line; 3 × 3: 40 px cells, 4 px gap (128 px); 5 × 5: 28 px cells, 3 px gap (152 px) | 3 × 3: 56 px, 6 px gap (180 px); 5 × 5: 36 px, 4 px gap (196 px) | same as tablet |
| Small empty cell | 1 px dashed `--muted`, 3 px radius, no text | same | same |
| Small marked cell | `<img alt="">` cover, 3 px radius; no badge (filled vs dashed carries it, and the text names it) | same | same |
| Thumbs | B6 group `ThumbGrid` of that member's Shots (every Shot, cell or not), 12 px under the card, 2 columns | 3 columns, beside the card | 4 columns, beside the card |
| No Shots | B6 "No shots yet." in the thumbs slot | same | same |

The small cards are pictures of progress, not controls. Each Shot is a tab stop once, in the thumbs (B6 rule: "cards
summarise, the wall lists").

The My shots tab is B6 unchanged except its empty state (§3.3).

### 2.6 Boards list row and meta line

- Meta line: B4 `boardMeta` gains a Bingo kind: "*m* members · Photo Bingo · 3 × 3". No "shots each".
- Boards list row: B6 keeps the B4 line for Bingo (no target, no progress). Unchanged here (§10, 9).

## 3. States

### 3.1 Form

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Bingo chosen | Photo Bingo radio | Card size with **3 × 3** checked; prompt count helper; no Challenge, reel, Spin or Shots each; Ends optional (cleared when coming from Weekly, kept from Plain or Blind Swap) | Create and invite |
| 5 × 5 chosen | 5 × 5 radio | helper recounts against 25 | Create and invite |
| Enough prompts | distinct prompts in chosen decks ≥ size² | helper "Your decks have *N* different prompts. A 3 × 3 card needs 9." | Create and invite |
| Too few, before submit | count < size² | the same helper with live numbers, for example "Your decks have 13 different prompts. A 5 × 5 card needs 25."; no error styling yet | add a deck or pick 3 × 3 |
| Too few, on submit | client check `pool_too_small` | Card size error (§5); `aria-invalid` on the checked size radio; focus there; nothing sent | fix |
| No decks | 0 decks chosen | helper "Choose decks to fill the card."; on submit B4 decks error "Choose at least one deck." | choose |
| Server `pool_too_small` / `grid_size` | server rules (count differs, a deck changed) | Card size error, server wording (§5) | fix |
| Leave Bingo | another template | Challenge, reel and Shots each back with their earlier values; Card size choice kept in form state | — |
| Creating, created, alerts | B4 | B4 unchanged (`/boards/<id>?invite` on success) | B4 |

### 3.2 Card (viewer's own)

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Empty card | open, 0 own cell marks | no headline; summary "0 of 9 marked"; help line (open); every cell a dashed post link | tap a Prompt |
| Some marked | 1 or more marks, no line | summary "4 of 9 marked"; marked cells show photos + badge | tap a Prompt |
| Line | `lines.length ≥ 1`, not full | headline "Line!"; summary "5 of 9 marked · Row 2" (every line named, §5.3) | tap a Prompt |
| Full card | `fullCard` | headline "Full card"; summary "9 of 9 marked"; every cell a photo; help line "Every prompt is marked. Your shots are on the board wall." | open a Shot |
| Two Shots, one Prompt | the viewer linked 2+ Shots to one cell | the first posted fills the cell and is its link; the others are on the wall | open a Shot |
| Shot without a Prompt | posted from the tab bar camera | marks nothing; on the wall only | — |
| Closed | `boardStatus` closed | summary and headline as earned; help line (closed); empty cells are plain text, not links; marked cells still open the lightbox | open a Shot |
| Queued upload | posted from a cell, not yet confirmed | the cell stays empty (marks come from confirmed links); the sheet's Posting list shows the item (L5) | sheet Retry when failed |
| Confirmed | flush 200, `router.refresh()` | the cell turns into a photo; focus stays on it; status region announces (§4) | — |
| Board closed while queued | G9 | B3 row "Board closed — saved to My shots"; the cell stays empty | — |
| Cell not on the Board | confirm `cell_invalid` (B3 flush drops only the cell) | the Shot posts to the Board unmarked; no message beyond B3's | — |
| Marks failed | `boardShotOwners` throws | prompts render; every cell is a post link (open) or text (closed); no headline, no summary; marks alert + Try again | Try again |
| Cells failed | `board_cells` read throws, or fewer than size² rows | B4 `error.tsx` for the page | Try again |
| Removed or non-member | RLS | B4 `not-found.tsx` (B6) | Back to Boards |
| Loading | navigation | B6 `loading.tsx` unchanged: the skeleton cannot know the template (§10, 8) | — |

### 3.3 Wall grid view

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Members tab, Bingo | `view` absent or `members`, `target_mode = 'grid'` | a group per member (§2.5), always, even with 0 Shots | open a Shot |
| Another member's line | their `bingoProgress` has lines | their line "5 of 9 marked · Line!"; the viewer's own card unchanged | — |
| My shots tab, empty, open | 0 own Shots | "No shots yet. Tap a prompt on your card to post one." + link **Go to your card** (`#card`) | Go to your card |
| My shots, empty, closed | B6 | "You didn't post to this board." | — |
| Wall failed | B6 | B6 failed line + Try again; groups not rendered | Try again |

The B6 "Members empty, open" state (with **Post the first shot**) never shows on a Bingo board: the groups render
instead, each with "No shots yet.".

### 3.4 Header on a Bingo board

As B6 §3.3 with one change: **Post shot** is hidden in every column (`boardActions` gets `grid: true`). Invite,
Options, countdown, close, leave and members behave as B6.

## 4. Interactions

- **Empty cell (open):** `<Link href="?post&board=<boardId>&cell=<cellId>" scroll={false}>`. The B3 sheet opens with
  this Board selected and the cell carried silently; the share switch starts off (G10). Closing the sheet returns
  focus to the pressed cell (L5 opener rule).
- **Marked cell:** `<Link href="/shots/<shotId>?from=board:<boardId>:card">`, with `id="card-<shotId>"`. Back and
  Escape in the lightbox return to `/boards/<boardId>#card-<shotId>`; `FocusFromHash` focuses that cell. The lightbox
  is B6's (owner view, names the Board).
- **After a post confirms:** the sheet refreshes the route (B6). Cells keep `key = cellId`, so the focused link
  survives the refresh and only its href, name and content change. A client island in the card compares the previous
  marks with the new ones and announces once, in one visually hidden `role="status"`:
  - a new mark: "*Prompt*, marked."
  - a new line: "*Prompt*, marked. Line! *Row 2*."
  - full card: "*Prompt*, marked. Full card."
  - first render, or a refresh with no new mark: nothing.
- **Headline motion:** when the headline appears or changes after a refresh, it fades in over 200 ms (opacity only,
  B5's `fresh` class). None under `prefers-reduced-motion: reduce`. This is the spec's one authored moment.
- **Go to your card** (My shots empty): `#card`; the `h2` takes focus (`tabIndex={-1}`).
- **Card size radios:** native group, one tab stop, arrows move and select. `setGridSize(form, 3 | 5)` changes no
  other field. The helper updates on every deck toggle and size change; it is not a live region (the user caused the
  change and reads it next).
- **Template switch:** `setTemplate(…, 'bingo')` follows the Plain Ends rule (leaving Weekly clears Ends). Challenge,
  assign, the landed target and Shots each stay in form state and come back on leaving Bingo.
- **Create:** the client sends `{ template: 'bingo', targetMode: 'grid', assignMode: null, sharedTarget: null,
  gridSize, deckRefs, shotsRequired: 3, timerMinutes, endsAt }`. The server counts the pool, draws size² Prompts with
  no repeats (`draw` with `exclude`) in random order and passes them to `create_board` as `p_cells` in grid order.
  The client never sends cell text or order.
- **No undo, no optimistic mark.** A mark is a confirmed link; deleting the Shot (L8) or leaving the Board removes it
  through the existing cascades.
- **Live updates:** none. Another member's marks show on reload (B6).

Keyboard paths:

- Form: Template radios → Name → Card size radios → Change decks → [picker] → Timer → Ends → Create and invite.
- Board, laptop: nav → breadcrumb "Boards" → Invite → Options → [panel] → [card scroller, always a tab stop] →
  cells row by row (3 × 3: 9 stops; 5 × 5: 25) → [Try again] → tab Members → tab My shots → each group's thumbs in
  order → empty-state link.
- Board, phone: nav → breadcrumb → Invite → Options → cells → tabs → thumbs. The tab bar camera stays in the shell
  order.

## 5. Copy

Form strings join `BOARD_COPY.form` (`board-form-model.ts`); card and grid-view strings live in a new `BINGO_COPY`
(`challenges/domain/bingo-grid-model.ts`); the wall's Bingo empty state joins `BOARD_PAGE_COPY`. Key names are the
implementer's call; the strings are fixed. *Italics* are inserted values. Prompt text and names render as text, never
HTML. "×" is U+00D7 with a space either side.

### 5.1 Form

| Key | Where | String |
|---|---|---|
| `bingo` | template card title / line | Photo Bingo / A card of prompts. Post a shot to mark one, then go for a line or the full card. |
| `cardSize` | fieldset legend | Card size |
| `size3` | card title / line | 3 × 3 / 9 prompts. Good for one walk. |
| `size5` | card title / line | 5 × 5 / 25 prompts. Good for a week. |
| `poolCount` | helper | Your decks have *N* different prompts. A *3 × 3* card needs *9*. |
| `poolNoDecks` | helper, 0 decks | Choose decks to fill the card. |
| `poolTooFew` (3 × 3) | Card size error | Your decks have *N* different prompts, and a 3 × 3 card needs 9. Add a deck. |
| `poolTooFew` (5 × 5) | Card size error | Your decks have *N* different prompts, and a 5 × 5 card needs 25. Add a deck or choose 3 × 3. |
| `poolTooFewServer` | Card size error from the server (no count) | These decks don't have enough different prompts for this card. Add a deck or choose a smaller card. |
| — | meta line | *m* members · Photo Bingo · 3 × 3 |

"1 different prompt" when *N* is 1.

### 5.2 Card

| Key | Where | String |
|---|---|---|
| `heading` | `h2` | Your card |
| `cardLabel` | `<ol>` name | Your card, 3 by 3 · Your card, 5 by 5 |
| `line` | headline | Line! |
| `full` | headline | Full card |
| `summary` | summary | *k* of *n* marked · with lines: *k* of *n* marked · *lines* |
| `helpOpen` | help line, open, not full | Tap a prompt to post a shot for it. Mark *3* in a row, column or diagonal for a line. Only your shots mark your card. |
| `helpFull` | help line, open, full | Every prompt is marked. Your shots are on the board wall. |
| `helpClosed` | help line, closed | The board is closed, so your card stays as it is. |
| `marksFailed` | marks alert | Couldn't load your marks. |
| — | link after it | Try again (B6 `tryAgain`, href `/boards/<id>#card`) |
| `scrollerLabel` | scroll wrapper name (always a focusable region) | Your card |

### 5.3 Line names

`lineNames(lines)` joins with " · " in this order: rows top to bottom, columns left to right, then diagonals.

| Line | String |
|---|---|
| row *i* | Row *i + 1* |
| column *i* | Column *i + 1* |
| diagonal 0 | Diagonal from top left |
| diagonal 1 | Diagonal from top right |

Example: "6 of 9 marked · Row 1 · Column 3".

### 5.4 Cell names (accessible names, not visible)

| Cell | Name |
|---|---|
| own, empty, open (link) | *Prompt*, post a shot |
| own, marked (link) | *Prompt*, marked |
| own, empty, closed (text) | *Prompt*, not marked |
| small card, marked | *Prompt*, marked |
| small card, empty | *Prompt*, not marked |

The visible Prompt starts every name (WCAG 2.5.3).

### 5.5 Announcements

| Event | String |
|---|---|
| new mark | *Prompt*, marked. |
| new mark completes a line | *Prompt*, marked. Line! *lines*. |
| new mark fills the card | *Prompt*, marked. Full card. |

### 5.6 Wall grid view

| Key | Where | String |
|---|---|---|
| `groupLine` | under each `h3` | *k* of *n* marked · with a line: *k* of *n* marked · Line! · full: *n* of *n* marked · Full card |
| `smallCardLabel` | small `<ol>` name | *name*'s card · own: Your card on the wall |
| `mineEmptyBingo` | My shots, 0, open | No shots yet. Tap a prompt on your card to post one. |
| `goToCard` | link after it | Go to your card |
| — | everything else | B6 §5.4 unchanged (help line, tabs, "No shots yet.", thumb names "Shot by Anna, *date*") |

*name* follows B5 `memberName` ("You", display name, "Member *N*"). No counts beyond the Board's real members,
cells and Shots; no claims about anyone else's progress on the viewer's own card.

## 6. Accessibility

- **Structure.** The card section is `<section aria-labelledby="card-heading">`. The card is an `<ol aria-label="Your
  card, 3 by 3">` in row-major order; each `<li>` holds one link (or text when closed). The headline and summary are
  `<p>` (no heading, no kicker). Small cards are `<ol aria-label="Anna's card">` of `<li>` with a visually hidden
  span carrying the §5.4 name; their images are `alt=""`.
- **Names.** Cells per §5.4. Icons (`Plus`, `Check`, `ImageOff`) and cell images are `aria-hidden` / `alt=""`; the
  name carries state, so "marked" never depends on the photo or the badge.
- **Keyboard model (fixed decision).** Native links in tab order, row by row. Enter opens. No arrow keys. Reasons:
  each cell is navigation (`<a>`), so `role="grid"` with roving tabindex would add a client component, custom key
  handling and a composite widget around plain links; screen reader browse mode already reads an `<ol>` with its
  count ("list, 9 items"); 9 stops is short and 25 is bounded, with the wall right after. Position is in the list
  order; which lines are done is in the summary.
- **Live region.** One visually hidden `role="status"` (`aria-atomic`) in the card section for §5.5. The marks alert
  is a plain line in the server render (B6 `wallState`), not live.
- **Focus.** Global 2 px `--accent` ring, 2 px offset, on every cell. On 5 × 5 phone (4 px gap) the ring may touch the
  neighbouring cell's edge; it stays fully visible because it is drawn above it. Focus moves: sheet close → the
  pressed cell; lightbox Back → `#card-<shotId>`; Go to your card → `h2`. Focus never lands on `<body>` after a refresh
  (stable keys).
- **Targets.** Phone 5 × 5 cells are at least 56 px square (68 px at 390 px); 3 × 3 about 115 px. Card size cards,
  template cards and Go to your card ≥ 44 px. Small-card cells are not targets.
- **Not by colour alone.** Marked: photo + two-tone check badge + name. Empty: dashed frame + `Plus` (except 5 × 5
  phone) + name. Line and full card: words. Closed: header words (B6) + help line.
- **Reduced motion.** The headline fade is removed. Nothing else moves.
- **Reflow.** §2.4. Form cards stack at 320 px; helpers wrap.

Contrast (tokens from `src/app/tokens.css`; ratios as B4 §6, B6 §6; the only new pair is the badge):

| Pair | Ink light | Vermilion light | Cobalt light | Dark (Ink / vermilion / cobalt) | Needs |
|---|---|---|---|---|---|
| `--fg` on `--bg` (Prompt text, headline, summary) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--muted` on `--bg` (help line, group line, `Plus`) | 5.3:1 | same | same | 6.7:1 | 4.5:1 (text), 3:1 (icon) |
| `--muted` dashed frame on `--bg` | 5.3:1 | same | same | 6.7:1 | 3:1 |
| `--bg` `Check` on `--fg` disc | 18.9:1 | same | same | 18.9:1 | 3:1 |
| badge on a photo | the `--bg` ring or the `--fg` disc meets 3:1 against any photo colour (one is near white, one near black) | same | same | same | 3:1 |
| `--accent` focus ring on `--bg` | 18.9:1 | 5.1:1 | 7.1:1 | 18.9 / 6.65 / 6.85:1 | 3:1 |
| hover tint (`--fg` 4 % on `--bg`) under `--fg` text | ≥ 16:1 | same | same | ≥ 16:1 | 4.5:1 |

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-title`, `--font-body`. No new tokens.
- **Icons** (`lucide-react`, stroke 1.75, `aria-hidden`): `Plus` (empty cell), `Check` (badge), `ImageOff`
  (unsigned), `AlertCircle` (errors). All ship with `lucide-react` and are already used on Boards.
- **Reused:** B4 template-card and `fieldError` styles, `boards.module.css` (`frame`, `frameEmpty`, `frameMissing`,
  `wallState`, `group`, `groupLine`, `srOnly`, `fresh`), B6 `BoardWall` groups and `ThumbGrid`, `memberName`,
  `orderCards`, `FocusFromHash`, `poolSize`, `draw`, `bingoProgress`.
- **New, pure — `challenges/domain/bingo-grid-model.ts`** (what `test-writer` pins; names are suggestions):
  - `BINGO_COPY` (§5.2–§5.6).
  - `postCellHref(boardId, cellId)` → `?post&board=<boardId>&cell=<cellId>`. The contract with B3's
    `cellFromSearch` / `destinationFromPath`; one shared fixture in both test files.
  - `cardShotHref(boardId, shotId)` → `/shots/<shotId>?from=board:<boardId>:card`.
  - `lineNames(lines: BingoLine[])` → "Row 1 · Column 3" (§5.3).
  - `bingoCard(input)`. Input: `boardId`; `size` (3 or 5); `cells` (`{ id, position, text }[]`); `shots` (`{ id,
    ownerId, cellId: string | null }[]` in posting order); `memberId`; `viewerId`; `closed`; `thumbs` (map of Shot id
    to signed URL or null). Output: `size`, `label`, `cells` (`CardCell[]` in position order), `marked`, `total`,
    `lines` (`BingoLine[]`), `fullCard`, `headline` (`'Line!'`, `'Full card'` or null), `summary`, `help`.
    `CardCell` = `{ id, position, row, column, text, state, shotId, thumbUrl, href, name }` with `state` `'marked'` or
    `'empty'`.
  - Derivation: keep only `shots` with `ownerId === memberId` and a `cellId`, the first per cell in posting order;
    marks through `bingoProgress(cells, links, memberId, size)`; `href` = `cardShotHref` for marked, `postCellHref`
    for empty when `memberId === viewerId` and the Board is open, else null; `name` per §5.4; `help` per §5.2, only
    when `memberId === viewerId`.
  - `bingoGroupLine(card)` → §5.6 group line.
  - `announcement(prev, next)` → §5.5 string or null.
- **New, pure — cell draw:** `drawCells(decks, size, random)` → `Drawn[]` of length size², no repeated ref, or null
  when the pool is short (beside `draw` in `draw.ts`, or in `bingo.ts`).
- **Changed:**
  - `board-form-model.ts` — `BoardFormTemplate` adds `'bingo'`; state adds `gridSize` (3 or 5, default 3);
    `setGridSize`; `BOARD_TEMPLATE_CHOICES` = weekly, plain, blind_swap, bingo; `toSettings` for Bingo →
    `targetMode 'grid'`, `assignMode null`, `sharedTarget null`, `gridSize`, `shotsRequired` default; new field
    `grid` (PAGE_ORDER after `name`); `RULE_FIELD` `grid_size` and `pool_too_small` → `grid`; `validateBoardForm`
    takes the client pool count (from `poolSize(chosenDecks)`) so `pool_too_small` shows before submit; `boardMeta`
    kind `'bingo'` with the grid size; §5.1 copy.
  - `BoardForm.tsx` — fourth template card; Card size fieldset in the Challenge slot; helper under decks; hides reel
    and Shots each for Bingo.
  - `server/create-board.ts` — accepts `bingo` / `grid` / `gridSize`; counts the pool; draws cells; passes `p_cells`;
    no `setBoardPool` and no target draw for grid. `server/boards.ts` `createBoard(settings, cells)`.
  - `server/board-queries.ts` — `boardDetail` also returns `targetMode` and `gridSize`; new `boardCells(boardId)`
    (members read under RLS, `position` order; throws on error).
  - `shots/server/walls.ts` `boardShotOwners` — also returns `cellId` (`shot_links.board_cell_id`), exported through
    `@/domains/shots`.
  - `shots/domain/lightbox-model.ts` — `BOARD_FROM` accepts `:card`; Back is `/boards/<id>` with hash
    `card-<shotId>`. `shots/domain/keyboard.ts` `hashTargetId` accepts `#card-<uuid>`.
  - `board-page-model.ts` — `boardActions({ …, grid })` hides Post shot for grid; `BOARD_PAGE_COPY` adds §5.6 strings.
  - `BoardWall.tsx` — mode adds `'grid'`; grid renders §2.5 groups with `BingoGrid` (small) and the member's
    `ThumbGrid`; Bingo My shots empty state.
  - `app/(app)/boards/[id]/page.tsx` — for `targetMode === 'grid'`: reads cells, renders `BingoGrid` (own) in the
    targets slot instead of `MemberTargets`.
- **New UI:** `challenges/ui/BingoGrid.tsx` — server-rendered card (`variant` `'own'` or `'small'`) from a `bingoCard`
  result; a small client child holds the status region, the previous-marks ref and the headline fade.

## 8. Bans respected

- Emoji icons: none; Lucide `Plus`, `Check`, `ImageOff`, `AlertCircle`.
- Kicker or eyebrow labels: none. "Your card" is a real `h2`; "Line!" is a result under it, not a label above it.
- Breadcrumbs for wayfinding: B6 "Boards › *name*"; lightbox Back names the Board.
- Decorative monospace: none; counts use Inter tabular figures.
- Glass and backdrop blur: none; the badge is two solid tokens; no text over photos.
- Gradient text: none; emphasis is the serif headline.
- Craft floor: no modal (the sheet is L5's); cells are frame slots, not cards in a card; no coloured side borders; no
  hero metric or progress ring ("5 of 9 marked" is a sentence); skeleton unchanged, no spinner; errors name the
  problem and the recovery; one authored motion (the headline fade).

## 9. Test hooks

### Pure models

`tests/unit/challenges/bingo-grid-model.test.ts` (each positive with its negative):

- `bingoCard` for the viewer: only the viewer's links mark; another member's link to the same cell leaves it `empty`
  with `href` = `postCellHref` (PRD criterion); a link with `cellId` null marks nothing; two Shots in one cell → the
  first posted is `shotId`; row 2 complete → `headline 'Line!'` and summary ending "· Row 2"; a column, both
  diagonals; all 9 → `'Full card'`, "9 of 9 marked"; 5 × 5 with a full diagonal → "Diagonal from top left"; closed →
  empty cells `href` null and name "*Prompt*, not marked", marked still `cardShotHref`.
- `bingoCard` for another member (small): every `href` null; names per §5.4; no `help`.
- `postCellHref` fixture: `postCellHref(BOARD, CELL)` equals `?post&board=<BOARD>&cell=<CELL>`; the same fixture in
  `tests/unit/shots/upload-sheet-model.test.ts`: `cellFromSearch` returns `CELL` and `destinationFromPath` with that
  search selects `board:<BOARD>`.
- `cardShotHref` → `/shots/<id>?from=board:<BOARD>:card`; `lightbox-model.test.ts`: owner Back `/boards/<BOARD>`,
  hash `card-<id>`; `board:<other>:card` → `/shots`; `board:<BOARD>:cards` rejected.
- `lineNames`: order rows, columns, diagonals; 1-based.
- `announcement`: no change → null; new mark → "Something red, marked."; new line → "… Line! Row 1."; full → "…
  Full card."
- `BINGO_COPY` equals §5.

`tests/unit/challenges/create-bingo.test.ts`:

- `drawCells(decks, 3, r)` → 9 distinct refs; `(…, 5, r)` → 25 distinct; 8 prompts with size 3 → null; 24 with 5 →
  null; a deck given twice counts once.
- `createBoardAction` (server modules mocked as in B4's tests): `bingo` + 3 → `create_board` gets 9 `{ ref, text }`
  cells with server text; too few prompts → `{ ok: false, error: 'invalid', rules: ['pool_too_small'] }` and no RPC
  call; `bingo` with `targetMode 'same'` → `template_mode`; client-sent cell text is ignored.

`tests/unit/challenges/board-form-model.test.ts` additions: Bingo → `grid` / `gridSize 3` / `assignMode null` /
`sharedTarget null`; `setGridSize(5)`; pool count 13 with 5 × 5 → field `grid` with "Your decks have 13 different
prompts, and a 5 × 5 card needs 25. Add a deck or choose 3 × 3."; Ends rule Weekly → Bingo clears; leaving Bingo
restores Challenge; `boardMeta` Bingo kind → "2 members · Photo Bingo · 3 × 3".
`board-page-model.test.ts`: `boardActions` with `grid: true` → `postShot` false.

### Accessible handles

| Hook | Query |
|---|---|
| Template | `getByRole('radio', { name: /^Photo Bingo/ })` is the fourth radio in `getByRole('group', { name: 'Template' })` |
| Card size | `getByRole('group', { name: 'Card size' })`; `getByRole('radio', { name: /^3 × 3/ })` checked by default; `getByRole('radio', { name: /^5 × 5/ })` |
| Bingo hides | `queryByRole('group', { name: 'Challenge' })`, `queryByRole('group', { name: 'Target reel' })`, `queryByRole('combobox', { name: 'Shots each' })` all null |
| Pool helper | text starting "Your decks have" and ending "A 3 × 3 card needs 9." (25 for 5 × 5) |
| Pool error | the checked size radio `aria-invalid="true"` and focused; text starting "Your decks have" and containing "card needs" |
| Card | `getByRole('region', { name: 'Your card' })`; `getByRole('heading', { level: 2, name: 'Your card' })`; `getByRole('list', { name: 'Your card, 3 by 3' })` with 9 `listitem`s |
| Empty cell | `getByRole('link', { name: 'Something red, post a shot' })` href `?post&board=<boardId>&cell=<cellId>` |
| Marked cell | `getByRole('link', { name: 'Something red, marked' })` href `/shots/<shotId>?from=board:<boardId>:card`, id `card-<shotId>` |
| Not mine | after Ben posts to "Something red", Anna's page has `getByRole('link', { name: 'Something red, post a shot' })` and no "Something red, marked" link |
| Line / full | text "Line!" and a summary matching /marked · Row \d/; text "Full card" and "9 of 9 marked" |
| Closed | `queryAllByRole('link', { name: /, post a shot$/ })` empty; text "The board is closed, so your card stays as it is." |
| Header | `queryByRole('link', { name: /^Post shot to / })` null on a Bingo board |
| Live | `getByRole('status')` within the card region: "Something red, marked. Line! Row 1." |
| Marks failed | text "Couldn't load your marks."; `getByRole('link', { name: 'Try again' })` |
| Grid view | `getByRole('heading', { level: 3, name: 'Anna' })`; text "5 of 9 marked · Line!"; `getByRole('list', { name: "Anna's card" })` containing text "Something red, marked"; `getByRole('list', { name: 'Shots by Anna' })` |
| My shots empty | text "No shots yet. Tap a prompt on your card to post one."; `getByRole('link', { name: 'Go to your card' })` href ends `#card` |
| Meta | text "2 members · Photo Bingo · 3 × 3" |

Manual verifier checks: 390, 768 and 1440 px for 3 × 3 and 5 × 5; light and dark with all three accents; a 5 × 5
card from Composition techniques + Ten frames one spot at 390 px (long Prompts wrap, rows grow, no clipping, no page
scroll sideways); 320 px at 200 % text (the card scrolls inside its wrapper); keyboard: cells in row order, Enter
opens the sheet, Escape returns focus to that cell, Back from the lightbox focuses the cell; VoiceOver reads "Something
red, marked"; Reduce Motion on; Anna and Ben on one 3 × 3 board (journey C1–C3).

## 10. Open questions — Defaults chosen

The owner said "just go"; these defaults apply and can be overridden at PR review.

1. **Tab order over arrow keys.** Default: cells are links in row order (§6). Alternative: `role="grid"` with roving
   tabindex (one tab stop, arrows move), worth it only if 5 × 5 tabbing proves tiring in testing.
2. **Marked cells hide the Prompt text.** Default: the photo fills the frame; the Prompt is in the name. Alternative: a
   one-line caption under the photo from tablet up (clamps on phone).
3. **The sheet does not name the Prompt.** B3 open question 1 stands: the cell travels silently. Adding "For
   *Prompt*" needs the cell text in the sheet (through the URL or the layout read).
4. **Long Prompts are never clamped.** A 5 × 5 card of long Prompts is tall on a phone (rows up to about 220 px at the
   120-character limit). Alternative: clamp to 4 lines with the full text one tap away, which adds a step before
   posting.
5. **Re-shooting a marked Prompt** is not offered from the card (a marked cell opens its Shot). A second Shot for the
   same Prompt can still be posted, unmarked, from the camera; delete and re-post to replace the mark.
6. **Header Post shot hidden on Bingo boards.** Default: post from a Prompt so it marks. The tab bar camera still posts
   unmarked Shots to the Board (visible on the wall).
7. **Shots each is hidden and stored as 3.** The column is required (1–10) and has no meaning for a card.
8. **Loading skeleton unchanged.** `boards/[id]/loading.tsx` cannot know the template; it shows B6's card blocks.
9. **Boards list row for Bingo keeps the B4 line** (B6 decision). Adding "your card: 4 of 9" needs the cell count in
   `boardRowExtras`.
10. **Duplicate Prompt text across decks.** Cells are unique by ref; two decks could carry the same words, giving two
    cells with the same name. Default: accept (no duplicate texts seen in the built-in decks checked for this spec).
    Alternative: draw distinct texts.
11. **Template order.** B5 pinned Photo Bingo as the fourth card; journey A2 lists it third. Default: fourth, so Blind
    Swap does not move.
12. **"Good for one walk" / "Good for a week"** are guidance lines, not rules; the Ends date stays optional for Bingo.
