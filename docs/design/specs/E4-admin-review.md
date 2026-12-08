# E4 Admin review: restore or remove — design spec

## 1. Subtask and sources

- Blueprint: [261016e_community.md, E4](../../planning/completed/261016e_community.md), "Admin review: restore or
  remove"; §4 Part E steps 3–4 and Part F; §4.3 gap J11 (open-report count on the admin's Me link)
- Owner gates applied (2026-10-16, not re-asked): **G1 = remove from Everyone**. The Shot stays hidden, its owner
  keeps it privately and can still delete it; nothing is destroyed. **G7**: the owner makes themselves admin by SQL
  after merge; until then nobody sees any of this.
- No mockup. The queue follows the nearest approved screens:
  - [05-learn-home-me.html](../mockups/05-learn-home-me.html) "Laptop: Me": the section box for the Me link
  - [L8-my-shots.md](L8-my-shots.md): the archive page shape, the confirm dialog, and the `error.tsx`/`loading.tsx` pattern
  - [E3-everyone-wall.md](E3-everyone-wall.md): the report reasons, the dialog surface, and the result line
  - [L6-wall-lightbox.md](L6-wall-lightbox.md): the thumb and unavailable tile, and the date format
  - [E2-share-by-default.md](E2-share-by-default.md): the two-column Me grid
- [PRD 06](../../prd/06-community.md) story 6; glossary: Shot, Report, Everyone, admin
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

Fixed decisions:

- One native `<dialog>` confirm per action, using the L8 `DeleteShot` pattern (`showModal()`, a real `<form>`,
  `useActionState`). It needs JavaScript to open, like Delete and Report.
- No optimistic removal. A row leaves the list only after the server says `ok`.
- **The thumbnail does not open the lightbox** (decided, §10.1). The queue shows the Shot uncropped, at the
  thumbnail's own size.

## 2. Layout

Mobile-first. The shell, `h1` sizes and breadcrumbs come from 4.3 and L2. Only what is listed here is new.

### 2.1 Me (`/me`), admin only

There is a new **Admin box** that uses the 4.4 section box: a 1 px `--line` border, 14 px radius, 14 px padding
(18 px from 768 px) and the Me box width. It holds:

1. `h2` "Admin", styled like the Sharing and Storage headings
2. One row, 44 px min height. On the left is the link: a 18 px `Flag` icon, then the link text, 15 px 500 `--fg`
   with an underline. On the right, only when N = 0, "No open reports" in 13 px `--muted`.

Placement (DOM order = visual order = focus order):

- **Laptop (≥ 1024 px):** in the right column, after the Sharing/Storage box and before Log out. It uses the column's
  existing gap.
- **Tablet and phone:** one column, so the box comes after the Sharing/Storage box and before Log out.

Non-admins get nothing: no box, no gap, no disabled stub. The route renders the box only when `isAdmin()` is true.

### 2.2 Queue (`/admin/reports`)

DOM order: breadcrumbs → `h1` → lead → count line → status line (after an action) → list, or the empty block.

| | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Breadcrumbs | "Me › Review reports" (both crumbs show) | same | same |
| `h1` | 4.3 page title | same | same |
| Lead | `.lead` (15 px `--muted`, 56ch), 8 px under `h1` | 16 px | same |
| Count line | 14 px `--muted` tabular, 4 px under the lead | same | same |
| Status line | 14 px `--fg`, 16 px `Check`, 16 px above the list | same | same |
| List | `ul`, 24 px below; rows separated by 1 px `--line` rules, 20 px vertical padding per row; no cards | same | same, max width 880 px |
| Row | stacked: image, then details, then actions | two columns: image 240 px, details beside it (16 px gap); actions under the details | image 320 px, details 20 px gap; actions under the details |
| Image | full row width, at most 400 px; `object-fit: contain`, no fill behind it, 6 px radius; height follows the image (no crop) | 240 px wide | 320 px wide |
| Count heading | `h2`, Inter 16 px 600, tabular, 12 px under the image | at the top of the details | same |
| First reported | 13 px `--muted`, 2 px under the `h2` | same | same |
| Reasons | `ul`, 8 px below; one reason per line, 14 px `--fg`; the count follows the label in tabular figures | same | same |
| Actions | stacked, full width, 48 px, 8 px gap: Restore, then Remove from Everyone | one row, left-aligned, 8 px gap, 44 px, auto width | same |
| Action button | the `.button` style from `page.module.css` (1 px `--muted` border, 10 px radius, 15 px 500 `--fg`), with an 18 px icon | same | same |

Both actions look the same. Neither is primary, so the screen does not nudge the admin toward one outcome.

The image is never cropped: a cropped thumb could hide the detail the Report is about. The source is the 400 px
thumbnail, so the image never grows beyond 400 CSS px.

No horizontal scroll from 320 px.

### 2.3 Confirm dialogs

These reuse the L8/E3 dialog surface (`styles.dialog`, `dialogBody`, `dialogActions`, the flat `::backdrop`):

- **Width:** `min(400px, 100% - 32px)`
- **Title:** an `h2` in Instrument Serif, 24 px
- **Body:** 15 px / 1.5, then the privacy line in 13 px `--muted`, then the message block
- **Buttons, phone:** stacked, full width, 48 px. The confirm button is on top visually (`column-reverse`), Cancel
  under it.
- **Buttons, from 768 px:** one row, right-aligned: Cancel, then the confirm button. 44 px high.

The confirm button is the Ink primary (`--fg` fill, `--bg` text) for both actions. Neither one destroys anything (G1).

## 3. States

### 3.1 Me Admin box

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Not admin | `isAdmin()` false, or it failed | nothing | — |
| Open reports | admin, N ≥ 1 | "Review reports (N)" | open the queue |
| None open | admin, N = 0 | "Review reports" and "No open reports" | open the queue (optional) |
| Count failed | admin, the count query throws | "Review reports" with no count and no "No open reports" | open the queue |

N is the number of **Shots** with at least one open Report, which is the number of rows the queue will show
(§10.2). It comes from the admin's RLS-gated read of `reports`.

### 3.2 Queue page

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Not admin | `isAdmin()` false, or signed out | the app's normal 404 (`notFound()`); the proxy handles signed out | — |
| Default | ≥ 1 Shot with open Reports | lead, count line, rows with the oldest first report first | Restore, or Remove from Everyone |
| Empty | 0 open Reports | lead, then "No open reports." and "When a member reports a shot, it shows here." with a link "Back to Me"; no count line | Back to Me |
| Image unavailable | the signed thumb URL is null | L6 unavailable tile (`ImageOff`, "Image unavailable") at 4 : 3 in the image slot, not a link; details and actions unchanged | Restore or Remove (the admin can still decide, or reload) |
| Loading | first load | `admin/reports/loading.tsx`, static, `--line` fill: crumb bar, `h1` bar 200 × 32 px, lead bar, 3 skeleton rows (image block 4 : 3 at the row's image width plus three bars) | none |
| Error | `reportQueue` throws | `admin/reports/error.tsx`: `h1` "Couldn't load reports", one line, button "Try again" (`reset()`), link "Back to Me" | Try again |
| Offline | navigation without network | 4.6 offline page | as 4.6 |
| After an action | action `ok` | the row is gone (revalidated); the status line shows the §5.2 result; the count line updates; if that was the last row, the empty block shows under the status line | — |

### 3.3 Confirm dialog (both actions)

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Open | Restore or Remove from Everyone pressed | title, body, privacy line, Cancel, confirm; focus on Cancel | Cancel or confirm |
| Pending | confirm pressed | confirm reads "Restoring…" or "Removing…"; both buttons disabled; `aria-busy="true"`; Escape and backdrop clicks ignored | wait |
| `ok` | the RPC succeeded | dialog closes; §3.2 After an action | — |
| `gone` | the Shot is no longer shared or no longer exists | message and the link "Update the list" (`/admin/reports`) | Update the list |
| `not_admin` | RPC `42501` (admin status removed, or session lost) | generic message; buttons enabled | Cancel (a reload then gives the 404) |
| `invalid` | a forged `shotId` or `action` | generic message; buttons enabled | Cancel |
| `error` | anything else | retry message; buttons enabled | confirm again |
| Offline | `navigator.onLine` false on submit | not sent; offline message | Cancel |
| Reopened | Cancel, then open again | stale message cleared (L8 `dismissed`) | — |

Private vs shared: the queue only ever lists shared Shots (`shots: admin reads shared`). A Shot its owner made private
while it was reported drops out of the queue on the next load; acting on a stale row gives `gone`.

## 4. Interactions

- **Me link:** an ordinary link to `/admin/reports`.
- **Open a dialog:** `showModal()`, and focus moves to Cancel (`autoFocus`, the safe default, as L8). Tab stays
  inside the dialog; the page behind is inert.
- **Close:** Cancel, Escape or a backdrop click, except while pending. The native `<dialog>` returns focus to the
  button that opened it.
- **Confirm:** submits hidden `shotId` and `action` (`restored` or `removed`) to `resolveShotReports`.
- **`ok`:** the dialog closes, the server revalidates `/admin/reports`, and the row unmounts. Focus moves to the
  status line (`tabIndex={-1}`, `role="status"`), because the button that opened the dialog no longer exists.
  - **Implementation note:** the status must survive its row unmounting. Hold the action state in the list-level
    client component (`ReportQueue`), with one dialog that is told which Shot and action it is confirming. Do not
    keep it in a per-row component.
- **Errors:** the message renders in the dialog's `role="alert"` block, which takes focus (L8).
- **The image:** not interactive. No link, no zoom (§10.1).
- **No undo** in E4:
  - A wrongful Remove has no recovery in the UI. The owner can still delete the Shot, and a new Report flow cannot
    reopen it.
  - The Remove dialog says the decision is final for Everyone.
  - A wrongful Restore can be reported again by any member.
- **Motion:** none added. Reduced motion needs nothing.

## 5. Copy

The strings live in `src/domains/shots/domain/admin-review.ts` as `ADMIN_REVIEW_COPY` and `reviewMessage(state)`.
Reason labels are reused from `REPORT_REASONS` in `report-reasons.ts`. The key names are suggestions; the strings are
fixed. Dates use the L6 format (for example "17 October 2026"). Numbers are singular for 1.

### 5.1 Me

| Key | Where | String |
|---|---|---|
| `adminHeading` | Admin box `h2` | Admin |
| `meLink` | link, N ≥ 1 | Review reports (*N*) |
| `meLinkPlain` | link, N = 0 or count failed | Review reports |
| `meNone` | beside the link, N = 0 | No open reports |

### 5.2 Queue page

| Key | Where | String |
|---|---|---|
| Page title | `<title>` | Review reports · Photo Academy |
| Crumbs | breadcrumbs | Me › Review reports |
| `title` | `h1` | Review reports |
| `lead` | under `h1` | Reported shots are hidden from Everyone until you decide. You see the reasons, never who reported. |
| `count` | count line | 1 shot to review · *n* shots to review |
| `listLabel` | `ul` `aria-label` | Reported shots |
| `reportCount` | row `h2` | 1 report · *n* reports |
| `firstReported` | under the `h2` | First reported *date* |
| `reasonsLabel` | reasons `ul` `aria-label` | Reasons |
| Reason line | each reason with ≥ 1 open Report, in `REPORT_REASONS` order | *label* · *count* (for example "It's offensive · 2") |
| Image `alt` | row image | Reported shot, first reported *date* |
| `restore` | row button | Restore |
| `remove` | row button | Remove from Everyone |
| `empty` | empty block | No open reports. |
| `emptyNext` | empty block | When a member reports a shot, it shows here. |
| `backToMe` | link (empty, error) | Back to Me |
| `restored` | status line after `ok` restore | Shot restored. It's back on Everyone. |
| `removed` | status line after `ok` remove | Shot removed from Everyone. The photographer still has it in My shots. |
| Error page | `error.tsx` | Couldn't load reports · Something went wrong loading the reports. Try again, or go back to Me. · Try again · Back to Me |

### 5.3 Dialogs

| Key | Where | String |
|---|---|---|
| `restoreTitle` | `h2` | Restore this shot? |
| `restoreBody` | body | It goes back on Everyone for every member, and its reports are closed. |
| `removeTitle` | `h2` | Remove this shot from Everyone? |
| `removeBody` | body | It stays off Everyone and its reports are closed. The photographer keeps it in My shots and can still delete it. Nothing is deleted. |
| `privacy` | line under the body, both dialogs | The photographer isn't told who reported. |
| `cancel` | button | Cancel |
| `restoreConfirm` | confirm button | Restore shot |
| `removeConfirm` | confirm button | Remove from Everyone |
| `restorePending` | confirm while pending | Restoring… |
| `removePending` | confirm while pending | Removing… |
| `gone` | message | This shot is no longer shared, so there's nothing to review. |
| `updateList` | link after `gone` | Update the list |
| `notAllowed` | message for `not_admin` and `invalid` | Couldn't review this shot. Reload the page and try again. |
| `serverError` | message for `error` | Couldn't save your decision. Try again. |
| `offline` | message (E1 string) | You're offline. Try again when you're back online. |

The UI shows no reporter, no owner name, no error codes and no apology words. Counts on screen are real Report counts
only.

## 6. Accessibility

- **Me:** the Admin box is a `<section aria-labelledby>` (region "Admin"). The link has a visible name; the `Flag`
  icon is `aria-hidden`. "No open reports" is plain text beside the link, not part of its name.
- **Queue structure:**
  - One `h1`, and breadcrumbs as `<nav aria-label="Breadcrumb">` (the existing `Breadcrumbs`).
  - The list is `<ul aria-label="Reported shots">`. Each row is an `<li aria-labelledby>` pointing at its `h2`.
  - The reasons are `<ul aria-label="Reasons">`.
  - Each action button has `aria-describedby`, pointing at its row's `h2` and the First reported line. The button
    names stay "Restore" and "Remove from Everyone" (visible text), and screen readers hear which row they act on.
  - Both buttons have `aria-haspopup="dialog"`, and their icons are `aria-hidden`.
- **Image:** the `alt` is from §5.2. The unavailable tile uses the L6 visually hidden text: "*alt*, image
  unavailable".
- **Status line:** `role="status"`, `aria-atomic="true"`, `tabIndex={-1}`. It always renders as an empty status
  region, so it is announced when filled.
- **Dialogs:** native `<dialog>` with `aria-labelledby` (title) and `aria-describedby` (body + privacy line). Messages
  are `role="alert"` with `tabIndex={-1}`.
- **Focus order:**
  - Me: … Sharing/Storage box → Review reports → Log out.
  - Queue: shell → breadcrumb "Me" → for each row, Restore → Remove from Everyone. On the empty page: shell → Me
    crumb → Back to Me.
  - Dialog: Cancel (initial) → confirm → the message link, when shown.
  - After `ok`: the status line. After Cancel or Escape: the button that opened the dialog.
- **Targets:** the Me link row, the row buttons, the dialog buttons, Back to Me, Update the list and the crumbs are all
  44 px or more high (48 px stacked on phone). Inline links get padding up to 44 px.
- **Not by colour alone:** results and errors have an icon and words; the two actions are told apart by words.
- **Focus ring:** the global 2 px `--accent` ring with a 2 px offset, including inside the dialog and on the Ink
  confirm button (outside a 2 px `--bg` gap).
- **Reduced motion:** nothing animates; the skeleton is static.

Contrast (tokens from `src/app/tokens.css`; ratios as E3 §6):

| Pair | Ink light | Vermilion light | Cobalt light | Dark (all accents) | Needs |
|---|---|---|---|---|---|
| `--fg` on `--bg` (links, `h2`, reasons, status, dialog text, row buttons) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--muted` on `--bg` (lead, count, first reported, "No open reports", privacy line) | 5.3:1 | same | same | 6.7:1 | 4.5:1 |
| `--bg` on `--fg` (confirm buttons) | 18.9:1 | same | same | 18.9:1 | 4.5:1 |
| `--muted` row button border on `--bg` | 5.3:1 | same | same | 6.7:1 | 3:1 |
| `--accent` focus ring on `--bg` | 18.9:1 | 5.1:1 | 7.1:1 | 6.6–18.9:1 | 3:1 |

`--line` (row rules, box and dialog borders, skeleton) is never the only cue.

## 7. Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-title`, `--font-body`. No new tokens and no
  hard-coded colours.
- **Icons** (`lucide-react`, stroke 1.75): `Flag` (Me link), `RotateCcw` (Restore), `EyeOff` (Remove from Everyone),
  `Check` (status), `AlertCircle` (dialog messages), `ImageOff` (unavailable). `RotateCcw` is new to the app; it is a
  Lucide line icon from the approved set.
- **New** (`src/domains/shots/`):
  - `domain/admin-review.ts`: `ADMIN_REVIEW_COPY`, `reviewMessage(state)`, and the count and reason-line formatters
  - `ui/ReportQueue.tsx` (client): the list, the status line, and one shared confirm dialog
  - `ui/ReviewReportsLink.tsx` (server): the Me Admin box. It takes the count, or `null` when the count failed.
  - Routes: `src/app/(app)/admin/reports/{page,loading,error}.tsx`
- **Changed:** the Me page renders `ReviewReportsLink` when `isAdmin()` (identity) is true, with the shots count.
  Identity never imports shots; the route composes the two.
- **Reused:**
  - `Breadcrumbs` (`@/domains/learning`)
  - the L6 unavailable tile markup
  - the L8/E3 dialog styles and the `dismissed` pattern
  - `page.module.css` `.button` and `.lead`, the 4.4 section box, and `.srOnly`
  - `REPORT_REASONS` labels

## 8. Bans respected

- Emoji icons: none; Lucide only.
- Kicker or eyebrow labels: none. "Admin" is the box's `h2`; the page has breadcrumbs, not a label above the `h1`.
- Breadcrumbs: "Me › Review reports" for wayfinding.
- Decorative monospace: none; counts use Inter tabular figures.
- Glass, backdrop blur, gradient text: none; the backdrop is the flat L8 tint.
- No reporter identity and no owner name anywhere (G4, G2).
- Craft floor:
  - The modal is earned: the decision changes what every member sees.
  - No cards; rows are separated by hairlines.
  - No hero metric: the count is a line, and the Me link carries N in its text.
  - No coloured side borders on messages, and no red for a non-destructive confirm.
  - No spinner; the skeleton and the pending label cover loading.
  - Errors name the problem and the recovery.

## 9. Test hooks

Unit (`tests/unit/shots/admin-review.test.ts`):

- `ADMIN_REVIEW_COPY` holds §5 verbatim.
- `reviewMessage` maps each result (table below).
- The count formatters give "1 shot to review", "3 shots to review", "1 report" and "2 reports".
- The reason lines follow `REPORT_REASONS` order and leave out reasons with 0 Reports.

Result → message mapping (`resolveShotReports` result → what the UI shows):

| Result | Tone | Where | Text | Link |
|---|---|---|---|---|
| `{ status: 'ok', action: 'restored' }` | success | status line | Shot restored. It's back on Everyone. | — |
| `{ status: 'ok', action: 'removed' }` | success | status line | Shot removed from Everyone. The photographer still has it in My shots. | — |
| `not_admin` | error | dialog alert | Couldn't review this shot. Reload the page and try again. | — |
| `gone` | error | dialog alert | This shot is no longer shared, so there's nothing to review. | Update the list → `/admin/reports` |
| `invalid` | error | dialog alert | Couldn't review this shot. Reload the page and try again. | — |
| `error` | error | dialog alert | Couldn't save your decision. Try again. | — |
| `offline` (client only) | error | dialog alert | You're offline. Try again when you're back online. | — |

| Hook | Query |
|---|---|
| Me Admin box | `getByRole('region', { name: 'Admin' })`; absent for a non-admin (`queryByRole('region', { name: 'Admin' })` is null and `queryByRole('link', { name: /^Review reports/ })` is null) |
| Me link | `getByRole('link', { name: 'Review reports (2)' })`, `href` `/admin/reports`; at N = 0, `{ name: 'Review reports' }` plus text "No open reports"; count failed: `{ name: 'Review reports' }` and no "No open reports" |
| Non-admin route | `/admin/reports` gives the app's 404 page and status |
| Queue heading | `getByRole('heading', { level: 1, name: 'Review reports' })` |
| Breadcrumbs | `within(getByRole('navigation', { name: 'Breadcrumb' })).getByRole('link', { name: 'Me' })` |
| List | `getByRole('list', { name: 'Reported shots' })`; rows `getAllByRole('listitem', { name: /reports?$/ })` |
| Row heading | `within(row).getByRole('heading', { level: 2, name: '2 reports' })` |
| First reported | `within(row).getByText(/^First reported \d{1,2} \w+ \d{4}$/)` |
| Reasons | `within(row).getByRole('list', { name: 'Reasons' })` with text "It's offensive · 2"; no reporter username anywhere on the page |
| Image | `within(row).getByRole('img', { name: /^Reported shot, first reported / })`; not inside a link |
| Row buttons | `within(row).getByRole('button', { name: 'Restore' })`, `{ name: 'Remove from Everyone' }`, both `aria-haspopup="dialog"` |
| Restore dialog | `getByRole('dialog', { name: 'Restore this shot?' })`; focused `getByRole('button', { name: 'Cancel' })`; confirm `within(dialog).getByRole('button', { name: 'Restore shot' })`; description contains "The photographer isn't told who reported." |
| Remove dialog | `getByRole('dialog', { name: 'Remove this shot from Everyone?' })`; confirm `within(dialog).getByRole('button', { name: 'Remove from Everyone' })`; description contains "Nothing is deleted." |
| Pending | `within(dialog).getByRole('button', { name: 'Restoring…' })` or `'Removing…'`, disabled |
| Dialog messages | `within(dialog).getByRole('alert')` text equals the mapping above; `gone` adds `getByRole('link', { name: 'Update the list' })` |
| Status after `ok` | `getByRole('status')` text equals the mapping above, and it has focus; the row is gone from the list |
| Empty | text "No open reports." and "When a member reports a shot, it shows here."; `getByRole('link', { name: 'Back to Me' })` |
| Count line | text "1 shot to review" / "3 shots to review" |
| Error page | `getByRole('heading', { level: 1, name: "Couldn't load reports" })`; `getByRole('button', { name: 'Try again' })` |
| Unavailable image | `within(row).getByText('Image unavailable')`; the row's buttons still enabled |

## 10. Open questions

Defaults are applied; the owner may override them at PR review.

1. **Thumbnail opens the lightbox? Decided: no.**
   - The other-viewer lightbox (E3) is built for a member. It shows Report, "Try this drill" and a Back link to
     Everyone. For an admin on a hidden Shot those are wrong or dead ends.
   - Its `from` allow-list cannot return to `/admin/reports` without changing `lightboxModel`.
   - The queue shows the 400 px thumbnail uncropped instead, which is enough to judge most Reports.
   - If the owner finds it too small to judge (for example, reading a number plate), the follow-up is a "View full
     size" link to an admin lightbox variant. That is about 40 lines plus a `from` rule.
2. **What the Me count counts. Decided: Shots awaiting review**, not individual Reports, so the number matches the
   rows the admin will see. J11's example ("Review reports (1)" after one Report) holds either way.
3. **Queue order. Decided: oldest first report first.** That Shot has been hidden longest, so a wrongful hide is
   fixed soonest.
4. **No undo after Remove.** After a Remove there is no "Removed shots" list to restore from, which is YAGNI for one
   admin. If the owner wants one, it needs a query on resolved Reports and a second list.
5. **`invalid` and `not_admin` share one message.** Neither happens in normal use (a forged form, or admin status
   removed mid-session). A reload then shows the true state (the 404, or the list).
