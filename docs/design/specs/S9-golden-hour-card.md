# S9 Golden/blue hour card — design spec

## 1. Subtask and sources

- Blueprint: [261016d_spin.md, S9](../../planning/completed/261016d_spin.md), "Golden/blue hour card"; learner journey
  §3 steps 2, 17, 18 and 24
- [PRD 04](../../prd/04-spin.md) "Golden/blue hour card" and its acceptance criteria
- Decisions: [DL-0005](../../ai-methodology/decision-log.md) (position chain, "approx.", exact location optional,
  never stored) and DL-0032 (zone list, canonical names, actions do not revalidate)
- S8 contract: `zoneCoords`, `zoneOptions`, `resolveZone`, `HomeZoneState` (`identity/domain/zones.ts`); `homeZone()`,
  `saveHomeZone(zone)`, `clearHomeZone()` returning `{ status: 'saved', zone } | { status: 'cleared' } |
  { status: 'error' }`
- No mockup exists. The card follows [S4-spin-wheel.md](S4-spin-wheel.md) (chips, ghost buttons, inline disclosure
  panel, status and alert pattern, `spin.module.css`) and the Recent spins section shape. Offline and save wording
  follows `AppearancePicker` (spec 4.5).
- Glossary: Spin, Home zone. "Golden hour" and "blue hour" are photography terms, used as written in the PRD.
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

Fixed decisions:

- The card is a client component, `challenges/ui/GoldenHourCard.tsx`, on `/spin`. The page passes the saved Home zone
  (`homeZone()`, already canonical or null) and the two S8 actions as props, as `AppearancePicker` takes its action.
- All maths runs in the browser. The card makes no network call except the Save and Clear actions the learner taps.
- Times are for **today in the position's zone** and are shown in that zone's local time, 24-hour (`en-GB`,
  `hourCycle: 'h23'`), with an en dash between start and end.
- Device coordinates are never rendered, logged, put in a URL, stored or sent. They are rounded by `roundCoords`
  before they reach component state.

## 2. Layout

The card is a `<section>` rendered inside `SpinView`'s `children`, **after the action row and before Recent spins**:
the spinner stays the first thing on the page, and the card answers "when do I go" right under it. It is not a boxed
card: like Recent spins it opens with a 1 px `--line` top rule, so the page still has one bordered card (the active
spin).

DOM order = visual order = focus order:

1. `h2` "Golden and blue hour"
2. **Next line**: the next (or current) window, the headline result
3. **Windows**: Morning (blue hour, golden hour) and Evening (golden hour, blue hour)
4. **Polar note**, only on polar day or night
5. **Position line**: where the times are for, and how they were found
6. **Controls row**: "Use my exact location" (or "Stop using my location"), then "Change timezone"
7. **Timezone panel**, only while expanded: Timezone select, Save as my home zone, Clear home zone (only when one is
   saved), Done
8. **Notice / alert** line (location notice, save result, save error)

| Region | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Section | 32 px below the action row; 16 px padding-top under the `--line` rule; full width | 40 px below; max 560 px | 40 px below; max 560 px |
| `h2` | Instrument Serif 24 px | 26 px | 26 px |
| Next line | 10 px below `h2`; Instrument Serif 22 px `--fg`, wraps; " · approx." in Inter 14 px `--muted` inline | 24 px | 24 px |
| Windows | 14 px below; Morning group then Evening group, stacked; 12 px between groups | two columns (Morning, Evening), `repeat(2, minmax(0, 1fr))`, 24 px gap | same as tablet |
| Group heading | `h3`, Inter 14 px 600 `--fg`, 4 px below | same | same |
| Window row | 40 px min height, name left (15 px `--fg`), times right (15 px Inter 500 tabular); 1 px `--line` between rows | same | same |
| Polar note | 8 px below the windows; 14 px `--fg` | same | same |
| Position line | 12 px below; 13 px `--muted`, wraps | same | same |
| Controls row | 12 px below; chips wrap, 8 px gap | one row | one row |
| Timezone panel | 12 px below; 1 px `--line` top and bottom rule, 16 px vertical padding (the S4 deck picker panel); select full width; buttons stacked full width | select max 360 px; buttons in one row, left aligned | same as tablet |
| Notice / alert | 8 px below the last block; 14 px, line-height 1.5 | same | same |

**Controls.** Both controls are S4 chips (44 px min height, 999 px radius, 1 px `--muted` border, 14 px Inter 500):
"Use my exact location" with `LocateFixed` 16 px; "Change timezone" with `Globe` 16 px and `aria-expanded`. In the panel,
the Timezone select is a native `<select>` (44 px min height, 1 px `--muted` border, 10 px radius, 15 px `--fg` on
`--bg`, `accent-color: var(--accent)`), with a visible `<label>` "Timezone" (14 px 600) above it. "Save as my home zone"
and "Done" are S4 ghost buttons (44 px from 768 px, 48 px on phone). "Clear home zone" is a ghost button with `X` 16 px.

**Skeleton (before hydration).** The server renders the `h2` and, in place of the rest, static `--line` bars: next line
240 × 22 px, then four 40 px row bars (two per column from 768 px), then one 44 px chip-row bar 220 px wide. No
spinner, no text. This keeps the server and client renders identical, because the server cannot know the browser's
zone or the time of day there.

## 3. States

"Zone" below means the zone in effect: session pick, else saved Home zone, else browser zone.

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Before hydration | server render and first client render | skeleton (§2) | none |
| Approx, browser zone | no saved Home zone, no session pick, browser zone resolves through `zoneCoords` | next line with " · approx."; windows; position line "Approx. for *Athens (Europe)*, from your browser's timezone." | Use my exact location |
| Approx, saved zone | `homeZone()` returned a zone, no session pick | as above; position line "Approx. for *Tokyo (Asia)*, your home zone." Panel shows Clear home zone | Use my exact location |
| Session pick | learner chose a zone in the panel | times recompute for that zone; position line "Approx. for *Lisbon (Europe)*, picked for this visit." Status announces | Save as my home zone |
| Unknown zone | no saved zone, no pick, and the browser zone is missing or not listed | next line replaced by "Choose your timezone to see today's golden and blue hour."; no windows; panel open; select on "Choose a timezone" | Timezone select |
| Locating | "Use my exact location" pressed | the button reads "Locating…", `aria-disabled`; times unchanged; section `aria-busy="true"` | wait |
| Exact location | position received, rounded | times recompute for the rounded coordinates, in the zone in effect; " · approx." dropped everywhere; position line "For your location, rounded to about 10 km. Not saved. Times in *Athens (Europe)* time." Button becomes "Stop using my location" | Stop using my location |
| Denied | `PERMISSION_DENIED` | times stay on the zone result with "approx."; notice "Location is blocked for this site, so the times use your timezone." | Change timezone |
| Unavailable | `POSITION_UNAVAILABLE` or `TIMEOUT` (10 s) | times stay on the zone result; notice "Couldn't get your location, so the times use your timezone." | Use my exact location (retry) |
| No geolocation | `navigator.geolocation` absent | the "Use my exact location" chip is not rendered | Change timezone |
| Inside a window | now is between a window's start and end | next line "Golden hour now, until 19:18 · approx." | — |
| Day over | today's evening blue hour has ended | next line names tomorrow's first window: "Blue hour tomorrow 06:41–07:02 · approx."; the rows still show today | — |
| Polar day | the sun stays above the horizon all day | missing windows read "None today"; polar note "The sun doesn't set here today." Next line uses any window that does exist, else "No golden or blue hour here today." | Change timezone |
| Polar night | the sun stays below the horizon all day | as polar day, note "The sun doesn't rise here today." | Change timezone |
| Saving | Save as my home zone or Clear home zone pressed | that button reads "Saving…" or "Clearing…", `aria-disabled`; times unchanged | wait |
| Saved | action returned `saved` | status "Saved. *Tokyo (Asia)* is your home zone."; position line "your home zone"; Clear home zone appears; Save is `aria-disabled` with description "This is your home zone." | Done |
| Cleared | action returned `cleared` | session pick and exact location dropped; times return to the browser zone (or the unknown-zone state); status "Home zone cleared. Times follow your browser's timezone." | — |
| Save error | action returned `error` | alert "Couldn't save your home zone. Try again."; the pick stays for this visit | Save as my home zone |
| Clear error | action returned `error` | alert "Couldn't clear your home zone. Try again."; nothing changes | Clear home zone |
| Offline | network off | times, picker and exact location work as normal (all local) | — |
| Offline save or clear | `navigator.onLine` false (action not sent) or the action call rejects | alert "You're offline, so your home zone wasn't saved. Times still work. Try again when you're connected." (Clear: "…wasn't cleared…") | retry later |

Private vs shared: nothing here is shared. The Home zone is owner-only (S8 grants). Device location is in memory only
and the position line says "Not saved".

## 4. Interactions

- **Position chain** (`resolvePosition`): exact (if active) → session pick → saved Home zone → browser zone
  (`Intl.DateTimeFormat().resolvedOptions().timeZone`, read after hydration) → none (unknown-zone state). Zone names go
  through `zoneCoords`, so legacy names resolve.
- **Clock.** The model is recomputed on mount, once a minute, and on `visibilitychange` to visible, so "now" and "day
  over" stay right on an unlocked phone. Ticks never announce.
- **Use my exact location.** `navigator.geolocation.getCurrentPosition` is called **only in this button's click
  handler**, with `{ enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 }` (city precision is all the card
  needs). The success callback passes the coordinates straight to `roundCoords` (0.1°) and keeps only the rounded pair
  in state. Errors map to the denied and unavailable notices; the error object, its message and the coordinates are
  never logged. A result that arrives after the learner changed zone, saved, cleared or pressed the button again is
  dropped (the latest action wins). Focus stays on the button through all of its labels.
- **Stop using my location.** Drops the coordinates from state; times return to the zone result; status "Times updated
  for *Athens (Europe)*."
- **Change timezone.** Toggles the panel (`aria-expanded`, `aria-controls`). Opening moves no focus. **Done** or
  Escape inside the panel closes it and returns focus to Change timezone. In the unknown-zone state the panel starts
  open.
- **Timezone select.** Options are `zoneOptions()` (sorted by label, e.g. "Athens (Europe)"); value is the zone in
  effect, or the disabled first option "Choose a timezone" when there is none. A change applies at once as the session
  pick (React state only, see Open question 2), drops exact location, clears any alert and announces "Times updated
  for *Lisbon (Europe)*." Arrow keys on a closed select may fire several changes; the polite atomic status reads only
  the latest.
- **Save as my home zone.** Sends the selected zone to `saveHomeZone`. If `navigator.onLine` is false, nothing is sent
  and the offline alert shows. On `saved`, the card stores the returned canonical zone as the saved zone and drops the
  session pick (they are now the same). No `revalidatePath` is needed: the card holds the result, and a reload reads
  `homeZone()`. Focus stays on Save (now `aria-disabled`).
- **Clear home zone.** Calls `clearHomeZone`. On `cleared`, the saved zone, session pick and exact location are dropped,
  and focus moves to the Timezone select, since the Clear button is removed.
- **No optimistic update and no undo** for Save or Clear: the times never depend on the result, so there is nothing
  to roll back, and the learner can save or clear again.
- **Motion.** None. Times swap in place; reduced motion needs no special case.
- **Keyboard path.** … Spin controls → Use my exact location → Change timezone → [panel: Timezone → Save as my home
  zone → Clear home zone (if saved) → Done] → Recent spins links.

## 5. Copy

Constants live in `challenges/domain/golden-hour-model.ts` as `SUN_COPY`; names are the implementer's call, the
strings are not. *Italic* marks an inserted value. Times are `HH:mm`, joined with an en dash (–).

| Where | String |
|---|---|
| `h2` | Golden and blue hour |
| Group headings | Morning · Evening |
| Row names | Blue hour · Golden hour |
| Row value | *06:41*–*07:02* · None today |
| Next, upcoming | *Golden hour* *18:42*–*19:18* · approx. |
| Next, now | *Golden hour* now, until *19:18* · approx. |
| Next, day over | *Blue hour* tomorrow *06:41*–*07:02* · approx. |
| Next, none | No golden or blue hour here today. |
| Next, unknown zone | Choose your timezone to see today's golden and blue hour. |
| Window name inside a sentence | the row name as written ("Golden hour", "Blue hour") |
| Polar notes | The sun doesn't set here today. · The sun doesn't rise here today. |
| Position, browser | Approx. for *label*, from your browser's timezone. |
| Position, saved | Approx. for *label*, your home zone. |
| Position, session | Approx. for *label*, picked for this visit. |
| Position, exact | For your location, rounded to about 10 km. Not saved. Times in *label* time. |
| Exact location button | Use my exact location · Locating… · Stop using my location |
| Change timezone | Change timezone |
| Select label | Timezone |
| Select first option | Choose a timezone |
| Save | Save as my home zone · Saving… |
| Save disabled description | This is your home zone. |
| Clear | Clear home zone · Clearing… |
| Done | Done |
| Location denied | Location is blocked for this site, so the times use your timezone. |
| Location unavailable | Couldn't get your location, so the times use your timezone. |
| Status, zone change | Times updated for *label*. |
| Status, exact | Times updated for your location. |
| Status, saved | Saved. *label* is your home zone. |
| Status, cleared | Home zone cleared. Times follow your browser's timezone. |
| Save error | Couldn't save your home zone. Try again. |
| Clear error | Couldn't clear your home zone. Try again. |
| Offline save | You're offline, so your home zone wasn't saved. Times still work. Try again when you're connected. |
| Offline clear | You're offline, so your home zone wasn't cleared. Times still work. Try again when you're connected. |

*label* is the zone's `label` from `zones.generated.json` (e.g. "Athens (Europe)"). In the exact state with exact
times, " · approx." is left out of every string. In "Status, cleared" with no listed browser zone, the text is "Home
zone cleared. Choose a timezone to see today's times." No coordinates, counts or percentages appear anywhere.

## 6. Accessibility

- **Structure:** `<section aria-labelledby>` its `h2`. The next line is a `<p>`. Each group is an `h3` followed by a
  `<dl>`: `<dt>` the window name, `<dd>` the times. Times are text such as "18:42–19:18"; screen readers read the
  en-dash range as written (verifier checks VoiceOver reads "18:42 to 19:18" or similar; if not, add
  `aria-label="18:42 to 19:18"` on the `<dd>`).
- **Live regions:** one visually present `<p role="status" aria-atomic="true">` per card for zone changes, exact
  location, location notices, saved and cleared. One `<p role="alert" aria-atomic="true">` for save, clear and offline
  errors, with `AlertCircle` (`aria-hidden`). Nothing is written on first render, on hydration or on clock ticks.
  "Locating…" is not announced beyond the button's own name change.
- **Names:** every control has visible text; icons are `aria-hidden`. The select has a `<label for>`. Disabled controls
  use `aria-disabled="true"` and stay focusable; disabled Save has `aria-describedby` → "This is your home zone." The
  panel button has `aria-expanded` and `aria-controls`.
- **Focus:** global 2 px `--accent` ring, 2 px offset, on chips, buttons and the select. Focus moves are in §4. The
  page never moves focus on load, including the unknown-zone state.
- **Targets:** chips, buttons and the select are at least 44 px high; phone buttons 48 px.
- **Not by colour alone:** "approx." is a word; "now", "tomorrow" and "None today" are words; the open panel is shown by
  `aria-expanded` and the panel itself.
- **Reduced motion:** the card has no motion.
- **Zoom and reflow:** at 320 px and 200% text, the window rows wrap the times under the name and nothing scrolls
  sideways.

Contrast (tokens from `src/app/tokens.css`; ratios as in S4 §6):

| Pair | Ink light | Vermilion light | Cobalt light | Dark (Ink / vermilion / cobalt) | Needs |
|---|---|---|---|---|---|
| `--fg` on `--bg` (next line, rows, chips, buttons) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--muted` on `--bg` ("approx.", position line) | 5.3:1 | same | same | 6.7:1 | 4.5:1 |
| `--muted` chip, button and select borders | 5.3:1 | same | same | 6.7:1 | 3:1 |
| `--accent` focus ring on `--bg` | 18.9:1 | 5.1:1 | 7.1:1 | 18.9 / 6.65 / 6.85:1 | 3:1 |

`--line` (top rule, row hairlines, panel rules, skeleton bars) is never the only cue.

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-title`, `--font-body`. No new tokens.
- **Icons** (`lucide-react`, stroke 1.75): `LocateFixed` (exact location), `Globe` (Change timezone), `X` (Clear home
  zone), `AlertCircle` (alerts).
- **Reused:** `spin.module.css` `.chip`, `.btn`, `.ghost`, `.picker` panel rule, `.srOnly`, `.alert`; the
  `useSyncExternalStore` hydrated flag from `SpinWhen` / `AppearancePicker`; the `AppearancePicker` action-as-prop and
  offline pattern; the S4 Escape-to-close and focus return of the deck picker.
- **New:** `challenges/domain/sun.ts`, `challenges/domain/location.ts` (`roundCoords`),
  `challenges/domain/golden-hour-model.ts` (pure view model, §9), `challenges/ui/GoldenHourCard.tsx` (client).
  Card styles go in `spin.module.css` under a "Golden hour card" block.
- **Page:** `spin/page.tsx` adds `homeZone()` to its `Promise.all` and renders the card as the first child of
  `SpinView`, before `PastSpins`, passing `savedZone`, `saveAction={saveHomeZone}` and `clearAction={clearHomeZone}`.

## 8. Bans respected

- Emoji icons: none; Lucide line icons only. No sun or moon glyphs.
- Kicker or eyebrow labels: none. "Morning" and "Evening" are real `h3` headings over their data, not labels above a
  heading; the next line is a result, not a label.
- Breadcrumbs: not needed; the card sits on the top-level Spin tab.
- Decorative monospace: none. Times use Inter tabular figures.
- Glass and backdrop blur: none.
- Gradient text: none. Emphasis is the serif next line.
- Craft floor: no modal (the panel is inline); no second bordered card (hairline section); no hero metric (the next
  line is a sentence, not a big number); skeleton, not spinner; errors name the problem and the recovery.

## 9. Test hooks

### Pure model — `src/domains/challenges/domain/golden-hour-model.ts`

No DOM, React, `next`, Supabase, `fetch`, storage or IndexedDB imports. Time, zone list and browser zone are
injected; the test uses the real `zones.generated.json` through the identity exports (Blueprint contract). Suggested
shape (internals may be renamed; behaviour and strings are pinned):

```ts
type Position =
  | { kind: 'exact'; zone: string; label: string; lat: number; lon: number }
  | { kind: 'session' | 'saved' | 'browser'; zone: string; label: string; lat: number; lon: number }
  | { kind: 'none' }

type LocationNotice = 'denied' | 'unavailable' | null
type SaveResult = 'saved' | 'cleared' | 'error' | 'offline'

resolvePosition(i: {
  exact: { lat: number; lon: number } | null
  session: string | null
  saved: string | null
  browser: string | null
}): Position

sunView(p: Position, now: Date): {
  next: string | null          // §5 next-line strings, with or without ' · approx.'
  rows: { group: 'Morning' | 'Evening'; name: 'Blue hour' | 'Golden hour'; value: string }[] // value '06:41–07:02' or 'None today'
  polar: string | null          // §5 polar notes
  position: string | null       // §5 position lines
  approx: boolean
}

locationNotice(code: 1 | 2 | 3): LocationNotice   // 1 → denied, 2 and 3 → unavailable
statusFor(event: 'zone' | 'exact' | 'saved' | 'cleared', p: Position): string
alertFor(r: SaveResult, op: 'save' | 'clear'): string | null
canSave(selected: string | null, saved: string | null): boolean
SUN_COPY
```

`location.ts`: `roundCoords({ lat, lon })` → each to one decimal.

`tests/unit/challenges/golden-hour-model.test.ts` cases (each positive has its negative):

- Chain: browser `Europe/Athens` only → `browser`; saved `Asia/Tokyo` beats browser; session beats saved; exact beats
  all; browser `Asia/Calcutta` resolves to `Asia/Kolkata`; browser `Mars/Base` or null with no saved zone → `none`.
- `sunView` for Athens on a fixed date and time: `next` matches `/^Golden hour \d\d:\d\d–\d\d:\d\d · approx\.$/`,
  four rows, `approx` true; same position as `exact` → no "approx." in any string.
- Times are formatted in the position's zone: a fixed instant viewed for `Asia/Tokyo` and `Europe/Athens` gives
  different `HH:mm` values.
- Inside a window → "… now, until HH:mm · approx."; after evening blue hour → "… tomorrow …"; `none` → unknown-zone
  next line and no rows.
- Polar day (e.g. `America/Resolute`, 21 June; `Arctic/Longyearbyen` is an alias of `Europe/Berlin`, so it gives Berlin's sun) → polar day note and "None today" rows; polar night (same zone, 21
  December) → polar night note.
- `locationNotice` maps 1, 2, 3; `alertFor` maps error and offline for save and clear, and returns null for saved and
  cleared. `canSave('Asia/Tokyo', 'Asia/Tokyo')` false, different or null saved → true, null selected → false.

`location.test.ts`: rounding, including negatives; a static test that `location.ts` and `GoldenHourCard.tsx` import
nothing from `fetch` wrappers, `idb-keyval`, `localStorage`, `sessionStorage` or `indexedDB`, and that
`getCurrentPosition` appears only inside the click handler (Blueprint criterion, mocked `navigator.geolocation`).

### Accessible handles (verifier by hand; S10 Playwright)

| Hook | Query |
|---|---|
| Card | `getByRole('region', { name: 'Golden and blue hour' })` |
| Next line | within the card, text `/^Golden hour \d\d:\d\d–\d\d:\d\d · approx\.$/` (approx states) or without " · approx." (exact) |
| Groups | `getByRole('heading', { level: 3, name: 'Morning' })`, `'Evening'`; terms `getByRole('term')` "Blue hour", "Golden hour" |
| Position line | text starting "Approx. for " or "For your location, rounded to about 10 km. Not saved." |
| Exact location | `getByRole('button', { name: 'Use my exact location' })`; pending `'Locating…'` with `aria-disabled="true"`; active `'Stop using my location'` |
| Change timezone | `getByRole('button', { name: 'Change timezone' })` with `aria-expanded` |
| Select | `getByRole('combobox', { name: 'Timezone' })`; option e.g. `getByRole('option', { name: 'Tokyo (Asia)' })` |
| Save | `getByRole('button', { name: 'Save as my home zone' })`; pending `'Saving…'`; after save `aria-disabled="true"` with description "This is your home zone." |
| Clear | `getByRole('button', { name: 'Clear home zone' })` (only when saved); pending `'Clearing…'` |
| Done | `getByRole('button', { name: 'Done' })` inside the panel |
| Status | within the card, `getByRole('status')` with the §5 status or notice text |
| Alert | within the card, `getByRole('alert')` with the §5 error or offline text |
| Unknown zone | text "Choose your timezone to see today's golden and blue hour." and the combobox visible |

The card's `status` and `alert` are scoped queries (`within(card)`), because `/spin` already has a page-level status
region (S4).

Manual verifier checks: 390, 768 and 1440 px; light and dark with all three accents; the §4 keyboard path; network off
(times show, Save gives the offline alert); location allowed (times change, "approx." gone, reload returns to the zone
result); location denied (notice, times unchanged); Save, reload (kept), Clear (browser zone back); browser timezone
overridden to an unlisted value (unknown-zone state).

## 10. Open questions

Defaults were applied and shipped (orchestrator rulings, 2026-10-17):

1. Client import: identity `client.ts`, recorded as [DL-0034](../../ai-methodology/decision-log.md).
2. Session pick: React state only, nothing stored.
3. Placement: below the spinner, above Recent spins.
4. Angles: blue -6 to -4, golden -4 to +6; the unit test checks them against USNO's published values (NOAA's
   calculator has no API).
5. Wording: "Clear home zone".
6. Tomorrow line: kept.

Known limit: at high latitude a window with a missing end (the sun never reaches the far altitude that day) is `null`
in `sun.ts` and shows as "None today", even though the start was reached. No half intervals are shown.

The options below are the original wording.

1. **Client import of the zone list.** `@/domains/identity` re-exports server-only modules, so a client component can
   only `import type` from it (DL-0006). The card needs `zoneCoords` and `zoneOptions` in the browser. Recommended:
   identity adds a client-safe public entry for its pure zone functions (one more public file beside `index.ts`,
   recorded in the identity README and DL-0032). Alternative: the page passes the zone rows and alias map as props
   (about 300 + aliases on every Spin render). Needs the orchestrator's call before build, as it touches the ADR 0014
   "import only from `index.ts`" rule.
2. **Where the session pick lives.** Default: React state only, so it is gone when the learner leaves `/spin` ("picked
   for this visit"). Alternative: `sessionStorage` (zone name only, never coordinates), which keeps it across tabs
   within the browser session. Recommended: React state, since it stores nothing.
3. **Placement.** Default: under the spinner, above Recent spins. Alternative: above the reel, which pushes Spin
   below the fold on a phone. Recommended: the default.
4. **Window definitions.** The spec does not pin sun angles; `sun.ts` owns them. Recommended (verification required
   against the NOAA reference the S9 test uses): blue hour sun −6° to −4°, golden hour −4° to +6°.
5. **"Clear" wording.** The journey says "Clear"; the button reads "Clear home zone" so its name makes sense out of
   context. Recommended: keep "Clear home zone".
6. **Tomorrow line.** After the evening blue hour the next line names tomorrow's first window, which goes slightly
   beyond "today's times". Recommended: keep it, because it tells the learner when to go next.
