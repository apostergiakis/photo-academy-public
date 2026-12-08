# B4 Create, list and join boards — design spec

> **Superseded in part by [F4](F4-board-invites.md).** The invite sheet's dialog is now named "Invite friends" (it was
> "Invite link") and gains a friends section above the link block, which becomes "Or share the invite link". The `/boards`
> list gains an Invites section. The B6 Options row keeps the name "Invite link". Everything else here stands.

## 1. Subtask and sources

- Blueprint: [261016g_boards.md, B4](../../planning/completed/261016g_boards.md), "Create, list and join boards (UI)";
  learner journey §3.2 steps A1–A7 and A10, §3.3 steps B1–B3 and B8, §3.5 step D1
- Session decisions D1–D6: [records/261016g_boards/B4.md](../../planning/records/261016g_boards/B4.md). Binding here:
  Weekly and Plain templates only (D3); Challenge is **Same for everyone** only (D3); no extra credit (D4, B9 adds it);
  a minimal `/boards/[id]` page that B6 replaces (D5); the shared target is spun client-side with `Wheel.tsx` and the
  server stores its own canonical text (D1); built-in decks only (D2); the `next` allowlist (D6)
- Mockups: [04-board-modes.html](../mockups/04-board-modes.html) left card "New *board*" (form order, radio card
  style, **Create and invite**); [03-spin-board.html](../mockups/03-spin-board.html) "Laptop: Board" and the second
  phone (breadcrumbs, serif title, meta line, **Invite** ghost button with the link icon);
  [01-navigation.html](../mockups/01-navigation.html) (nav A shell). No mockup exists for the boards list, the invite
  sheet or the join page; they follow the Spin recent-spins rows (S4), the L5 sheet and the S4 not-found pages.
- [PRD 05](../../prd/05-boards.md) user stories (invite link, templates, Weekly 7 days); spec §7 (Boards: List →
  Board); glossary: Board, Board code (UI: "Invite link"), Board member, Target, Weekly board, Plain board
- Code bounds: `challenges/domain/limits.ts` (name ≤ 60, shots 1–10 default 3, timer 5–1440 min, ends ≤ 31 days,
  20 open boards, 12 members); `challenges/domain/boards.ts` (`templateDefaults`, `validateBoardSettings`,
  `BoardRule`); `challenges/server/boards.ts` (`BoardError`); migration `20261017101202_boards.sql` (`join_board`
  is idempotent for a member; every join failure is `board_code_invalid`; a full board is a join failure)
- Prior specs extended, not restyled: [S4-spin-wheel.md](S4-spin-wheel.md) (Wheel, deck picker, chips, buttons,
  rows, not-found, date pattern), [L5-upload-sheet.md](L5-upload-sheet.md) (`<dialog>` sheet, URL-driven open,
  backdrop), [4.3-app-shell.md](4.3-app-shell.md), [4.6-offline.md](4.6-offline.md)
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

Fixed decisions of this spec (the Blueprint did not pin them):

- **Template step is the form's first fieldset, not a separate screen.** Two radio cards (Weekly, Plain) at the top of
  `/boards/new`; the rest of the form follows. One route, one submit, no lost input on Back. B5 and B7 add their cards
  to the same fieldset.
- **Weekly's line drops extra credit** until B9: "Runs 7 days, then closes." B9 changes it to the PRD line "7 days,
  optional extra credit" when it adds the switch (B9 owns that copy change).
- **Challenge is a read-only line**, not a one-option control: label "Challenge", text "Same for everyone · One
  target, compare how each of you saw it." B5 turns it into the mockup's radio cards.
- **No twist on the target** in B4. Mockup 04's "Add a twist (optional)" has no field in `BoardSettings`; it is not
  shown (Open question 2).
- **Ends is a date, not a date-time.** A chosen date ends at 23:59 local time on that day. Weekly pre-fills the date
  seven days from today. The picker allows today to today + 30 days, so the stored instant is always within B1's
  31-day bound.
- **Spinning the target is optional.** If the creator never spins, the server draws one at create (D1); a helper line
  says so.
- **Invite sheet is URL-driven like L5:** create redirects to `/boards/<id>?invite`; **Invite** pushes `?invite`;
  closing replaces the URL without it.
- **Login cue is shown** in sign-in mode only: the lead reads "Sign in to join the board." when `next` is a valid join
  path.
- The form is not inside a card. The mockup's white card with a shadow is the visual companion's frame; on the page
  the form sits on `--bg` like `/spin`.

## 2. Layout

Mobile-first. The shell, `h1` sizes (36 px phone, 46 px from 768 px), `--bg` page and the 880 px content column come
from 4.3 and S4. All B4 pages are one column, left-aligned.

### `/boards` (list)

DOM order = focus order: `h1` "Boards" → **New board** → (empty: lead) → board list.

| Region | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Header | `h1`, then **New board** full width (48 px) 16 px below | `h1` and **New board** on one row, button pushed right (`margin-left: auto`), 44 px | same as tablet |
| Empty lead | 15 px `--fg`, 12 px under `h1`, before **New board**; max 40ch | 16 px | 16 px |
| List | 24 px below the header; full width; 1 px `--line` top rule | 32 px below | 32 px below, max 720 px |
| Row | U1 row: min 64 px, 12 px vertical padding, `ChevronRight` 18 px at the end, 1 px `--line` between rows | same | same |

Row content: title = board name in Instrument Serif 20 px `--fg` (wraps, never truncates); meta line 13 px `--muted`
Inter with tabular figures: "*n* members · Ends *Sat 23 Oct*", "*n* members" (no end date) or "*n* members ·
Closed". Leave the meta line free to grow: B6 appends "your target · 1 of 3" after the ends part. Order: open boards
first, then closed; inside each group newest `created_at` first. No thumbnails in B4.

### `/boards/new` (form)

Breadcrumbs "Boards › New board", `h1` "New *board*" ("board" italic, mockup 04), then one `<form>`. DOM order = visual
order = focus order:

1. **Template** fieldset: two radio cards, Weekly board (checked) and Plain board
2. **Name** text input
3. **Challenge** read-only line
4. **Decks**: caption line "Colours, Subjects" (deckCaption) with **Change decks** chip; inline deck picker when open
5. **Target**: the `Wheel` (label "Target reel"), then **Spin** / **Spin again** and the helper line
6. **Shots each** select
7. **Timer** chips fieldset
8. **Ends** date input and helper
9. Form alert (server errors only) and **Create and invite**

| Region | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Form column | full width | max 560 px | max 560 px |
| Template cards | stacked, 8 px gap, each full width | 2 columns, 12 px gap | 2 columns, 12 px gap |
| Field spacing | 20 px between fields; label 8 px above its control | 24 px | 24 px |
| Name input | full width, 48 px high | 44 px | 44 px |
| Target reel | S4 prompt reel, phone size (150 px min) | 180 px | 200 px, the 560 px column |
| Spin button | ghost, full width, 48 px, under the reel 10 px | ghost, auto width, 44 px | same as tablet |
| Shots each | select, 120 px wide, 48 px | 44 px | 44 px |
| Timer chips | 4 chips in one row (8 px gap), legend visible above | same | same |
| Ends | date input, 200 px wide, 48 px; helper under it | 44 px | 44 px |
| Create and invite | primary, full width, 48 px | full width, 44 px | full width, 44 px |

- **Field labels** (mockup `.lbl`): 13 px Inter 500 `--muted`, sentence case; never above a heading, so not kickers.
  Helper and error lines sit under the control: helper 13 px `--muted`, error 13 px `--fg` with `AlertCircle` 16 px.
- **Template card** (mockup `.radio`): `<label>` containing a native radio (20 px, `accent-color: var(--accent)`), the
  title (15 px 500 `--fg`) and one line under it (13 px `--muted`). 1 px `--line` border, 10 px radius, 14 px
  padding, min 64 px. Checked: 1 px `--fg` border plus `inset 0 0 0 1px var(--fg)` (the mockup's double border) and
  the filled native radio, so the choice does not rest on the border alone.
- **Challenge line**: 15 px `--fg` "Same for everyone" then " · " and 13 px `--muted` "One target, compare how each of
  you saw it." No border, no dot.
- **Decks** reuse S4's picker markup and classes from `spin.module.css`, prompt decks only (one fieldset, legend
  "Prompt decks"; twist decks are not offered). Default checked: Subjects and Colours (S4 defaults). The caption line
  is 15 px `--fg`.
- Inputs: 1 px `--muted` border, 10 px radius, 12 px side padding, 16 px text (stops iOS zoom), `--bg` fill, `--fg`
  text. Invalid: the error line plus `aria-invalid`; the border stays `--muted` (no colour-only signal).

### Invite sheet (`?invite` on `/boards/[id]`, creator only)

One native `<dialog>` opened with `showModal()`, the L5 sheet geometry: phone bottom sheet full width (top corners
20 px), tablet 560 px centred bottom sheet, laptop centred dialog 480 px, 14 px radius; `--bg` surface, 1 px `--line`
border, no shadow, backdrop as L5.

DOM order inside:

1. Header row: `h2` "Invite *link*" (Instrument Serif 28 / 30 px, "link" italic) and **Close** (`X`, 44 × 44 px)
2. The link: absolute URL `https://<host>/boards/join/<code>` in a `<p>`, 15 px Inter 500 `--fg`, tabular figures,
   `overflow-wrap: anywhere`, `user-select: all`; 12 px padding, 1 px `--line` border, 10 px radius
3. Action row: **Share** (primary) and **Copy** (ghost) side by side, each half width, 48 px (phone) / 44 px; when
   Web Share is unavailable, **Copy** is primary and full width and Share is not rendered
4. Privacy line, 14 px `--muted`: "Anyone with this link can join. Only members see the board."
5. **Regenerate link**: a text button (`RefreshCw` 16 px, 14 px 500 `--fg`, underline on hover, 44 px target), 16 px
   above a 1 px `--line` rule; it expands in place into the confirm block (text, **Regenerate** ghost and **Cancel**
   ghost, side by side)

The invite URL is not set in monospace. Nobody types it (Share and Copy carry it), and Inter with tabular figures keeps
the hex characters evenly spaced; a monospace face here would be decorative (ban).

### `/boards/[id]` (minimal, B6 replaces)

DOM order: breadcrumbs "Boards › *name*" → `h1` name → meta line → status line → **Invite** (creator, open board) →
target → wall placeholder.

| Region | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Header | `h1` (36 px serif, wraps), meta under it, status under meta, **Invite** full width 48 px 16 px below | `h1` 46 px; meta and status under it; **Invite** right of the title block (mockup `.bhead`, `align-items: flex-end`) | same as tablet |
| Meta line | 13 px `--muted`, 6 px under `h1`: "*n* members · same target · *k* shots each" | same | same |
| Status line | 14 px `--fg` 500: "Ends *Sat 23 Oct*" or "Closed"; omitted for an open board without an end date | same | same |
| Target | 24 px below the header; Instrument Serif, S4 `promptSize` scale (40 / 48 / 64 px short), `--fg`, wraps | same scale | same scale |
| Wall placeholder | 13 px `--muted` line 24 px below the target | same | same |

The `h1` is plain (no italic word); board names carry no emphasis markup (same rule as S4 Open question 5). No timer
readout and no **Post shot** in B4: B6 and B9 add them to this header, which leaves room on the right.

### `/boards/join/[code]`

Inside the app shell (the user is signed in). No breadcrumbs (it is an entry page reached from outside). One column,
max 560 px.

- Valid: `h1` "Join *name*?" (name italic, wraps), lead 16 px, then **Join board** (primary, `UserPlus` 18 px; full
  width 48 px on phone, auto width 44 px from 768 px) and **Not now** (text link to `/boards`, 44 px target) under it on
  phone, beside it from 768 px.
- Invalid: `h1` "Invite link not working", lead, link **Go to Boards** (S4 not-found layout).

### `/login?next=/boards/join/<code>`

Unchanged layout. Only the sign-in lead text changes (§5). The mode switch link keeps `next` in both directions.

## 3. States

### `/boards`

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Empty | no boards the user is a member of | `h1`, lead "Shoot the same challenge with friends. Only members see the shots.", **New board** | New board |
| Default | ≥ 1 board | `h1`, **New board**, list: open first, then closed | a row, or New board |
| Only closed | every board closed | list of closed rows; **New board** | New board |
| Loading | navigation pending | `boards/loading.tsx`: `h1` bar 140 × 36, button bar 140 × 44, three 64 px row bars; `--line` fill, static | none |
| Error | the list query throws | `boards/error.tsx`: `h1` "Boards", line "Couldn't load your boards.", **Try again** (`reset()`) | Try again |
| Offline | no network | 4.6 offline page | as 4.6 |

### `/boards/new` — page and form

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Default (Weekly) | page load | Weekly checked; name empty; Subjects and Colours checked; reel idle "Your target lands here"; Shots each 3; Timer Off; Ends = today + 7 days, helper "The board closes at the end of this day." | Create and invite |
| Plain chosen | Plain radio | Ends cleared (empty) with the Plain helper; other fields keep their values | Create and invite |
| Back to Weekly | Weekly radio | Ends re-filled to today + 7 days only if it is empty; a date the creator typed is kept | Create and invite |
| No decks | every deck unchecked | caption "No decks chosen"; Spin `aria-disabled` with reason "Choose at least one deck to spin."; the landed target clears to idle | Change decks |
| Spinning | Spin / Spin again (motion allowed) | S4 reel motion; Spin again and Create and invite `aria-disabled` | wait |
| Target landed | reel settles, or at once with reduced motion | target in the reel; announcement; **Spin again** | Create and invite |
| Target's deck removed | the deck of the landed target is unchecked | reel back to idle; status "Target cleared. Spin again, or one is picked when you create the board." | Spin |
| Field errors | Create and invite with client rule failures (`validateBoardSettings` in the form model), or the action returns field rules | error line under each failing field; focus to the first invalid field; nothing sent when the client check fails | fix, then Create and invite |
| Creating | valid submit | button "Creating…", `aria-disabled`; form `aria-busy="true"`; inputs stay as they are | wait |
| Created | action returns `{ ok, boardId }` | navigate to `/boards/<id>?invite`; the invite sheet opens | Share or Copy |
| Server error | action returns a `BoardError` | form alert above the button (§5), focus stays on the button; inputs kept | per alert |
| Offline | `navigator.onLine` false at submit, or the action fetch rejects | alert "You're offline, so the board wasn't created. Tap Create and invite again when you're back online." Nothing is queued: boards are created online only | Create and invite |
| Loading | navigation pending | `boards/new/loading.tsx`: crumb bar 120 × 14, `h1` bar 200 × 36, two 64 px card bars, four 44 px field bars, reel block | none |
| Decks failed | `loadBuiltinDecks` throws | `boards/new/error.tsx`: `h1` "Couldn't open the form", line "Something went wrong loading the decks.", **Try again**, link **Back to Boards** | Try again |

`BoardRule` → field (copy in §5). Rules the B4 form cannot produce (`template_mode`, `assign_mode`, `extra_credit`,
`grid_size`, `pool_too_small`, `pool_size`) fall back to the generic invalid alert.

| Rule | Field |
|---|---|
| `name` | Name |
| `decks` | Decks |
| `shared_target` | Target (server rejected the spun ref, D1) |
| `shots_required` | Shots each |
| `timer` | Timer |
| `ends_at` | Ends |

Weekly with an empty Ends is a form-model rule (not in B1): the Ends error "Choose an end date."

### Invite sheet

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Open, Web Share | `?invite`, creator, open board, `navigator.share` exists | link, Share (primary), Copy, privacy line, Regenerate link | Share |
| Open, no Web Share | as above, no `navigator.share` (most laptops) | link, Copy (primary, full width), privacy line, Regenerate link | Copy |
| Copied | clipboard write resolves | Copy reads "Copied" with `Check` for 2 s, then back to "Copy"; status "Invite link copied." | none |
| Copy failed | clipboard rejects or is missing | the link text is selected; status "Couldn't copy. The link is selected, so copy it from there." | copy by hand |
| Share cancelled | `share()` rejects with `AbortError` | nothing | none |
| Share failed | `share()` rejects otherwise | status "Couldn't open sharing. Use Copy instead." | Copy |
| Confirm regenerate | Regenerate link | confirm block: "The old link stops working. People already in stay in." **Regenerate** · **Cancel** | Regenerate |
| Regenerating | Regenerate | button "Regenerating…", `aria-disabled`; Share and Copy `aria-disabled` | wait |
| Regenerated | action returns `{ ok, code }` | confirm block closes; the new link shows; status "New invite link ready. The old link no longer works." | Share or Copy |
| Regenerate error | `BoardError` or offline | alert inside the sheet (§5); the old link stays shown (it still works) | per alert |
| Not creator or closed | `?invite` on a board the viewer did not create, or a closed board | no sheet; `?invite` ignored | none |

### `/boards/[id]`

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Open, creator | member row, viewer is owner, not closed | header, status "Ends …" (if any), **Invite**, target, placeholder | Invite |
| Open, member | viewer is a member, not the owner | same without **Invite** | none in B4 |
| Closed | `boardStatus` closed | status "Closed"; no **Invite**; target stays | none |
| Not found | id not a uuid, not a member, or no such board (RLS) | `boards/[id]/not-found.tsx`: `h1` "Board not found", lead, **Back to Boards**; same for every case | Back to Boards |
| Error | the board query throws | `boards/[id]/error.tsx`: `h1` "Couldn't load this board", line, **Try again**, **Back to Boards** | Try again |
| Loading | navigation pending | `boards/[id]/loading.tsx`: crumb bar 120 × 14, `h1` bar 60% × 36, meta bar 220 × 13, target block 70% × 48 | none |
| Offline | no network | 4.6 offline page | as 4.6 |

Private vs shared: nothing on B4 screens is a Shot. The privacy line in the sheet and the join lead say who sees the
board; the not-found page never says whether a board exists.

### `/boards/join/[code]`

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Signed out | any visit without a session | `src/proxy.ts` redirects to `/login?next=/boards/join/<code>` (only when the path matches the D6 allowlist); this page never renders signed out | Sign in |
| Valid | `joinBoardPreview` returns a board | "Join *name*?", lead, **Join board**, **Not now** | Join board |
| Already a member | preview returns the board (members pass the preview) | the same page; **Join board** succeeds at once (idempotent) and opens the board; nothing duplicates | Join board |
| Invalid | preview returns `null`: malformed, wrong, regenerated, closed or full code | "Invite link not working" and the one generic message; **Go to Boards** | Go to Boards |
| Joining | Join board | button "Joining…", `aria-disabled` | wait |
| Joined | action returns `{ ok, boardId }` | navigate to `/boards/<id>` (route announcer reads the title) | none |
| Became invalid | action returns `board_code_invalid` (regenerated or filled between preview and tap) | the page swaps to the Invalid view; focus to its `h1` | Go to Boards |
| Join error | `server_error`, `forbidden` or `unauthenticated` | alert under the button (§5) | Join board, or Sign in |
| Offline | `navigator.onLine` false, or the action fetch rejects | alert "You're offline. Join the board when you're back online." | Join board |
| Preview failed | preview returns `server_error` | `boards/join/[code]/error.tsx`: `h1` "Couldn't open this invite link", line, **Try again** | Try again |
| Loading | navigation pending | `h1` bar 70% × 36, lead bar 280 × 16, button bar 160 × 44 | none |

### Login handoff

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Sign in with `next` | `/login?next=<allowlisted join path>` | sign-in lead "Sign in to join the board."; after sign-in, redirect to `next` | Sign in |
| Create account with `next` | the mode link (keeps `next`) | create-account lead unchanged (the invite code is still needed); after sign-up, redirect to `next` | Create account |
| Bad `next` | any value failing the allowlist | the page as today; after sign-in, `/learn` | Sign in |

## 4. Interactions

- **New board** (list): a link to `/boards/new` styled as the primary button (`Plus` 18 px).
- **Template radios**: native radios, one tab stop, arrow keys move and select. Changing template calls the form model
  (`setTemplate`), which applies `templateDefaults` to Ends only (the rule in §3) and never resets name, decks, target,
  shots or timer.
- **Change decks**: S4 behaviour: `aria-expanded` / `aria-controls`, opening moves no focus, **Done** and Escape close
  it and return focus to Change decks. Unchecking the deck of the landed target clears the target (§3).
- **Spin / Spin again**: the S4 draw (`draw` over the chosen prompt decks, client-side, `Wheel` motion or the 200 ms
  fade with reduced motion). Only the landed Prompt **ref** is submitted (D1); the server re-reads the text. No network
  call.
- **Timer chips**: native radios in a fieldset, S4 chip styling with `Check` on the selected one. Values: Off (null) ·
  1 hour (60) · 3 hours (180) · 24 hours (1440), all within 5–1440 min.
- **Ends**: native `<input type="date">`, `min` = today, `max` = today + 30 days (device timezone). The form model
  converts the date to 23:59:59 local time of that day as an ISO string with offset.
- **Create and invite**: the form model runs `validateBoardSettings` on the built settings (with a stand-in pool size of
  1; the server computes the real one). On failure: field errors, focus to the first invalid field, no request. On
  success: the server action. On `{ ok }`: `router.push('/boards/<id>?invite')`. No optimistic list insert, no undo
  (B6 adds Close).
- **Invite sheet open**: `?invite` present and the viewer is the creator of an open board → `showModal()`. Initial
  focus: **Share** when present, else **Copy** (`autoFocus`). **Invite** on the board page is a `<Link href="?invite"
  scroll={false}>` (history entry, like L5).
- **Close**: Close button, Escape (`cancel`, default prevented, same handler) and a backdrop click all call
  `router.replace(pathname)`. Focus then moves to the **Invite** button, also when the sheet opened after create
  (there was no trigger to return to). Phone Back pops `?invite`.
- **Share**: `navigator.share({ url })` with the absolute link only; no board name in the payload (journey A6).
- **Copy**: `navigator.clipboard.writeText(url)`. Copied feedback for 2 s; pressing again re-copies.
- **Regenerate link** → confirm block replaces the button in place; focus moves to **Cancel** (the safe choice).
  **Cancel** restores the button and focuses it. **Regenerate** calls the action; on success the link updates, the
  confirm closes and focus moves to Share (or Copy). Escape while the confirm is open closes the whole sheet; the code
  is unchanged.
- **Join board**: server action → on `{ ok }` `router.push('/boards/<id>')`. On `board_code_invalid` the client swaps to
  the Invalid view and focuses its `h1` (`tabIndex={-1}`).
- **Not now**: link to `/boards`.
- **Dates** ("Ends Sat 23 Oct") use the device timezone and render after hydration with the S4 / `AppearancePicker`
  hydrated pattern; before hydration the server paints the UTC date.
- **Keyboard paths**
  - `/boards`: primary nav → New board → board rows in order.
  - `/boards/new`: breadcrumbs → Template radios (one stop) → Name → Change decks → [picker: checkboxes → Done] → Spin
    (or Spin again) → Shots each → Timer radios (one stop) → Ends → Create and invite → Sign in (signed-out alert only).
  - Invite sheet: Close → Share → Copy → Regenerate link → [Cancel → Regenerate]. Focus stays inside (modal).
  - `/boards/[id]`: breadcrumbs → Invite.
  - Join: Join board → Not now.

## 5. Copy

Constants live in `src/domains/challenges/domain/board-form-model.ts` as `BOARD_COPY` (following `SPIN_COPY` in
`spin-model.ts`); key names are the implementer's call, the strings are not. Glossary terms: Board, Target, Board
member; the Board code is never named on screen, the UI says "invite link". Plurals: "1 member" / "*n* members",
"1 shot each" / "*n* shots each".

| Where | String |
|---|---|
| List title / `h1` | Boards · Photo Academy / Boards |
| List empty lead | Shoot the same challenge with friends. Only members see the shots. |
| New board | New board |
| Row meta | *n* members · Ends *Sat 23 Oct* · *n* members · *n* members · Closed |
| List error | Couldn't load your boards. · Try again |
| New title / `h1` | New board · Photo Academy / New *board* |
| Breadcrumbs | Boards › New board |
| Template legend | Template |
| Weekly card | Weekly board · Runs 7 days, then closes. |
| Plain card | Plain board · No preset rules. Add an end date if you want one. |
| Name label | Name |
| Challenge | Challenge · Same for everyone · One target, compare how each of you saw it. |
| Decks label / button | Decks · Change decks · Done · legend "Prompt decks"; rows = deck `title` and `summary` |
| Reel | caption "Target · *deck titles*" (S4 `deckCaption`); idle "Your target lands here" |
| Spin buttons | Spin · Spin again |
| Target helper (idle) | Spin to see it now, or one is picked when you create the board. |
| Target announcement | Your target: *prompt*. |
| Target cleared | Target cleared. Spin again, or one is picked when you create the board. |
| No decks reason | Choose at least one deck to spin. |
| Shots each | Shots each · options 1 to 10 |
| Timer | Timer · Off · 1 hour · 3 hours · 24 hours · helper "Counts from when the board is created. Posting stays open when time's up." |
| Ends | Ends · helper Weekly "The board closes at the end of this day." · helper Plain "Optional. Leave it empty to keep the board open." |
| Submit | Create and invite · Creating… |
| Error: name | Give the board a name, up to 60 characters. |
| Error: decks | Choose at least one deck. |
| Error: shared target | This target can't be used. Spin again. |
| Error: shots | Choose 1 to 10 shots. |
| Error: timer | Choose a timer from the list. |
| Error: ends | Choose a date from today to *d Month*. (*d Month* = today + 30 days) |
| Error: ends empty (Weekly) | Choose an end date. |
| Alert: invalid | Couldn't create the board. Check the form and try again. |
| Alert: limit_reached | You have 20 open boards, the most allowed. Wait for one to end, then try again. |
| Alert: unauthenticated | You're signed out. Sign in, then create the board again. · link "Sign in" |
| Alert: forbidden | Couldn't create the board. Reload the page and try again. |
| Alert: server_error | Couldn't create the board. Try again in a moment. |
| Alert: offline | You're offline, so the board wasn't created. Tap Create and invite again when you're back online. |
| New error page | Couldn't open the form · Something went wrong loading the decks. · Try again · Back to Boards |
| Board title | *name* · Photo Academy |
| Board breadcrumbs | Boards › *name* |
| Board meta | *n* members · same target · *k* shots each |
| Board status | Ends *Sat 23 Oct* · Closed |
| Target (screen reader prefix, visually hidden) | Target: |
| Invite button | Invite |
| Wall placeholder | Board shots will show here in a later update. |
| Not found | Board not found · This board doesn't exist or isn't available. · Back to Boards (title: Board not found · Photo Academy) |
| Board error | Couldn't load this board · Something went wrong. Try again, or go back to Boards. · Try again · Back to Boards |
| Sheet `h2` / Close | Invite *link* · Close |
| Share / Copy | Share · Copy · Copied |
| Privacy line | Anyone with this link can join. Only members see the board. |
| Regenerate | Regenerate link · confirm "The old link stops working. People already in stay in." · Regenerate · Cancel · Regenerating… |
| Status: copied | Invite link copied. |
| Status: copy failed | Couldn't copy. The link is selected, so copy it from there. |
| Status: share failed | Couldn't open sharing. Use Copy instead. |
| Status: regenerated | New invite link ready. The old link no longer works. |
| Regenerate alert: forbidden | Only the board's creator can change the link. |
| Regenerate alert: server_error, invalid | Couldn't change the link. Try again in a moment. |
| Regenerate alert: offline | You're offline, so the link wasn't changed. |
| Regenerate alert: unauthenticated | You're signed out. Sign in, then try again. · link "Sign in" |
| Join title (every state) | Join a board · Photo Academy |
| Join `h1` / lead | Join *name*? · Members see each other's board shots and targets. |
| Join buttons | Join board · Joining… · Not now |
| Join invalid | Invite link not working · This invite link doesn't work any more. Ask for a new one. · Go to Boards |
| Join alert: server_error, forbidden | Couldn't join the board. Try again in a moment. |
| Join alert: unauthenticated | You're signed out. Sign in, then open the link again. · link "Sign in" (`/login?next=<this path>`) |
| Join alert: offline | You're offline. Join the board when you're back online. |
| Join preview error | Couldn't open this invite link · Something went wrong. Try again. · Try again |
| Login lead with `next` (sign-in mode) | Sign in to join the board. |

User text (board names, prompts) renders as text, never HTML. No learner counts beyond the board's real member count,
no error codes, no board name in any `<title>` or share payload on the join path.

## 6. Accessibility

- **Structure.** One `h1` per page. The list is `<ul>` inside `<section aria-labelledby>` pointing at the `h1` region
  (no extra heading). The form is `<form aria-labelledby>` the `h1`. Template, Decks and Timer are `<fieldset>` with a
  visible `<legend>`. The board target is `<p>` with a visually hidden "Target: " prefix. The join Invalid view's `h1`
  takes `tabIndex={-1}` for the focus move.
- **Labels.** Name: `<label for>` "Name", `maxLength={60}`, `autocomplete="off"`. Shots each: `<label>` "Shots each" on
  a `<select>`. Ends: `<label>` "Ends", helper via `aria-describedby`. Each field's error line has an id added to that
  field's `aria-describedby`, plus `aria-invalid="true"`. The Challenge line is plain text (no control, no role).
  The reel is the `Wheel` group "Target reel".
- **Dialog.** `<dialog aria-labelledby>` the `h2` ("Invite link"); modal via `showModal()`, page inert. The link `<p>`
  has `id="invite-url"`; Share and Copy get `aria-describedby="invite-url"`. Close is icon-only:
  `aria-label="Close"`.
- **Live regions.** One visually hidden `role="status"` per page or sheet: target announcement and cleared line on the
  form; copied, copy failed, share failed and regenerated in the sheet. Server errors render in `role="alert"`
  elements with an `AlertCircle` icon (`aria-hidden`). Field errors are not live; focus moves to the first invalid
  field and its description is read.
- **Disabled controls** use `aria-disabled="true"` (focusable); a blocked Spin gets `aria-describedby` to its reason.
- **Focus.** Global 2 px `--accent` ring, 2 px offset; U1 inset ring on rows; the template cards show the ring on the
  card (`:has(:focus-visible)`). Focus moves are listed in §4.
- **Targets.** Every control ≥ 44 × 44 px (above the 24 px AA minimum; the product rule is 44): buttons, chips, cards,
  deck rows, select, date input, Close, Regenerate link, Not now, breadcrumb links. Primary buttons are 48 px on phone.
- **Not by colour alone.** Checked template card: filled radio plus double border. Selected timer chip: `Check` icon.
  Closed boards say "Closed". Errors carry an icon and words. Copied state changes the label, not only the icon.
- **Reduced motion.** The reel fades (S4). The sheet appears without a slide under `prefers-reduced-motion`; otherwise a
  160 ms ease-out rise on phone (L5). No other motion.
- **Zoom and reflow.** At 320 px and 200% text: template cards stack, chips wrap, the URL wraps anywhere, the sheet
  scrolls inside; no horizontal scroll.
- **Robots.** The join route's metadata sets `robots: { index: false, follow: false }`; no Open Graph or Twitter
  metadata on the join route.

Contrast (tokens from `src/app/tokens.css`, ratios as S4 §6):

| Pair | Ink light | Vermilion light | Cobalt light | Dark (Ink / vermilion / cobalt) | Needs |
|---|---|---|---|---|---|
| `--fg` on `--bg` (titles, target, link, inputs, errors) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--muted` on `--bg` (labels, meta, helpers, privacy line) | 5.3:1 | same | same | 6.7:1 | 4.5:1 |
| `--bg` on `--accent` (Create and invite, Join board, Share, primary Copy, New board) | 18.9:1 | 5.1:1 | 7.1:1 | 18.9 / 6.65 / 6.85:1 | 4.5:1 |
| `--muted` input, chip and ghost borders | 5.3:1 | same | same | 6.7:1 | 3:1 |
| `--fg` checked-card border | 18.9:1 | same | same | 18.9:1 | 3:1 |
| `--accent` focus ring on `--bg` | 18.9:1 | 5.1:1 | 7.1:1 | 18.9 / 6.65 / 6.85:1 | 3:1 |

`--line` (unchecked card border, list rules, link box, sheet edge) is never the only cue: unchecked cards also show an
empty radio, and the link box holds text.

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-title`, `--font-body`. No new tokens. The
  sheet backdrop reuses L5's resolved backdrop rule. Hover tints reuse U1's `color-mix(in srgb, var(--fg) 4%,
  var(--bg))`.
- **Icons** (`lucide-react`, stroke 1.75, `aria-hidden`): `Plus` (New board), `ChevronRight` (rows, breadcrumbs),
  `Layers` (Change decks), `Dices` (Spin), `Shuffle` (Spin again), `Check` (timer chip, Copied), `Link` (Invite, as
  mockup 03), `Share` (Share), `Copy` (Copy), `RefreshCw` (Regenerate link), `X` (Close), `UserPlus` (Join board),
  `AlertCircle` (errors).
- **Reused:** `Wheel.tsx`; S4 `deckCaption`, `draw`, `promptSize`; `spin.module.css` picker, deck row, chip, button
  and reel classes (import from the challenges `ui/` folder, same context); the learning `Breadcrumbs` as composed by
  routes (S4); U1 row pattern; `page.module.css` `.lead`, `.button`, `.link`; L5 sheet CSS geometry (copied into the
  new module, not imported across contexts); `LoginForm` (identity) gains the `next`-aware lead and mode link.
- **New, `challenges/domain/`:** `board-form-model.ts` (pure: form state, `setTemplate`, `toggleDeck`, target land and
  clear, `endsFromDate`, `toSettings`, `fieldErrors(rules)`, `boardErrorCopy(error)`, `memberLabel`, `boardMeta`,
  `BOARD_COPY`).
- **New, `challenges/ui/`:** `BoardForm.tsx` (client), `InviteSheet.tsx` (client), `BoardList.tsx`, `BoardHeader.tsx`
  (minimal, B6 replaces), `JoinBoard.tsx` (client: button, alerts, invalid swap), `boards.module.css`.
- **New routes:** `boards/page.tsx` (replaces the placeholder), `boards/loading.tsx`, `boards/error.tsx`,
  `boards/new/{page,loading,error}.tsx`, `boards/[id]/{page,loading,not-found,error}.tsx`,
  `boards/join/[code]/{page,loading,error}.tsx`.

## 8. Bans respected

- Emoji icons: none; Lucide only.
- Kicker or eyebrow labels: none. Field labels sit above controls, never above a heading; the board target has no
  "Your target" label above it in B4.
- Breadcrumbs for wayfinding: `/boards/new` and `/boards/[id]`; `/boards` is a top-level tab; the join page is an
  entry point.
- Decorative monospace: none. The invite URL is Inter with tabular figures (justified in §2).
- Glass and backdrop blur: none; the backdrop is a flat scrim.
- Gradient text: none; emphasis is serif size and italics.
- Craft floor: the only modal is the invite sheet, which protects focus around a secret-bearing action; regenerate
  confirms inline, not in a second modal. No nested cards (template cards sit on the page). No coloured side borders on
  alerts. No hero metrics. Skeletons, not spinners. One authored motion (the reel). Errors name the problem and the
  recovery.

## 9. Test hooks

### Pure model — `src/domains/challenges/domain/board-form-model.ts`

No DOM, React, `next`, Supabase or `node:` imports; `now` and the timezone are injected. Cases for
`tests/unit/challenges/board-form-model.test.ts` (each positive with its negative):

- `initialBoardForm('weekly', now, tz)`: Ends date = today + 7 days; `toSettings` gives `template 'weekly'`,
  `targetMode 'same'`, `assignMode null`, `extraCredit null`, `shotsRequired 3`, `timerMinutes null`, `endsAt` 23:59:59
  local on that date. Plain: Ends empty, `endsAt null`.
- `setTemplate` weekly → plain clears Ends; plain → weekly re-fills only an empty Ends; name, decks, target unchanged.
- Unchecking the landed target's deck clears the target; unchecking another deck keeps it.
- `fieldErrors` maps each §3 rule to its field and §5 string; unreachable rules map to the generic invalid alert.
- Ends date outside today … today + 30 → `ends_at` error; Weekly with empty Ends → "Choose an end date."
- `boardErrorCopy` for `invalid`, `limit_reached`, `unauthenticated`, `forbidden`, `server_error`, `offline`.
- `boardMeta(1, 1)` "1 member · same target · 1 shot each"; `boardMeta(4, 3)` "4 members · same target · 3 shots each".
- `BOARD_COPY` equals the §5 strings.

### Accessible handles (verifier by hand; B10 Playwright)

| Hook | Query |
|---|---|
| List | `getByRole('heading', { level: 1, name: 'Boards' })`; `getByRole('link', { name: 'New board' })`; empty text "Shoot the same challenge with friends. Only members see the shots."; rows `getByRole('link', { name: <board name> })`; meta text "… · Closed" on closed rows |
| Form | `getByRole('heading', { level: 1, name: 'New board' })`; `getByRole('navigation', { name: 'Breadcrumb' })` |
| Template | `getByRole('group', { name: 'Template' })`; `getByRole('radio', { name: /Weekly board/ })` checked by default; `getByRole('radio', { name: /Plain board/ })` |
| Fields | `getByRole('textbox', { name: 'Name' })`; `getByRole('button', { name: 'Change decks' })`; `getByRole('group', { name: 'Prompt decks' })`; `getByRole('checkbox', { name: 'Subjects' })` checked; `getByRole('combobox', { name: 'Shots each' })` value 3; `getByRole('group', { name: 'Timer' })`, `getByRole('radio', { name: 'Off' })` checked, `'1 hour'`, `'3 hours'`, `'24 hours'`; `getByLabel('Ends')` |
| Challenge | text "Same for everyone" (no radio named "Same for everyone" in B4) |
| Target | `getByRole('group', { name: 'Target reel' })`; `getByRole('button', { name: 'Spin' })` / `'Spin again'`; `getByRole('status')` "Your target: …" |
| Submit | `getByRole('button', { name: 'Create and invite' })`; pending `'Creating…'` with `aria-disabled="true"`; errors `getByRole('alert')` with the §5 string; field error via the field's accessible description |
| Sheet | `getByRole('dialog', { name: 'Invite link' })`; URL contains `?invite`; text matching `/\/boards\/join\/[0-9a-f]{20}$/`; `getByRole('button', { name: 'Share' })` (when supported), `getByRole('button', { name: 'Copy' })` → `'Copied'`; `getByRole('status')` "Invite link copied."; text "Anyone with this link can join. Only members see the board."; `getByRole('button', { name: 'Close' })` |
| Regenerate | `getByRole('button', { name: 'Regenerate link' })` → text "The old link stops working. People already in stay in.", `getByRole('button', { name: 'Regenerate' })`, `getByRole('button', { name: 'Cancel' })`; after: the link text differs and status "New invite link ready. The old link no longer works." |
| Board | `getByRole('heading', { level: 1, name: <board name> })`; text "1 member · same target · 3 shots each"; text `/^Ends /` or "Closed"; `getByRole('link', { name: 'Invite' })` (creator only, open only) |
| Not found | `getByRole('heading', { level: 1, name: 'Board not found' })`; `getByRole('link', { name: 'Back to Boards' })` |
| Join | `getByRole('heading', { level: 1, name: 'Join <name>?' })`; text "Members see each other's board shots and targets."; `getByRole('button', { name: 'Join board' })`; `getByRole('link', { name: 'Not now' })`; document title "Join a board · Photo Academy"; `meta[name="robots"]` content `noindex, nofollow`; no `meta[property^="og:"]` |
| Join invalid | `getByRole('heading', { level: 1, name: 'Invite link not working' })`; text "This invite link doesn't work any more. Ask for a new one."; `getByRole('link', { name: 'Go to Boards' })` |
| Login | at `/login?next=/boards/join/<code>`: text "Sign in to join the board."; `getByRole('link', { name: 'Create an account' })` href keeps `next` |

Manual verifier checks: 390, 768 and 1440 px; light and dark with all three accents; the keyboard paths in §4; the
sheet's focus return to **Invite** after auto-open; Reduce Motion on; Safari (no Web Share on macOS: Copy is
primary) and iPhone Safari (Share primary).

## 10. Open questions

Defaults are applied; the owner may override at PR review.

1. **Friend without an account.** A new friend needs the sign-up **Invite code** (ADR 0018) as well as the board's
   invite link, and the two words are close. Default: the create-account lead stays "You need the invite code from the
   person who invited you." Alternative: an extra line there when `next` is a join path, "The invite link isn't the
   invite code. Ask for both."
2. **Twist on the shared target.** Mockup 04 shows "Add a twist (optional)"; `BoardSettings` has no field for it in B4.
   Default: not shown. B9's extra credit may cover the need, or a later subtask adds a modifier snapshot.
3. **Timer options.** Default: Off · 1 hour · 3 hours · 24 hours (Spin's 15 min and "Today" do not fit a timer that
   starts at board creation for everyone). Change the set if friends want shorter sprints.
4. **Ends at end of day.** Default: a chosen date ends at 23:59 local time, so a Weekly board made Saturday 10:00 runs
   until Saturday 23:59 a week later (7 days and about 14 hours). The alternative, an exact `now + 7 days` instant, needs
   a time input or a "Ends Sat 23 Oct, 10:00" display.
5. **Already a member on the join page.** Default: the same "Join *name*?" page; Join board just opens the board.
   Alternative: the page detects membership and redirects to the board straight away (one extra read).
6. **Member cap in the sheet.** The 12-member cap is not shown; the 13th person sees the generic invalid message.
   Alternative: add "A board holds up to 12 members." to the privacy line.
