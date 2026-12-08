# P4 A year ago and Reshoot — design spec

## 1. Subtask and sources

- Blueprint: [261016f_progress.md, P4](../../planning/completed/261016f_progress.md), "A year ago and Reshoot"; §3 Learner journey, "Phone: a year ago and Reshoot" steps 1–5. Gates (owner-approved 2026-10-16): G3 the card is on My shots only; G6 a shot that is already a "before" leaves the card; G7 reshoot mode takes one file; G1 an old shot can be the "before" of many pairs.
- [PRD 07](../../prd/07-progress.md) [§Copy rule](../../prd/07-progress.md#copy-rule): no countdown, no "don't miss", no streak or loss framing, no notification language.
- Prior specs extended, not restyled: [L8-my-shots.md](L8-my-shots.md) (archive, grid, thumb names), [P3-shot-pairs.md](P3-shot-pairs.md) (My shots block order, lightbox "Before and after" section, `.delete` text-button treatment, `PairThumb`), [L5-upload-sheet.md](L5-upload-sheet.md) (sheet, states, `UPLOAD_COPY`), [P2-self-critique.md](P2-self-critique.md) (Posted row "Add a note").
- Code read on `main`: `shots/ui/{ArchiveView,Lightbox,UploadSheet,ShotPairs,PairsSection,PairThumb}.tsx`, `app/(app)/shots/page.tsx`, `shots/domain/upload-sheet-model.ts` (`chosenFor`, `postLabel`, `postedRows`).
- Mockups: none shows either feature. The card follows the P3 Pairs list; reshoot mode is the L5 sheet with four changes.
- [visual-direction.md](../visual-direction.md); `.agents/skills/ui-implementation/SKILL.md`; craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied).

Fixed decisions: no new token, icon set or dependency; the URL is the state (`?post&reshoot=<id>`); no badge, dot, push, email or nav change anywhere.

## 2. Layout

`*date*` is `shotDate` (`taken_at ?? created_at`) through `dateLabel`, for example `3 March 2025`. `*name*` is the L8 thumb name, for example `Golden hour, 3 March 2025`.

### My shots: "A year ago" (`/shots`, not in pick mode)

DOM order: `h1` "My shots" → count line → [P5 rhythm: slot reserved, not built here] → **A year ago** → Pairs (P3) → "All shots" `h2` → filter form → grid.

- `<section>` with `h2` "A year ago" (`.h2`; 24 px, 28 px from 768 px; 32 px above, 12 px below), a lead line (L8 `.none` style, 15 px `--muted`, 12 px below the `h2`), then a `<ul>` of up to **3** shots.
- Which 3: the shots `yearAgoShots` keeps, nearest to the same date last year first, ties newer first.
- Each item, top to bottom: thumb link (L6 thumb via `PairThumb`, 4 : 3, 6 px radius, to `shotHref(id, '/shots')`) → caption 6 px below (assignment title or "Your shot", 13 px 500 `--fg`, at most 2 lines, `aria-hidden`) → **Reshoot** link.
- Reshoot link: the `.delete` treatment: `Repeat` 18 px + "Reshoot", 500 14 px `--fg`, min 44 px high, no fill or border.
- **"All shots" `h2`** now renders when A year ago **or** Pairs renders (moved from `PairsSection` to `ArchiveView`), so the form is never read as part of either block.
- Renders nothing (no heading, no gap) when empty, when the read fails, in pick mode and when `total` is 0.

| | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| List | 3 columns, 12 px gap (thumbs about 111 px wide) | 3 columns, 16 px gap | the archive's 4-column track, 16 px gap; 3 items leave the 4th column empty so thumbs match the grid below |
| Caption, Reshoot | stack under the thumb, left-aligned | same | same |

No card, fill or border around the block; the photos are the only weight. No horizontal scroll from 320 px (columns shrink, captions wrap).

### Lightbox: Reshoot (`/shots/<id>`, owner only)

Inside P3's "Before and after" section (`ShotPairs`), directly **after Pair with…**: same `.delete` treatment, `Repeat` 18 px + "Reshoot". Details column order is unchanged: … Self-critique → Before and after (partner list, Pair with…, **Reshoot**) → Also on → Delete shot. Not rendered for a non-owner (the whole section is owner-only). Shown for every own shot, including one that is already a "before" or an "after" (G1).

### Upload sheet: reshoot mode (`?post&reshoot=<id>`)

The L5 sheet, one DOM, same geometry at every width. Changes only:

1. `h2` "Reshoot" (Instrument Serif, no italic word); the dialog is named by it.
2. **Context line** under the header, above the strip: 14 px `--muted`, `Repeat` 16 px `aria-hidden`, 12 px below the header.
3. **Single file:** the input has no `multiple`; the empty tile reads "Choose a photo"; once one photo is picked the small "+" add tile is not rendered (Remove brings the Choose tile back).
4. **Post** reads "Post reshoot".

The share switch (E1), technique chips, helper, quota line, note and Posting list are unchanged. The destination list is never filtered or reordered by reshoot mode (S5 adds spin destinations to the same list independently).

## 3. States

### A year ago

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Hidden | no own shot in the window, every one already a "before" (G6), read failed, pick mode, or no shots | nothing | as L8 / P3 |
| Default | 1–3 shots in the window | `h2`, lead line, list | Reshoot |
| More than 3 | 4 or more in the window | the 3 nearest to the date; no "show more" | Reshoot |
| Image unavailable | thumb URL null | `PairThumb` missing tile with words; still a link; Reshoot still offered | Reshoot |
| Reshot | a reshoot of an item posted and paired | after `router.refresh` the item leaves; empty block → hidden | none |
| Loading | navigation | L8 `shots/loading.tsx` unchanged; no skeleton for a block that is usually absent | none |

No notification of any kind in any state.

### Lightbox Reshoot

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Owner | `isOwner` | Reshoot link after Pair with… | Reshoot |
| Not the owner | any other viewer | nothing (section absent) | none |

### Upload sheet, reshoot mode

The old shot is read once when the sheet opens with a valid uuid: owner-scoped (`.eq('owner_id', user.id)`), returning its date and first `shot_links.assignment_slug`. Picking photos never waits for it.

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Bad param | `reshoot` missing, repeated or not a uuid | the normal L5 sheet; nothing said | as L5 |
| Finding | read pending | header "Reshoot"; context line "Finding your earlier shot…"; select disabled at "Choose an assignment"; Choose a photo works; Post disabled | Choose a photo |
| Ready | read ok, slug is in `destinations` | context "Pairs with your shot from *date*."; select preselected to that assignment (still changeable) | Choose a photo |
| No assignment | read ok, no link, or slug not in `destinations` | same context line; select at "Choose an assignment"; L5 helper "Choose where to post them." once a photo is picked | choose assignment |
| Not available | read ok, no row (deleted, not the user's) | **falls back to the normal sheet**: header "Post *shots*", multi-select on, no `pairWith`; the context line reads "Your earlier shot couldn't be found, so this posts without a pair." | Choose photos |
| Offline or read failed | `navigator.onLine` false, or the read throws | stays in reshoot mode, `pairWith` still queued (the server decides); context "Pairs with your earlier shot once it posts."; select at "Choose an assignment" | choose assignment |
| Picked | one photo prepared | one tile with Remove; no add tile; Post "Post reshoot" enabled when a destination is chosen | Post reshoot |
| Posted | confirm 200, paired or not | the L5 Posted row exactly: `Check` + "Posted", "Add a note" (P2). Nothing says paired or not paired | Add a note |
| After Post | compose resets | still reshoot mode until the sheet closes; another photo makes another pair with the same old shot (G1 allows it) | Close |

L5 states (preparing, rejected, offline note, failed rows, banners) apply unchanged.

## 4. Interactions

- **One href builder:** `reshootHref(shotId)` returns `?post&reshoot=<shotId>` (relative, like L5's `?post`). The card and the lightbox both use it in `<Link scroll={false}>`. No JS needed to open.
- **Open:** the sheet opens from the URL as in L5; focus goes to the Choose a photo input. The page behind stays inert.
- **Preselection precedence:** the learner's own select choice → the old shot's slug (when it is in `destinations`) → `destinationFromPath` → none. Implemented inside `chosenFor` or next to it; the list itself is untouched.
- **Pair on post:** the queued item carries `pairWith = reshoot id` only in reshoot mode (not in the Not available fallback). Pairing happens in `confirmUpload`; the sheet shows no optimistic pair.
- **Posted row:** unchanged. Not-paired is silent: it only happens when the learner deleted the old shot, and the lightbox reached from "Add a note" shows the truth (pair or no pair).
- **After posting:** L5 already calls `router.refresh()`, so the card drops the reshot item (G6) and the lightbox's "Before and after" shows the new After without a reload.
- **Close:** unchanged (`router.replace(pathname)` drops `post` and `reshoot`). On a lightbox this also drops `from` (L5 open question 6, existing behaviour).
- **Keyboard path, My shots:** shell → year-ago thumb 1 → Reshoot 1 → thumb 2 → Reshoot 2 → … → Pairs → filter form → grid.
- **Motion:** none added. L5 sheet motion and its reduced-motion rule are unchanged.

## 5. Copy

Card strings in `YEAR_AGO_COPY` (`shots/domain/year-ago.ts`); sheet strings added to `UPLOAD_COPY`. None names a countdown, a streak, a loss, "don't miss" or another learner.

| Where | String |
|---|---|
| Card `h2` | A year ago |
| Card lead line | Shots from around this date last year. Take one again and see what's changed. |
| Card caption | *Assignment title* · fallback Your shot (the L8 title rule) |
| Card thumb `alt` | *name* (L8) |
| Reshoot link, visible (card and lightbox) | Reshoot |
| Reshoot link name, card | Reshoot *name*, for example `Reshoot Golden hour, 3 March 2025` |
| Reshoot link name, lightbox | Reshoot this shot |
| Sheet `h2` and dialog name | Reshoot |
| Choose tile | Choose a photo |
| Choose tile hint | Up to 20 MB (from `MAX_INPUT_BYTES`) |
| Post button | Post reshoot |
| Context, finding | Finding your earlier shot… |
| Context, ready or no assignment | Pairs with your shot from *date*. |
| Context, offline or read failed | Pairs with your earlier shot once it posts. |
| Context, not available | Your earlier shot couldn't be found, so this posts without a pair. |

"…" is U+2026. Every other sheet string is L5 / P2 as is.

## 6. Accessibility

- **Card structure:** `<section aria-labelledby>` (region "A year ago"); `<ul aria-label="Shots from a year ago">`; each `li` holds the thumb link (name = img alt) then the Reshoot link. The caption is `aria-hidden` so the thumb is not read twice.
- **Reshoot names** include which shot on the card ("Reshoot *name*"), and contain the visible word "Reshoot" (WCAG 2.5.3). In the lightbox the page `h1` is the shot's date, so "Reshoot this shot" is unique there.
- **Sheet:** dialog named "Reshoot" via `aria-labelledby`. The context line has an `id` and is added to the file input's `aria-describedby`, so it is read with Choose a photo. It is not a live region; the state change Finding → Ready is announced once through the existing L5 `role="status"`: "Pairs with your shot from *date*." (polite). The Not available line is announced the same way.
- **Focus order, sheet:** Close → banner action → Choose a photo → Remove → Posting to → chips → share switch → Post reshoot → Posting rows. No add tile in reshoot mode.
- **Targets:** Reshoot links min 44 px high (card and lightbox); card thumbs about 111 × 83 px on phone; sheet controls as L5.
- **Not by colour alone:** reshoot mode is stated by the `h2` word and the context line, not by any colour; the missing tile carries icon and words.
- **Focus ring:** global 2 px `--accent`, 2 px offset on thumb links and Reshoot links.
- **Reduced motion:** nothing new animates.

Contrast (tokens from `src/app/tokens.css`):

| Pair | Light | Dark | Needs |
|---|---|---|---|
| `--fg` on `--bg` (captions, Reshoot, `h2`) | 18.9:1 | 18.9:1 | 4.5:1 |
| `--muted` on `--bg` (lead line, context line) | 5.3:1 | 6.7:1 | 4.5:1 |
| Focus ring `--accent` on `--bg`, Ink · vermilion · cobalt | 18.9 · 5.12 · 7.06:1 | 18.9 · 6.65 · 6.85:1 | 3:1 |
| Post reshoot `--bg` on `--accent` | as L5 | as L5 | 4.5:1 |

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-title`, `--font-body`. No new tokens, no hard-coded colours.
- **Icons** (`lucide-react`, stroke 1.75, `aria-hidden`): `Repeat` (Reshoot, context line); reused `ImageOff`.
- **New:** `shots/ui/YearAgoSection.tsx`, a server component (no client JS); `reshootHref` and `YEAR_AGO_COPY` in `shots/domain/year-ago.ts`, exported from the `shots` index.
- **Changed:** `ArchiveView` takes optional `yearAgo` items and owns the "All shots" heading rule; `PairsSection` stops rendering that heading; `ShotPairs` adds the Reshoot link after Pair with…; `UploadSheet` reads `reshoot`, adds the context line, drops `multiple` and the add tile, swaps the header and Post label; `upload-sheet-model.ts` parses `reshoot` and gains the copy.
- **Reused:** `.h2`, `.none`, `.delete`, `.srOnly`, `PairThumb`, archive grid columns and `.caption`, `shotHref`, `dateLabel`, `shotDate`, `lessonThumbName`.

## 8. Bans respected

- Emoji icons: none; Lucide only.
- Kicker or eyebrow labels: none; "A year ago" is the `h2` itself, not a label above one.
- Breadcrumbs: unchanged; the card is on a top-level page and the sheet is an overlay.
- Decorative monospace, glass, blur, gradient text: none.
- Notifications: no badge, dot, count, push, email or nav change; nothing in the tab bar or sidebar reacts to the window.
- Craft floor: no card container or shadow around the block, no hero metric, no countdown; controls name their action; the not-available line names the problem and what happens instead.

## 9. Test hooks

| Hook | Query |
|---|---|
| Href builder | `reshootHref(id) === '?post&reshoot=' + id`; every Reshoot link's `href` equals it (single builder) |
| Card | `getByRole('region', { name: 'A year ago' })`; absent (`queryByRole` null) when empty, in pick mode and with 0 shots |
| Card list | `within(region).getByRole('list', { name: 'Shots from a year ago' })`; at most 3 `listitem` |
| Card thumb | `getByRole('link', { name: 'Golden hour, 3 March 2025' })`, href starts `/shots/<uuid>?from=` |
| Card Reshoot | `getByRole('link', { name: /^Reshoot .+, \d{1,2} \w+ \d{4}$/ })` |
| Card copy | text "Shots from around this date last year. Take one again and see what's changed." |
| No notification | no element in `getByRole('navigation', { name: 'Primary' })` changes; no `status` or `alert` on My shots from the card |
| All shots heading | `getByRole('heading', { level: 2, name: 'All shots' })` present when the card or Pairs renders, absent when neither does |
| Lightbox Reshoot | `within(getByRole('region', { name: 'Before and after' })).getByRole('link', { name: 'Reshoot this shot' })`, follows "Pair with…" in DOM order; absent for a non-owner |
| Sheet | `getByRole('dialog', { name: 'Reshoot' })`; URL has `post` and `reshoot=<uuid>` |
| Single file | `getByLabelText('Choose a photo')` has no `multiple` attribute; no element named "Add more photos" after one pick |
| Preselect | `getByRole('combobox', { name: 'Posting to' })` value equals the old shot's first assignment slug |
| Context line | the file input's accessible description contains "Pairs with your shot from" (or the offline / not-available string) |
| Post | `getByRole('button', { name: 'Post reshoot' })` |
| Not available | `getByRole('dialog', { name: 'Post shots' })` plus text "Your earlier shot couldn't be found, so this posts without a pair." |
| Bad param | `?post&reshoot=not-a-uuid` opens `dialog` "Post shots" with no context line |
| Posted | Posted row text "Posted" with or without a pair; no text containing "pair" in the row |

Unit tests pin `YEAR_AGO_COPY` and the new `UPLOAD_COPY` keys to §5, `parseReshoot` (valid uuid, missing, repeated, malformed), the preselection precedence, and the 3-item nearest-first selection.

## 10. Open questions

All six are resolved with the defaults below; the outcome and later decisions are in the Decisions section of [the P4 execution record](../../planning/records/261016f_progress/P4.md#decisions-made-during-execution). Shipped detail: the sheet clears earlier picks on entering reshoot mode (`picksToDrop`), and in reshoot mode it queues only the last-picked ready tile.

1. **N = 3 thumbnails.** Fits one row at 390 px and keeps the grid near the top on a phone. Alternative: 4 (one laptop row, two phone rows). Default: 3.
2. **Not-paired is silent.** The Posted row is identical whether or not the pair was made. Alternative: "Posted and paired" on paired rows, which needs a `paired` flag carried from the confirm response through flush into `PostedRow`. Default: silent (less plumbing; the lightbox shows the pair).
3. **How the sheet learns the old shot's assignment.** This spec assumes one owner-scoped read when the sheet opens (Finding state). Alternative: put the slug in the URL (`reshootHref(id, slug)`), which also works offline but makes the builder take two arguments. Default: the read, keeping `reshootHref(shotId)` as the single builder.
4. **Deleted old shot at open.** The sheet falls back to normal posting with an explanatory line, rather than blocking the post. Default: fall back.
5. **Stay in reshoot mode after Post.** The URL keeps `reshoot` until Close, so a second photo pairs with the same old shot (G1 allows it). Alternative: switch to `?post` after the first Post. Default: stay.
6. **Card read failure is silent.** Unlike Pairs (which shows a failed line), the card renders nothing on error because it is optional and usually absent. Default: silent.
