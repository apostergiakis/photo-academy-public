# B9 Weekly extra credit and timer polish — design spec

## 1. Subtask and sources

- Blueprint: [261016g_boards.md, B9](../../planning/completed/261016g_boards.md), "Weekly extra credit and timer polish";
  learner journey §3.2 (template step: **Weekly board** "7 days, optional extra credit")
- Extends, never restyles: [B4-board-create-join.md](B4-board-create-join.md) (form order, field labels, helper and
  error lines, pending state, `BOARD_COPY`; B4 §1 hands the Weekly card line to B9),
  [B5-board-targets.md](B5-board-targets.md) (Challenge cards, Blind Swap card),
  [B6-board-page.md](B6-board-page.md) (header DOM order, countdown, closed note, `BOARD_PAGE_COPY`)
- Mockups: [04-board-modes.html](../mockups/04-board-modes.html) left card "New *board*": the line "+ Add a twist
  (optional)" is the last field before **Create and invite**; B9 fills that slot.
  [03-spin-board.html](../mockups/03-spin-board.html) "Laptop: Board" / "Phone: Board" (header, timer box).
  [02-wall-lightbox-upload.html](../mockups/02-wall-lightbox-upload.html) `.switchrow` (label left, switch right, one
  small line under it)
- [PRD 05](../../prd/05-boards.md): "Weekly Board + Extra Credit … optional extra-credit modifier (a Twist)";
  criterion "Weekly template defaults `ends_at` to 7 days; extra credit is optional"
- Glossary: Extra credit ("optional hard twist on a weekly board; never required"), Weekly board, Twist, Target,
  Board
- Code read: `challenges/ui/{BoardForm,BoardHeader,SpinTimer}.tsx`, `challenges/domain/{board-form-model,
  board-page-model,boards,timer,spin-model}.ts`, `challenges/server/{create-board,board-queries}.ts`,
  `content/decks/modifiers.yml` (14 twists, longest 52 characters), `shots/ui/UploadSheet.tsx` and
  `shots/ui/share.module.css` (the form-local switch precedent)
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

Fixed decisions of this spec:

- **A switch, no reel.** The server draws the twist at create and the client sends only a boolean, so a client-side
  reel would preview a twist the creator does not get. The helper line says a random twist is picked at create.
- **Switch semantics follow the upload sheet:** a native `<input type="checkbox" role="switch">` with a `<label for>`,
  because the value is form-local and submits with the form. `ShareSwitch` / `ShareDefaultSwitch` use
  `<button role="switch">` because each press saves on its own, which does not apply here.
- **Header line is one inline sentence**, "Extra credit (optional): *twist*". The label is on the same line as the
  twist, not a small label stacked above it, so it never reads as a kicker.
- **Weekly card line changes** from "Runs 7 days, then closes." to "7 days, optional extra credit." This is the line
  the journey and B4 §1 promise. The Ends helper still says the board closes.

## 2. Layout

Mobile-first. B4 shell, 560 px form column, B6 header. Checked at 390, 768 and 1440 px.

### 2.1 `/boards/new` — form order

B4/B5 order, plus one field after **Ends**, rendered only while **Weekly board** is checked:

1. Template · 2. Name · 3. Challenge · 4. Decks · 5. Target (same) · 6. Shots each · 7. Timer · 8. Ends ·
   **9. Extra credit switch (Weekly only)** · 10. Form alert and **Create and invite**

The new field sits where mockup 04 puts "Add a twist (optional)": the last field before the submit.

| Region | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Switch row | full width, flex row: label left (15 px 500 `--fg`, wraps), switch right (`flex: none`); min 48 px high; 20 px above (B4 field spacing) | 560 px column, min 44 px, 24 px above | same as tablet |
| Switch | track 40 × 24 px, knob 15 px (the `share.module.css` geometry); the input covers a 44 × 44 px hit box centred on the track | same | same |
| Label hit area | the whole `<label>` toggles too, so the target is the full row | same | same |
| Helper | 13 px `--muted`, 6 px under the row, full column width, max 56ch | same | same |

The label is the control's label, not a field label above a group: it sits on the switch row in 15 px `--fg`, like
the upload sheet's "Share to Everyone". No border, no card around the row (the form is not in a card, B4).

### 2.2 `/boards/[id]` — header

B6 §2.1 DOM order, with one new paragraph:

breadcrumbs → `h1` → meta → status → [time's up line] → [closed note] → header actions → [Options panel] → [shared
target (same mode)] → **[extra credit line]** → targets section → wall.

| Region | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Extra credit line, same mode | 12 px under the shared target; 15 px Inter, line-height 1.5; max 56ch | same | same |
| Extra credit line, separate mode (Weekly + Separate per member) | no shared target, so 16 px under the header block, before the targets section | same | same |
| Label part | "Extra credit (optional):" 500 `--fg` | same | same |
| Twist part | 400 `--fg`, one space after the colon | same | same |
| Wrapping | wraps under the label; `overflow-wrap: anywhere`; never truncated | same | same |

The line is quieter than the target: Inter 15 px under Instrument Serif 24 to 64 px. No icon, no box, no accent
colour. The countdown is unchanged (B6 §2.2).

## 3. States

### 3.1 Form

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Weekly, off (default) | page load, Weekly pre-selected | switch row unchecked; helper | Create and invite |
| Weekly, on | switch tapped, Space, or the label clicked | switch checked (knob right, `--accent` track); helper unchanged | Create and invite |
| Plain or Blind Swap | that template radio | no switch row, no helper; intent reset to off | Create and invite |
| Back to Weekly | Weekly radio after Plain or Blind Swap | switch row back, **off** (not remembered) | Create and invite |
| Pending | valid submit | switch `disabled`, as the select and fieldsets (B4); the value stays visible; button "Creating…" | wait |
| Server rejects extra credit | `rules` contains `extra_credit` (non-Weekly or a non-boolean, reachable only by a tampered request) | B4 generic alert "Couldn't create the board. Check the form and try again."; switch keeps its value | Create and invite |
| Server error, offline | B4 rows | B4 alerts; switch keeps its value | Create and invite |
| Loading skeleton | `boards/new/loading.tsx` | unchanged (B4); no bar for the switch, it is one line | none |

### 3.2 Board header

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| No extra credit | `extra_credit_text` null (switch was off, or not Weekly) | B6 header unchanged; no line, no empty slot | B6 |
| Extra credit, same mode | Weekly, text set, same target | target, then "Extra credit (optional): *twist*" | Post shot |
| Extra credit, separate mode | Weekly + Separate per member, text set | line under the header block, before Targets | B5 / Post shot |
| Long twist | the longest built-in twist (52 characters) at 320 to 390 px | wraps to two or three lines under the label; no ellipsis | — |
| Closed | Board closed | the line still shows (what the twist was); B6 closed note and status unchanged | open a Shot |
| Timer running / time's up | B6 states | countdown unchanged; extra credit line unaffected | Post shot |
| Loading | `boards/[id]/loading.tsx` | unchanged (B6); no bar for the line | none |

Progress ("*k* of *n*", "shots each" in the meta line, frame slots) never counts extra credit: there is no link from a
Shot to the twist. A member who shoots it posts a normal board Shot.

## 4. Interactions

- **Switch:** native checkbox with `role="switch"`. Tab stops on it once; Space toggles (native); Enter submits the
  form (native). Clicking anywhere on the label toggles. No focus move, no announcement beyond the native state
  change ("on" / "off").
- **Template change:** the form model's `setTemplate` sets the intent to off whenever the result is not Weekly, and
  leaves it off on the way back. Focus stays on the template radio, so hiding the row never drops focus.
- **Submit:** the create payload carries `extraCredit: true | false`, only true when Weekly is checked. Never text,
  never a ref. The server draws one Prompt from the built-in `modifiers` deck (`DEFAULT_TWIST_DECKS`) and stores
  `extra_credit_ref` / `extra_credit_text` as its own snapshot. Server rule: `true` on a non-Weekly template, or any
  value other than `true`, `false` or `null`, returns `invalid` with rule `extra_credit` (B1). `null` and `false` both
  mean none.
- **No preview, no reroll:** the creator first sees the twist on the board page after create, under the target.
- **Header:** static text, server-rendered; no control, no tracking, no motion.
- **Countdown polish:** no behaviour change (§6.1).
- **Keyboard path, form:** … Timer radios → Ends → **Add extra credit (optional)** (Weekly only) → Create and invite.

## 5. Copy

Form strings join `BOARD_COPY.form` in `board-form-model.ts`; the header strings join `BOARD_PAGE_COPY` in
`board-page-model.ts`. Key names are the implementer's call; the strings are fixed.

| Where | String |
|---|---|
| Weekly template card line (changed from "Runs 7 days, then closes.") | 7 days, optional extra credit. |
| Switch label (accessible name) | Add extra credit (optional) |
| Switch helper (accessible description) | A hard twist is picked at random when you create the board. Members can try it; it never counts toward shots each. |
| Header line, label part | Extra credit (optional): |
| Header line, twist part | *twist text*, as stored (for example "Shoot from ground level") |

Unchanged and reused: B4 alerts (the `extra_credit` rule falls to "Couldn't create the board. Check the form and try
again."), B6 countdown strings ("*42:17* left", "Time's up", "Posting stays open.", status "Time's up."). Twist text
renders as text, never HTML. No counts or results for extra credit anywhere.

## 6. Accessibility

- **Switch:** `<input id="board-extra-credit" type="checkbox" role="switch">` with `<label htmlFor>` "Add extra credit
  (optional)" and `aria-describedby="board-extra-credit-helper"`. Pending uses the native `disabled` attribute, like
  the select and fieldsets of the same form (B4). The track and knob are `aria-hidden` decoration.
- **Not by colour alone:** on = knob moved right and track filled; off = knob left, outlined track; screen readers get
  `checked`.
- **Focus:** global 2 px `--accent` ring, 2 px offset, drawn on the track (`:focus-visible + .track`, the upload sheet
  rule).
- **Target size:** 44 × 44 px hit box on the input plus the full-row label; 48 px row on phone.
- **Header line:** one `<p>`; the label is a `<span>` with weight 500, not a heading and not a `<dt>`. Read as "Extra
  credit (optional): Shoot from ground level".
- **Reduced motion:** the knob's 120 ms slide is dropped under `prefers-reduced-motion: reduce` (it jumps).
- **Reflow:** at 320 px and 200 % text, the label wraps beside the switch; the switch never shrinks (`flex: none`).

Contrast (tokens from `src/app/tokens.css`; ratios as B4 §6):

| Pair | Ink light | Vermilion light | Cobalt light | Dark (Ink / vermilion / cobalt) | Needs |
|---|---|---|---|---|---|
| `--fg` on `--bg` (switch label, header line) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--muted` on `--bg` (helper) | 5.3:1 | same | same | 6.7:1 | 4.5:1 |
| `--muted` off-track border and knob | 5.3:1 | same | same | 6.7:1 | 3:1 |
| `--accent` on-track fill against `--bg` | 18.9:1 | 5.1:1 | 7.1:1 | 18.9 / 6.65 / 6.85:1 | 3:1 |
| `--bg` knob on `--accent` track | 18.9:1 | 5.1:1 | 7.1:1 | 18.9 / 6.65 / 6.85:1 | 3:1 |
| `--accent` focus ring on `--bg` | 18.9:1 | 5.1:1 | 7.1:1 | 18.9 / 6.65 / 6.85:1 | 3:1 |

### 6.1 Countdown: confirmed, and the polish gaps

Confirmed in code: `BoardHeader` renders Spin's `SpinTimer` with `announces`. The readout is `role="timer"`
(implicitly `aria-live="off"`, so the per-second ticks are silent). A visually hidden `role="status"` (polite) says
"Time's up." once, only when the client saw the timer running at mount (`endAnnouncement`). "Posting stays open."
appears client-side through `endedNote`, and the countdown is hidden on a closed Board. The acceptance criterion holds
with no component change.

Gaps found, with the B9 action:

1. **Duplicate string.** `BOARD_PAGE_COPY.timeUpStatus` ("Time's up.") is never read; `SpinTimer` speaks the literal
   in `timer.ts` `endAnnouncement`. Action: a unit test pins them equal, so they cannot drift. No code change.
2. **Board ends during a visit.** When `ends_at` passes (or the creator closes the Board) while a member's page is
   open, the header keeps showing the countdown and **Post shot** until reload; a post is then routed to My shots (B3,
   "Board closed — saved to My shots"). Action: none in B9 (Open question 3).
3. **The timer has no accessible name.** `role="timer"` is unnamed on `/spin` and on boards alike. Its text ("42:17
   left") is self-explanatory, so B9 leaves it.

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-body`. No new tokens.
- **Icons:** none added.
- **Reused:** the switch markup and CSS of `UploadSheet` / `share.module.css` (`switchWrap`, `switchInput`, `track`,
  `knob`, checked and focus rules), **copied** into `boards.module.css` because CSS is not imported across contexts
  (B4 did the same with the L5 sheet). `SpinTimer`, `endAnnouncement`, `countdownLabel` unchanged.
- **Changed:**
  - `challenges/domain/board-form-model.ts`: `BoardFormState.extraCredit: boolean` (false initially); `setTemplate`
    resets it when leaving Weekly; the create intent is true only for Weekly; `BOARD_COPY.form` Weekly line, switch
    label and helper.
  - `challenges/ui/BoardForm.tsx`: the switch row after Ends; the payload's `extraCredit` from the model.
  - `challenges/server/create-board.ts`: accept a boolean intent; draw from `modifiers` on the server; reject
    non-boolean values and non-Weekly `true` with `extra_credit`.
  - `challenges/server/board-queries.ts`: select `extra_credit_text` with the board summary.
  - `challenges/ui/BoardHeader.tsx`: `extraCreditText: string | null` prop and the line (§2.2).
  - `challenges/domain/board-page-model.ts`: the header label string.
- **New components:** none.

## 8. Bans respected

- Emoji icons: none; no icon added.
- Kicker or eyebrow labels: none. The header label is inline in the same sentence as the twist; the switch label is
  the control's own label.
- Breadcrumbs for wayfinding: unchanged (B4/B6).
- Decorative monospace: none.
- Glass and backdrop blur: none.
- Gradient text: none; the line uses weight only.
- Craft floor: no modal, no card, no coloured side border, no hero metric (extra credit has no count), the only motion
  is the knob slide (dropped with reduced motion), and the long twist is checked at every width.

## 9. Test hooks

### Pure models

`tests/unit/challenges/weekly-board.test.ts` (extended; each positive with its negative):

- `initialBoardForm('weekly', …)`: `extraCredit` false; Ends today + 7 days (PRD criterion).
- Turning it on, then `setTemplate` → `plain` or `blind_swap`: false; back to `weekly`: still false.
- The create intent: Weekly + on → `true`; Weekly + off → `false`; Plain with a stale `true` in state → `false`.
- `BOARD_COPY.form.weekly.line` is "7 days, optional extra credit."; switch label and helper equal §5.

Server action tests (same file or `create-board` tests, mocked Supabase):

- Weekly + `true` → `createBoard` receives `extraCredit` with a ref from the `modifiers` deck and that deck's text for
  it; any text the client sends is ignored.
- Weekly + `false` or `null` → `extraCredit` null.
- Plain or Blind Swap + `true` → `{ ok: false, error: 'invalid', rules }` with `extra_credit` (B1 negative).
- `'Shoot from ground level'`, `{ ref, text }`, `1` → `extra_credit`.

`tests/unit/challenges/board-page-model.test.ts` (extended):

- The header label string equals "Extra credit (optional):".
- `boardMeta` and `progressLabel` take no extra-credit input; a Board with extra credit gives the same "shots each" and
  "*k* of *n*" as one without.
- `BOARD_PAGE_COPY.timeUpStatus === endAnnouncement(true, { kind: 'ended' }, true)` (§6.1 gap 1); countdown states:
  running → "*m*:*ss* left", ended → "Time's up", announced only when `runningAtMount`.

### Accessible handles

| Hook | Query |
|---|---|
| Weekly card | `getByRole('radio', { name: /Weekly board/ })` name includes "7 days, optional extra credit." |
| Switch | `getByRole('switch', { name: 'Add extra credit (optional)' })`, not checked by default, accessible description "A hard twist is picked at random when you create the board. Members can try it; it never counts toward shots each." |
| Hidden for other templates | after `getByRole('radio', { name: /Plain board/ })` or `/Blind Swap/` is checked: `queryByRole('switch', { name: 'Add extra credit (optional)' })` null; back to Weekly: present and not checked |
| Pending | after a valid submit: switch `toBeDisabled()`; button "Creating…" |
| Header with | text matching `/^Extra credit \(optional\): .+/` in one `<p>`; the twist is one of the `modifiers` texts |
| Header without | `queryByText(/^Extra credit/)` null |
| Not counted | meta line still "*n* members · same target · *k* shots each"; card progress unchanged |
| Countdown | B6 hooks: `getByRole('timer')` `/ left$/` or "Time's up"; `getByRole('status')` "Time's up." after a watched expiry; "Posting stays open." |

Manual verifier checks: 390 and 1440 px (768 px for the form column); light and dark with all three accents; the
switch by keyboard (Tab, Space) and by tapping the label; Weekly → Plain → Weekly leaves it off; a Board created with
extra credit shows the line under the target (same) and above Targets (separate); the 52-character twist at 320 px
wraps without overflow; Reduce Motion on (knob jumps).

## 10. Open questions — defaults chosen

The owner said "just go"; these defaults apply and can be overridden at PR review.

1. **Twists that clash with "shots each".** `modifiers` holds "Take only one shot" and "Take three shots from three
   distances", which read oddly as extra credit on a 3-shots-each Board. Default: draw from the whole deck (extra
   credit is optional and "one shot" can mean one of the frames). Alternative: the server skips those two keys for
   extra credit, which is a product call.
2. **Switch in place of mockup 04's "+ Add a twist (optional)".** The mockup line has no specified control. The
   Blueprint names a switch, and the upload sheet's switch is the approved pattern for a form-local on/off. Default:
   switch, in the mockup's slot.
3. **Board ends while the page is open** (§6.1 gap 2). Default: no change; posting falls back to My shots (B3).
   Alternative: `SpinTimer`-style tick on `ends_at` that refreshes the page when the Board closes.
4. **Draw failure.** The `modifiers` deck is built-in and content-checked, so an empty draw should not happen.
   Default: if it does, create fails with `server_error` (B4 alert) instead of silently dropping the twist the creator
   asked for.
