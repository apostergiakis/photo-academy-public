# B5 Targets in every mode, Blind Swap and member names — design spec

> **Changed by DL-0055 / [ADR 0039](../../adr/0039-board-members-see-usernames.md) (2026-10-18):** a member with no
> `display_name` shows as their username; "Member N" is only the last fallback. `memberName` is You, display name,
> username, Member N. Me hint: "Members of your boards see this name. Leave it empty to show your username." Cleared
> status: "Name cleared. Members see your username." The "Member N" text below is the original B5 decision.

## 1. Subtask and sources

- Blueprint: [261016g_boards.md, B5](../../planning/completed/261016g_boards.md), "Targets in every mode, Blind Swap and
  member names"; learner journey §3.2 step A4, §3.3 step B4, §3.4 steps C4–C5
- Session contract D1–D8 (pinned 2026-10-17, binding): draws use built-in decks only (D1); the creator picks a Prompt
  from the Board's pool or taps Spin, the action gets a ref only (D2); `spin` draws at create and at join, and the
  creator may re-spin a member with no board Shot (D3); `self` spins once while null (D4); Blind Swap: the creator
  starts the swap (≥ 2 members), joining closes, each spinner spins once, who spun for whom is never shown (D5); no
  repeats for drawn sources while Prompts remain (D6); a null `display_name` shows "Member N", N by `joined_at`
  (D7); the UI lands on B4's minimal `/boards/[id]` page as `challenges/ui/MemberTargets.tsx` (D8)
- Server contract: `TargetResult` errors `not_allowed`, `locked`, `invalid`, `unavailable`; `drawTargetAction`,
  `setTargetAction`, `startSwapAction`; `updateDisplayNameAction`, `parseDisplayName`
- Mockup: [04-board-modes.html](../mockups/04-board-modes.html) left card (Challenge radio cards, the three assign
  options with Shuffle / Pen icons) and right card "Separate per member" (a card per member, the viewer's card
  outlined, serif target, "spun" / "set by you" line). Me page: [05-learn-home-me.html](../mockups/05-learn-home-me.html)
  section pattern
- Prior spec extended, not restyled: [B4-board-create-join.md](B4-board-create-join.md) (form, template cards, board
  header, alerts, contrast table); [S4-spin-wheel.md](S4-spin-wheel.md) (chips, buttons)
- [PRD 05](../../prd/05-boards.md) separate modes and Blind Swap stories; glossary: Board, Board member, Target,
  Prompt, Blind Swap, Board template
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

Fixed decisions of this spec (see Defaults chosen, §10):

- **Challenge becomes a radio fieldset** of two cards for Weekly and Plain. The three assign options sit inside the
  Separate card's border (mockup `.sub`) but are a separate radio group after the card's own radio, so no radio is
  nested in another radio's label.
- **Separate mode hides the shared Target reel.** Decks still set the pool. A landed shared target stays in form
  state and returns if the creator switches back to Same; it is not sent while Separate is chosen.
- **Blind Swap fixes the Challenge**: a read-only line, like B4's, with the next step.
- **Targets render as a list of member cards** under the header, in place of B4's single target paragraph, only when
  the Board is `separate`. Same-target Boards keep B4's layout unchanged.
- **Swap actions live in one panel above the cards** (Start the swap, Spin a target for *name*), because the next
  step must be obvious and the recipient's card may be far down the list.
- **Creator's Set target is inline in the card**: a native `<select>` of the pool, **Spin** (picks a random pool
  Prompt into the select, no network), **Save**, **Cancel**.

## 2. Layout

Mobile-first, B4 shell, 880 px content column, `--bg` page.

### `/boards/new` changes

DOM order = focus order (B4 order with the Challenge field made interactive):

1. **Template** fieldset: Weekly board, Plain board, Blind Swap (B7 adds Photo Bingo as the fourth)
2. **Name**
3. **Challenge**: Weekly / Plain → radio fieldset (Same for everyone, Separate per member + "How targets are set"
   group and its helper). Blind Swap → read-only line and helper
4. **Decks**
5. **Target** reel, Spin and helper — Same for everyone only
6. **Shots each**, 7. **Timer**, 8. **Ends**, 9. alert and **Create and invite**

| Region | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Template cards | stacked, 8 px gap | 2 columns, 12 px gap; Blind Swap starts row 2 (B7 fills the gap) | same as tablet |
| Challenge cards | stacked full width, 8 px gap | stacked (the sub-options need the width) | stacked, 560 px column |
| Assign options | inside the Separate card, 26 px left inset (mockup `.sub`), stacked, 6 px gap, each min 44 px | same | same |
| Assign helper | 13 px `--muted`, 8 px under the options, inside the card | same | same |

- **Challenge card**: B4 template-card style (1 px `--line`, 10 px radius, 14 px padding, native radio 20 px with
  `accent-color: var(--accent)`, title 15 px 500, line 13 px `--muted`; checked = 1 px `--fg` border plus inset
  1 px `--fg`). The Separate card is a `div` wrapper carrying the border; its first child is the `<label>` row; the
  "How targets are set" fieldset follows inside the wrapper only while Separate is checked.
- **Assign option** (mockup `.opt`): `<label>` with a visually hidden native radio, a leading Lucide icon 16 px
  (`Shuffle` for spin and self, `Pen` for creator), the text 14 px; 1 px `--line` border, 8 px radius, 10 px padding.
  Checked: `--fg` fill, `--bg` text (mockup `.opt.on`) **and** a trailing `Check` 16 px, so the choice is not carried
  by fill alone. Focus ring on the label via `:has(:focus-visible)`.
- **Blind Swap read-only Challenge**: label "Challenge", 15 px `--fg` "Separate per member", helper under it 13 px
  `--muted`.

### `/boards/[id]` changes (minimal page, B6 rebuilds)

DOM order: breadcrumbs → `h1` → meta → status → **Invite** (creator, open, swap not started) → [Same: B4 target
paragraph] or [Separate: `MemberTargets`] → wall placeholder.

`MemberTargets` DOM order: `h2` "Targets" → swap panel (Blind Swap only) → card list (viewer's card first, then the
other members by `joined_at`).

| Region | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| `h2` "Targets" | Instrument Serif 28 px, 24 px above, 12 px below | 30 px | 30 px |
| Swap panel | no box; 15 px `--fg` line (max 48ch), button full width 48 px 12 px below; confirm block replaces the button in place | button auto width 44 px | same as tablet |
| Card list | `<ul>` one column, 10 px gap | 2 columns, 12 px gap | 3 columns, 12 px gap (mockup `.per`) |
| Card | 1 px `--line`, 10 px radius, 14 px padding; viewer's card 2 px `--fg` outline, `-1px` offset (mockup `.you`) | same | same |
| Card name (`h3`) | 13 px Inter 500 `--fg` | same | same |
| Card target | Instrument Serif 26 px `--fg`, wraps, 8 px above / 4 px below | 26 px | 28 px |
| Waiting text | in the target slot: 15 px Inter `--muted` | same | same |
| How line | 13 px `--muted`, Lucide 14 px icon + text, 6 px gap | same | same |
| Lock line | 13 px `--muted`, `Lock` 14 px + reason, creator only | same | same |
| Card action | ghost button full width 48 px, 10 px under the how line | ghost, auto width, 44 px | same as tablet |
| Inline editor | select full width 48 px; row of **Spin** (ghost) · **Save** (primary) · **Cancel** (ghost), each a third, 48 px | select full width 44 px; buttons auto width 44 px, 8 px gap | same as tablet |
| Inline alert | 13 px `--fg` + `AlertCircle` 16 px, under the action, inside the card | same | same |

B6 appends "· *k* of *n*" to the how line and frame slots under it (mockup); leave the bottom of the card open.

### Meta line (B4 `boardMeta`, extended)

"*n* members · same target · *k* shots each", "*n* members · separate targets · *k* shots each", "*n* members · Blind
Swap · *k* shots each".

### Me page — Name on boards

A new `section` in column 1, above the gear picker (identity before preferences). Same section pattern as `GearPicker`
(`h2` heading class, hint, status line). Inside: `h2` "Name on boards" → text input (full width phone 48 px; max
360 px, 44 px from 768 px) → hint → **Save** (ghost; full width 48 px phone, auto width 44 px from 768 px) → status /
alert lines. Laptop keeps the existing two-column grid.

## 3. States

### Form (`/boards/new`)

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Same (default) | page load, Weekly or Plain | Same for everyone checked; reel and Spin as B4 | Create and invite |
| Separate | Separate per member radio | Separate card checked; "How targets are set" with **Spin for each member, no repeats** checked; spin helper; reel and its helper hidden | Create and invite |
| Assign chosen | an assign option | that option inverted + `Check`; helper for it | Create and invite |
| Back to Same | Same radio | sub-options hidden (choice kept for a return); reel back, with any landed target | Create and invite |
| Blind Swap | Blind Swap template | Challenge read-only "Separate per member" + swap helper; no reel; Ends cleared if it came from Weekly, Plain helper | Create and invite |
| Leave Blind Swap | Weekly or Plain | the earlier Challenge and assign choice return; Weekly re-fills an empty Ends | Create and invite |
| `assign_mode` error | server rejects the mode pair | error line under the Challenge fieldset; focus to the checked Challenge radio | fix, resubmit |
| Created | `{ ok, boardId }` | B4: `/boards/<id>?invite` | Share or Copy |

Ends rule (extends B4 `setTemplate`): entering Weekly fills an empty Ends; leaving Weekly clears Ends; Plain ↔ Blind
Swap keeps it. All other B4 states are unchanged.

### `MemberTargets` card — what each viewer sees (open Board)

"Own" = the viewer's card. "Locked" = the card's member has a board Shot. Cards with a target always show it and the
how line.

| Mode | Card | Target null | Target set, not locked | Locked |
|---|---|---|---|---|
| spin | own, viewer member | "Waiting for your target" + **Spin my target** | how "spun" | how "spun" |
| spin | own or other, viewer creator | other: "No target yet" + **Spin**; own: **Spin my target** | how "spun" + **Spin again** | how "spun" + lock line |
| spin | other, viewer member | "No target yet" | how "spun" | how "spun" |
| creator | any, viewer creator | "No target yet" (own: "Waiting for your target") + **Set target** | how "set by you" + **Change** | how "set by you" + lock line |
| creator | own, viewer member | "Waiting for your target" + hint "The board's creator sets it." | how "set by the creator" | same |
| creator | other, viewer member | "No target yet" | how "set by the creator" | same |
| self | own | **Spin my target** (no waiting text) | how "you spun it" | same |
| self | other | "No target yet" | how "spun" | same |
| swap | own | before start: "Waiting for the swap"; after: "Waiting for your target" + hint "Another member is spinning it." | how "spun" | same |
| swap | the member the viewer spins for | "No target yet" | how "you spun it" | same |
| swap | any other | "No target yet" | how "spun" | same |

Closed Board: every action, lock line and hint is hidden; null targets read "No target". Who spun a swap target is
never shown on any card except "you spun it" to that spinner (G4).

### `MemberTargets` — card actions in progress

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Spinning | Spin my target / Spin / Spin again | button "Spinning…", `aria-disabled`; other card actions stay live | wait |
| Spun | action `{ ok }`, page refreshed | target fades in (200 ms, none with reduced motion); focus to the target; status announces it | none |
| Editor open | Set target / Change | select (current target selected, or "Choose a target"), **Spin**, **Save**, **Cancel** | Save |
| Picked by Spin | Spin in the editor | the select jumps to a random pool Prompt; status "Picked: *prompt*. Save to set it." | Save |
| Nothing chosen | Save with "Choose a target" | inline error "Choose a target first."; focus to the select; nothing sent | choose |
| Saving | Save | "Saving…", `aria-disabled`; select read-only | wait |
| Saved | `{ ok }`, refreshed | editor closes; focus to the target; status announces it | none |
| Error | `{ ok: false, error }` | one-line inline alert in the card (§5); editor stays open with its choice | per alert |
| Offline | `navigator.onLine` false, or the fetch rejects | inline alert "You're offline. Try again when you're back online." Nothing is queued | retry |

### Swap panel (Blind Swap Boards only)

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Creator, ready | not started, ≥ 2 members, open | start line + **Start the swap** | Start the swap |
| Creator, too few | not started, 1 member | start line + **Start the swap** `aria-disabled`, reason "You need at least 2 members to start the swap." | Invite (header) |
| Confirm | Start the swap | "*n* members will swap. Nobody can join after this." **Start now** · **Cancel** | Start now |
| Starting | Start now | "Starting…", `aria-disabled`; Cancel `aria-disabled` | wait |
| Started | `{ ok }`, refreshed | panel switches to the spinner state; **Invite** gone from the header; status "The swap has started." | Spin a target for *name* |
| Start error | `{ ok: false }` or offline | inline alert under the confirm (§5); confirm stays | per alert |
| Member, before start | not started, viewer not creator | wait line, no button | none |
| Spinner, to do | started, viewer's recipient has no target | **Spin a target for *name*** + line "*name* won't see who spun it." | Spin a target for *name* |
| Spinning | that button | "Spinning…", `aria-disabled` | wait |
| Spinner, done | the viewer's recipient has a target | "You spun *name*'s target." | none |
| Recipient left | started, the viewer has no `board_swaps` row | "The member you were spinning for left the board." | none |
| Closed before start | closed, not started | "This board closed before the swap started." | none |
| Closed after start | closed, started | panel hidden | none |

### Board page

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Loading | navigation pending | B4 skeleton plus an `h2` bar 120 × 28 and three card bars (100% × 120 on phone; the card grid from 768 px); `--line` fill, static | none |
| Names or targets query fails | read throws | B4 `boards/[id]/error.tsx` (one page error, no partial cards) | Try again |
| Other states | — | as B4 | as B4 |

### Me — Name on boards

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Empty | `display_name` null | input empty; hint | Save |
| Set | `display_name` present | input holds it; hint | Save |
| Saving | Save | "Saving…", `aria-disabled`; input read-only | wait |
| Saved | `{ ok: true }`, non-empty | status "Name saved." | none |
| Cleared | `{ ok: true }` after an empty or spaces-only input | input empty; status "Name cleared. Members see you as Member and a number." | none |
| Invalid | `parseDisplayName` fails (over 30 after trim, control characters) | error line under the input; `aria-invalid`; focus stays; nothing sent | fix |
| Server error | `{ ok: false }` | alert "Couldn't save your name. Try again in a moment." input keeps the text | Save |
| Offline | offline at submit or fetch rejects | alert "You're offline, so your name wasn't saved." | Save |
| Load error | the profile read failed | input disabled; alert "Couldn't load your name. Reload the page." | reload |

## 4. Interactions

- **Challenge radios**: native, one tab stop per group, arrows move and select. Model calls `setChallenge(form,
  'same' | 'separate')` and `setAssign(form, 'spin' | 'creator' | 'self')`; neither resets other fields. Choosing
  Separate moves no focus; the sub-group follows in tab order.
- **Template radios**: `setTemplate` keeps `challenge` and `assign` in state; `toSettings` derives `targetMode` /
  `assignMode` from the template (`blind_swap` → `separate` / `swap`), sends `sharedTarget` only for Same.
- **Spin my target / Spin / Spin again** → `drawTargetAction({ boardId, memberId })`; on `{ ok }` → `router.refresh()`.
  When the target arrives, focus moves to that card's target paragraph (`tabIndex={-1}`), because the pressed button
  is gone or relabelled. No reel: the server draws (D3), the client never sees the pool order. No confirm and no undo
  on Spin again (no-repeat makes undo impossible; the lock rule already protects posted work).
- **Set target / Change** expands the editor in place; focus to the select. **Spin** in the editor picks a random pool
  ref client-side into the select (no network). **Save** → `setTargetAction({ boardId, memberId, ref })`; success →
  refresh, editor closes, focus to the target. **Cancel** and Escape (inside the editor) close it and return focus to
  Set target / Change. Only one editor open at a time; opening another closes the first without saving.
- **Start the swap** → confirm block in place; focus to **Cancel**. **Cancel** restores the button and focuses it.
  **Start now** → `startSwapAction({ boardId })`; success → refresh; focus to **Spin a target for *name***.
- **Spin a target for *name*** → `drawTargetAction({ boardId, memberId: recipientId })`; success → refresh; focus to
  the panel's done line (`tabIndex={-1}`).
- **Errors** clear on the next press of the same control. A `locked` or `not_allowed` result also calls
  `router.refresh()` so the card shows the real state behind the message.
- **Me Save**: a real form (works without JavaScript, `ShareDefaultSwitch` pattern), `useActionState`; Enter in the
  input submits. Client runs `parseDisplayName` first; empty or spaces-only sends `''` (clears).
- **Keyboard paths**
  - Form: … Name → Challenge radios (one stop) → [How targets are set radios (one stop)] → Change decks → [Spin, Same
    only] → Shots each → Timer → Ends → Create and invite.
  - Board: breadcrumbs → Invite → [swap panel button(s)] → cards in DOM order, each: action → [editor: select → Spin →
    Save → Cancel].
  - Me: Name on boards input → Save → gear picker …

## 5. Copy

Board copy in `src/domains/challenges/domain/member-targets-model.ts` as `MEMBER_TARGETS_COPY`; form additions in
`BOARD_COPY.form` (`board-form-model.ts`); Me copy in `src/domains/identity/domain/display-name.ts` as
`DISPLAY_NAME_COPY`. Strings are fixed; key names are the implementer's call. *Italics* are inserted values. Prompt
text and names render as text, never HTML.

### Form

| Where | String |
|---|---|
| Blind Swap card | Blind Swap · Each member spins a target for someone else. Nobody knows who spun theirs. |
| Challenge legend | Challenge |
| Same card | Same for everyone · One target, compare how each of you saw it. |
| Separate card | Separate per member · Everyone gets their own target. |
| Assign legend | How targets are set |
| Assign: spin | Spin for each member, no repeats |
| Assign: creator | I'll set each member's target |
| Assign: self | Members spin their own on joining |
| Helper: spin | Each member gets a different target when they join. |
| Helper: creator | You choose each target from these decks on the board page. |
| Helper: self | Each member spins once on the board page. |
| Blind Swap Challenge | Challenge · Separate per member · helper "You start the swap on the board page once everyone has joined." |
| Error: assign_mode | Choose how each member's target is set. |
| Meta | *n* members · separate targets · *k* shots each · *n* members · Blind Swap · *k* shots each |

### Member cards

| Where | String |
|---|---|
| Section `h2` | Targets |
| Card name | You (own card) · *display name* · Member *N* |
| Target prefix (visually hidden) | Target: |
| Waiting, own | Waiting for your target |
| Waiting, own, Blind Swap before start | Waiting for the swap |
| No target, other | No target yet |
| No target, closed Board | No target |
| Hint, creator mode | The board's creator sets it. |
| Hint, swap after start | Another member is spinning it. |
| How: drawn | spun |
| How: creator, viewer creator | set by you |
| How: creator, viewer member | set by the creator |
| How: viewer drew it (self, swap) | you spun it |
| Lock line | Locked because they've posted a board shot. · own card: Locked because you've posted a board shot. |
| Buttons | Spin my target · Spin · Spin again · Set target · Change · Spinning… |
| Editor | label "Target for *name*" ("Your target" on own card) · first option "Choose a target" · optgroups = deck titles · Spin · Save · Saving… · Cancel |
| Editor error | Choose a target first. |
| Status: drawn or saved | Your target: *prompt*. · Target for *name*: *prompt*. |
| Status: picked | Picked: *prompt*. Save to set it. |

### Swap panel

| Where | String |
|---|---|
| Start line (creator) | When everyone has joined, start the swap. Each member then spins a target for someone else, and joining closes. |
| Start button | Start the swap |
| Too few reason | You need at least 2 members to start the swap. |
| Confirm | *n* members will swap. Nobody can join after this. · Start now · Cancel · Starting… |
| Wait line (member) | The swap starts when the board's creator is ready. Then you spin a target for another member. |
| Spinner button | Spin a target for *name* |
| Spinner line | *name* won't see who spun it. |
| Done line | You spun *name*'s target. |
| Recipient left | The member you were spinning for left the board. |
| Closed before start | This board closed before the swap started. |
| Status: started | The swap has started. |

### Errors (`targetErrorCopy(error, action)`)

| Error | Draw or set (card, spinner) | Start the swap |
|---|---|---|
| `not_allowed` | You can't change this target. The page now shows the latest. | Only the board's creator can start the swap. |
| `locked` | This target is set now. The page now shows it. | The swap has already started. |
| `invalid` | That target can't be used. Choose another. | Members changed. Reload the page and start again. |
| `unavailable` | Couldn't set the target. Try again in a moment. | Couldn't start the swap. Try again in a moment. |
| offline | You're offline. Try again when you're back online. | You're offline, so the swap didn't start. |
| thrown | Couldn't save. Try again in a moment. | Couldn't start the swap. Try again in a moment. |

### Me

| Where | String |
|---|---|
| `h2` / input name | Name on boards |
| Hint | Members of your boards see this name. Leave it empty to appear as Member 1, Member 2 and so on. |
| Button | Save · Saving… |
| Status | Name saved. · Name cleared. Members see you as Member and a number. |
| Error: invalid | Use up to 30 characters, without line breaks. |
| Alerts | Couldn't save your name. Try again in a moment. · You're offline, so your name wasn't saved. · Couldn't load your name. Reload the page. |

No learner counts beyond the Board's real member count; no error codes; who spun a swap target never appears in copy.

## 6. Accessibility

- **Structure.** `MemberTargets` is `<section aria-labelledby>` its `h2`. Cards are `<li>` in a `<ul>`; each card's
  name is an `h3`. The target is a `<p tabIndex={-1}>` with the hidden "Target: " prefix (B4). The how line icon is
  `aria-hidden`; the text carries it.
- **Form.** Challenge: `<fieldset>` + visible `<legend>` "Challenge"; "How targets are set" is a nested `<fieldset>`
  with its legend visible. The assign helper is linked by `aria-describedby` on that fieldset. The error line's id is
  added to the Challenge fieldset's `aria-describedby`, plus `aria-invalid` on the checked radio.
- **Accessible names (Label in Name, WCAG 2.5.3: the visible text starts the name).** Card buttons that repeat across
  cards carry the member: "Spin for *name*", "Spin again for *name*", "Set target for *name*", "Change target for
  *name*" (visible "Change"); the own card uses "you" ("Spin again for you"). "Spin my target" is unique. Editor:
  select "Target for *name*" / "Your target"; Spin "Spin to pick for *name*" (it fills the select, it does not save);
  Save "Save target for *name*"; Cancel "Cancel".
- **Live regions.** One visually hidden `role="status"` in `MemberTargets` (drawn, saved, picked, started); errors are
  `role="alert"` lines inside the card or panel. Me: the section's status and alert lines.
- **Disabled.** `aria-disabled="true"` (focusable) for pending buttons and Start the swap under 2 members, with
  `aria-describedby` to the reason.
- **Focus.** B4 ring (2 px `--accent`, 2 px offset). Focus moves are listed in §4; focus never lands on `<body>` after
  a refresh removes a button.
- **Targets.** Every button, option label, select and input ≥ 44 × 44 px; 48 px primary on phone.
- **Not by colour alone.** Checked assign option: inverted fill + `Check`. Viewer's card: outline + the name "You".
  Lock: icon + words. Waiting: words in the target slot.
- **Reduced motion.** The 200 ms target fade is removed; no other motion added.
- **Reflow.** At 320 px / 200% text cards stay one column, editor buttons wrap to rows, long Prompts wrap.

Contrast: the B4 table holds for every pair here. New pairs:

| Pair | Ink light | Vermilion / Cobalt light | Dark (all accents) | Needs |
|---|---|---|---|---|
| `--bg` text on `--fg` fill (checked assign option) | 18.9:1 | same (not accent-driven) | 18.9:1 | 4.5:1 |
| `--fg` 2 px outline (viewer's card) on `--bg` | 18.9:1 | same | 18.9:1 | 3:1 |
| `--muted` waiting, how, lock lines on `--bg` | 5.3:1 | same | 6.7:1 | 4.5:1 |

`--line` card borders are never the only cue (each card has a name and text).

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-title`, `--font-body`. No new tokens.
- **Icons** (`lucide-react`, stroke 1.75, `aria-hidden`): `Shuffle` (spin and self options, "spun", "you spun it",
  Spin again, Start the swap), `Pen` (creator option, "set by …"), `Dices` (Spin my target, Spin, Spin a target for
  *name*, editor Spin), `Check` (checked assign option), `Lock` (lock line), `AlertCircle` (errors).
- **Reused:** B4 `boards.module.css` (`card`, `btn`, `ghost`, `primary`, `select`, `input`, `helper`, `fieldError`,
  `alert`, `srOnly`); B4 `BoardHeader` (`canInvite` also false once the swap started); identity section styles from
  `GearPicker`; the `ShareDefaultSwitch` form pattern.
- **Changed:** `board-form-model.ts` — `BoardFormTemplate` adds `'blind_swap'`; state adds `challenge` and `assign`;
  `setChallenge`, `setAssign`; `setTemplate` Ends rule (§3); `toSettings` derives the mode; `RULE_FIELD` maps
  `assign_mode` → a new `challenge` field; `boardMeta(members, shots, kind)` with kind `'same' | 'separate' | 'swap'`.
  `BoardForm.tsx` renders the Challenge fieldset and hides the reel outside Same.
- **New, pure:** `challenges/domain/member-targets-model.ts` — `MEMBER_TARGETS_COPY`; `memberName(member,
  viewerId)` ("You" / name / "Member N"); `orderCards(members, viewerId)`; `targetCard({ mode, viewerId, ownerId,
  member, swapMemberId, closed })` → `{ name, target, waiting, hint, how, action, locked }` per the §3 matrix;
  `swapPanel({ … })` → the panel state; `targetErrorCopy(error | 'offline' | 'thrown', 'target' | 'start')`.
  `identity/domain/display-name.ts` — `DISPLAY_NAME_COPY` beside `parseDisplayName`.
- **New UI:** `challenges/ui/MemberTargets.tsx` (client: cards, editor, swap panel); `identity/ui/DisplayNameField.tsx`
  (client, real form).

## 8. Bans respected

- Emoji icons: none; Lucide only.
- Kicker or eyebrow labels: none. "Targets" is a real `h2`; field labels sit above controls, not headings.
- Breadcrumbs for wayfinding: unchanged B4 crumbs; nothing new above headings.
- Decorative monospace: none.
- Glass and backdrop blur: none.
- Gradient text: none; emphasis is serif size.
- Craft floor: no modal (editor and swap confirm are inline); member cards sit on the page, the editor is fields
  inside a card, not a card in a card; no coloured side borders; no hero metrics; skeletons, not spinners; errors
  name the problem and the recovery.

## 9. Test hooks

### Pure models

`tests/unit/challenges/member-targets-model.test.ts` (each positive with its negative):

- `memberName`: viewer → "You"; `display_name` "Anna" → "Anna"; null → "Member N" where N is the 1-based `joined_at`
  rank across all members (the creator is Member 1), the same for every viewer.
- `orderCards`: viewer first, then `joined_at` ascending.
- `targetCard`: every row of the §3 matrix (mode × own/other × viewer creator/member × null/set/locked); closed Board
  → no action, no lock, "No target"; a swap card never names a spinner; "you spun it" only on the viewer's
  `swapMemberId` card.
- `swapPanel`: creator ready / too few (reason) / member wait / spinner to do / done / recipient left / closed before
  start / closed after start (hidden).
- `targetErrorCopy`: each error × each action equals §5.
- `MEMBER_TARGETS_COPY` equals §5.

`tests/unit/challenges/board-form-model.test.ts` additions: Separate → `targetMode 'separate'`, `assignMode 'spin'`
by default, `sharedTarget null` even with a landed target; Back to Same restores the landed target; Blind Swap →
`separate` / `swap`; leaving Blind Swap restores the earlier choice; Ends rule (Weekly → Blind Swap clears, Plain →
Blind Swap keeps); `assign_mode` rule → Challenge field "Choose how each member's target is set."; `boardMeta` three
kinds. Identity: `parseDisplayName` cases and `DISPLAY_NAME_COPY`.

### Accessible handles

| Hook | Query |
|---|---|
| Template | `getByRole('radio', { name: /Blind Swap/ })` |
| Challenge | `getByRole('group', { name: 'Challenge' })`; `getByRole('radio', { name: /Same for everyone/ })` checked by default; `getByRole('radio', { name: /Separate per member/ })` |
| Assign | `getByRole('group', { name: 'How targets are set' })`; radios `'Spin for each member, no repeats'` (checked by default), `"I'll set each member's target"`, `'Members spin their own on joining'` |
| Reel hidden | `queryByRole('group', { name: 'Target reel' })` is null when Separate or Blind Swap |
| Targets | `getByRole('heading', { level: 2, name: 'Targets' })`; cards `getAllByRole('listitem')`, the first holds `getByRole('heading', { level: 3, name: 'You' })`; `getByRole('heading', { level: 3, name: 'Member 2' })` |
| Card text | "Waiting for your target", "No target yet", "spun", "set by you", "set by the creator", "you spun it", /^Locked because/ |
| Card actions | `getByRole('button', { name: 'Spin my target' })`; `'Spin for <name>'`; `'Spin again for <name>'`; `'Set target for <name>'`; `'Change target for <name>'` |
| Editor | `getByRole('combobox', { name: 'Target for <name>' })`; `getByRole('button', { name: 'Spin to pick for <name>' })`; `'Save target for <name>'`; `'Cancel'`; status "Picked: … Save to set it." |
| Swap | `getByRole('button', { name: 'Start the swap' })` with `aria-disabled="true"` and description "You need at least 2 members to start the swap." at 1 member; confirm text /members will swap/, `getByRole('button', { name: 'Start now' })`; `getByRole('button', { name: 'Spin a target for <name>' })`; text "Waiting for the swap" |
| Live | `getByRole('status')` "Your target: …" / "The swap has started."; errors `getByRole('alert')` with the §5 strings |
| Invite after start | `queryByRole('link', { name: 'Invite' })` is null |
| Me | `getByRole('heading', { level: 2, name: 'Name on boards' })`; `getByRole('textbox', { name: 'Name on boards' })` with a description containing "Members of your boards see this name."; `getByRole('button', { name: 'Save' })`; status "Name saved." / "Name cleared. Members see you as Member and a number." |

Manual verifier checks: 390, 768 and 1440 px; light and dark with all three accents; the keyboard paths in §4; focus
after each refresh lands on the target or the done line; Reduce Motion on.

## 10. Open questions — Defaults chosen

The owner said "just go"; these defaults apply and can be overridden at PR review.

1. **Editor Spin picks, Save sets.** In creator mode Spin fills the select with a random pool Prompt and the creator
   still taps Save, so a spin is never committed unseen. Alternative: Spin saves at once.
2. **Spin again has no confirm.** The creator re-spins a member in one tap while the member has no board Shot. A
   member may already be shooting for the old target. Alternative: an inline confirm like Regenerate link.
3. **Member N counts the creator** (Member 1) and does not renumber per viewer, so "Member 3" means the same person to
   everyone.
4. **Non-creators see "set by the creator"**, not the creator's name, to keep the card short.
5. **No re-pairing when a swap partner leaves.** The spinner sees "The member you were spinning for left the board.";
   a member whose spinner left keeps waiting. B6 (member management) may add a re-pair.
6. **Name on boards sits first on Me** (column 1, above the gear picker).
7. **Template grid keeps 2 columns** at tablet and laptop; Blind Swap sits alone on row 2 until B7 adds Photo Bingo.
8. **Separate keeps the landed shared target in form state** (not sent), so switching back loses nothing.
9. **Self-mode option text follows the mockup** ("Members spin their own on joining"), not the journey's "when they
   join". The spin happens on the board page after joining; the helper "Each member spins once on the board page."
   says so.
