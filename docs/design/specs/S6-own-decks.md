# S6 Own decks: create, edit, delete, copy a built-in deck — design spec

## 1. Subtask and sources

- Blueprint: [261016d_spin.md, S6](../../planning/completed/261016d_spin.md); learner journey §3 steps 21–23; S3 bounds
  (mirrored in `challenges/domain/limits.ts`)
- No mockup. Follows [S4-spin-wheel.md](S4-spin-wheel.md) (picker, buttons, alerts, breadcrumbs, skeletons),
  [4.2-login.md](4.2-login.md) (text field, hint and error pattern), [U1-tappable-rows.md](U1-tappable-rows.md) (rows)
- [visual-direction.md](../visual-direction.md); glossary: Deck, Prompt, Modifier, Twist ("modifier" stays internal)
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

Fixed: two routes (`/spin/decks`, `/spin/decks/[id]`); kind is chosen once and never changes; copying is allowed
any number of times; prompt text is rendered as plain text; deleting a deck leaves past spins (snapshots).

## 2. Layout

Shell, `h1` sizes and the 880 px column come from S4. DOM order = visual order = focus order at every width.

**Entry point.** In the `/spin` deck picker, after the two fieldsets, the existing **Done** button gets a sibling
link **Manage decks** (`Settings2` 16 px before the label, 44 px, `.link` style). Phone: Done and Manage decks share
one row (`flex-wrap`, 12 px gap). From 768 px: same row, Manage decks pushed right. Nowhere else.

**Own decks in the picker.** Inside each fieldset, own decks of that kind follow the built-ins, separated by one 1 px
`--line` rule with 8 px above and below (`grid-column: 1 / -1`). The row is the S4 deck row: title = deck name,
secondary line = "Your deck · *n* prompts" (twist decks: "*n* twists"). The words "Your deck" carry the grouping, so
it never rests on the rule. Order: `ownDecks()` order (oldest first). A deck with 0 prompts is **shown disabled**
(native `disabled` checkbox, out of the tab order) with the secondary line "Your deck · No prompts yet", so the
learner sees why it cannot spin. The deck id is the picker key (`SpinDeck.slug`).

### `/spin/decks`

1. Breadcrumbs "Spin › Decks"
2. `h1` "Your *decks*" (italic accent word, as "Spin a *challenge*")
3. Lead (`.lead`)
4. Section "Your decks": `h2`, **New deck** button (ghost, `Plus` 18 px), the new-deck form while open, the list or
   the empty line
5. Section "Built-in decks": `h2`, lead line, list

| Region | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| `h2` + New deck | `h2` then New deck full width (48 px) under it | `h2` left, New deck right on one row (44 px) | as tablet |
| New-deck form | 12 px below; Name field, then kind fieldset (2 radio rows, 56 px each), then Create deck (primary, full width) + Cancel (link) | fields max 480 px; Create deck and Cancel on one row | as tablet |
| Own deck rows | U1 rows: name 16 px 500 `--fg`, meta 13 px `--muted` "Prompt deck · 3 prompts", `ChevronRight`; 56 px min | same | same |
| Built-in rows | title 16 px 500, summary 13 px `--muted` (wraps), meta "Prompt deck · *n* prompts"; **Copy** button (ghost, 44 px, `Copy` 16 px + text) at the right, top-aligned; text column `1fr` | same | same |
| Section gap | 32 px | 40 px | 40 px |

Built-in rows are not links (no detail page); only the Copy button is interactive. Rows separated by 1 px `--line`.

### `/spin/decks/[id]`

1. Breadcrumbs "Spin › Decks › *name*" (current item truncated at 40ch)
2. `h1` = deck name (Instrument Serif), meta line 13 px `--muted`: "Prompt deck · *n* prompts" / "Twist deck · *n* twists"
3. Rename form: label "Deck name", input (prefilled), **Save name** (ghost)
4. Section `h2` "Prompts" / "Twists": add form (label "New prompt" / "New twist", hint, **Add** primary), then the list
5. Section `h2` "Delete deck": one line of help, **Delete deck** (ghost, `Trash2`), the inline confirm while open

| Region | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Rename, add forms | label, input (48 px, full width), hint/error, button full width (48 px) below | input and button on one row (`1fr auto`, 8 px gap), max 640 px; hint/error under the row | as tablet |
| Prompt row | text 16 px `--fg` (wraps, `overflow-wrap: anywhere`), then Edit and Remove as 44 × 44 icon buttons (`Pencil`, `Trash2` 18 px) | buttons show icon + "Edit" / "Remove" | as tablet |
| Row in edit | input full width, then Save (primary) + Cancel (ghost) on one row | input and both buttons on one row | as tablet |
| Delete confirm | 12 px below the button, 1 px `--line` top rule, question text 15 px `--fg`, then Delete deck (primary) + Keep deck (ghost), full-width stacked | buttons on one row, left aligned | as tablet |

Rows: 56 px min, 12 px padding, 1 px `--line` between; the list is an `<ol>` (order = `position`).

## 3. States

| Screen · state | Trigger | What shows | Primary action |
|---|---|---|---|
| List · loading | navigation pending | `loading.tsx`: crumb bar 120 × 14, `h1` bar 200 × 36, lead bar 280 × 15, two sections each `h2` bar 160 × 24 + three 56 px row bars; `--line`, static | none |
| List · no own decks | `ownDecks()` returns 0 | empty line (§5) under the Your decks `h2` | New deck |
| List · own decks failed | `ownDecks()` throws | "Couldn't load your decks…" line; New deck hidden; built-ins and Copy still work | reload |
| List · deck cap | own deck count ≥ 50 at load | cap line under the `h2`; New deck and every Copy `aria-disabled` + `aria-describedby` the line | delete a deck |
| New deck · open | New deck pressed | form; focus in Deck name; kind defaults to Prompt deck | Create deck |
| New deck · pending | Create deck submitted | "Creating…", `aria-disabled`, form `aria-busy` | wait |
| Copy · pending | Copy pressed | that button "Copying…", `aria-disabled`; other Copy buttons `aria-disabled` | wait |
| Create / copy · done | `{ ok, id }` | navigate to `/spin/decks/<id>` | — |
| Editor · loading | navigation pending | crumb bar, `h1` bar 60% × 36, meta bar 140 × 13, input bar 48 px, five 56 px row bars | none |
| Editor · empty | deck has 0 prompts | empty line (§5) under the list `h2`; focus not moved | Add |
| Editor · prompt cap | count ≥ 200 | Add form replaced by the cap line | remove one |
| Editor · pending | any action submitted | that button's pending label (§5), `aria-disabled`; other controls stay usable | wait |
| Field invalid | Zod fails (client and server) | input `aria-invalid`, 2 px `--fg` border, error text under it | fix and resubmit |
| Action error | result code other than ok or field-level invalid | `role="alert"` with `AlertCircle` under that form's buttons | per §5 |
| Offline | `navigator.onLine` false at submit | not sent; offline alert; input keeps its text | retry |
| Not found | bad uuid, other user's or deleted deck | `not-found.tsx`: `h1` "Deck not found", lead, link "Back to decks" | Back to decks |
| Editor · error | load throws | `error.tsx`: `h1`, lead, Try again, Back to decks | Try again |
| Delete · confirm | Delete deck pressed | inline confirm (§2) | Keep deck (focused) |
| Delete · done | `{ ok }` | navigate to `/spin/decks?deleted=1`; status line "Deck deleted. Past spins from it stay in Recent spins." | — |
| Picker · own decks failed | `ownDecks()` throws on `/spin` | built-ins only; line in the picker "Couldn't load your own decks. Reload to try again." | reload |

Privacy: own decks are owner-only (RLS). Nothing is shared, so there is no visibility control; not-found never
reveals whether another user's deck exists.

## 4. Interactions

- **Forms** are plain `<form action={serverAction}>` with `useActionState`; they work without JavaScript (full
  round trip). The client checks the same Zod schema first and shows the field error without a request. No
  optimistic updates: the list changes when the action returns (`revalidatePath`), keeping one source of truth.
- **New deck:** a disclosure button (`aria-expanded`, `aria-controls`). Opening moves focus to Deck name. Cancel or
  Escape closes it, clears it and returns focus to New deck.
- **Copy:** a one-button form per built-in (`slug` hidden). No confirm: copying is harmless and undone by deleting
  the copy.
- **Rename:** on ok the `h1`, breadcrumb and title update; status "Name saved."; focus stays on Save name.
- **Add:** on ok the input clears, focus stays in it (quick entry of several), the new item is appended at the end;
  status "Added: *text*".
- **Edit:** Edit swaps the row for an inline form (input prefilled, focus in it, text selected). Save or Enter submits;
  Cancel or Escape restores the row. After save or cancel, focus returns to that row's Edit button. One row edits at
  a time; opening another cancels the first.
- **Remove:** immediate, no confirm (one short line, quick to retype); status "Removed: *text*". Focus moves to the
  next row's Edit button, else the previous row's, else the add input. No undo.
- **Delete deck:** opens the inline confirm (no modal) and moves focus to **Keep deck**. Keep deck or Escape closes it
  and returns focus to Delete deck. Confirm submits `deleteDeck`; on ok the page navigates to the list, where focus
  lands on the status line (`tabindex="-1"`).
- **Keyboard path, editor:** breadcrumbs → Deck name → Save name → New prompt → Add → per row: Edit, Remove →
  Delete deck → [Keep deck, Delete deck]. **List:** breadcrumbs → New deck → [Deck name → kind radios → Create deck →
  Cancel] → own deck links → Copy buttons in order.
- **Motion:** none authored. Hover tints are 120 ms colour transitions; the global reduced-motion rule removes them.

## 5. Copy

Constants in `challenges/domain/deck-editor-model.ts` as `DECK_COPY`. *item* = "prompt" in a prompt deck, "twist" in a twist
deck (plural "prompts" / "twists"); *n* = 1 takes the singular.

| Where | String |
|---|---|
| Picker link | Manage decks |
| Picker own-deck line | Your deck · *n* *items* · Your deck · No prompts yet |
| Page titles | Decks · Photo Academy · *name* · Photo Academy |
| Breadcrumbs | Spin › Decks · Spin › Decks › *name* |
| List `h1` / lead | Your *decks* · Make a deck of things you want to shoot, or copy a built-in deck and change it. |
| Section `h2`s | Your decks · Built-in decks |
| Built-in lead | Copying makes your own version. The built-in deck stays as it is. |
| New deck button / form | New deck · Deck name · Up to 60 characters. · What it holds · Prompt deck · Twist deck |
| Kind hints | Things to photograph, like "A red door". · Ways to shoot them, like "From ground level". |
| Create / Cancel | Create deck · Creating… · Cancel |
| Deck meta | Prompt deck · *n* prompts · Twist deck · *n* twists |
| Copy button | Copy · Copying… (accessible name: Copy *title*) |
| Empty own list | No decks of your own yet. Make one with New deck, or copy a built-in deck below. |
| Own list failed | Couldn't load your decks. Reload to try again. |
| Rename | Deck name · Save name · Saving… · Name saved. |
| Add form | New prompt / New twist · One thing to photograph, up to 120 characters. / One way to shoot, up to 120 characters. · Add · Adding… · Added: *text* |
| Row buttons | Edit · Remove (names: Edit *text* · Remove *text*) · Save · Saving… · Cancel · Removing… · Removed: *text* |
| Editor empty | No prompts yet. Add a few things you'd like to photograph, then spin this deck. (twist: No twists yet. Add a few ways to shoot, then use this deck as a twist.) |
| Delete section | Delete deck · Deleting a deck removes its prompts. Spins you already saved stay. |
| Delete confirm | Delete "*name*" and its *n* *items*? Past spins from this deck stay in Recent spins. · Delete deck · Deleting… · Keep deck |
| Deleted status | Deck deleted. Past spins from it stay in Recent spins. |
| Error: name empty | Give the deck a name. |
| Error: name too long | Keep the name to 60 characters or fewer. |
| Error: text empty | Write a prompt first. (twist: Write a twist first.) |
| Error: text too long | Keep it to 120 characters or fewer. |
| `invalid`, non-field | That didn't work. Reload the page and try again. |
| `unauthenticated` | You're signed out. Sign in, then try again. + link "Sign in" (`/login`) |
| `not_found`, deck | This deck isn't available any more. + link "Back to decks" |
| `not_found`, prompt | This prompt isn't available any more. Reload to see the deck as it is now. |
| `limit_reached`, decks | You have 50 decks, the most you can keep. Delete one to make another. |
| `limit_reached`, prompts | This deck has 200 prompts, the most it can hold. Remove one to add another. (twist: 200 twists) |
| `server_error` | Couldn't save that. Try again in a moment. |
| Offline | You're offline. Try again when you're back online. |
| Not found page | Deck not found · This deck doesn't exist or isn't available. · Back to decks |
| Editor error page | Couldn't load this deck · Something went wrong loading this deck. Try again, or go back to your decks. · Try again · Back to decks |

Numbers come from `limits.ts`, never typed twice. Deck names and prompt text are user text, rendered as text.

## 6. Accessibility

- One `h1` per page; sections are `<section aria-labelledby>` their `h2`. Lists: own decks `<ul>`, built-ins `<ul>`,
  prompts `<ol>`.
- Every input has a visible `<label>`; hints and errors are linked by `aria-describedby` (error id first). Invalid
  inputs get `aria-invalid="true"`, a 2 px border and 500-weight error text: never colour alone. Kind is
  `<fieldset><legend>What it holds</legend>` with native radios; each hint is the radio's description.
- Icon-only buttons (phone Edit, Remove) carry `aria-label` "Edit *text*" / "Remove *text*"; with visible text the
  name still starts with the visible word (WCAG 2.5.3). Copy is named "Copy *title*". Icons are `aria-hidden`.
- Pending and capped controls use `aria-disabled="true"` (they stay focusable); capped ones `aria-describedby` the
  cap line. The zero-prompt picker deck uses native `disabled`; its reason is its visible secondary line.
- Live regions: one visually hidden `role="status"` per page for Name saved, Added, Removed, Deck deleted; errors in a
  `role="alert"` per form. The delete confirm is `role="group"` labelled by its question; Keep deck has
  `aria-describedby` the question so it is read on focus.
- Focus: global 2 px `--accent` ring, 2 px offset; U1 inset ring on rows. Moves are listed in §4.
- Targets: all buttons, links and radio rows ≥ 44 × 44 px (WCAG 2.5.8 needs 24; the app standard is 44). Inputs 48 px.
- Reflow at 320 px and 200% text: forms stack, long names and prompts wrap, nothing scrolls sideways.
- Contrast (S4 table): `--fg` on `--bg` 18.9:1; `--muted` text 5.3:1 light, 6.7:1 dark; `--bg` on `--accent`
  18.9 / 5.1 / 7.1:1 light and 18.9 / 6.65 / 6.85:1 dark (Ink / vermilion / cobalt); `--muted` borders ≥ 3:1. The
  `--line` rule in the picker is never the only cue.

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-title`, `--font-body`. No new tokens. There is
  no danger colour; destructive meaning is carried by the words and the confirm step.
- **Icons** (`lucide-react`, 1.75): `Settings2`, `Plus`, `Copy`, `ChevronRight`, `Pencil`, `Trash2`, `AlertCircle`.
- **Reused:** S4 `.btn`, `.primary`, `.ghost`, `.alert`, deck row and picker styles; `page.module.css` `.lead`, `.link`;
  the 4.2 field, hint and error styles (copied into `decks.module.css`; identity UI is not imported); Learn
  `Breadcrumbs` via `@/domains/learning`; U1 row pattern; L8 skeleton approach.
- **New, `challenges/ui/`:** `DeckList.tsx` (server: sections, rows, empty and failed lines), `NewDeckForm.tsx`
  (client disclosure), `CopyDeckButton.tsx` (client), `DeckEditor.tsx` (client: rename, add, rows, delete confirm),
  `decks.module.css`. `SpinView` gains own decks in the picker and the Manage decks link.
- **New routes:** `spin/decks/page.tsx`, `spin/decks/loading.tsx`, `spin/decks/[id]/page.tsx`, `loading.tsx`,
  `not-found.tsx`, `error.tsx`.

## 8. Bans respected

- Emoji icons: none; Lucide only.
- Kicker or eyebrow labels: none; headings stand alone, wayfinding is breadcrumbs.
- Decorative monospace: none; counts use Inter tabular figures.
- Glass and backdrop blur: none.
- Gradient text: none; emphasis is the serif italic accent word only.
- Craft floor: no modal (inline confirm and disclosures); no cards, no coloured side borders on alerts; skeletons,
  not spinners; errors name the problem and the recovery.

## 9. Test hooks

| Hook | Query |
|---|---|
| Entry | in the open picker, `getByRole('link', { name: 'Manage decks' })` href `/spin/decks` |
| Picker own deck | `getByRole('group', { name: 'Prompt decks' })` → `getByRole('checkbox', { name: <deck name> })`; zero prompts → `toBeDisabled()` and text "Your deck · No prompts yet" |
| List | `getByRole('heading', { level: 1, name: 'Your decks' })`; `getByRole('region', { name: 'Your decks' })`, `getByRole('region', { name: 'Built-in decks' })` |
| New deck | `getByRole('button', { name: 'New deck' })` with `aria-expanded`; `getByLabel('Deck name')`; `getByRole('radio', { name: 'Prompt deck' })` checked by default, `'Twist deck'`; `getByRole('button', { name: 'Create deck' })` |
| Copy | `getByRole('button', { name: 'Copy Colours' })` |
| Own deck link | `getByRole('link', { name: <deck name> })` href `/spin/decks/<id>` |
| Editor | `getByRole('heading', { level: 1, name: <deck name> })`; `getByRole('button', { name: 'Save name' })`; `getByLabel('New prompt')`; `getByRole('button', { name: 'Add' })`; `getByRole('list')` items in order |
| Row actions | `getByRole('button', { name: 'Edit <text>' })`, `getByRole('button', { name: 'Remove <text>' })` |
| Delete | `getByRole('button', { name: 'Delete deck' })` → `getByRole('group', { name: /^Delete ".+" and its/ })` → `getByRole('button', { name: 'Keep deck' })` focused |
| Feedback | `getByRole('status')` text per §5; `getByRole('alert')` text per §5; invalid input `toHaveAttribute('aria-invalid', 'true')` and `toHaveAccessibleDescription(<error>)` |
| Not found | `getByRole('heading', { level: 1, name: 'Deck not found' })`; `getByRole('link', { name: 'Back to decks' })` |

Unit tests pin `DECK_COPY` strings and a pure `deckErrorMessage(code, kind, scope)` mapping each result code to §5.

## 10. Open questions

Defaults applied; the owner may override at PR review.

1. **Entry label.** Journey step 21 says "Decks"; the default is "Manage decks", because inside the picker a bare
   "Decks" reads like another legend.
2. **Empty own deck in the picker.** Default: shown disabled with "No prompts yet". Alternative: hidden.
3. **Remove without undo.** Default: immediate remove with a status line. An undo would need a re-insert at the old
   position; add it if learners lose prompts by mistake.
4. **Copy source not shown.** `copied_from` is stored but the editor does not say "Copied from Colours". Cheap to add
   later if copies get confusing.
