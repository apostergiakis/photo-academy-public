# E3 Everyone tab, device filter and reports — design spec

## 1. Subtask and sources

- Blueprint: [261016e_community.md, E3](../../planning/completed/261016e_community.md), "Everyone tab, device filter
  and reports"; §4.2 Part B steps 2–5, Part D step 2, Part E steps 1–2, Part F; §4.3 gaps J7, J9, J10
- Mockup: [02-wall-lightbox-upload.html](../mockups/02-wall-lightbox-upload.html) "Laptop: assignment wall": the
  frame slots above the tabs, the "Everyone · 41" / "My shots · 2" tabs, the All / Camera / Phone segment, and the
  4-column grid with captions. Names in the captions are dropped (G2). The report dialog, the empty states, the
  other-viewer lightbox and the "no longer shared" page have no mockup. They follow the L6 lightbox and the L8 delete
  dialog.
- Specs extended, not restyled: [L6-wall-lightbox.md](L6-wall-lightbox.md), [E1-share-toggle.md](E1-share-toggle.md),
  [L8-my-shots.md](L8-my-shots.md) (delete dialog pattern), [L2-learn-pages.md](L2-learn-pages.md) (lesson rail and
  drill card)
- [PRD 06](../../prd/06-community.md) user stories 3–5; glossary: Shot, Shared, Wall, Drill, Assignment. E3 adds
  **Everyone** and **Report** to the glossary.
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

Owner gates applied (2026-10-16, not re-asked):

- **G2, anonymous.** No author name anywhere. The lightbox says "Shot by a member"; thumbs carry no name.
- **G4, fixed reasons.** `off_topic`, `personal_or_private`, `offensive`, `other`. The reporter never reads the
  report back, and the owner never learns who reported.
- **G5, confirmed here.** Own Shots are left out of Everyone; they are on My shots. Tab order follows mockup 02:
  Everyone first, then My shots, with the own frame slots above the tabs and unchanged.

Fixed decisions:

- Tabs and the device segment are plain links that change the URL query (`?view=everyone` or `?view=mine`, plus
  `&device=camera` or `&device=phone`). They work without JavaScript and survive a reload. They are not ARIA tabs.
- The report control follows the L8 `DeleteShot` pattern: a button that opens a native `<dialog>` with
  `showModal()`, holding a real `<form>` run through `useActionState`. Like Delete, it needs JavaScript to open.
- No optimistic updates. Every control shows the server's answer.

## 2. Layout

Mobile-first. The shell, breadcrumbs, `h1` sizes, frame slots and lightbox grid come from L2 and L6. Only what is
listed here changes.

### 2.1 Assignment page

DOM order: breadcrumbs → `h1` → objective → frame slots (with E1 badges) → progress line → posting line → brief and
body → **shots section** → pager.

The shots section replaces L6's "More shots" section. It sits where "More shots" was, after the brief, so the
shooting task stays above the inspiration (principle 1). The mockup's short brief is the objective, which still sits
above the slots.

Shots section, top to bottom:

1. `section id="wall"` with a visually hidden `h2` "Shots on this assignment".
2. Tab row: `nav` with two links, "Everyone · N" and "My shots · n". A 1 px `--line` rule runs under the row.
3. On Everyone only: the device segment (All · Camera · Phone), then the help line.
4. The grid, or the state that replaces it (§3).

| | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Section top | 32 px above the tab row | same | same |
| Tab row | two links, left-aligned, 4 px gap; each 44 px high, padding 0 10 px, 14 px text | same | same, 13 px text as in the mockup |
| Active tab | `--fg` text, weight 500, 2 px `--fg` bottom bar overlapping the rule | same | same |
| Inactive tab | `--muted` text, weight 400, no bar | same | same |
| Device segment | own row under the tabs, 12 px below the rule, left-aligned (it wraps, journey B3) | in the tab row, pushed right (`margin-left: auto`) | in the tab row, pushed right (mockup) |
| Segment item | 44 px high, padding 0 14 px, 13 px text; 1 px `--line` outer border, 8 px radius, items joined | same | same |
| Help line | 13 px / 1.45 `--muted`, 8 px under the segment row | 8 px under the tab row | same as tablet |
| Grid | 2 columns, 8 px gap | 3 columns, 10 px gap | 4 columns, 10 px gap (mockup) |
| Thumb | aspect 4 : 3, `object-fit: cover`, 6 px radius (L6) | same | same |
| Caption (Everyone) | 12 px `--muted`, tabular numbers, 5 px above, one line with ellipsis | same | same, 11.5 px as in the mockup |

On the active segment item the fill is `--fg` and the text is `--bg`, with weight 500. Inactive items have `--fg`
text on `--bg`, weight 400.

Captions show settings, not people. A camera Shot shows "f/11 · 1/250 s · 18 mm", dropping fields it does not have.
A phone Shot shows "Phone · 26 mm" (as in the mockup). A Shot with no settings shows "Camera" or "Phone". The
caption is the right-hand half of the mockup's caption; the left-hand name is gone.

My shots tab: the same grid, without captions, holding **every** own Shot on this assignment in posting order, with
the E1 share badges. The frame slots above stay as the summary.

### 2.2 Other-viewer lightbox (`/shots/<id>` for a Shot the viewer does not own)

L6 grid and sizes unchanged. DOM order:

Back link → `figure` → details: `h1` date → "Shot by a member" line → device line → EXIF `dl` → (E5 reaction chips
will go here) → "Try this drill" link → Report control.

Not rendered for another viewer: share switch, Self-check, Self-critique, Pairs, "Also on" and Delete shot.
"Also on" is dropped because lesson walls show only the viewer's own Shots, so those links would lead nowhere.

| | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| "Shot by a member" | 15 px `--fg`, 4 px under the `h1` | same | same, in the 320 px right column |
| "Try this drill" | text link, 15 px 500 `--fg` with underline, 20 px `ArrowRight` after it, 44 px min height, 20 px above | same | same |
| Report button | quiet text button: 18 px `Flag` + "Report", 14 px `--muted` text, 44 px high, 24 px above, 1 px `--line` rule above it | same | same, last in the column (where Delete sits for the owner) |
| Report result line | 13 px `--fg` with 16 px `Check`, replaces the button in place | same | same |

### 2.3 Report dialog

Reuses the L8 dialog surface (`styles.dialog`, `dialogBody`, `dialogActions`).

| | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Dialog | `width: calc(100% - 32px)`, centred, 12 px radius, 20 px padding, `--bg` fill, 1 px `--line` border | `max-width: 440px` | same as tablet |
| Title | `h2` Instrument Serif 24 px | same | same |
| Reasons | `fieldset` with a `legend` at 14 px 500; four radio rows, each 44 px min height, 20 px radio, 10 px gap, 15 px label | same | same |
| Privacy line | 13 px / 1.45 `--muted`, 12 px under the reasons | same | same |
| Message | `role="alert"` block, 14 px `--fg` with 16 px `AlertCircle`, above the buttons | same | same |
| Buttons | stacked, full width, 48 px: confirm on top visually, Cancel under it | side by side, right-aligned: Cancel then Report shot, 44 px | same as tablet |

Confirm is an Ink button (`--fg` fill, `--bg` text), not red. Reporting protects the community and destroys nothing.
DOM order is always Cancel then Report shot. The phone's visual stack uses `flex-direction: column-reverse`.

Backdrop: the L8 `::backdrop` rule (a flat tint, no blur).

### 2.4 Owner lightbox, reported own Shot (J7)

E1's share row with the E3 copy. The switch stays on and can only be turned **off** while the Shot is hidden (shipped;
turning it on is not offered), so "You can keep it private" is true. Under the help text, a 16 px `EyeOff`
and "Hidden from Everyone after a report." in 13 px `--fg`, then "An admin will look at it. You can keep it private
or delete it." in 13 px `--muted`. Delete shot is unchanged and enabled. The E1 thumbnail badge for a hidden Shot (a
static "Hidden" pill) is unchanged; only its visually hidden text changes (§5).

### 2.5 Lesson page: "See what friends shot (N)" (J9)

- **Drill card** (`PractiseStep`): one link for the card's drill, on its own line under "Open drill", 8 px gap.
  14 px 500 `--fg` with underline, 44 px min height. It shows at every width.
- **Rail** (`Assignments` list): under each assignment row whose N > 0, a second line holding the same link for that
  assignment, 13 px. On the laptop it is in the right rail; on phone and tablet it is in the stacked rail (L2).
- `href` is the assignment page with `?view=everyone#wall`, so the page lands on the tabs.
- **Hidden when N = 0** (decided): a link to an empty tab is a dead end. The assignment page's own empty state
  covers the zero case. Also hidden when the count cannot be read (it fails quietly) and when the lesson is hidden for
  the learner's gear (no drill card, L2).
- N counts Shots on the Everyone tab for that assignment as the viewer sees it: shared, not hidden, not their own.

### 2.6 "This shot is no longer shared" (J10)

Rendered by the lightbox route when `shotDetail` returns `null` for a signed-in viewer, with HTTP status 200 (shipped: it carries the Back link, which `notFound()` cannot, and the page is identical for every
Shot the viewer cannot read, so the status leaks nothing). It
uses the 4.3 not-found layout: one centred column, max 56ch, 64 px from the top on the laptop and tablet and 32 px on
the phone. It holds a 32 px `ImageOff` icon, the `h1`, one line in `--muted`, and one link.

## 3. States

### 3.1 Shots section on the assignment page

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Everyone, filled | default view, ≥ 1 Shot | tabs (Everyone active), segment (All active), help line, grid newest first with captions | open a Shot |
| Everyone, filtered | `device=camera` or `phone` | segment item active; grid shows only that device | open a Shot, or All |
| Everyone, empty | no Shot from others, filter All | help line, then "No one has shared a shot here yet." | none needed; the frame slots above stay the task |
| Everyone, empty for a filter | 0 Shots for `camera` or `phone`, but some exist | "No one has shared a camera shot here yet." (or phone) and a link "Show all" | Show all |
| My shots, filled | `view=mine`, ≥ 1 own Shot | tabs (My shots active), no segment, no help line, grid with E1 badges | open a Shot, share |
| My shots, empty | `view=mine`, 0 own Shots | "No shots yet. Tap an empty frame above to post one." | an empty frame slot |
| Loading | first load, or a tab or segment link | tab row and segment render at once; the grid area is a static skeleton of 4 tiles (2 on phone) at 4 : 3, `--line` fill, 6 px radius | none |
| Error | `everyoneWall` throws | in place of the grid: `AlertCircle` + "Couldn't load shots from friends." and a link "Try again" (same URL). The rest of the page renders | Try again |
| Image unavailable | a signed URL is null | L6 unavailable tile, still a link | open the lightbox |
| Offline | navigation without network | 4.6 offline page (no wall caching) | as 4.6 |
| Bad query | `view` or `device` is not an allowed value | treated as the default (Everyone, All); no error | — |
| `device` on My shots | `view=mine&device=…` | `device` is ignored | — |
| Count unreadable | the count query fails | the tab reads "Everyone" without " · N" | — |

The loading skeleton is a `<Suspense>` boundary around the grid, keyed on `view` and `device`, so a tab change shows
it without blanking the page.

### 3.2 Other-viewer lightbox

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Default | another user's shared, not-hidden Shot | §2.2 order, full or partial EXIF (L6 rules) | Try this drill |
| No EXIF | all five fields null | L6 line "No camera settings were saved with this shot." | Try this drill |
| Image unavailable | signing failed | L6 photo-area message and Reload | Reload |
| No assignment link | the Shot is on no assignment (reached from E7) | no "Try this drill"; Back goes to Learn | Back |
| Reported by me | report `reported` | the Report button becomes the result line "Reported. It's hidden while an admin looks." | Back |
| Loading, error, offline | as L6 | L6 skeleton, `error.tsx`, 4.6 | as L6 |

### 3.3 Report dialog

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Open | Report pressed | title, reasons (none chosen), privacy line, Cancel, Report shot | choose a reason |
| No reason chosen | Report shot with no radio checked | native `required` validation on the radio group; nothing is sent | choose a reason |
| Pending | submitted | buttons `disabled`, confirm reads "Reporting…", `aria-busy="true"`; Escape and backdrop clicks are ignored | wait |
| Done | action `reported` | dialog closes; the result line replaces the Report button (§3.2) | Back |
| Already reported | `already` (unique `23505`, reachable only if a Shot is un-hidden while its Report is open) | dialog closes; the result line reads the already-reported copy | Back |
| No longer on Everyone | `gone` (RLS `42501`: unshared, hidden or deleted since the page loaded, and also a repeat Report, because the first hid the Shot) | message in the dialog with the no-longer copy and a link "Back to Everyone" | Back to Everyone |
| Invalid | `invalid` (a forged or missing reason) | message "Choose a reason, then report." | choose a reason |
| Signed out | `unauthenticated` | message and a "Sign in" link (`/login`) | Sign in |
| Server error | `server_error` | message, buttons enabled again | Report shot again |
| Offline | `navigator.onLine` false on submit | not submitted; offline message | try again later |
| Reopened after an error | Cancel, then Report again | the stale message is cleared (as L8 `dismissed`) | — |

### 3.4 Owner of a reported Shot (J7)

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Hidden, lightbox | own Shot, `is_hidden = true` | switch on, can only be turned off; the hidden line and the next-steps line (§2.4) | Delete shot (or nothing) |
| Hidden, thumbnail | same, on a wall or the archive | E1 static pill "Hidden" with the new visually hidden text | open the Shot |
| Restored (E4) | admin sets `is_hidden = false` | back to E1 Shared | — |

### 3.5 Lesson link and the no-longer-shared page

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Link, N ≥ 1 | the count for that assignment is ≥ 1 | "See what friends shot (N)" | open Everyone |
| Link, N = 0 | no Shots from others | no link, no gap | — |
| Link, count failed | the query throws | no link (fails quietly; the lesson must render) | — |
| No longer shared, with `from` | unreadable id; `from` is an assignment wall href in the catalog | page §2.6 with "Back to *assignment title*" → its Everyone tab | Back |
| No longer shared, no `from` | unreadable id; `from` missing or not allowed | page §2.6 with "Go to Learn" | Go to Learn |

The page is the same for an unshared, hidden, deleted or never-existing id, so it never confirms that a private Shot
exists.

## 4. Interactions

- **Tabs and segment:** ordinary links. Tab hrefs are `?view=everyone#wall` and `?view=mine#wall`; the active device
  is not carried to My shots. Segment hrefs are `?view=everyone&device=camera#wall`, `…phone#wall` and
  `?view=everyone#wall` for All. The `#wall` hash keeps the tab row in view after the navigation. Focus stays on the
  link that was pressed (the same element re-renders with `aria-current`).
- **Open a Shot from Everyone:** thumb link `/shots/<id>?from=<encoded assignment href + ?view=everyone[&device=x]>`.
  `id="shot-<id>"` sits on the link. Back returns to `…#shot-<id>`, and `FocusFromHash` focuses that thumb (L6).
- **`from` allow-list:** the lightbox compares `from` without its query to the Shot's own wall hrefs (L6 rule). The
  query is then rebuilt only from allowed values (`view=everyone`, `device=camera` or `device=phone`), so no other
  text passes through. Without a valid `from`, Back for another viewer goes to the first assignment wall's Everyone
  tab, else to `/learn`.
- **Back label for another viewer:** "Back to *assignment title*". Escape goes to the same href (L6 `EscapeTo`).
- **Try this drill:** a link to the assignment page itself (no query, top of page), where the frame slots and Post
  shot are. For a Checkpoint or Capstone the words are "Try this assignment".
- **Report:**
  - Press Report: `showModal()`, then focus moves to the first radio (none is checked). Tab cycles inside the
    dialog; the page behind is inert (native modal).
  - Arrow keys move between radios and select (native group).
  - Report shot submits. A stray Enter never reports: with no reason checked, `required` blocks the submit.
  - Escape, Cancel or a backdrop click closes the dialog, unless pending. Focus returns to the Report button.
  - On `reported` or `already` the button is replaced, so focus moves to the result line (`tabIndex={-1}`), which
    is also a `role="status"` region.
  - New errors take focus on the `role="alert"` block, as L8 does.
- **After a report:** nothing else moves. The photo stays on screen (the signed URL is already issued); Back leads to
  an Everyone tab where the Shot is gone.
- **Owner, hidden Shot:** the switch can be turned off, not on. Delete shot works as in L8.
- **No undo** for a report. Only the admin can restore (E4); the privacy line says who sees it.
- **Motion:** none added. The dialog appears without animation; the global reduced-motion rule has nothing to
  remove.

## 5. Copy

The strings live in `src/domains/shots/domain/`: `EVERYONE_COPY` in `everyone.ts`, `REPORT_COPY` and the reason
labels in `report-reasons.ts`, and the changed hidden lines in `SHARING_COPY` (`sharing.ts`). Key names are
suggestions; the strings are fixed.

### 5.1 Assignment page

| Key | Where | String |
|---|---|---|
| `sectionHeading` | visually hidden `h2` | Shots on this assignment |
| `tabsLabel` | `nav` `aria-label` | Shots |
| `tabEveryone` | tab, with count | Everyone · *N* (without a count: Everyone) |
| `tabMine` | tab, with count | My shots · *n* |
| `deviceLabel` | segment list `aria-label` | Device |
| `deviceAll`, `deviceCamera`, `devicePhone` | segment items | All · Camera · Phone |
| `help` | Everyone help line | Shared by friends. Your shots are under My shots. |
| `empty` | Everyone, filter All, 0 | No one has shared a shot here yet. |
| `emptyCamera` | Everyone, camera, 0 | No one has shared a camera shot here yet. |
| `emptyPhone` | Everyone, phone, 0 | No one has shared a phone shot here yet. |
| `showAll` | link after a filtered empty line | Show all |
| `mineEmpty` | My shots, 0 | No shots yet. Tap an empty frame above to post one. |
| `error` | grid error | Couldn't load shots from friends. |
| `retry` | link after the error | Try again |
| Thumb link name (from `alt`) | Everyone thumb | Shot by a member, *date* |
| Caption | Everyone thumb | for example f/11 · 1/250 s · 18 mm, or Phone · 26 mm, or Camera (rules in §2.1) |

The My shots thumbs keep L6 names: "Shot *n*, *date*", in posting order.

### 5.2 Other-viewer lightbox

| Key | Where | String |
|---|---|---|
| `byMember` | line under the `h1` | Shot by a member |
| Photo `alt` | `img` | Shot by a member for *assignment title*, *date* (no wall: Shot by a member, *date*) |
| Back | link | Back to *assignment title* (fallback: Back to Learn) |
| `tryDrill` | link | Try this drill |
| `tryAssignment` | link, Checkpoint or Capstone | Try this assignment |
| `report` | button | Report |

### 5.3 Report dialog

| Key | Where | String |
|---|---|---|
| `title` | `h2` | Report this shot? |
| `legend` | `fieldset` legend | Why are you reporting it? |
| `off_topic` | radio label | It's off topic for this assignment |
| `personal_or_private` | radio label | It shows personal or private details |
| `offensive` | radio label | It's offensive |
| `other` | radio label | Something else |
| `privacy` | line under the reasons | Only the admin sees reports. The photographer isn't told who reported. |
| `cancel` | button | Cancel |
| `confirm` | button | Report shot |
| `pending` | button while pending | Reporting… |
| `done` | result line (the toast) | Reported. It's hidden while an admin looks. |
| `already` | result line | You've already reported this shot. An admin will look at it. |
| `notAvailable` | dialog message | This shot isn't on Everyone any more. |
| `backToEveryone` | link after `notAvailable` | Back to Everyone |
| `invalid` | dialog message | Choose a reason, then report. |
| `signedOut` | dialog message (E1 string) | You're signed out. Sign in and try again. |
| `signIn` | link | Sign in |
| `serverError` | dialog message | Couldn't send the report. Try again. |
| `offline` | dialog message (E1 string) | You're offline. Try again when you're back online. |

### 5.4 Owner, reported Shot (replaces the E1 hidden strings)

| Key | Where | String |
|---|---|---|
| `hiddenLine` | lightbox, under the help text | Hidden from Everyone after a report. |
| `hiddenNext` | lightbox, under `hiddenLine` | An admin will look at it. You can keep it private or delete it. |
| `nameHidden` | badge, visually hidden text after "Hidden" | Hidden from Everyone after a report |

### 5.5 Lesson link and no-longer-shared page

| Key | Where | String |
|---|---|---|
| `friendsLink` | drill card and rail | See what friends shot (*N*) |
| `goneTitle` | `h1` | This shot is no longer shared |
| `goneLine` | line under it | It may have been made private, hidden after a report, or deleted. |
| `goneBack` | link, valid `from` | Back to *assignment title* |
| `goneLearn` | link, no valid `from` | Go to Learn |
| Page title | `<title>` | This shot is no longer shared · Photo Academy |

No names, no reporter, no counts beyond N and the tab counts, no error codes, no apology words.

## 6. Accessibility

- **Shots section:** `<section aria-labelledby>` named "Shots on this assignment" (visually hidden `h2`). The tabs are
  `<nav aria-label="Shots">` holding a `<ul>` of two links. The active one has `aria-current="page"`. They are links,
  so there is no `role="tab"` and no arrow-key handling.
- **Segment:** `<ul role="list" aria-label="Device">` holding three links. The active one has `aria-current="true"`.
  The active state shows as the `--fg` fill and weight 500, and is announced through `aria-current`.
- **Help line:** a plain `p`, referenced by `aria-describedby` on the grid `ul`.
- **Grid:** a `<ul>` of `<li><figure>`. The link wraps the `img`, whose `alt` is the link name. The `figcaption`
  (settings) sits outside the link, so a link name never reads like a string of numbers.
- **Empty, error:** plain text, with the action link after it. The error icon is `aria-hidden`.
- **Lightbox, other viewer:** one `h1` (date). "Shot by a member" is a `p`. The EXIF `dl` is as L6. "Try this drill"
  is a link with a visible name; its arrow is `aria-hidden`. Report is a `<button type="button" aria-haspopup="dialog">`
  with the visible name "Report"; its icon is `aria-hidden`.
- **Report dialog:** native `<dialog>` with `aria-labelledby` (title) and `aria-describedby` (privacy line). Reasons are
  a `<fieldset>` with a `<legend>` and four `<input type="radio" name="reason" required>`, each inside its `<label>`.
  Messages are `role="alert"` with `tabIndex={-1}`. The result line after closing is `role="status"` with
  `aria-atomic="true"` and `tabIndex={-1}`.
- **Owner, hidden:** the switch keeps `aria-describedby` = help + hidden line + next-steps line, so the reason is read
  with the switch.
- **No-longer-shared page:** one `h1`, icon `aria-hidden`, one link.

Focus order:

- Assignment page: L6 order up to the body, then the Everyone tab → My shots tab → All → Camera → Phone → thumb links
  in grid order (or Show all, or Try again) → pager. On My shots: the tabs, then thumb links, each followed by its
  badge (E1).
- Lightbox, other viewer: shell → Back → Reload (image unavailable only) → Try this drill → Report.
- Report dialog: the radio group (one stop; initial focus) → the link in a message, when shown → Cancel → Report shot.
- Lesson page: the friends link follows "Open drill" in the drill card, and each rail link follows its assignment
  row.

Targets: tabs, segment items, radio rows, dialog buttons, Report, Try this drill and the friends links are all 44 px
or more in height at every width, and 44 px or more wide given their text and padding.

Not by colour alone: the active tab has a bar and weight, the active segment has a fill and weight, the hidden state
has an icon and words, and errors have an icon and words.

Visible focus: the global 2 px `--accent` ring with a 2 px offset on every link, button and radio. On a segment item
filled with `--fg`, the ring sits outside a 2 px `--bg` gap, so it never touches the fill.

Contrast (tokens from `src/app/tokens.css`; ratios as E1 §6):

| Pair | Ink light | Vermilion light | Cobalt light | Dark (all accents) | Needs |
|---|---|---|---|---|---|
| `--fg` on `--bg` (active tab, labels, dialog text, result line) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--muted` on `--bg` (inactive tab, help line, captions, Report, privacy line) | 5.3:1 | same | same | 6.7:1 | 4.5:1 |
| `--bg` on `--fg` (active segment, confirm button) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--fg` active-tab bar on `--bg` | 18.9:1 | same | same | 18.9:1 | 3:1 |
| `--accent` focus ring on `--bg` | 18.9:1 | 5.1:1 | 7.1:1 | 6.6–18.9:1 | 3:1 |
| `--muted` radio outline on `--bg` | 5.3:1 | same | same | 6.7:1 | 3:1 |

Checked radios use the native control with `accent-color: var(--accent)`: 5.1:1 or more in every accent and scheme.
The `--line` borders are never the only cue.

Reduced motion: nothing animates.

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-title`, `--font-body`. No new tokens and no
  hard-coded colours. The backdrop tint is the L8 `::backdrop` rule, reused.
- **Icons** (`lucide-react`, stroke 1.75): `Flag` (Report), `ArrowRight` (Try this drill), `Check` (result line),
  `EyeOff` (hidden), `AlertCircle` (errors), `ImageOff` (unavailable, no longer shared). `Flag` and `ArrowRight` are
  new to the shots context; both are Lucide line icons from the approved set.
- **New** (`src/domains/shots/`):
  - `domain/everyone.ts`: `EVERYONE_COPY`, `parseWallView(searchParams)` → `{ view, device }` with defaults,
    `wallViewHref(view, device)`, and `settingsCaption(shot)`.
  - `domain/report-reasons.ts`: the four reasons, their labels, `REPORT_COPY` and `reportMessage(outcome)`.
  - `ui/EveryoneTabs.tsx` (server): the tab `nav` with counts.
  - `ui/DeviceFilter.tsx` (server): the segment links.
  - `ui/EveryoneWall.tsx` (server): the grid with captions, the help line and the empty and error states.
  - `ui/ReportControl.tsx` (client): the button, the dialog and the result line.
  - `ui/ShotGone.tsx` (server): the no-longer-shared page body.
- **Changed:**
  - `domain/lightbox-model.ts`: `viewer: 'owner' | 'other'`; for `other`, Back to the Everyone tab, no `alsoOn`, no
    `selfCheck`, plus `tryHref` and the assignment kind.
  - `ui/Lightbox.tsx`: branches on `viewer`.
  - `domain/sharing.ts`: the §5.4 strings.
  - `ui/ShareSwitch.tsx`: the next-steps line.
  - The assignment route composes the section in place of "More shots".
  - `learning/ui/PractiseStep` and `AssignmentList` take an optional `friends: Record<slug, { href, count }>`. The
    lesson route builds it from `everyoneCount`, so learning never imports shots.
  - The lightbox route renders `ShotGone` instead of `notFound()` for a signed-in viewer.
- **Reused:** `ThumbGrid` and the E1 badge (My shots tab), the L6 thumb and unavailable tile, `FocusFromHash`,
  `EscapeTo`, the L8 dialog styles and `dismissed` pattern, `.srOnly`, the 4.3 not-found layout.

## 8. Bans respected

- Emoji icons: none. Lucide `Flag`, `ArrowRight`, `Check`, `EyeOff`, `AlertCircle`, `ImageOff` only.
- Kicker or eyebrow labels: none. The tabs are navigation, and "Shot by a member" sits under the `h1`, not above it.
- Breadcrumbs: unchanged on the assignment page. The lightbox keeps the L6 Back link.
- Decorative monospace: none. Captions use Inter tabular figures.
- Glass, backdrop blur, gradient text: none. The dialog backdrop is a flat tint without blur.
- No author names, no reporter identity, no reaction counts (G2, G4, PRD 06 out of scope).
- Craft floor: the modal is earned (a deliberate, consequential action that hides a Shot for everyone). No cards around
  thumbs, no spinner (skeleton, then the "Reporting…" label), no coloured side borders on messages, no red for a
  non-destructive confirm, and errors name the problem and the recovery.

## 9. Test hooks

Unit tests:

- `tests/unit/shots/everyone-wall.test.ts`: `parseWallView` defaults and allow-list; `wallViewHref` output;
  `settingsCaption` for camera, phone and none; `EVERYONE_COPY` holds §5.1 verbatim.
- `tests/unit/shots/report-reasons.test.ts`: exactly the four G4 keys in order, labels as §5.3, and `reportMessage`
  for each outcome.
- `tests/unit/shots/lightbox-model.test.ts`: for `other`, no `alsoOn`, no `selfCheck`, Back to the Everyone tab
  (an allowed device kept, a forged query dropped), fallback `/learn`.

| Hook | Query |
|---|---|
| Shots section | `getByRole('region', { name: 'Shots on this assignment' })`, element `id="wall"` |
| Tabs | `within(getByRole('navigation', { name: 'Shots' })).getByRole('link', { name: /^Everyone/ })` and `{ name: /^My shots/ }`; the active one has `aria-current="page"` |
| Tab hrefs | Everyone link `href` ends `?view=everyone#wall`; My shots `?view=mine#wall` |
| Segment | `within(getByRole('list', { name: 'Device' })).getByRole('link', { name: 'All' })`, `'Camera'`, `'Phone'`; the active one has `aria-current="true"`; absent when `view=mine` |
| Help line | text "Shared by friends. Your shots are under My shots." |
| Everyone thumbs | `getAllByRole('link', { name: /^Shot by a member, / })`; no own Shot's `shot-<id>` inside the grid |
| Captions | text "Phone · 26 mm" (fixture); no profile or username text anywhere in the section |
| Everyone empty | text "No one has shared a shot here yet." |
| Filtered empty | text "No one has shared a phone shot here yet."; `getByRole('link', { name: 'Show all' })` |
| My shots empty | text "No shots yet. Tap an empty frame above to post one." |
| Grid error | text "Couldn't load shots from friends."; `getByRole('link', { name: 'Try again' })` |
| Other lightbox | text "Shot by a member"; `getByRole('img', { name: /^Shot by a member/ })` |
| Owner-only absent | for another viewer: `queryByRole('switch')`, `queryByRole('button', { name: 'Delete shot' })`, `queryByRole('list', { name: 'Self-check' })` and `queryByText(/^Also on/)` are all null |
| Try this drill | `getByRole('link', { name: 'Try this drill' })`, `href` is the assignment path with no query |
| Back | `getByRole('link', { name: /^Back to / })`, `href` contains `view=everyone` and ends `#shot-<id>` |
| Report button | `getByRole('button', { name: 'Report' })` with `aria-haspopup="dialog"` |
| Report dialog | `getByRole('dialog', { name: 'Report this shot?' })`; its description is the privacy line |
| Reasons | `within(dialog).getByRole('group', { name: 'Why are you reporting it?' })`; `getAllByRole('radio')` count 4, none checked on open, the first focused; radio names as §5.3 |
| Dialog buttons | `getByRole('button', { name: 'Cancel' })`; `getByRole('button', { name: 'Report shot' })` |
| Report done | `getByRole('status')` text "Reported. It's hidden while an admin looks."; the Report button is gone |
| Already reported | `getByRole('status')` text "You've already reported this shot. An admin will look at it." |
| Dialog errors | `within(dialog).getByRole('alert')` text equals a §5.3 message |
| Owner hidden | `getByRole('switch', { name: 'Share to Everyone' })` on, and only turning it off is offered; description contains "Hidden from Everyone after a report." and "You can keep it private or delete it." |
| Friends link | `within(getByRole('region', { name: 'Now practise it' })).getByRole('link', { name: 'See what friends shot (1)' })`; in the rail `within(getByRole('region', { name: 'Assignments' }))`; `href` ends `?view=everyone#wall`; absent when the count is 0 |
| No longer shared | status 200; `getByRole('heading', { level: 1, name: 'This shot is no longer shared' })`; `getByRole('link', { name: /^Back to / })` or `{ name: 'Go to Learn' }` |

## 10. Open questions

Defaults are applied; the owner may override them at PR review.

1. **Owner unshare while hidden.** Decided (owner "just go", 2026-10-17): the switch allows turning sharing off only
   while hidden, so a restore keeps the Shot private and "You can keep it private" is true. The Blueprint said
   "disabled"; see [DL-0038](../../ai-methodology/decision-log.md).
2. **Shots section position.** It sits after the brief body (where L6 put "More shots"), not directly under the frame
   slots as in the mockup's short page. That keeps the shooting task first on the phone. The owner should confirm.
3. **My shots tab content.** It lists every own Shot on the assignment, so the filled frame slots appear twice (as
   slots and in the grid). This matches the mockup's "My shots · 2". The alternative is to list only the extras.
4. **Tab counts and size.** "Everyone · N" counts all devices, whichever segment item is active. There is no
   pagination: the grid lists every Shot. Revisit when an assignment passes about 60 shared Shots.
5. **Report without JavaScript.** As with L8's Delete, the dialog needs JavaScript to open. A no-JS fallback
   (`?report` rendering an open dialog server-side) would add about 40 lines. Not built by default.
6. **"Personal or private" label.** "It shows personal or private details" is broad on purpose, to cover faces,
   number plates and addresses. The owner may want an example in the label.
