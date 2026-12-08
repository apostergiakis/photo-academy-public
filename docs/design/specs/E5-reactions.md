# E5 Reactions — design spec

## 1. Subtask and sources

- Blueprint: [261016e_community.md, E5](../../planning/completed/261016e_community.md), "Reactions (owner-only, never
  counted, never named)"; §4.2 Part B step 6, Part C, Part D step 2; §4.3 gap J6; gate G6
- Mockup: none. The chips and the owner section follow the L6 lightbox column and the E3 segment and report
  styles. The marker follows the E1 share pill.
- Specs extended, not restyled: [E3-everyone-wall.md](E3-everyone-wall.md) (other-viewer lightbox order, §2.2),
  [E1-share-toggle.md](E1-share-toggle.md) (pill, pending style, toasts), [L6-wall-lightbox.md](L6-wall-lightbox.md),
  [L8-my-shots.md](L8-my-shots.md)
- [PRD 06](../../prd/06-community.md) stories 7–8 and the Reactions scope; glossary: **Reaction**, Shot, Shared,
  Everyone, Wall
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

Fixed decisions:

- A Reaction is never counted and never named, for anyone, anywhere (PRD 06). The owner sees which prompts were
  given, not how many times or by whom or when.
- No optimistic updates (E3 precedent). A chip shows the server's answer.
- Each chip is its own `<form>` posting to `toggleReaction(prev, formData)`, so chips work before hydration and
  without JavaScript.

### 1.1 G6 prompt list (for owner approval, G6)

Original text. The order below is the display order and the order in `content/reactions/prompts.md`. Four praise
what worked, four suggest one thing to try next time.

| `key` | `label` |
|---|---|
| `great-light` | Great light |
| `strong-composition` | Strong composition |
| `sharp-focus` | Nice sharp focus |
| `good-timing` | Good timing |
| `try-a-lower-angle` | Try a lower angle |
| `try-getting-closer` | Try getting closer |
| `level-the-horizon` | Level the horizon |
| `simplify-the-background` | Simplify the background |

Every key matches `^[a-z0-9]+(-[a-z0-9]+)*$` and is 50 characters or fewer. The longest label is 23 characters.

## 2. Layout

Mobile-first. The lightbox grid (photo column, 320 px details column from the laptop width) is L6. Only what is
listed here changes.

### 2.1 Other-viewer lightbox: `ReactionChips`

Rendered only when `viewer === 'other'` and the Shot is on Everyone (`is_shared && !is_hidden`). An admin opening
a hidden Shot sees no chips.

DOM order (E3 §2.2, filling its placeholder): Back → `figure` → `h1` date → "Shot by a member" → device line →
EXIF → **Leave feedback section** → "Try this drill" → Report.

The section sits after the EXIF and before the try link: the viewer reads the settings, gives one tap of feedback,
then the try link is the last positive action before Report.

Section, top to bottom:

1. `h2` "Leave feedback" (existing `styles.h2`, as Self-check).
2. Help line, 13 px / 1.45 `--muted`, 4 px under the heading.
3. Chip row: a `ul` of chips, `flex-wrap: wrap`, 8 px gap, 12 px under the help line.
4. Message slot (error only), 8 px under the chips.

| | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Section top | 24 px above the `h2` | same | same |
| Chip | 44 px min height, padding 0 14 px, 999 px radius, 14 px Inter, 1 px `--muted` border, `--fg` text on `--bg` | same | same |
| Chips per row | 2 to 3, by label width (358 px column) | 3 to 4 | 2 (320 px column) |
| Pressed chip | `--fg` fill, `--bg` text, weight 500, 16 px `Check` before the label, 6 px gap | same | same |
| Pending chip | 1 px dashed `--muted` border, `--muted` text, `disabled` (E1 pending pill) | same | same |
| Message | 14 px `--fg`, 16 px `AlertCircle`, optional link after it (E3 dialog message) | same | same |
| Try link | 20 px above (E3), unchanged | same | same |

A chip never shows a number, a name or a time.

### 2.2 Own lightbox: `OwnerReactions`

Rendered only when `viewer === 'owner'` and the Shot has at least one Reaction (§10, question 1). Shown whatever the
share state: an unshared or hidden Shot keeps its feedback (Part D step 2).

Owner DOM order: EXIF → Self-check → share switch → **Feedback on this shot** → Self-critique → Before and after
pairs → Also on → Delete shot. It sits right after the share switch, because feedback only arrives through sharing.

| | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Section | 24 px above the `h2` "Feedback on this shot" (`styles.h2`) | same | same |
| List | plain `ul`, no bullets, each label 15 px `--fg` on its own line, 6 px row gap, 8 px under the `h2` | same | same |
| Privacy line | 13 px / 1.45 `--muted`, 10 px under the list | same | same |

Labels are in prompt-file order, not in arrival order (arrival order would hint at timing). No chips, no pills, no
icons per row: it is a read-only list.

### 2.3 Feedback marker on own thumbnails (J6)

Surfaces, all of them `ThumbGrid` items that carry `share` (own Shots only):

- My shots archive grid (`/shots`)
- the assignment page's **My shots** tab grid (E3)
- the lesson page's own-shots wall

Not on: frame slots (assignment page, Up next, course outline; they are the shooting task and already carry the
share badge), the Pairs pick grid, the Everyone grid, the Learn home strip (E7). Walls never carry reaction data
for anyone but the owner, and the Everyone grid has no own Shots (G5).

Visual: a static pill inside the thumb link, top-left, 6 px in from the edges: the E1 `.pill` style (24 px high,
`--bg` fill, 1 px `--line` border, 12 px 500 `--fg`), 14 px `Lightbulb` and the word "Feedback". It is
`aria-hidden`; the link carries visually hidden text instead (§6). `pointer-events: none`, so the whole thumb stays
the tap target. The E1 share badge stays bottom-left; the two never overlap at 2 columns on 390 px (thumb about
171 px wide, pill about 86 px).

It is a yes/no flag: shown when the Shot has at least one Reaction, absent otherwise. No count, ever.

## 3. States

### 3.1 `ReactionChips`

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Default | Shot on Everyone, `myReactions` read | heading, help line, 8 chips; the viewer's own keys pressed | tap a chip |
| Pending | a chip submitted | that chip dashed and `disabled`, `aria-busy="true"`; the others stay usable | wait |
| Set | action `set` | chip pressed | tap again to retract |
| Cleared | action `cleared` | chip unpressed | — |
| No longer on Everyone | action `gone` (RLS `42501`: unshared, hidden or deleted since load, or after the viewer reported it) | chip back to its last server state; message with the not-available copy and "Back to Everyone" | Back to Everyone |
| Invalid | action `invalid` (unknown or forged key, bad id) | message "Couldn't save that. Reload and try again." | Reload |
| Signed out | `unauthenticated` | message and "Sign in" (`/login`) | Sign in |
| Server error | `server_error` | message "Couldn't save your feedback. Try again." | tap the chip again |
| Offline | `navigator.onLine` false on submit | not sent; offline message | try again later |
| Own reactions unreadable | `myReactions` throws | section not rendered (fails quietly; never show chips in a state that may be wrong) | — |
| Not on Everyone | private or hidden Shot (admin view) | section not rendered | — |
| No JS | before hydration or JS off | the form posts; the page re-renders with the new pressed state | — |

A new message replaces the previous one. A later success clears it.

### 3.2 `OwnerReactions`

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Has feedback | `ownerReactions` returns ≥ 1 known key | heading, list of labels, privacy line | none |
| No feedback | 0 rows, or only unknown keys (G10 drops them) | section not rendered (§10, question 1) | — |
| Error | `ownerReactions` throws | heading, then `AlertCircle` + "Couldn't load feedback on this shot." and a link "Try again" (same URL) | Try again |
| Loading | as L6 | L6 skeleton; the section renders with the page, no own skeleton | — |

### 3.3 Marker

| State | Trigger | What shows |
|---|---|---|
| Has feedback | own Shot id in the feedback set | pill top-left, link name ends ". Has feedback" |
| None | not in the set | nothing |
| Query failed | the feedback-set query throws | no markers anywhere on the page (fails quietly; the grid must render) |
| Image unavailable | signed URL null | L6 unavailable tile, marker still shown |

## 4. Interactions

- **Chip form:** hidden `shotId`, `promptKey` and `on` (`1` when the chip is unpressed, `0` when pressed). The
  button is `type="submit"`. Sending the intended state, not a blind toggle, makes a double tap or a retry safe:
  `on=1` on an existing row is `set` (`23505`), `on=0` on a missing row is `cleared`. This adds one field to the
  Blueprint's `{ shotId, promptKey }` (§10, question 2).
- **Keyboard:** Tab moves chip to chip; Enter or Space submits. With JS, focus stays on the chip, and its new
  `aria-pressed` value is announced. Without JS, the page reloads at the top (accepted).
- **Retract:** tap a pressed chip. No confirm, no undo needed: the action is its own undo.
- **Errors:** the message is `role="alert"`; focus stays on the chip (unlike the report dialog, the chip is still
  the next thing to use). "Back to Everyone" goes to `model.back` (E3).
- **Owner section, marker:** not interactive.
- **Motion:** none. Pressed and pending switch instantly; reduced motion has nothing to remove.

## 5. Copy

The strings live in `src/domains/shots/domain/reactions.ts` as `REACTION_COPY`; prompt labels come from
`content/reactions/prompts.md`. Key names are suggestions; the strings are fixed.

| Key | Where | String |
|---|---|---|
| `heading` | chips `h2` | Leave feedback |
| `help` | under the heading | Only the photographer sees this, never with your name. |
| `ownerHeading` | owner `h2` | Feedback on this shot |
| `ownerPrivacy` | under the list | Only you see feedback. Names are never shown. |
| `ownerError` | owner error | Couldn't load feedback on this shot. |
| `retry` | link after `ownerError` | Try again |
| `marker` | pill word | Feedback |
| `markerName` | visually hidden, in the thumb link | . Has feedback |
| `notAvailable` | chip message (E3 string, reused) | This shot isn't on Everyone any more. |
| `backToEveryone` | link (E3 string) | Back to Everyone |
| `invalid` | chip message | Couldn't save that. Reload and try again. |
| `signedOut` | chip message (E1 string) | You're signed out. Sign in and try again. |
| `signIn` | link | Sign in |
| `serverError` | chip message | Couldn't save your feedback. Try again. |
| `offline` | chip message (E1 string) | You're offline. Try again when you're back online. |

Chip labels: §1.1. No counts, names, times or "N people" phrasing anywhere.

## 6. Accessibility

- **Chips:** `<section aria-labelledby={h2} aria-describedby={help}>`, so it is a region named "Leave feedback"
  whose description is the help line. A `ul` of `li`, each a `form` with one `<button type="submit"
  aria-pressed>`; the accessible name is the label alone (no "pressed" text, no number). `Check` is `aria-hidden`.
  Pending: `disabled` and `aria-busy="true"` on the button.
- **Message:** `role="alert"`, icon `aria-hidden`, link with a visible name.
- **Owner:** `<section aria-labelledby>` named "Feedback on this shot"; a plain `ul` (Safari: `role="list"`, as E3
  segment); the privacy line is a `p` referenced by `aria-describedby` on the section.
- **Marker:** the pill is `aria-hidden="true"`. The thumb link gets `.srOnly` text ". Has feedback" after the
  `img`, so the link name is, for example, "Shot 2, 12 October 2026. Has feedback". The unavailable tile appends it
  the same way.

Focus order:

- Other viewer: shell → Back → Reload (image unavailable only) → chips in prompt order → message link (when shown)
  → Try this drill → Report.
- Owner: E3 owner order, with nothing focusable added (the error's "Try again" link only, when shown).
- Grids: unchanged; the marker adds no tab stop.

Targets: chips 44 px high and at least 44 px wide (shortest label plus 28 px padding). The marker is not a target.

Not by colour alone: pressed adds a `Check` icon and weight 500 besides the fill; pending adds a dashed border and
`disabled`; the marker has an icon and a word; errors have an icon and words.

Visible focus: global 2 px `--accent` ring, 2 px offset. On a pressed chip the ring sits outside a 2 px `--bg` gap
(E3 segment rule).

Contrast (tokens from `src/app/tokens.css`; ratios as E3 §6):

| Pair | Ink light | Vermilion light | Cobalt light | Dark (all accents) | Needs |
|---|---|---|---|---|---|
| `--fg` on `--bg` (chip label, list, marker word, messages) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--bg` on `--fg` (pressed chip) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--muted` on `--bg` (help, privacy line, pending text, chip border) | 5.3:1 | same | same | 6.7:1 | 4.5:1 (3:1 for the border) |
| `--accent` focus ring on `--bg` | 18.9:1 | 5.1:1 | 7.1:1 | 6.6–18.9:1 | 3:1 |

The marker pill is opaque `--bg` on the photo, so its text contrast never depends on the image.

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-body`. No new tokens, no hard-coded colours.
- **Icons** (`lucide-react`, stroke 1.75): `Check` (pressed), `AlertCircle` (errors), `Lightbulb` (marker, new to
  the shots context, from the approved Lucide set).
- **New** (`src/domains/shots/`):
  - `domain/reactions.ts`: `REACTION_COPY`, the action state type, `reactionMessage(outcome)`.
  - `ui/ReactionChips.tsx` (client): section, chip forms, pending and message.
  - `ui/OwnerReactions.tsx` (server): section, list, privacy line, error.
- **Changed:**
  - `ui/Lightbox.tsx`: renders `ReactionChips` (other, on Everyone) and `OwnerReactions` (owner) in the §2 slots;
    takes `myReactions` and `feedback` props from the route.
  - `ui/ThumbGrid.tsx`: `WallItem` gains `feedback?: true` (only set on own items); renders the pill and the
    `.srOnly` text inside the link.
  - The three routes in §2.3 set `feedback` from one query of their own Shot ids.
- **Reused:** E1 `.pill` and pending style, `.srOnly`, `styles.h2`, the E3 dialog-message layout for the chip
  message, E3 `notAvailable` and `backToEveryone` strings.

## 8. Bans respected

- Emoji icons: none. Lucide `Check`, `AlertCircle`, `Lightbulb` only.
- Kicker or eyebrow labels: none. "Leave feedback" and "Feedback on this shot" are real `h2`s; the marker is a
  state pill on the photo, not a label above a heading.
- Decorative monospace: none.
- Glass, backdrop blur, gradient text: none. The marker is an opaque pill.
- Counts, names, times: none anywhere (PRD 06 out of scope). No like-style hearts or stars.
- Craft floor: no cards around chips or the list, no coloured side borders on messages, no spinner (dashed pending
  state), errors name the problem and the recovery, no modal.

## 9. Test hooks

Unit tests:

- `tests/unit/shots/reaction-prompts.test.ts`: the real file loads; keys and labels equal §1.1 in order; every key
  matches the DB regex and is 50 characters or fewer; a duplicate key or missing label fails naming the file.
- `tests/unit/shots/toggle-reaction.test.ts`: `on=1` and `on=0` outcomes, `23505` → `set`, `42501` → `gone`,
  unknown key → `invalid`; `reactionMessage` returns §5 strings.
- `tests/unit/shots/owner-reactions.test.ts`: select list is `prompt_key` only; distinct keys in prompt order;
  unknown keys dropped.

| Hook | Query |
|---|---|
| Chips section | `getByRole('region', { name: 'Leave feedback' })`; its description is "Only the photographer sees this, never with your name." |
| Chips | `within(region).getAllByRole('button')` count 8, names as §1.1; `getByRole('button', { name: 'Great light', pressed: true })` after setting; `pressed: false` after retracting |
| Chip form | each form has hidden inputs `shotId`, `promptKey`, `on` |
| No counts | `within(region).queryByText(/\d/)` is null |
| Chips absent | for the owner, and for a private or hidden Shot: `queryByRole('region', { name: 'Leave feedback' })` is null |
| Chip errors | `within(region).getByRole('alert')` text equals a §5 message; `gone` also has `getByRole('link', { name: 'Back to Everyone' })` |
| Owner section | `getByRole('region', { name: 'Feedback on this shot' })`; `within(it).getAllByRole('listitem')` texts equal the given labels, distinct, in prompt order; text "Only you see feedback. Names are never shown." |
| Owner empty | `queryByRole('region', { name: 'Feedback on this shot' })` is null |
| Owner absent for others | another viewer: `queryByRole('region', { name: 'Feedback on this shot' })` is null |
| Owner error | text "Couldn't load feedback on this shot."; `getByRole('link', { name: 'Try again' })` |
| Marker | `getByRole('link', { name: /\. Has feedback$/ })` on an own thumb with a Reaction; absent on one without |
| Marker absent on others' walls | the Everyone grid and the Learn home strip: `queryByText('Feedback')` and `queryByRole('link', { name: /Has feedback/ })` are null |

## 10. Open questions

Defaults are applied; the owner may override them at PR review.

1. **Owner section when empty.** Recommended and applied: not rendered. "No feedback yet" on every private or new
   Shot reads as a missing score and pulls attention from the photo; the share switch help already explains who
   sees a shared Shot. The alternative is one muted line on shared Shots only.
2. **`on` field in `toggleReaction`.** Recommended and applied: the form sends the intended state (`on=1|0`) so
   retries and double taps are idempotent. The Blueprint names only `{ shotId, promptKey }`; this is one extra Zod
   field.
3. **Marker surfaces.** Applied: own `ThumbGrid` grids only (archive, assignment My shots tab, lesson wall), not
   frame slots. Adding it to frame slots would crowd small slots that already carry the share badge.
4. **G6 prompt list** (§1.1) needs owner approval before merge.
