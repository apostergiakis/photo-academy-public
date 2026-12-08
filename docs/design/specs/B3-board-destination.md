# B3 Board as an upload destination — design spec

## 1. Subtask and sources

- Blueprint: [261016g_boards.md, B3](../../planning/completed/261016g_boards.md), "Board Shots: `shot_links.board_id`,
  board read policy, upload destination"; gates G9 (closed board while queued) and G10 (private by default); learner
  journey A8 ("Board members see this shot.") and B6 (open boards listed first)
- Extends [L5-upload-sheet.md](L5-upload-sheet.md). Everything L5 pins (dialog, widths, rhythm, Posting rows,
  banners, focus order, motion) stands; this spec only adds a Boards group to "Posting to", one line under it, and one
  Posted-row status.
- Precedents: [S5-spin-shots.md](S5-spin-shots.md) §2 "Upload sheet — destination list" (how the Spins group was
  added); [E1-share-toggle.md](E1-share-toggle.md) §2.4 and §3.3 (sheet switch row); [E2-share-by-default.md](E2-share-by-default.md)
  §3.3 (`sheetShareDefault`: non-assignment kinds start private)
- Mockups: [02-wall-lightbox-upload.html](../mockups/02-wall-lightbox-upload.html) "Phone: post shots" (the sheet);
  [03-spin-board.html](../mockups/03-spin-board.html) board half (board name as the learner sees it). No mockup shows
  a board in the sheet; the S5 Spins group is the nearest approved pattern.
- [visual-direction.md](../visual-direction.md); [PRD 05](../../prd/05-boards.md); glossary: Board, Board member,
  Bingo board, Shot
- Code read: `src/domains/shots/domain/upload-sheet-model.ts`, `src/domains/shots/ui/UploadSheet.tsx`,
  `src/domains/shots/client/flush.ts`
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

**Non-goals.** B3 does not build the board page, the board wall (My and Members tabs), the board "Post shot" button,
the Bingo grid or the lightbox board naming. Those are B6 and B7. B3 only makes the sheet able to post to a Board and
the queue able to survive a Board closing.

Fixed decisions:

- The native `<select>` stays (L5). A Board is one more option group, never a new control.
- Only **open** Boards the learner is a member of are offered. A closed Board (`closed_at` set or `ends_at` passed,
  `boardStatus`) or one the learner left or was removed from is never listed.
- The share switch starts **off** for a Board (G10). The existing `sheetShareDefault` already returns false for any
  non-assignment kind; B3 adds a test, not a rule.

## 2. Layout

No width, padding or rhythm changes. Phone (390 px), tablet (768 px) and laptop (1440 px) keep L5 §2 exactly. The
only new visible element is the members line.

DOM order inside Compose (new item in bold):

picked strip → error list → "Posting to" select → **members line** (Board selected only) → technique chips (never for
a Board) → share switch row (E1) → helper line → quota line → Post → note

### 2.1 "Posting to" select

Option groups, in this order:

1. **Boards** `<optgroup label="Boards">`: every open Board the learner is a member of, newest first (`created_at`
   descending). No cap: G7 limits make the list short.
2. **Spins** (S5, unchanged)
3. One group per course (L5, unchanged)

Option text is the Board name, as typed by its creator (at most 60 characters, G7), plain text. Example:
`Saturday walk`. No end date, member count or template in the option: the native picker cannot style parts, and the
name is what the learner said in the journey (B6: "Saturday walk" above assignments).

Option value (`slug`): `board:<uuid>`. It never collides with `spin:<uuid>` or `course/stem`.

| | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Select | L5: full width, 44 px min height; the OS picker shows "Boards" as the first group | same | same, native dropdown |
| Long name | the closed select truncates with the platform ellipsis; the open picker wraps or truncates per OS | same | same |

### 2.2 Members line

Shown only while the selected destination is a Board. It answers journey A8's [who sees?] right where the learner
picks the Board, before the share switch, so it reads as a fact about the destination, not about Everyone.

| | Phone 390 px | Tablet 768 px and laptop 1440 px |
|---|---|---|
| Position | 8 px under the select, before the chips slot and the share row (the share row's 12 px top margin follows) | same |
| Content | `Users` 16 px `--muted`, 6 px gap, text 13 px / 1.45 Inter 400 `--fg` | same |
| Width | full Compose width, wraps as words | same |

The line uses `--fg`, not `--muted`: it is a privacy fact (E1 "hidden line" precedent), and it must read at full
contrast.

### 2.3 Share switch row

Unchanged layout, label and subtitle (E1): "Share to Everyone" / "Friends with a Photo Academy account can see it.
Location is always removed." Only the starting value changes per destination (§3). Both lines stay true together:
Board members always see the Shot; the switch adds Everyone.

### 2.4 Bingo cell preselected

`?post&board=<uuid>&cell=<uuid>` (built by B7 from a cell) selects that Board in "Posting to". The cell is carried
silently into the link (`{ boardId, cellId }`); the sheet shows no extra row for it, because the layout holds Board
names, not cell prompts (Open question 1). The members line shows as for any Board.

### 2.5 Posting rows

L5 rows, unchanged layout. A Board row's title is the Board name; "Board" when the Board is no longer in the list
(closed, left or removed while queued). The G9 status sits where every row status sits: the status line under the
title, icon then words (§3.2).

## 3. States

### 3.1 Destination

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Opened on `/boards/<uuid>` | path Board is in the open list | that Board selected; members line; share switch off; no chips | Choose photos |
| Opened with `?post&board=<uuid>` | query Board is in the open list (query wins over the path when both name a Board) | that Board selected; members line; switch off | Choose photos |
| Opened with `&cell=<uuid>` too | board as above, `cell` passes `z.uuid()` | as above; the Shot links to the cell | Choose photos |
| Cell malformed | `cell` missing, repeated or not a uuid | Board selected, no cell; nothing shown | Choose photos |
| Board not offered | path or query Board closed, left, removed, unknown or malformed | nothing selected; placeholder; helper "Choose where to post them." once photos are picked. No "closed" message: the sheet cannot tell closed from never-a-member and must not hint which | choose |
| Opened elsewhere, Boards exist | any other path | nothing selected; placeholder names Boards (§5) | choose |
| No open Boards | learner has none, or the layout's read failed | no Boards group; S5/L5 placeholder and behaviour | choose |
| Learner picks another destination | change event | members line goes; switch shows that destination's default (E2); cell no longer applies | Post |
| Learner picks the URL's Board again | change event | members line back; cell applies again (the cell follows "selected Board equals the URL's Board", not a one-time read) | Post |
| Learner turns the switch on | change event | switch on; members line unchanged; the Shot is queued `isShared: true` | Post |
| After a successful Post | E2 | choice resets to untouched, so the switch is off again for the Board | — |
| Offline | `navigator.onLine` false | L5 offline note; the Board link travels with the queued item | Post |

### 3.2 Posting rows for a Board

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Waiting, uploading, backing off, failed | L5 | L5 row statuses, title = Board name | L5 |
| Posted | confirm 200 with the Board link | `Check` + "Posted" (L5) | — |
| Board closed, saved (G9) | confirm returns the `PB001` mapping; flush re-posts without the Board link (and cell), confirm 200 | Posted row; title = Board name, else "Board"; status `Info` 16 px + "Board closed — saved to My shots" in place of "Posted"; no Retry or Discard (nothing failed); "Add a note" link as any Posted row | none |
| Board closed, re-post fails | the board-less re-post itself fails | the ordinary failed row ("Couldn't post this shot.", Retry, Discard); Retry posts without the Board | Retry |
| Signed out, quota, rate limit, unavailable | L5 banners | unchanged | L5 |

G9 covers both "Board closed" and "removed from the Board" with the same words, on purpose: the poster learns only
that the Shot is safe in My shots, and the status does not reveal whether a creator removed them.

No loading skeleton: the Board list arrives with the layout (L5: local, short). No empty state of its own: no Boards
means no group.

## 4. Interactions

- **Selecting a Board:** native select; `chosenFor` holds a manual choice on the path it was made on (L5, S5),
  Boards included. Changing the destination clears chosen techniques (L5); a Board has none.
- **Members line:** appears and disappears with the selection, no motion. It is in the select's
  `aria-describedby`, so a screen reader hears it on the select; it is not a live region.
- **Post:** `linksFor` builds `[{ boardId }]`, or `[{ boardId, cellId }]` when the cell applies. `isShared` is the shown
  switch value (E2).
- **G9 in the flush:** confirm maps `PB001` to a board-closed result. The flush rewrites the item's links without the
  Board entry (and cell), marks it board-dropped, and confirms again with the same Shot id. On 200 the item leaves the
  queue as any posted item does.
- **Telling the sheet:** the sheet builds Posted rows from its last snapshot, taken before the flush run, so the mark
  on the stored item can be gone before the sheet sees it. The flush must report the board-dropped item ids to the
  sheet directly (for example on the `end` `FlushEvent`); the implementer chooses the shape. The sheet then shows the
  G9 status on those rows.
- **Live region:** the L5 `role="status"` says "Board closed — saved to My shots" for a flush that dropped a Board,
  instead of "Shot posted" (one sentence per event, L5 rule).
- **Sheet closed during the flush:** the component stays mounted (L5); the Posted row waits and shows when the sheet
  next opens in this session. A reload clears it; the Shot is in My shots (Open question 2).
- **Close:** `router.replace(pathname)` (L5) drops `board` and `cell` with `post`.
- **Keyboard path:** unchanged L5 order. Close → banner action → Choose photos → tiles → Posting to → share switch →
  Post → Posting rows. The members line adds no tab stop.
- **Motion:** none added.

## 5. Copy

New strings join `UPLOAD_COPY`; key names are suggestions, the strings are fixed.

| Key | Where | String |
|---|---|---|
| `boards` | optgroup label | Boards |
| `destinationPlaceholderBoards` | placeholder, Boards and no spins | Choose a board or assignment |
| `destinationPlaceholderBoardsSpins` | placeholder, Boards and spins | Choose a board, spin or assignment |
| `boardMembers` | members line | Board members see this shot. |
| `boardFallbackTitle` | Posting row title, Board not listed | Board |
| `boardClosedSaved` | Posted row status and live message (G9) | Board closed — saved to My shots |

- Option text is the Board name only.
- "Board members see this shot." stays singular even when several photos are posted: it is the journey A8 line,
  fixed by the Blueprint. It is true of each Shot.
- "Board closed — saved to My shots" uses an em dash and no full stop, as G9 states it.
- Unchanged: every L5, S5, E1 string, including "Choose where to post them.", "Share to Everyone" and its subtitle.
- No member counts, no names of other members, no apology words.

## 6. Accessibility

- **Select:** keeps its "Posting to" label. `aria-describedby` lists the members line id (when shown) and the helper
  id (when shown), members line first.
- **Members line:** `<p id>`; `Users` icon `aria-hidden="true"`. Not live.
- **G9 row status:** text in the row; `Info` icon `aria-hidden`. The live message is the one `role="status"` (L5).
- **Targets:** no new controls. Select 44 px, rows as L5.
- **Not by colour alone:** the G9 row differs from "Posted" by icon (`Info` vs `Check`) and words; the members line is
  words with an icon.
- **Focus:** global 2 px `--accent` ring, 2 px offset (unchanged).
- **Reduced motion:** nothing animates.
- **Reflow:** at 320 px and 200 % text the members line and G9 status wrap as words; no sideways scroll.

Contrast (tokens from `src/app/tokens.css`, ratios as L5 §6):

| Pair | Ink light | Vermilion light | Cobalt light | Dark (all accents) | Needs |
|---|---|---|---|---|---|
| `--fg` on `--bg` (members line, G9 status, option text) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--muted` on `--bg` (`Users` icon) | 5.3:1 | same | same | 6.7:1 | 3:1 |
| `--accent` focus ring on `--bg` | 18.9:1 | 5.1:1 | 7.1:1 | 6.6–18.9:1 | 3:1 |

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--accent`, `--font-body`. No new tokens.
- **Icons** (`lucide-react`, stroke 1.75): `Users` (members line), `Info` (G9 status). Both already ship with
  `lucide-react`; `Info` is used by the L8 quota line.
- **Changed, `shots/domain/upload-sheet-model.ts`** (names suggested; `test-writer` pins them):
  - `BoardDestination`: `kind: 'board'`, `slug` of the form `board:<uuid>`, `boardId`, `title` (the Board name),
    `createdAt`; joined into `PostDestination`.
  - `ShotLink` gains `{ boardId: string; cellId?: string }`.
  - `destinationFromPath(pathname, dests, search?)` also matches `/boards/<uuid>` and `?board=<uuid>` (query first).
  - `cellFromSearch(search)` returns one valid lowercase uuid or null (the `parseReshoot` pattern).
  - `boardOptions(boards)` sorts newest first; `destinationPlaceholder` covers the Boards strings; `linkTitle` returns
    the Board name or "Board".
  - `linksFor(boardDest, [], cellId)` returns `[{ boardId }]` or `[{ boardId, cellId }]`.
  - `UPLOAD_COPY` adds §5.
- **Changed, `shots/client/flush.ts`:** `PB001` handling and the board-dropped report (§4).
- **Changed, `shots/ui/UploadSheet.tsx`:** Boards optgroup first, members line, G9 Posted status, live message.
- **Changed, `(app)/layout.tsx`:** passes the learner's open Boards (id, name, created at) to the sheet through
  `@/domains/challenges` (a new server read; open only, member only, under RLS).
- **Reused:** L5 rows and live region, E1 switch row, E2 `sheetShareDefault`.

## 8. Bans respected

- Emoji icons: none; Lucide `Users` and `Info` only.
- Kicker or eyebrow labels: none. "Boards" is a native optgroup label; the members line is a sentence under a form
  control.
- Breadcrumbs: not in the sheet (L5).
- Decorative monospace, glass, backdrop blur, gradient text: none.
- Craft floor: no new modal, card or coloured side border; the G9 status names what happened and where the Shot is;
  no grey text under 4.5:1.

## 9. Test hooks

### Unit (`tests/unit/shots/upload-sheet-model.test.ts`, `tests/unit/shots/flush.test.ts`)

- `destinationFromPath('/boards/<uuid>', dests)` selects `board:<uuid>` when listed; unlisted, malformed and `/boards`
  select nothing; `?board=<uuid>` wins over a different path Board.
- `cellFromSearch`: one uuid → lowercase uuid; none, two, or `not-a-uuid` → null.
- `linksFor(board)` → `[{ boardId }]`; with a cell → `[{ boardId, cellId }]`.
- `sheetShareDefault(true, boardDest)` → false; `sheetShareValue(null, true, boardDest)` → false (G10).
- `techniqueChips(boardDest)` → `[]`.
- Board options newest first; Boards before Spins before courses in the option order.
- `destinationPlaceholder`: Boards only → "Choose a board or assignment"; Boards and spins → "Choose a board, spin or
  assignment"; spins only and neither unchanged.
- `linkTitle({ boardId }, dests)` → Board name, or "Board" when absent.
- `UPLOAD_COPY` holds every §5 string verbatim.
- Flush: confirm 4xx with the error code `PB001` maps to → the next confirm body has no `boardId` and no `cellId`,
  same Shot id; on 200 the item is deleted and reported board-dropped; if the re-post fails the item is `failed`; a
  non-board 4xx is unchanged.

### Accessible handles

| Hook | Query |
|---|---|
| Sheet | `getByRole('dialog', { name: 'Post shots' })` |
| Destination | `getByRole('combobox', { name: 'Posting to' })` has `board:<uuid>` selected on `/boards/<uuid>?post` and on `?post&board=<uuid>&cell=<uuid>` |
| Board option | `getByRole('option', { name: 'Saturday walk' })`; its index is lower than every spin and assignment option |
| Closed Board | `queryByRole('option', { name: '<closed board name>' })` is null |
| Members line | the combobox `toHaveAccessibleDescription(/Board members see this shot\./)`; text absent when an assignment is selected |
| Share switch | `getByRole('switch', { name: 'Share to Everyone' })` not checked with a Board selected, even with the Me setting on |
| No chips | `queryByRole('group', { name: 'Technique (optional)' })` is null with a Board selected |
| G9 row | in `getByRole('region', { name: 'Posting' })`, a `listitem` with text "Board closed — saved to My shots" and no `Retry shot` button |
| G9 live | `getByRole('status')` text "Board closed — saved to My shots" |

Manual verifier checks: 390 and 1440 px; light and dark with all three accents; open the sheet from Learn with one
open Board and see "Boards" first; open on a Board path and see it selected, the members line and the switch off;
queue a Board Shot offline, close the Board from another account, go online with the sheet open and see the G9 row;
the Shot is in My shots and not on the Board.

## 10. Open questions

Defaults are applied; the owner may override at PR review.

1. **Bingo cell not named in the sheet.** The layout lists Boards, not cells, so the sheet cannot show the cell
   prompt. Default: the Board is selected and the cell travels silently; B7 shows the mark on the grid. B7 may add a
   line such as "For *prompt*" if it passes the prompt.
2. **G9 notice lasts one session.** The "Board closed — saved to My shots" row shows while the sheet is open, or on the
   next open in the same session. If the queue flushes on a page load while the sheet is closed and the learner
   reloads, they never see it (the Shot is safe in My shots). Default: accept. Alternative: keep the item in the queue
   as a dismissible notice, which changes queue and badge rules.
3. **Board option text is the name only.** Two open Boards with the same name look the same. Default: accept (G7
   allows few Boards). Adding "Ends Sat" needs a date label in shots, like S5's `spinWhenLabel`.
4. **Board order.** Default: newest first. Alternative: ending soonest first.
