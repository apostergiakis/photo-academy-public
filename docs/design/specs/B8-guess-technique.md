# B8 Guess the Technique — design spec

## 1. Subtask and sources

- Blueprint: [261016g_boards.md, B8](../../planning/completed/261016g_boards.md), "Guess the Technique"; learner journey
  §3.4 step 6; DL-0047 (spoiler hidden in the UI only, guesses readable by the guesser only)
- [PRD 05](../../prd/05-boards.md): story "guess which technique another member's shot uses … and see the answer";
  scope "only on board shots the viewer does not own that carry technique tags (capstone shots) … shown to the guesser
  only"; acceptance "unavailable on my own shots and on shots without technique tags … no guess counts are shown to the
  shot owner"
- Mockup: none. Nearest approved: [02-wall-lightbox-upload.html](../mockups/02-wall-lightbox-upload.html) (lightbox
  details column). Extends [L6-wall-lightbox.md](L6-wall-lightbox.md), [E3-everyone-wall.md](E3-everyone-wall.md) and
  [B6-board-page.md](B6-board-page.md) §2.8 / §3.6 without restyling them
- Code read: `shots/ui/Lightbox.tsx`, `shots/domain/lightbox-model.ts` (`viewer`, `back`, `exifRows`),
  `shots/ui/shots-ui.module.css` (`.lightbox`, `.details`, `.exif`, `.h2`, `.empty`), `shots/server/walls.ts`
  (`shotDetail().links[].techniques`), `shots/domain/upload-sheet-model.ts` (`techniqueChips`: capstone `covers`),
  `learning/domain/page-model.ts` (`assignmentOptions`, `shotWalls`), `app/(app)/shots/[id]/page.tsx`, migrations
  `shots` and `widen_shot_link_slugs` (`private.valid_techniques`: `<course>/<lesson>` slugs)
- Glossary: Guess the Technique, Lesson, Capstone, Shot, Board, Board member
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

**Facts that shape the design:**

- A Technique is a lesson slug (`<course>/<lesson>`) stored on a Shot's capstone `shot_links.techniques`. A capstone
  covers one or two lessons of its own course, so the capstone's own `covers` would make a one-option quiz. The choices
  are therefore every lesson of the course the tags belong to (catalog order, lesson titles), for example the ten
  lessons of Genres.
- The other-viewer lightbox renders no technique tags today (`alsoOn` is empty for `viewer: 'other'`); the only spoiler
  on screen is the EXIF list (aperture, shutter, ISO, focal length, lens). B8 hides that list and adds the guess.
- The lightbox has no sheet. Its details are a 320 px side column from 1280 px and flow under the photo below that.

**Fixed decisions** (reasons in §10):

- **Inline section, not a sheet or modal**, at every width: a "Guess the technique" section in the details column
  (laptop) or under the photo (phone, tablet). Nothing needs protected focus.
- **The hidden state sends no answer.** Its HTML carries no technique slug or title and no EXIF value; right / wrong is
  decided on the server after the insert.
- **Only on a board context**: rendered when the lightbox resolved its Back to a Board wall (`model.back` is
  `/boards/<id>`). Everyone and assignment walls are unchanged.

## 2. Layout

Mobile-first. No new layout regions; the section is one more block in `.details`, after the device line, in the slot
where the EXIF list sits. Widths checked at 390, 768 and 1440 px.

### 2.1 Details DOM order (= focus order)

Back link → photo → `h1` date → "Shot by *name*" → device line → [EXIF list, revealed only] → **Guess section** →
[reaction chips, Report: existing rules] → page end.

### 2.2 Guess section

`<section aria-labelledby>` 24 px above (32 px once the EXIF list shows above it).

As shipped: the margin is a fixed 24 px, also when the EXIF list shows above it; accepted ([DL-0047](../../ai-methodology/decision-log.md)).

| Region | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Position | under the photo, in the details flow | same as phone (single column below 1280 px) | right side column, 320 px (`.lightbox` ≥ 1280 px) |
| `h2` | existing `.h2`: Instrument Serif 24 px, 12 px below | 28 px | 28 px |
| Intro line | 14 px `--muted`, max 62ch (`.empty` class) | same | same |
| Fieldset | no border; `legend` 15 px 500 `--fg`, 12 px above the first row | same | same |
| Option row | `<label>` wrapping a native radio + lesson title; min 48 px, 1 px `--line` rule under each, 12 px gap radio → text; radio `accent-color: var(--accent)`, 20 px; text 15 px `--fg`, checked 500 | min 44 px | min 44 px |
| Submit | full width, 48 px, primary (`--accent` fill, `--bg` text), 16 px under the list | auto width, 44 px, left-aligned | full width of the 320 px column, 44 px |
| Alert line | `AlertCircle` 16 px + 14 px `--fg`, 8 px under Submit | same | same |
| Result block | 12 px under the `h2`: verdict line 17 px 500 `--fg` with `CircleCheck` or `CircleX` 18 px; "Your guess" and "Answer" lines 15 px `--fg`, 4 px apart; answer titles are links (underline, 2 px offset) | same | same |

Ten options at 48 px take about 500 px on a phone; the list sits below the photo, so the photo still leads.

### 2.3 Revealed

The EXIF list returns to its normal slot above the section (existing `.exif` styles; or the existing "No camera
settings were saved with this shot." line). The fieldset and Submit are gone; the result block replaces them.

## 3. States

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Unavailable: owner | `viewer: 'owner'` | nothing; lightbox exactly as today, EXIF shown, no guess counts or guessers anywhere | — |
| Unavailable: untagged | no known technique on any link (empty `techniques`, or every slug missing from the catalog) | nothing; EXIF shown as today | — |
| Unavailable: not from a board | `viewer: 'other'` and `model.back` is not a `/boards/<id>` wall (Everyone, assignment wall) | nothing; EXIF shown as today | — |
| Unavailable: unreadable Shot | removed member, non-member | E3 `ShotGone` page (B6 §3.6) | Go to Boards |
| Open | other member, board context, tagged, no own guess row | `h2`, intro, fieldset of the course's lessons, Submit; no EXIF list, no "No camera settings" line | Submit guess |
| Nothing picked | Submit with no radio checked | alert "Pick a technique first."; focus moves to the first radio | pick one |
| Submitting | Submit with a pick | button text "Checking…", `aria-disabled`; radios stay enabled but a second Submit does nothing | wait |
| Revealed right | action `{ ok }`, guess is one of the tags | EXIF list; result: `CircleCheck` "Right."; "Your guess: *title*"; "Answer: *title*[, *title*]" | open an answer lesson |
| Revealed wrong | action `{ ok }`, guess not in the tags | EXIF list; result: `CircleX` "Not this time."; "Your guess: *title*"; "Answer: *title*[, *title*]" | open an answer lesson |
| Already guessed (reload) | own row exists | revealed right or wrong straight from the server; no fieldset at any time | open an answer lesson |
| Already guessed (race) | insert conflicts (guessed in another tab) | treated as success: refresh shows the stored guess, not this one | — |
| Guess on a removed lesson | stored slug no longer in the catalog | "Your guess: a lesson no longer in the course"; counted wrong unless the tag matches | — |
| Not guessable any more | insert refused by RLS (left, removed, tags changed) | alert (§5.3) + refresh; the page then shows `ShotGone` or the unavailable state | per alert |
| Error | `server_error`, `invalid` | alert (§5.3); pick kept; Submit enabled again | Submit guess |
| Signed out | `unauthenticated` | alert with a **Sign in** link | Sign in |
| Offline | `navigator.onLine` false or the fetch fails | alert (§5.3); pick kept | Submit guess |
| Guess read fails | the page's own-guess read throws | section renders in the Open state with no fieldset: intro replaced by "Couldn't load your guess." + link **Try again** (same URL); EXIF stays hidden | Try again |
| Loading | page navigation | existing lightbox load; the section is server-rendered with the page, no own skeleton | — |
| Closed Board | `boardStatus` closed | same as open: guessing stays available (§10, 4) | Submit guess |

Private vs shared: unchanged. The Guess never alters a Shot's visibility, and the intro says only the guesser sees
their guess.

## 4. Interactions

- **Pick:** native radios, one `name`. Arrow keys move and select within the group (browser behaviour); Tab enters the
  group on the checked radio, or the first when none is checked, and leaves to Submit.
- **Submit:** a `<form>` with a server action (`guessTechniqueAction({ shotId, technique })`, implementer names it). No
  optimistic reveal: the answer comes from the server. On `{ ok }` (or the conflict case) `router.refresh()` re-renders
  the page with the stored guess.
- **Focus after reveal:** the Submit button disappears, so focus moves to the section `h2` (`tabIndex={-1}`); the
  status region (§6) announces the result. Focus never lands on `<body>`.
- **Errors** clear on the next Submit. The `not_guessable` error also calls `router.refresh()`.
- **No undo, no second guess:** one guess per Shot per member (primary key); the revealed state has no controls
  except the answer links.
- **Answer links** go to each lesson page (`lessonHref`), so a wrong guess leads straight to the technique to practise.
- **Escape** keeps the existing lightbox behaviour (back to the wall); the section adds no key handling.
- **Motion:** none. The result replaces the form without transition; reduced motion needs nothing extra.

Keyboard path, laptop: Back → [photo has no stop] → radios (one stop) → Submit guess → [alert link] → existing chips and
Report. After reveal: `h2` (programmatic) → answer links → existing controls.

## 5. Copy

Constants in `src/domains/challenges/domain/guess-model.ts` as `GUESS_COPY` (key names are the implementer's call; the
strings are fixed). *Italics* are inserted values; lesson titles render as text.

### 5.1 Open

| Where | String |
|---|---|
| `h2` | Guess the technique |
| Intro | One guess. Only you see it. Camera settings show after you guess. |
| `legend` | Which technique is this shot about? |
| Option label | *lesson title* (catalog title, for example "Portrait", "Street ethics") |
| Submit / pending | Submit guess / Checking… |

### 5.2 Revealed

| Where | String |
|---|---|
| Verdict, right | Right. |
| Verdict, wrong | Not this time. |
| Guess line | Your guess: *lesson title* |
| Guess line, removed lesson | Your guess: a lesson no longer in the course |
| Answer line | Answer: *title* · two tags: Answer: *title*, *title* (each a link) |

### 5.3 Errors

| Error | String |
|---|---|
| nothing picked | Pick a technique first. |
| `not_guessable` | You can't guess on this shot any more. |
| `invalid`, `server_error` | Couldn't send your guess. Try again in a moment. |
| `unauthenticated` | You're signed out. Sign in, then try again. · link "Sign in" |
| offline | You're offline, so your guess wasn't sent. |
| guess read fails | Couldn't load your guess. · link "Try again" |

No counts, no guesser names, no error codes. The owner's view has no Guess copy at all.

## 6. Accessibility

- **Structure.** `<section aria-labelledby="<h2 id>">` → region "Guess the technique". The picker is
  `<fieldset><legend>` with native `<input type="radio">` inside `<label>`: the group role and arrow keys come from the
  platform, so no `role="radiogroup"` is added by hand.
- **Names.** Each radio is named by its lesson title. Submit: "Submit guess". Icons are `aria-hidden`; the verdict is
  words ("Right." / "Not this time."), never the icon or a colour alone.
- **Live region.** One `role="status"` wrapper exists in every state of the section (empty while open) and holds the
  result block, so the refresh that fills it is announced. A reload into the revealed state is not announced (static
  content). Errors are `role="alert"` lines.
- **Focus.** Global 2 px `--accent` ring, 2 px offset, on radios, Submit and links. Moves: nothing picked → first radio;
  reveal → `h2`.
- **Disabled.** Pending Submit uses `aria-disabled="true"`, never `disabled`.
- **Targets.** Option rows 48 px (phone) / 44 px; the whole row is the label, so the hit area is the row. Submit 48 /
  44 px. Answer links: inline text inside a 15 px line with 8 px vertical padding on the line, 44 px min height.
- **Reflow.** At 320 px and 200 % text: titles wrap inside the row, no horizontal scroll.

Contrast (tokens from `src/app/tokens.css`; no new pairs):

| Pair | Ink light | Vermilion light | Cobalt light | Dark (Ink / vermilion / cobalt) | Needs |
|---|---|---|---|---|---|
| `--fg` on `--bg` (legend, options, verdict, answer) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--muted` on `--bg` (intro) | 5.3:1 | same | same | 6.7:1 | 4.5:1 |
| `--bg` on `--accent` (Submit) | 18.9:1 | 5.1:1 | 7.1:1 | 18.9 / 6.65 / 6.85:1 | 4.5:1 |
| `--accent` radio dot and focus ring on `--bg` | 18.9:1 | 5.1:1 | 7.1:1 | 18.9 / 6.65 / 6.85:1 | 3:1 |

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-title`, `--font-body`. No new tokens; no green or
  red for right / wrong.
- **Icons** (`lucide-react`, stroke 1.75, `aria-hidden`): `CircleCheck`, `CircleX`, `AlertCircle`.
- **Reused:** `.h2`, `.empty`, `.exif` from `shots-ui.module.css`; `boards.module.css` `btn` / `primary` / `alert` /
  `srOnly`; `lessonHref` and catalog lesson titles from `@/domains/learning`.
- **Changed:**
  - `shots/ui/Lightbox.tsx` — two props: a slot rendered after the EXIF slot (the page passes `GuessTechnique`), and a
    flag that renders neither the EXIF list nor its empty line. Shots never imports challenges; the page composes.
  - `app/(app)/shots/[id]/page.tsx` — when `viewer: 'other'` and `model.back` is a Board wall: read the viewer's own
    guess, build the view through `guessView`, pass the slot and the flag.
- **New, pure:** `challenges/domain/guess-model.ts` — `GUESS_COPY`; `guessOptions(techniques, lessons)` → the lessons of
  the tags' course(s) in catalog order (unknown slugs dropped); `guessView({ viewer, boardContext, techniques, lessons,
  guess })` → `null` (unavailable) · `{ state: 'open', options }` · `{ state: 'revealed', correct, guessTitle, answer }`;
  `guessErrorCopy(error)`. The `open` value carries no technique slug of the answer and no EXIF.
- **New UI:** `challenges/ui/GuessTechnique.tsx` (client island: form, radios, pending, alert, status region, focus
  move), exported through `@/domains/challenges`.
- **New server:** `challenges/server/guess.ts` — authenticates, Zod-parses `{ shotId: uuid, technique: lesson slug }`,
  inserts into `technique_guesses` under RLS, maps the conflict to success and an RLS refusal to `not_guessable`.

## 8. Bans respected

- Emoji icons: none; Lucide only, verdict in words.
- Kicker or eyebrow labels: none; "Guess the technique" is a real `h2`, the intro sits under it.
- Breadcrumbs for wayfinding: unchanged lightbox Back link "Back to *board name*".
- Decorative monospace: none.
- Glass and backdrop blur: none.
- Gradient text: none.
- Craft floor: no modal or sheet for a task that needs no protected focus; no card around the section; no coloured side
  border on the result; no score, streak or count; errors name the problem and the recovery.

## 9. Test hooks

### Pure model

`tests/unit/challenges/guess-model.test.ts` (each positive with its negative; the Shot fixture comes from the shots
lightbox fixture, the lesson list from the catalog, per the Blueprint contract):

- `guessView` returns `null` for: owner; untagged; only unknown slugs; `boardContext` false. Returns `open` for a
  co-member's tagged board Shot with no guess, and the JSON of that value contains none of the tag slugs or titles
  outside `options` and no EXIF field.
- `guessOptions`: Genres tags → the ten Genres lessons in catalog order; slugs pass the `private.valid_techniques`
  pattern; duplicates and unknown slugs dropped.
- `revealed`: guess in the tags → `correct: true`; not in the tags → `false`; two tags → two answer items; a removed
  lesson guess → the §5.2 removed-lesson line.
- `guessErrorCopy` and `GUESS_COPY` equal §5.

### Accessible handles

No `data-testid` is needed; every hook is a role or text.

| Hook | Query |
|---|---|
| Section | `getByRole('region', { name: 'Guess the technique' })`; absent (`queryByRole` null) for the owner, an untagged Shot and a non-board `from` |
| Intro | text "One guess. Only you see it. Camera settings show after you guess." |
| Picker | `getByRole('group', { name: 'Which technique is this shot about?' })`; `getByRole('radio', { name: 'Portrait' })` |
| Submit | `getByRole('button', { name: 'Submit guess' })`; pending text "Checking…" with `aria-disabled="true"` |
| EXIF hidden | open state: `queryByText('Aperture')` and `queryByText('No camera settings were saved with this shot.')` null |
| EXIF revealed | revealed state: `getByText('Aperture')` (fixture with EXIF) |
| Result | `getByRole('status')` contains "Right." or "Not this time.", "Your guess: Street", "Answer: Portrait" |
| Answer link | `getByRole('link', { name: 'Portrait' })` href the lesson page |
| Reload | revealed state on first render; `queryByRole('group', { name: 'Which technique is this shot about?' })` null |
| Errors | `getByRole('alert')` with the §5.3 strings; signed out adds `getByRole('link', { name: 'Sign in' })` |
| Owner | on the owner's lightbox no text matching `/guess/i` |

Manual verifier checks: 390, 768 and 1440 px; light and dark with all three accents; keyboard only (arrows in the group,
focus to `h2` after reveal); a screen reader announces the result; view source in the open state shows no answer title
or EXIF value.

## 10. Open questions — Defaults chosen

The owner said "just go"; these defaults apply and can be overridden at PR review.

1. **Inline section, not a phone sheet.** The Blueprint's design field says "sheet (phone)", but the lightbox has no
   sheet and a modal for one radio choice breaks the craft floor. Default: the same inline section at every width.
2. **Choices are the whole course's lessons**, not the capstone's `covers` (one or two lessons would give the answer
   away). Alternative: every lesson in the curriculum (too long on a phone) or a fixed short list with decoys.
3. **Tags from two courses** (a Shot on two capstones): the options list both courses' lessons in course order, one
   flat group. Alternative: a fieldset per course.
4. **Guessing stays open on a closed Board.** The RLS helper does not check `closed_at`, and closing ends posting, not
   looking. Alternative: hide the picker once closed and show EXIF.
5. **Board context only.** Opened from Everyone or an assignment wall, the same Shot shows EXIF and no Guess, so a
   member can spoil it for themselves (DL-0047: game state, not privacy). Alternative: hide EXIF wherever the viewer
   could guess.
6. **Hidden state ships no answer** in the HTML. Cheap, and keeps view-source from spoiling; it is not access control.
7. **No green / red.** Right and wrong use words and Lucide icons in `--fg`; colour tokens for success / failure would
   be new tokens.
