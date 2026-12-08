# S4 Spin online: wheel, timer, spin page, past spins — design spec

## 1. Subtask and sources

- Blueprint: [261016d_spin.md, S4](../../planning/completed/261016d_spin.md), "Spin online: draw, wheel, timer, spin
  page, past spins"; learner journey §3 steps 1–8, 12 and 14
- Mockups: [03-spin-board.html](../mockups/03-spin-board.html) "Laptop: Spin" and the first phone ("Phone: Spin"); the
  board halves are PRD 5 and are not used. [01-navigation.html](../mockups/01-navigation.html) for the shell (nav A).
  No mockup exists for the deck picker, the spin detail page or past spins on phone; they follow mockup 03 and the
  Learn row pattern (U1).
- [visual-direction.md](../visual-direction.md) "Spin": one reel by default; the twist reel appears only through "Add
  a twist" and can be removed
- [PRD 04](../../prd/04-spin.md) user stories 1–3 and 6; spec §7 (Spin tab); glossary: Spin, Deck, Prompt, Modifier,
  Twist
- S4 contract (orchestrator notes): `draw.ts` (`draw`, `drawModifier`, `Drawn`), `timer.ts` (`TimerChoice`,
  `timerEndsAt`, `timerState`), `spin-body.ts` (`spinBodySchema`), `spin-model.ts` (shape set here, §9),
  `POST /api/spins` status map, `recentSpins`, `spinDetail`
- Built-in decks: the 11 files in `content/decks/` (titles and summaries used as written)
- Prior specs extended, not restyled: [4.3-app-shell.md](4.3-app-shell.md), [U1-tappable-rows.md](U1-tappable-rows.md),
  [L8-my-shots.md](L8-my-shots.md) (error and offline wording, loading skeletons), [4.6-offline.md](4.6-offline.md)
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

Fixed decisions:

- A draw is local and unsaved until **Shoot this**. Only Shoot this calls `POST /api/spins`; Spin and Spin again never
  touch the network.
- The client id is generated when a prompt lands. Every Shoot this attempt for that draw reuses it, so a retry after a
  lost response stores one row. `spunAt` is the time of each attempt, so the timer starts when the spin is saved.
- The deck picker is an inline disclosure, not a modal (craft floor: no modal without interruption or protected focus).
- Deck choice is not remembered between visits in S4. Every visit starts with Subjects and Colours (prompt) and
  Modifiers (twist). See Open question 2.
- The page resolves each prompt's text for the learner's gear profile (`phoneText ?? text` on a phone profile) and
  filters Find the Lesson in the Wild to visible lessons before passing decks to the client. The draw, the reel and the
  saved snapshot all use that one text.

## 2. Layout

Mobile-first. The shell, `h1` sizes (36 px phone, 46 px from 768 px) and the `--bg` page come from 4.3. All content
sits in one column, `max-width: 880px`, left-aligned in the main area.

### `/spin`

DOM order = visual order = focus order:

1. `h1` "Spin a *challenge*" ("challenge" in italic, as in the mockup). No breadcrumbs: Spin is a top-level tab.
2. Lead line (`.lead`): first use or returning wording (§5).
3. **Active spin card**, only when a timed spin is running at page load (§3).
4. **Prompt reel**, then the **twist reel** when a twist is on.
5. **Lesson link** "Open the lesson", only when the landed prompt comes from Find the Lesson in the Wild.
6. **Reel controls row**: "Add a twist" (dashed chip; hidden while the twist is on) and "Change decks" (chip).
7. **Deck picker** panel, only while expanded.
8. **Timer** chips: Off · 15 min · 1 hour · Today.
9. **Action row**: Spin (idle), or Spin again + Shoot this (landed). Block reason or save message under it.
10. **Recent spins**: `h2` and list, or the empty line.

| Region | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Lead | 15 px, 12 px under `h1` | 16 px | 16 px |
| Active card | 16 px below lead; full width; 1 px `--line`, 14 px radius, 14 px padding | 20 px below; 18 px padding | same as tablet, max 560 px |
| Prompt reel | 16 px below; full width; 150 px min height | 20 px below; 180 px | 22 px below; 200 px |
| Twist reel | stacked under the prompt reel, 8 px gap; 110 px min height | side by side with the prompt reel, 2 equal columns, 14 px gap, both 180 px | 2 columns, 14 px gap, both 200 px |
| Controls row | 10 px below the reels; chips wrap | 12 px below | 12 px below |
| Deck picker | full width; 1 column of deck rows | 2 columns of deck rows (`repeat(2, minmax(0, 1fr))`, 16 px gap) | same as tablet |
| Timer | own row, 12 px below; legend "Timer" visually hidden; 4 chips in one row, 8 px gap | legend shown left of the chips (13 px `--muted`), one row | same as tablet |
| Action row | 14 px below; grid `auto 1fr`, 8 px gap: Spin again is a 48 × 48 px icon button, Shoot this fills the rest. Idle: Spin fills the row | 16 px below; text buttons, Spin again (ghost) then Shoot this (primary), left aligned | the mockup: timer chips and the action row share one row; buttons pushed right (`margin-left: auto`); they wrap to a second row if the space runs out |
| Recent spins | 32 px below the action row | 40 px below | 40 px below |

**Reel anatomy (all widths).** 1 px `--line` border, 14 px radius, `--bg` fill, `overflow: hidden`. A caption sits at
the top-left (12 px from the top, 16 px from the left), 12 px Inter `--muted`. A rail of two 1 px `--line`
hairlines spans the centre band (16 px side inset, 74 px tall on laptop and 56 px on phone). Top and bottom 50 px
masks fade from `--bg` to transparent (the mockup's mask, drawn in `--bg`, so it follows the scheme). The landed text is
centred in Instrument Serif `--fg`, wraps (never truncates) and the reel grows to fit (`min-height`, not `height`).
Decoy prompts above and below are serif `--muted` at 55% of the landed size, `aria-hidden`.

Landed text size comes from `promptSize(text)` (§9):

| Size | Rule | Prompt reel phone / tablet / laptop | Twist reel phone / tablet+ |
|---|---|---|---|
| short | ≤ 24 characters | 40 / 48 / 64 px, line-height 1.05 | 28 / 32 px |
| medium | 25–60 | 30 / 36 / 44 px, 1.1 | 22 / 26 px |
| long | > 60 | 24 / 28 / 32 px, 1.15 | 18 / 20 px |

The twist reel has the same anatomy, plus a 44 × 44 px **Remove twist** button (`X`, 18 px) in its top-right corner.

**Chips** (timer, Add a twist, Change decks): 44 px minimum height, 999 px radius, 14 px horizontal padding, 14 px Inter
500. Unselected: 1 px `--muted` border, `--fg` text. Selected timer chip: `--fg` fill and border, `--bg` text, plus a
`Check` icon (14 px) before the label so the choice does not rest on fill alone. Add a twist: dashed 1 px `--muted`
border with `Plus` 16 px. On laptop it also shows the hint · `e.g. "Shoot from ground level"` in 13 px `--muted` (the
mockup's hint, using a real Modifiers prompt). Change decks: solid border, `Layers` 16 px.

**Buttons.** Primary (Spin, Shoot this): `--accent` fill, `--bg` text, 15 px 600, 10 px radius, 48 px high on phone
and 44 px from 768 px, 16 px side padding. Icons `Dices` (Spin) and `Camera` (Shoot this), 18 px. Ghost (Spin again):
`--bg` fill, 1 px `--muted` border, `--fg` text, `Shuffle` 18 px.

**Deck picker panel.** It opens under the controls row, 12 px below, with a 1 px `--line` top and bottom rule and 16 px
vertical padding (no box, no shadow). It holds two `<fieldset>`s:

- "Prompt decks": the 9 `kind: prompt` decks
- "Twist decks": the 2 `kind: modifier` decks, shown under the prompt decks

Each legend is 16 px Inter 600 `--fg`, with 8 px below. A deck row is a `<label>` of at least 56 px: a native checkbox
(20 px, `accent-color: var(--accent)`) on the left, then the title (15 px 500 `--fg`) and the summary under it (13 px
`--muted`, wraps). Rows have 12 px vertical padding and no hairlines between them. Below the fieldsets sits a **Done**
button (ghost, 44 px), and the block reason when one applies. Decks appear in the order `loadBuiltinDecks` returns.

**Active spin card.** It is a `<section>`. Inside: the prompt in Instrument Serif 24 px (28 px from 768 px) as an `h2`,
then the twist (14 px `--muted`) when present, then a row 12 px below. The row holds the **timer readout** (`Timer` 18
px + "42:17 left" 18 px Inter 500 tabular + nothing else) and, pushed right, **Resume** (ghost button style, 44 px,
`ChevronRight` 18 px after the label). On phone the row wraps, and Resume goes full width under the readout.

**Recent spins.** `h2` "Recent spins" (24 px, 26 px from 768 px), then `<ul>` with a 1 px `--line` top rule. Each row
uses the U1 row behaviour: the title link is stretched over the row, there is a hover tint and a row focus ring, a
`ChevronRight` sits at the end and rows are separated by 1 px `--line`. The marker column is dropped (no marker). Row
content:

- title: the prompt in Instrument Serif 20 px `--fg`, wrapping
- twist line, when present: 14 px `--muted`
- meta line: 13 px `--muted`, "*date* · *timer label*" (the timer label is left out for untimed spins, as in the
  mockup)

Rows are at least 56 px tall with 12 px padding. Thumbnails (mockup) arrive with S5; S4 rows have none. The
list shows the 20 newest spins.

### `/spin/[id]`

DOM order: breadcrumbs → `h1` (the prompt) → twist line → meta line → timer readout (timed only) → lesson link (lesson
prompts only) → `h2` "Your shots" → wall placeholder.

| Region | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Breadcrumbs | "Spin › *prompt*" (Learn `Breadcrumbs` markup; the current item is truncated to one line with an ellipsis at 40ch) | same | same |
| `h1` | prompt, shell size (36 px), wraps | 46 px | 46 px; max 20ch per line is not forced, column max 880 px |
| Twist line | 17 px `--fg`, 8 px under `h1`; "Twist:" in `--muted` | 18 px | 18 px |
| Meta line | 13 px `--muted`, 8 px below | same | same |
| Timer readout | 16 px below; mockup timer box: 1 px `--line`, 10 px radius, 44 px high, 12 px padding, `Timer` 18 px, value 20 px 500 tabular, "left" 12 px `--muted` | same | same |
| Lesson link | 12 px below; inline link, 44 px target, `BookOpen` 18 px + text | same | same |
| Your shots | `h2` 24 px, 32 px above | 28 px | 28 px |
| Wall placeholder | one dashed frame (1.5 px dashed `--muted`, 6 px radius, 3 : 2, full width up to 320 px), `Camera` 20 px `--muted` and a 13 px `--muted` line centred inside | 240 px wide | 240 px wide |

The placeholder is a single static frame, not a button. S5 replaces it with the spin wall and Post shots.

## 3. States

### `/spin` — page

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| First use | `recentSpins` returns 0 rows | first-use lead; default decks chosen; idle reels; Recent spins shows the empty line | Spin |
| Returning | ≥ 1 spin | returning lead; list newest first | Spin |
| Active spin | newest spin whose `timerState` is `running` at page load | active card above the reel with a live countdown and Resume | Resume |
| Active spin ends while open | countdown reaches 0 | the card stays; its readout reads "Time's up"; announced once | Resume |
| Past spins failed | `recentSpins` throws | no active card; under the `h2`: "Couldn't load your recent spins. Reload to try again." The spinner works | Spin |
| Loading | navigation pending | `spin/loading.tsx`: `h1` bar 220 × 36, lead bar 280 × 15, reel block (reel height, 14 px radius), one 44 px chip-row bar, `h2` bar 160 × 24, three 56 px row bars; `--line` fill, static | none |
| Offline navigation | no network | 4.6 offline page (S7 replaces it with the offline spinner) | as 4.6 |

### `/spin` — spinner (client, `spin-model.ts`)

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Idle | page load | reel caption "Prompt · Subjects, Colours"; centre text "Your prompt lands here" in `--muted` serif; Spin button | Spin |
| No decks | no deck of either kind chosen | Spin `aria-disabled`; the reason under the action row and in the picker | Change decks |
| Only twist decks | no prompt deck chosen, ≥ 1 twist deck chosen | Spin `aria-disabled`; reason "Twist decks only add a twist. Choose a prompt deck to spin." | Change decks |
| Twist on, no twist deck | twist on, 0 twist decks chosen | Spin and Shoot this `aria-disabled`; reason "Choose a twist deck, or remove the twist." | Change decks |
| Spinning | Spin or Spin again pressed (motion allowed) | reels scroll and ease out (prompt 1,200 ms, twist lands 250 ms later); Spin again, Shoot this, Add a twist and Remove twist `aria-disabled` | wait |
| Landed | animation ends, or at once with reduced motion | prompt (and twist) in `--fg`; announcement; Spin again + Shoot this; lesson link when the prompt has a lesson | Shoot this |
| Nothing left | `draw` returns `null` (only possible once PRD 5 passes `exclude`) | reason "No prompts left in these decks. Choose more decks." | Change decks |
| Saving | Shoot this pressed | Shoot this reads "Saving…", `aria-disabled`; Spin again, chips, picker and twist controls `aria-disabled`; action row `aria-busy="true"` | wait |
| Saved | 200 `{ id }` | navigate to `/spin/<id>` | none |
| Offline | `navigator.onLine` is false, or `fetch` rejects | alert "You're offline, so this spin wasn't saved. Tap Shoot this again when you're back online."; the draw stays | Shoot this (retry, same id) |
| Rate limited | 429 | alert "You've saved a lot of spins this hour. Wait a while, then tap Shoot this again." | Shoot this (later) |
| Invalid | 400 (`invalid`, `unknown_prompt`) | alert "This prompt couldn't be saved. Spin again for a new one."; Shoot this `aria-disabled` until the next landing | Spin again |
| Signed out | 401 | alert "You're signed out. Sign in, then spin again." + link "Sign in" (`/login`) | Sign in |
| Forbidden | 403 | alert "Couldn't save this spin. Reload the page and try again." | reload |
| Server error | 5xx, or any other status | alert "Couldn't save this spin. Try again in a moment." | Shoot this (retry, same id) |

Alerts clear on the next Spin, Spin again, twist change or Shoot this.

### `/spin/[id]`

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Untimed | `timer_ends_at` null | prompt, twist, meta "*date*"; no readout | Open the lesson (lesson prompt) |
| Running | `timerState` running | readout "*mm:ss* left" (under 1 hour) or "*h:mm:ss* left", ticking each second | — |
| Time's up | `timerState` ended (at load or while open) | readout "Time's up" (`Timer` icon stays); announced once if it ends while open | — |
| Lesson prompt | `lessonHref(prompt_ref, lessons)` not null | link "Open the lesson" to `/learn/<course>/<lesson>` | Open the lesson |
| Lesson removed | ref names a lesson no longer in the catalog | no link; the prompt text still shows (snapshot) | — |
| Wall placeholder | always in S4 | dashed frame, "Posting shots to a spin arrives in a later update." | — |
| Not found | `id` not a uuid, or `spinDetail` returns null (absent or not yours, RLS) | `spin/[id]/not-found.tsx`: `h1` "Spin not found", lead, link "Back to Spin" | Back to Spin |
| Error | `spinDetail` throws | `spin/[id]/error.tsx`: `h1` "Couldn't load this spin", lead, button "Try again" (`reset()`), link "Back to Spin" | Try again |
| Loading | navigation pending | `spin/[id]/loading.tsx`: crumb bar 120 × 14, `h1` bar 70% × 36, meta bar 140 × 13, frame block 3 : 2 up to 320 px; static | none |
| Offline | no network | 4.6 offline page | as 4.6 |

Private vs shared: every spin is owner-only (S3 RLS). Nothing on these screens is shared, so no visibility control is
shown. Not-found wording does not reveal whether someone else's spin exists.

## 4. Interactions

- **Spin / Spin again** (`spin`): draw a prompt from the chosen prompt decks (`draw`), and a twist when the twist is on
  (`drawModifier`). A new client id is assigned and alerts clear. The prompt is not saved.
  - Motion allowed: phase `spinning`. The reel strip translates on Y through 8–12 decoys taken from the chosen decks
    and lands on the drawn prompt. It runs 1,200 ms with an exponential ease-out (`cubic-bezier(0.16, 1, 0.3, 1)`);
    the twist reel lands 250 ms later. When the last reel finishes, `settle` sets `landed` and the announcement fires.
  - Reduced motion (`prefers-reduced-motion: reduce`, read with `matchMedia` at each spin): there is no `spinning`
    phase. The model goes straight to `landed`, the landed text fades in from opacity 0 to 1 over 200 ms, and the
    announcement fires at once. The global reduced-motion rule in `tokens.css` shortens the fade further; that is
    fine.
  - Presses while `spinning` or `saving` are ignored (`aria-disabled`, focus stays on the button).
- **Add a twist** (`addTwist`): the twist reel appears. If the prompt has already landed, only the twist reel spins (or
  fades) and its result is announced. If the prompt is idle, the twist reel waits idle for Spin. Focus moves to
  **Remove twist**.
- **Remove twist** (`removeTwist`): the twist reel and its draw are removed, and the landed prompt stays. Focus moves to
  **Add a twist**. Adding it again draws a new twist.
- **Change decks**: a button with `aria-expanded` and `aria-controls` that shows or hides the picker. Opening moves no
  focus. **Done** closes the picker and returns focus to Change decks. Escape inside the panel does the same. Checking
  or unchecking a deck (`toggleDeck`) updates the reel captions at once and never redraws the landed prompt. The next
  Spin uses the new choice.
- **Timer chips** (`setTimer`): native radio inputs styled as chips, inside a `<fieldset>`. Arrow keys move and select
  (native). Off is the default. Changing the timer after landing does not redraw.
- **Shoot this** (`startSave` → `POST /api/spins` → `saveFailed` or navigate): the body is built by `spinBody(model,
  { owner, now, timeZone })`. `timerEndsAt` uses the device timezone (`Intl…resolvedOptions().timeZone`), so "Today"
  ends at local midnight. The body is validated with `spinBodySchema` before the fetch, and a client-side failure counts
  as `invalid`. If `navigator.onLine` is false the request is not sent and the state is `offline` (S7 later queues it
  instead). On 200, `router.push('/spin/<id>')`; Next's route announcer reads the new page title. There is no
  optimistic list insert: the page is left at once. There is no undo, because spins cannot be deleted in PRD 4.
- **Open the lesson** on `/spin` is a normal link. Following it leaves the unsaved draw behind (Open question 6).
- **Resume** links to `/spin/<id>` of the active spin.
- **Countdown**: a client `SpinTimer` re-renders once a second from `timerState(endsAt, now)` and stops at `ended`. The
  readout is `role="timer"` (not announced on every tick). On the transition to ended it writes "Time's up." once to
  the page's polite status region. It recomputes on `visibilitychange`, so a phone unlocked after a while shows the
  right value at once.
- **Dates** (past rows, spin meta) use the device timezone. They render after hydration with the
  `useSyncExternalStore` hydrated pattern from `AppearancePicker`; before hydration the server paints the absolute date
  in UTC, so there is no hydration mismatch.
- **Keyboard path** (`/spin`, landed, twist on): Primary nav → Resume (if active) → Open the lesson (if any) → Remove
  twist → Change decks → [picker: checkboxes in order → Done] → Timer radios (one tab stop) → Spin again → Shoot this
  → Sign in (signed-out alert only) → recent spin links. Idle: Add a twist → Change decks → Timer → Spin.

## 5. Copy

Constants live in `challenges/domain/spin-model.ts` as `SPIN_COPY`; names are the implementer's call, the strings are
not. Glossary terms: Spin, Deck, Prompt, Twist. "Modifier" stays internal; the UI says "twist".

| Where | String |
|---|---|
| Page title | Spin · Photo Academy |
| `h1` | Spin a *challenge* |
| Lead, first use | A spin picks one thing for you to photograph. Tap Spin, then go out and shoot it. |
| Lead, returning | Pick decks, spin, go shoot. |
| Prompt reel caption | Prompt · *deck titles* (`deckCaption`: one or two titles joined with ", "; three or more: "*A*, *B* and *n* more"; none: "No decks chosen") |
| Twist reel caption | Twist · *deck titles* (same rule) |
| Idle reel text | Your prompt lands here · Your twist lands here |
| Add a twist | Add a twist (laptop hint: · e.g. "Shoot from ground level") |
| Remove twist (name) | Remove twist |
| Change decks | Change decks |
| Picker legends | Prompt decks · Twist decks |
| Deck rows | the deck `title`, then its `summary`, from `content/decks/*.yml` |
| Picker close | Done |
| Timer legend | Timer |
| Timer chips | Off · 15 min · 1 hour · Today |
| Spin buttons | Spin · Spin again (icon-only on phone; accessible name "Spin again") |
| Shoot this | Shoot this · Saving… (pending) |
| Block: no decks | Choose at least one deck to spin. |
| Block: twist decks only | Twist decks only add a twist. Choose a prompt deck to spin. |
| Block: twist, no twist deck | Choose a twist deck, or remove the twist. |
| Block: nothing left | No prompts left in these decks. Choose more decks. |
| Announcement, landed | Your prompt: *prompt*. (with a twist: Your prompt: *prompt*. Twist: *twist*.) |
| Announcement, twist only | Twist: *twist*. |
| Lesson link | Open the lesson |
| Save errors | see §3 (offline, rate limited, invalid, signed out with "Sign in", forbidden, server error) |
| Active card region name | Active spin |
| Readout | *42:17* left · *3:12:05* left · Time's up |
| Resume | Resume |
| Recent spins `h2` | Recent spins |
| Empty list | No spins yet. Your spins show here after you tap Shoot this. |
| List failed | Couldn't load your recent spins. Reload to try again. |
| Date label (`spinDateLabel`) | Today · Yesterday · *weekday* (2–6 days ago, e.g. "Tuesday") · *d Month* (same year, "12 October") · *d Month yyyy* |
| Timer label (`spinTimerLabel`) | 15 min · 1 hour · Today · (none for untimed) |
| Detail title | *prompt* · Photo Academy |
| Breadcrumbs | Spin › *prompt* |
| Twist line | Twist: *twist* |
| Meta line | Spun *date label*, *HH:mm* (24-hour, en-GB) |
| Wall `h2` | Your shots |
| Wall placeholder | Posting shots to a spin arrives in a later update. |
| Not found | Spin not found · This spin doesn't exist or isn't available. · Back to Spin (title: Spin not found · Photo Academy) |
| Detail error | Couldn't load this spin · Something went wrong loading this spin. Try again, or go back to Spin. · Try again · Back to Spin |
| Time's up status | Time's up. |

Prompt text is rendered as text, never HTML. Italics: a Find the Lesson in the Wild prompt italicises the lesson title
when the text contains it (`promptParts`); other prompts are plain. There are no counts of other learners, no
percentages and no error codes.

## 6. Accessibility

- **Structure, `/spin`:** one `h1`. The active card is `<section aria-label="Active spin">` with the prompt as its
  `h2`. Each reel is `<div role="group" aria-label="Prompt reel">` / `"Twist reel"`; the caption is visible text inside
  it. Decoys and the moving strip are `aria-hidden="true"`. The landed text stays in the DOM as plain text once
  `landed`, and during `spinning` it is hidden from assistive tech. Recent spins is
  `<section aria-labelledby>` (its `h2`) with a `<ul>`.
- **Live regions:** one visually hidden `<p role="status" aria-atomic="true">` per page carries the landed announcement
  and "Time's up.". Nothing is written during spinning or on timer ticks. Save errors render in a `role="alert"`
  element under the action row, with an `AlertCircle` icon (`aria-hidden`) before the text.
- **Disabled controls** use `aria-disabled="true"` (they stay focusable). A blocked Spin and Shoot this get
  `aria-describedby` pointing at the visible block reason.
- **Names:** every control has visible text except phone Spin again (`aria-label="Spin again"`) and Remove twist
  (`aria-label="Remove twist"`). Icons are `aria-hidden`. Timer chips are `<input type="radio" name="timer">` with
  `<label>` text, in `<fieldset><legend>Timer</legend>` (the legend is visually hidden on phone). Deck checkboxes are
  labelled by their title, with the summary linked through `aria-describedby`.
- **Readout:** `role="timer"`, text "42:17 left". The active card readout and the detail readout behave the same.
- **Structure, `/spin/[id]`:** breadcrumbs `nav aria-label="Breadcrumb"` with `aria-current="page"` on the last item;
  `h1` = prompt; the wall placeholder is a `<div>` with its text visible (the icon is `aria-hidden`).
- **Focus:** global 2 px `--accent` ring, 2 px offset. Recent spin rows use the U1 row ring (inset). Focus moves are
  listed in §4. On save failure focus stays on Shoot this (the alert is announced).
- **Targets:** chips, buttons, checkboxes' label rows, Resume, Open the lesson, Remove twist and breadcrumb links are
  all ≥ 44 × 44 px. Phone Spin again is 48 × 48, and primary buttons are 48 px high on phone.
- **Not by colour alone:** the selected timer chip has a `Check` icon, and checked decks use native checkboxes.
  Disabled states carry a written reason. "Time's up" is words. The landed prompt differs from decoys by size and
  position as well as colour.
- **Reduced motion:** no spinning, a 200 ms fade only (§4). Hover tints are colour-only transitions (120 ms), which the
  global rule shortens.
- **Zoom and reflow:** at 320 px and at 200% text the reels grow, chips wrap and nothing scrolls sideways.

Contrast (tokens from `src/app/tokens.css`; ratios as in L8 and spec 4.5):

| Pair | Ink light | Vermilion light | Cobalt light | Dark (Ink / vermilion / cobalt) | Needs |
|---|---|---|---|---|---|
| `--fg` on `--bg` (landed prompt, titles, chips) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--muted` on `--bg` (captions, decoys, meta, idle text, summaries) | 5.3:1 | same | same | 6.7:1 | 4.5:1 |
| `--bg` on `--accent` (Spin, Shoot this) | 18.9:1 | 5.1:1 | 7.1:1 | 18.9 / 6.65 / 6.85:1 | 4.5:1 |
| `--bg` on `--fg` (selected timer chip) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--muted` chip and button borders, dashed frame | 5.3:1 | same | same | 6.7:1 | 3:1 |
| `--accent` focus ring on `--bg` | 18.9:1 | 5.1:1 | 7.1:1 | 18.9 / 6.65 / 6.85:1 | 3:1 |

Decoys at `--muted` stay above 4.5:1 though they are decorative. `--line` (reel border, rails, rules) is never the
only cue.

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-title`, `--font-body`. No new tokens. Hover
  tints reuse U1's `color-mix(in srgb, var(--fg) 4%, var(--bg))`.
- **Icons** (`lucide-react`, stroke 1.75): `Dices` (Spin, matching the nav), `Shuffle` (Spin again), `Camera` (Shoot
  this), `Plus` (Add a twist), `X` (Remove twist), `Layers` (Change decks), `Check` (selected timer chip), `Timer`
  (readouts), `ChevronRight` (Resume, rows, breadcrumbs), `BookOpen` (Open the lesson), `AlertCircle` (save errors).
- **Reused:** `page.module.css` `.lead`, `.button`, `.link`. The Learn `Breadcrumbs` component (export it from
  `@/domains/learning`; the route composes it, so challenges does not import learning). The U1 row behaviour and
  classes pattern for recent spin rows. The L8 skeleton approach for `loading.tsx`. The `AppearancePicker`
  hydrated-flag pattern for device-time labels. `spinBodySchema` on the client.
- **New, `challenges/ui/`:** `Wheel.tsx` (one reel: caption, strip, landed text, fade or spin, `onSettled`),
  `SpinView.tsx` (client: model reducer, reels, controls, picker, timer chips, action row, alerts, status region),
  `SpinTimer.tsx` (client countdown readout), `ActiveSpinCard.tsx`, `PastSpins.tsx` (list, empty and failed lines),
  `SpinDetail.tsx` (server view of `/spin/[id]`), `spin.module.css`.
- **New routes:** `spin/page.tsx` (replaces the placeholder), `spin/loading.tsx`, `spin/[id]/page.tsx`,
  `spin/[id]/loading.tsx`, `spin/[id]/not-found.tsx`, `spin/[id]/error.tsx`.

## 8. Bans respected

- Emoji icons: none. Lucide line icons only (`Dices`/`Shuffle` for the wheel); the mockup's "✕" is the Lucide `X`.
- Kicker or eyebrow labels: none. Reel captions sit inside the reel as captions, not above a heading. The active card
  starts with its `h2` (the prompt), with no "Active spin" label above it (the name is `aria-label` only).
- Breadcrumbs for wayfinding: `/spin/[id]` uses them; `/spin` is a top-level tab.
- Decorative monospace: none. Countdowns use Inter tabular figures.
- Glass and backdrop blur: none. The reel masks are flat `--bg` fades with no blur.
- Gradient text: none. Emphasis comes from size and italics.
- Craft floor: no modal (the picker is inline). One authored motion (the reel landing), ease-out from a visible
  default. There is one bordered card (the active spin), with nothing nested. No coloured side borders on alerts. No
  hero metrics. Skeletons, not spinners. Errors name the problem and the recovery.

## 9. Test hooks

### Pure model — `src/domains/challenges/domain/spin-model.ts`

No DOM, React, `next`, Supabase or `node:` imports. Random, ids, time and timezone are injected. Suggested shape (the
implementer may rename internals; the behaviour and strings are pinned):

```ts
export const DEFAULT_PROMPT_DECKS = ['subjects', 'colours'] as const
export const DEFAULT_TWIST_DECKS = ['modifiers'] as const

type ReelPhase = 'idle' | 'spinning' | 'landed'
type Reel = { phase: ReelPhase; drawn: Drawn | null; motion: 'spin' | 'fade' }
type SaveError = 'offline' | 'rate_limited' | 'invalid' | 'unauthenticated' | 'forbidden' | 'server_error'
type SpinModel = {
  chosen: readonly string[] // deck slugs, both kinds
  twistOn: boolean
  timer: TimerChoice
  id: string | null // set when a prompt lands; reused by every Shoot this attempt
  prompt: Reel
  twist: Reel
  save: { status: 'idle' } | { status: 'saving' } | { status: 'error'; error: SaveError }
}
type Opts = { random: () => number; reducedMotion: boolean; newId: () => string }

initialSpinModel(): SpinModel                       // chosen = defaults, timer 'off', twist off, reels idle
toggleDeck(m, slug): SpinModel
setTimer(m, choice): SpinModel
spin(m, decks: readonly DrawDeck[], o: Opts): SpinModel   // reducedMotion → phase 'landed', motion 'fade'
settle(m): SpinModel                                // spinning → landed
addTwist(m, decks, o): SpinModel                    // draws only if prompt is landed
removeTwist(m): SpinModel
startSave(m): SpinModel
saveFailed(m, e: SaveError): SpinModel
saveErrorFor(r: { status: number } | 'offline'): SaveError   // 400→invalid, 401→unauthenticated, 403→forbidden,
                                                    // 429→rate_limited, other→server_error
spinBody(m, c: { owner: string; now: Date; timeZone: string }): SpinBody | null   // null unless landed with an id
spinView(m, decks: readonly { slug: string; title: string; kind: 'prompt' | 'modifier' }[]): {
  spinLabel: 'Spin' | 'Spin again'
  canSpin: boolean
  canShoot: boolean
  blockReason: string | null                        // the §5 block strings
  promptCaption: string                             // 'Prompt · Subjects, Colours'
  twistCaption: string | null
  announcement: string                              // '' until landed
  lessonSlug: string | null                         // from the landed Drawn
  saveLabel: 'Shoot this' | 'Saving…'
  errorMessage: string | null                       // the §3 alert strings
}
deckCaption(titles: readonly string[]): string
promptSize(text: string): 'short' | 'medium' | 'long'
promptParts(text: string, emphasis?: string): { text: string; em: boolean }[]
activeSpin<T extends { spun_at: string; timer_ends_at: string | null }>(spins: readonly T[], now: Date): T | null
countdownLabel(endsAt: Date | null, now: Date): string | null   // null | '42:17 left' | '3:12:05 left' | "Time's up"
spinTimerLabel(spunAt: Date, endsAt: Date | null): '15 min' | '1 hour' | 'Today' | null
spinDateLabel(at: Date, now: Date, timeZone: string): string
lessonHref(promptRef: string, lessonSlugs: ReadonlySet<string>): string | null   // '/learn/<course>/<lesson>' or null
SPIN_COPY                                            // every §5 string
```

`tests/unit/challenges/spin-model.test.ts` cases (each positive has its negative):

- `initialSpinModel().chosen` equals `['subjects', 'colours', 'modifiers']`, `spinView` gives `canSpin` true and
  `spinLabel` 'Spin', so the first spin is one tap. A model with no spins has the first-use lead; with ≥ 1 it has the
  returning lead.
- Spin with `reducedMotion: false` → `prompt.phase` 'spinning', and `settle` → 'landed'. With `reducedMotion: true` →
  'landed' directly with `motion` 'fade', and no 'spinning' phase is ever produced.
- Landed → `spinLabel` 'Spin again', `announcement` "Your prompt: Something red." (with twist: "… Twist: Shoot from
  ground level.").
- Nothing chosen → `canSpin` false, the no-decks reason. Only `modifiers` chosen → the twist-decks-only reason; `spin`
  leaves the model unchanged. Twist on with no twist deck → its reason and `canShoot` false.
- Spin never draws a prompt from a modifier deck: with `colours` + `modifiers` chosen and a seeded `random`, the prompt
  ref starts `colours/`.
- `addTwist` after landing → twist reel landed or spinning with a `modifiers/` ref. `removeTwist` → twist null, prompt
  unchanged. `addTwist` again → a new draw.
- `id` is set on landing, unchanged by `startSave`/`saveFailed`, and replaced by the next `spin`.
- `saveErrorFor` maps 400, 401, 403, 429, 500 and 'offline' as listed. After 'invalid', `canShoot` is false until the
  next landing. After 'offline' and 'server_error', `canShoot` is true.
- `spinBody` with timer '15m' → `timerEndsAt` = now + 15 min. 'off' → no `timerEndsAt`. The result passes
  `spinBodySchema`. Idle → null.
- `activeSpin`: picks the newest running spin; ignores ended and untimed ones; returns null when none.
- `countdownLabel`: 2,537,000 ms → '42:17 left'; 11,525,000 ms → '3:12:05 left'; ended → "Time's up"; untimed → null.
- `spinTimerLabel`: +15 min → '15 min', +60 min → '1 hour', other → 'Today', null → null.
- `spinDateLabel` (fixed `now`, `Europe/Athens`): same day 'Today', previous day 'Yesterday', 3 days back the weekday,
  10 days back '7 October', last year '12 October 2025', including a case where the UTC and Athens dates differ.
- `lessonHref('find-the-lesson-in-the-wild/course-1--aperture', {'course-1/aperture'})` → '/learn/course-1/aperture'.
  An unknown lesson → null. `colours/red` → null.
- `deckCaption([])` 'No decks chosen'; two titles 'Subjects, Colours'; four titles 'Subjects, Colours and 2 more'.
  `promptSize` at 24, 25, 60 and 61 characters.

### Accessible handles (verifier by hand; S10 Playwright)

| Hook | Query |
|---|---|
| Spin heading | `getByRole('heading', { level: 1, name: 'Spin a challenge' })` |
| Lead | text "A spin picks one thing for you to photograph. Tap Spin, then go out and shoot it." (first use) |
| Reels | `getByRole('group', { name: 'Prompt reel' })`, `getByRole('group', { name: 'Twist reel' })` (only with a twist) |
| Caption | within the prompt reel, text "Prompt · Subjects, Colours" |
| Spin | `getByRole('button', { name: 'Spin' })` (idle), `getByRole('button', { name: 'Spin again' })` (landed) |
| Shoot this | `getByRole('button', { name: 'Shoot this' })`; pending `getByRole('button', { name: 'Saving…' })` with `aria-disabled="true"` |
| Announcement | `getByRole('status')` text "Your prompt: …" |
| Twist | `getByRole('button', { name: 'Add a twist' })`, `getByRole('button', { name: 'Remove twist' })` |
| Decks | `getByRole('button', { name: 'Change decks' })` with `aria-expanded`; `getByRole('group', { name: 'Prompt decks' })`, `getByRole('group', { name: 'Twist decks' })`; `getByRole('checkbox', { name: 'Subjects' })` checked by default, `'Colours'`, `'Modifiers'`, `'Find the Lesson in the Wild'`; `getByRole('button', { name: 'Done' })` |
| Timer | `getByRole('group', { name: 'Timer' })`; `getByRole('radio', { name: 'Off' })` checked by default, `'15 min'`, `'1 hour'`, `'Today'` |
| Block reason | Spin `aria-disabled="true"` and its description equals the §5 reason |
| Save alert | `getByRole('alert')` text equals the §3 string; signed out: `getByRole('link', { name: 'Sign in' })` |
| Lesson link | `getByRole('link', { name: 'Open the lesson' })` href `/learn/<course>/<lesson>` |
| Active card | `getByRole('region', { name: 'Active spin' })` containing `getByRole('timer')` text `/\d+:\d{2} left$/` and `getByRole('link', { name: 'Resume' })` href `/spin/<id>` |
| Recent spins | `getByRole('region', { name: 'Recent spins' })` → `getByRole('list')` → row links named by the prompt, newest first; meta text e.g. "Today · 15 min" |
| Empty list | text "No spins yet. Your spins show here after you tap Shoot this." |
| Detail | `getByRole('navigation', { name: 'Breadcrumb' })` with link "Spin"; `getByRole('heading', { level: 1, name: <prompt> })`; text "Twist: …"; `getByRole('timer')` "… left" or "Time's up"; `getByRole('heading', { level: 2, name: 'Your shots' })`; text "Posting shots to a spin arrives in a later update." |
| Not found | `getByRole('heading', { level: 1, name: 'Spin not found' })`; `getByRole('link', { name: 'Back to Spin' })` |
| Detail error | `getByRole('heading', { level: 1, name: "Couldn't load this spin" })`; `getByRole('button', { name: 'Try again' })` |

Manual verifier checks: 390, 768 and 1440 px; light and dark with all three accents; the keyboard path in §4; Reduce
Motion on (the reel fades, VoiceOver reads the announcement); a 15-minute spin reaching "Time's up" (or a spin
created with a past `timer_ends_at` by the test arrangement).

## 10. Open questions

Defaults are applied; the owner may override at PR review.

1. **"1 hour" or "1 h".** The laptop mockup reads "1 hour" and the phone mockup "1 h". The default is "1 hour" at
   every width, because it fits at 390 px and gives one accessible name.
2. **Remember chosen decks.** The default is no memory: each visit starts with Subjects, Colours and Modifiers. The
   alternative is `localStorage` per device (deck slugs only, no personal data), a small follow-up if re-picking
   annoys.
3. **Timer label from duration.** Spins do not store the timer choice, so the label is derived: exactly 15 min →
   "15 min", exactly 1 hour → "1 hour", else "Today". A "Today" spin made in the last 15 or 60 minutes before midnight
   is labelled "15 min" or "1 hour". Fixing that needs a stored `timer_choice` column (migration). The default accepts
   it.
4. **Reusing Learn UI.** `Breadcrumbs` is exported from `@/domains/learning` for the route to compose. Recent spin
   rows copy the U1 row behaviour in `challenges/ui` with a serif title (mockup), instead of reusing `ListRow` (Inter
   16 px title, required marker). Lifting the row and breadcrumbs to a shared UI place is a later refactor.
5. **Italic accent words.** The mockup italicises "red" in "Something *red*". Deck prompts carry no emphasis markup,
   so S4 italicises only the lesson title in Find the Lesson in the Wild prompts. General emphasis would need a deck
   format change (S1 schema).
6. **Open the lesson before Shoot this.** On `/spin` the link leaves the unsaved draw behind. The default accepts it,
   since the learner can spin again. The alternative is to keep the draw in `sessionStorage`.
7. **Recent spins length.** The default shows the 20 newest with no "show more". Pagination can come if the list
   grows.
8. **Active card when its timer ends.** The default keeps the card with "Time's up" until the next page load, so the
   layout does not jump; the card is chosen at load only.
9. **Wall placeholder copy.** "Posting shots to a spin arrives in a later update." is shown until S5 merges, following
   the current Spin placeholder wording.
