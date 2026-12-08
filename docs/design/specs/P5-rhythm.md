# P5 Rhythm dots on My shots — design spec

## 1. Subtask and sources

- Blueprint: [261016f_progress.md, P5](../../planning/completed/261016f_progress.md), "Rhythm dots on My shots"; §3 Learner journey ("Phone: first shots" step 5, "Laptop" step 1, "Rhythm over weeks"). Gates (owner-approved 2026-10-16): G3 rhythm on My shots plus one line on Learn home under the Continue card; G4 rolling 7-day windows by `created_at` ([DL-0025](../../ai-methodology/decision-log.md)).
- [PRD 07](../../prd/07-progress.md) user story 4 and [§Copy rule](../../prd/07-progress.md#copy-rule): no streaks, no loss framing, no countdowns, no comparison; zero reads "Ready when you are".
- Prior specs extended, not restyled: [L8-my-shots.md](L8-my-shots.md) (archive order, count line, `.link`, skeleton), [P3-shot-pairs.md](P3-shot-pairs.md) (reserved slot: `h1` → count → [P5] → [P4] → Pairs; pick mode). L7 Continue card (`learning/ui/ContinueCard.tsx`, `app/(app)/_components/up-next.tsx`).
- Mockup: [05-learn-home-me.html](../mockups/05-learn-home-me.html) "Laptop: Learn home". The quiet one-line `.small` text under the `h1` is the nearest kin (a line, no card). No mockup shows dots.
- [visual-direction.md](../visual-direction.md); `.agents/skills/ui-implementation/SKILL.md`; craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied).

Fixed decisions: server component, no client JS; nothing stored; no new token, icon set or dependency.

## 2. Layout

The rhythm is one line: four dots, 10 px gap, then the text. No card, border or fill.

| Part | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Dots | four 10 × 10 px circles, 6 px apart, oldest left to newest right; filled: `--fg` fill; empty: 1.5 px `--muted` ring, no fill | same | same |
| Text | Inter 14 px 500 `--fg`, tabular figures, one line (wraps under the dots only below 320 px) | same | same |
| Zero link | after the text, separated by " · ", L8 `.link` style (underlined `--fg`), padded to 44 px high | same | same |

**My shots (`/shots`).** DOM order: `h1` "My shots" → count line → **rhythm** (16 px below the count) → P4 "A year ago" (when present) → P3 Pairs → filter form → grid. Rhythm is always first under the count; P4 lands after it. Not rendered in pick mode (`?pairWith=`, a focused task) or on the empty archive (0 shots; L8's "Post your first shot" already teaches the step). Filters do not change it.

**Learn home (`/learn`).** DOM order: `h1` → resume line → Continue card → **rhythm line** → Bookmarks → Courses. 12 px below the card, 32 px above the next section (the card's bottom margin gives way). With no Continue card, it sits where the card would. With count 1–4 the whole line is one link to `/shots` with a `ChevronRight` 16 px after the text; at zero it is text plus the Up next link.

Nothing collapses between breakpoints; on laptop the line stays left-aligned at its natural width (no stretched hit area).

## 3. States

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Some weeks | count 1–4 | matching dots filled; "*N* of the last 4 weeks" | Learn home: open My shots; My shots: none |
| Zero, next exists | count 0, L7 `nextUp` returns an assignment | four empty dots; "Ready when you are" · link "Up next: *title*" | open the next assignment |
| Zero, nothing next | count 0, `nextUp` null or its read failed | four empty dots; "Ready when you are", no link | none |
| Read failed | rhythm query throws | nothing; the page renders without it (logged, no alert) | as the page |
| Pick mode, empty archive | `?pairWith=` valid, or 0 own shots | nothing on My shots | as P3, L8 |
| Loading | navigation | My shots skeleton gains one static `--line` bar 160 × 14 px under the count bar; Learn home skeleton unchanged | none |
| Offline | navigation without network | 4.6 offline page | as 4.6 |

Private vs shared: rhythm reads only the owner's shots (owner filter plus RLS) and is never shown to anyone else. Sharing a shot does not change it.

## 4. Interactions

- **Learn home, count 1–4:** one `<a href="/shots">` around dots and text. Hover underlines the text (3 px offset). Enter opens My shots.
- **Zero link:** `<a href={next.href}>`, the same href as the Continue card's Open button (L7 `nextUp`). The route passes it; `Rhythm` never computes it.
- **My shots, count 1–4:** plain text, not a link (the learner is already there).
- **Data:** each route calls `myRhythm()` from the `shots` index with `.catch(() => null)`. The zero link comes from the request-cached `loadUpNext` (`up-next.tsx`), which the sidebar already calls, so no extra query. `LearnHomeView` and `ArchiveView` each gain a `rhythm?: ReactNode` slot; `learning` never imports `shots`.
- **Focus:** nothing moves focus. No optimistic updates, no undo (read-only).
- **Motion:** none; dots do not animate on fill. Reduced motion needs nothing.

## 5. Copy

Final strings in `RHYTHM_COPY` and `rhythmLabel(count)` in `shots/domain/rhythm.ts`. "weeks" stays plural for every N because it counts the 4, not N ("1 of the last 4 weeks" is fixed). No celebratory variant at 4.

| Where | String |
|---|---|
| count 1–4 | 1 of the last 4 weeks · 2 of the last 4 weeks · 3 of the last 4 weeks · 4 of the last 4 weeks |
| count 0 | Ready when you are |
| Zero link | Up next: *assignment title* (e.g. `Up next: Leading lines`) |
| Learn home link, hidden suffix | `, My shots` (visually hidden, so the name is "2 of the last 4 weeks, My shots") |

Never used: streak, missed, broke, lose, don't, behind, keep up, days left, any other learner's number.

## 6. Accessibility

- **Read once:** the dot group is `<span aria-hidden="true">`; the text is the only thing read. No `role="img"`, no per-dot labels, no live region (full page renders).
- **Element:** a `<p>` on My shots and on Learn home at zero; on Learn home at 1–4, a `<p>` holding the single link. No landmark, no heading (it is a line, not a section).
- **Names:** Learn home link "*N* of the last 4 weeks, My shots"; zero link "Up next: *title*". `ChevronRight` is `aria-hidden`.
- **Focus order, Learn home:** … Continue card links → rhythm link (or Up next link) → Bookmarks → Courses. **My shots:** shell → Up next link (zero only) → Pairs → filter form → grid.
- **Focus ring:** global 2 px `--accent`, 2 px offset, around the whole link.
- **Targets:** both links `inline-flex`, min-height 44 px.
- **Not by colour alone:** filled vs ringed shape plus the words; filled is never only a colour change.

| Pair | Light | Dark | Needs |
|---|---|---|---|
| `--fg` on `--bg` (text, filled dot, links) | 18.9:1 | 18.9:1 | 4.5:1 |
| `--muted` ring on `--bg` (empty dot, decorative) | 5.3:1 | 6.7:1 | 3:1 |
| Focus ring `--accent`, Ink · vermilion · cobalt | 18.9 · 5.12 · 7.06:1 | 18.9 · 6.65 · 6.85:1 | 3:1 |

Accents never colour the dots, so the three accents change only the focus ring.

## 7. Tokens and components

- **Tokens:** `--fg`, `--muted`, `--bg`, `--line` (skeleton), `--accent` (focus), `--font-body`. No new tokens.
- **Icons** (`lucide-react`, stroke 1.75, `aria-hidden`): `ChevronRight` (Learn home link only).
- **New:** `shots/ui/Rhythm.tsx`, server component. Props: `weeks: readonly [boolean, boolean, boolean, boolean]` (oldest first), `count: 0 | 1 | 2 | 3 | 4`, `href?: string` (when set and count ≥ 1, the line links there; Learn home passes `/shots`), `next?: { href: string; title: string } | null` (zero link; omitted or null means no link). Styles in `shots/ui/rhythm.module.css`.
- **Changed:** `ArchiveView` and `LearnHomeView` take `rhythm?: ReactNode`; `shots/loading.tsx` gains one bar; both routes compose it.
- **Reused:** L8 `.link`, `.srOnly`, `loadUpNext`.

## 8. Bans respected

- Emoji icons: none; one Lucide chevron.
- Kicker or eyebrow labels: none; no "Rhythm" or "This month" label above the line.
- Breadcrumbs: not needed; both pages are top-level tabs.
- Decorative monospace: none; Inter tabular figures.
- Glass, blur, gradient text: none.
- Craft floor: no hero metric, no progress ring or bar, no card, no streak number, no colour-only state.

## 9. Test hooks

| Hook | Query |
|---|---|
| Text 1–4 | `getByText('2 of the last 4 weeks')` (exact, one match per page) |
| Zero | `getByText('Ready when you are')` |
| Dots | the `[aria-hidden="true"]` group holds four `span[data-filled]`; the `data-filled="true"` count equals N, in window order oldest first |
| Read once | `getByText('Ready when you are')` resolves to one node; the dot group has no text and no accessible name |
| Learn home link | `getByRole('link', { name: '2 of the last 4 weeks, My shots' })` href `/shots` |
| Zero link | `getByRole('link', { name: 'Up next: Leading lines' })` href equals the Continue card's Open href; absent (`queryByRole('link', { name: /^Up next:/ })` null) when `next` is null |
| My shots, not a link | `queryByRole('link', { name: /of the last 4 weeks/ })` null on `/shots` |
| Hidden | `queryByText(/of the last 4 weeks/)` and `queryByText('Ready when you are')` both null in pick mode, on the empty archive, and when `myRhythm` rejects |

Unit tests pin `rhythmLabel(0..4)` to §5 and reject the §5 "Never used" words in every `RHYTHM_COPY` string.

## 10. Open questions

Defaults applied; the owner may override at PR review. All three defaults were accepted (owner "just go", 2026-10-17).

1. **Duplicate link on Learn home at zero.** "Up next: *title*" repeats the Continue card's Open button right above it, as G3 asks. Alternative: zero on Learn home reads "Ready when you are" with no link.
2. **Empty archive.** Rhythm is hidden at 0 shots so L8's "Post your first shot" is the only next step. Alternative: show "Ready when you are" above it too.
3. **Chevron.** `ChevronRight` marks the Learn home line as a link; drop it if it reads as a row control.
