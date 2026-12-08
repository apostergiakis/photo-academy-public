# V1 Lesson figures, tables, list markers and reading time — design spec

## 1. Subtask and sources

- Blueprint: `docs/planning/completed/261016b_lesson-visuals.md` §1 Constraints, §3 Mechanism, §4 V1 (on branch
  `docs/lesson-visuals-blueprint`, not yet on this branch)
- Decision: `docs/adr/0023-lesson-images-free-licence.md` (same branch): credit rules, licence list, "cropped" note
- Base spec: [L2-learn-pages.md](L2-learn-pages.md) (lesson page layout, `.prose` body, reading time, contrast table)
- [visual-direction.md](../visual-direction.md): C1 Editorial, Ink default, photos first, bans
- Mockups: none show a lesson figure or table. The nearest approved screen is the L2 lesson page (mockup
  [01-navigation.html](../mockups/01-navigation.html) option A lesson header); this spec extends its reading column
  and restyles nothing else.
- Code read: `src/domains/learning/ui/{Markdown.tsx,views.tsx,learn.module.css}`,
  `src/domains/learning/domain/page-model.ts`, `src/app/tokens.css`
- [PRODUCT.md](../../../PRODUCT.md) principles 1 and 2; [glossary](../../engineering/glossary.md) (Shot is the
  learner's upload, so lesson images are never called Shots; on-screen word is "Photo" or "Diagram")
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

Scope: lesson bodies only. Assignment and gear tip bodies get the list fix and table style, but never figures
(images there render nothing, §3).

## 2. Layout

Everything lives inside the existing `.prose` reading column (max 65ch; 16 px phone, 17 px from 768 px). No new
grid areas, no new breakpoints.

### Figure

```text
<figure class="figure">               (not inside a <p>)
  <img src width height alt loading="lazy" decoding="async">
  <figcaption>
    <p class="figCaption">caption</p>
    <p class="figCredit">Photo: author, source, licence[, cropped]</p>
  </figcaption>
</figure>
```

| | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Figure width | full width of the prose column (about 358 px) | full prose column, max 65ch | full prose column (about 600 px at 17 px), never wider |
| Portrait photo (height > width) | full column (cap has no effect) | max 28rem wide, left-aligned | max 28rem wide, left-aligned |
| Margin | 24 px above and below | 32 px | 32 px |
| Caption gap | 8 px below the image | same | same |

- **Image box:** `display: block; max-width: 100%; height: auto`. The `width` and `height` attributes come from the
  `figures` entry (not from Markdown), so the browser reserves the exact aspect ratio before the file loads: no
  layout shift. Square corners (magazine print), no border, no shadow, no filter in dark mode.
- **Placeholder while loading:** `background: var(--line)` on `.webp` images, filling the reserved box. Not on
  `.svg` (a transparent diagram would show the grey through it). No fade-in, no shimmer.
- **Portrait cap:** the renderer adds `.figurePortrait` when the entry's `height > width`; the cap stops a 2:3 photo
  from filling a whole laptop screen (600 × 900 px) and pushing the text away. The caption is capped with it.
- **No edge-to-edge bleed on phone:** the figure stays inside the shell padding like the text, so the photo lines up
  with the paragraph it illustrates.
- **Paragraph unwrap:** Markdown wraps a lone image in `<p>`. A `<figure>` inside `<p>` is invalid HTML (the browser
  splits it, and React reports a nesting error), so a paragraph whose only child is an image renders its child
  without the `<p>` (`components.p`). See Open question 2 for an image inside a sentence.

### Caption and credit

| Line | Type | Colour | Notes |
|---|---|---|---|
| Caption | Inter 14 px / 1.5, 400 | `--fg` | the teaching point ("what to notice"), so full contrast |
| Credit | Inter 13 px / 1.5, 400 | `--muted` | its own line, 2 px below the caption |
| Credit links | inherit size and colour, underlined, offset 3 px | `--muted`; hover `--fg` | underline is the link cue, not colour |

Caption and credit wrap to the figure width; `overflow-wrap: anywhere` (inherited from `.prose`) keeps long author
names from overflowing at 320 px.

### Tables (GFM, via remark-gfm)

No scroll wrapper, so no `components.table`: react-markdown's bare `<table>` is styled directly.

| | Phone (< 768 px) | Tablet and laptop (≥ 768 px) |
|---|---|---|
| Layout | `width: 100%; table-layout: fixed` (equal columns; text wraps inside cells, so the page never scrolls sideways, even at 320 px) | `width: 100%; table-layout: auto` (columns sized by content) |
| Type | Inter 14 px / 1.45 | 15 px / 1.5 |
| Cell padding | 8 px top and bottom, 8 px right, 0 left on the first column | 10 px top and bottom, 16 px right, 0 left on the first column |
| Header row | Inter 600, `--fg`, left-aligned, bottom rule 1 px `--fg` | same |
| Body rows | 400, `--fg`, top-aligned, bottom rule 1 px `--line` (none on the last row) | same |
| Margin | 0 0 24 px | 0 0 32 px |

- No vertical borders, no zebra fill, no background, no rounded box: hairlines only, like the course rows.
- Numerals: `font-variant-numeric: tabular-nums lining-nums` (tabular is global; lining keeps f/2.8 and f/16
  aligned).
- No `<caption>`: lessons introduce a table in the sentence before it (both existing tables do). The header row
  (`<th>` in `<thead>`) carries the column names.
- Why no scroll wrapper: a scrolling region must be focusable and named (axe `scrollable-region-focusable`), which
  would add a tab stop that does nothing on most widths. Fixed layout on phone guarantees reflow instead; the cost is
  equal-width columns on phone. Authoring rule (Open question 5): at most 4 columns, short cells.

### List markers

Applies to every Markdown container: `.prose` (lesson and assignment bodies) and `.tipBody` (gear tip).

| Rule | Value |
|---|---|
| `ul` | `list-style: disc`, padding-left 24 px (existing) |
| `ol` | `list-style: decimal`, padding-left 24 px |
| Nested `ul` inside `li` | `list-style: circle`, margin 4 px 0 0 |
| Nested `ol` inside `li` | `list-style: lower-alpha`, margin 4 px 0 0 |
| Item spacing | 4 px between `li` |
| `li::marker` | `color: var(--muted)`; numbers tabular |

- Mechanism: the `.prose ul/ol` and `.tipBody ul/ol` rules set `list-style` explicitly. They have the same specificity
  as the `.lessonGrid ul/ol` and `.page ul/ol` reset and come later in the file, so they win; no `!important`.
- Navigation lists (`.crumbs`, `.compact`, course rows, lesson outline, frame slots, assignment lists) are outside
  `.prose`/`.tipBody` and keep `list-style: none`.
- **`.selfCheck` `!important`:** not made redundant, because the self-check list sits outside `.prose` and the
  `.page ol` reset (0,1,1) still beats `.selfCheck` (0,1,0). Remove both `!important`s by writing the selector as
  `.page .selfCheck` (0,2,0). Visual result unchanged.

### Reading time label

Unchanged position and style (L2: 13 px `--muted` under the `h1`; under each lesson title on the course page). Only
the number's source changes (computed, §4).

## 3. States

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Figure, default | body image with an allowed `src` and a matching `figures` entry | photo, caption, credit line | read on |
| Figure, loading | file not yet fetched (lazy, below the fold) | `--line` box at the exact aspect ratio; caption and credit already visible | none |
| Figure, load failed | network drop or file error after render | the reserved box with the browser's alt text in 14 px `--fg` (`img` sets `color` and `font-size`); caption and credit stay | none (reload) |
| Figure, cropped | `credit.modified: cropped` | credit ends ", cropped" | n/a |
| Figure, original | `credit.licence: original` | "Photo: original, taken for this lesson" or "Diagram: original, made for this lesson"; no links | n/a |
| Figure, portrait | entry `height > width` | as default, capped at 28rem from 768 px | n/a |
| **Image rejected** | external URL, a path in another course, any path not matching `/lessons/<this course>/<name>.webp` or `.svg`, no `figures` entry, empty alt, or any image in an assignment or gear tip | **nothing at all**: no `<img>`, no `<figure>`, no placeholder box, no broken-image icon, no empty `<p>`, no message. The surrounding text flows as if the line were absent. The content check fails the build first; this is defence in depth. | n/a |
| Credit link not https | a `credit` URL that is not `https://` (the check should already refuse it) | that segment renders as plain text, no link | n/a |
| Table | GFM table in the body | styled table (§2) | read |
| Lists | `ul`/`ol` in the body or tip | disc / decimal markers | read |
| Reading time, short | computed minutes = 1 (short or empty body) | "1 min read" | n/a |
| Dark scheme | `data-scheme="dark"` or system dark | tokens switch; photos unchanged; placeholder follows `--line` | n/a |
| Offline | navigation without network | 4.6 offline page (lessons are not cached); unchanged by V1 | as 4.6 |
| Reduced motion | `prefers-reduced-motion` | identical: V1 adds no motion | n/a |

Not applicable: empty state (a lesson without figures is the L2 page), private vs shared Shot (lesson images are not
Shots), optimistic updates and undo (nothing is written).

## 4. Interactions

- Figures are not interactive: no lightbox, no zoom, no tap action (Blueprint §5 cuts them). Pinch-zoom of the page
  still works.
- **Credit links** open in the **same tab** (no `target`). Reason: no "opens in a new tab" warning is needed, and
  Back restores the lesson's scroll position. Every credit link has `rel="noopener noreferrer"` (Blueprint security
  note; `noreferrer` also keeps the lesson URL from reaching the photo site). Only `https://` URLs become links.
- Focus: credit links join the body's tab order where the figure sits (L2 order: links inside the body, in DOM
  order). Global focus ring: 2 px `--accent`, 2 px offset.
- Reading time: computed on the server per request by `readingMinutes(body)`; no client code.
  `max(1, round(words / 200 + 0.2 × images + 0.5 × embed blocks))`; until V2 every embed block counts as a demo.

## 5. Copy

Credit line pattern (segments joined by ", "; brackets are optional segments):

```text
<Label>: <author>, <source site>, <licence name>[, cropped]
```

- `<Label>` is "Photo" for a `.webp` file and "Diagram" for an `.svg` file.
- `<author>` links to `author_url`; `<source site>` links to `source_url`; `<licence name>` links to `licence_url`.
- `, cropped` is plain text, only when `modified: cropped`. `resized` and `none` add nothing (ADR 0023: resizing is a
  technical change).
- No final full stop.

| `licence` | Source site name | Licence name (link text) | Example |
|---|---|---|---|
| `unsplash` | Unsplash | Unsplash License | Photo: Jane Doe, Unsplash, Unsplash License |
| `pexels` | Pexels | Pexels License | Photo: Jane Doe, Pexels, Pexels License |
| `cc0` | Wikimedia Commons | CC0 1.0 | Photo: Jane Doe, Wikimedia Commons, CC0 1.0 |
| `pdm` | Wikimedia Commons | Public Domain Mark 1.0 | Photo: Jane Doe, Wikimedia Commons, Public Domain Mark 1.0 |
| `cc-by-4.0` | Wikimedia Commons | CC BY 4.0 | Photo: Jane Doe, Wikimedia Commons, CC BY 4.0, cropped |
| `original` | none | none | Photo: original, taken for this lesson · Diagram: original, made for this lesson |

- "License" keeps the US spelling: it is the proper name Unsplash and Pexels give their licences.
- Source site names come from the licence enum (ADR 0023 ties each licence to one site), not from content.
- `original` renders no links, even if URLs are present.
- Caption, alt text and author names come from content; the UI hard-codes none of them.
- Reading time: "*N* min read" for every N, including **"1 min read"** ("min" is an abbreviation, no plural form).
  Examples: "1 min read", "6 min read".
- No new error or empty copy: rejected images and failed loads show no message (§3).

## 6. Accessibility

- **Semantics:** `<figure>` (role figure) whose accessible name is its `<figcaption>`; the `<img>` inside has role img
  named by its alt. Caption and credit are two `<p>` inside the figcaption.
- **Alt text required.** Empty or missing alt fails the content check and the renderer renders nothing (§3); a lesson
  photo is never decorative (`alt=""` is not allowed for figures). Alt describes what the photo shows; the caption
  says what to notice, so the two do not repeat each other (authoring note for `content-authoring`).
- **Link names:** each credit link is named by its visible text (author name, source site, licence name). With two
  figures on a page, "Unsplash" can appear twice with different targets; the figure's caption gives each link its
  context (WCAG 2.4.4, link purpose in context).
- **Targets:** credit links are inline text links in a line of text, so the WCAG 2.5.8 inline exception applies, as for
  L2 body links.
- **Not by colour alone:** credit links are underlined; table headers are bold and ruled; list markers are shapes or
  numbers.
- **Tables:** native `<table>`, `<thead>`, `<th>`; no `display` change on table elements (that drops table semantics in
  some screen readers). Reflow: fixed layout below 768 px keeps the page free of horizontal scroll at 320 px.
- **Focus order** (lesson page, unchanged from L2): shell → breadcrumbs → drawer or outline column → body links,
  including credit links in DOM order → tip links → assignment links.
- **Reduced motion:** no motion added.
- **Loading:** `loading="lazy"` and `decoding="async"` change nothing for assistive tech; the alt is present from the
  first render.

Contrast (tokens from `src/app/tokens.css`; accent affects only the focus ring):

| Pair | Light (all accents) | Dark (all accents) | Needs |
|---|---|---|---|
| Caption `--fg` on `--bg` | 18.9:1 | 18.9:1 | 4.5:1 |
| Credit text and links `--muted` on `--bg` | 5.3:1 | 6.7:1 | 4.5:1 |
| Table text and header rule `--fg` on `--bg` | 18.9:1 | 18.9:1 | 4.5:1 text, 3:1 rule |
| List markers `--muted` on `--bg` | 5.3:1 | 6.7:1 | 4.5:1 (numbers are text) |
| Failed-load alt text `--fg` on the `--line` placeholder | about 14.7:1 | about 13.6:1 | 4.5:1 |
| Focus ring `--accent` on `--bg` | Ink 18.9:1, vermilion 5.1:1, cobalt 7.1:1 | 6.6–6.9:1 | 3:1 |

`--muted` is not used for the failed-load alt text: on the light placeholder it is about 4.2:1 and fails. `--line`
row rules are never the only cue.

## 7. Tokens and components

- **Tokens used:** `--bg`, `--fg`, `--muted`, `--line`, `--accent` (focus ring only), `--font-body`. No new tokens,
  no hard-coded colours.
- **Icons:** none added.
- **Components:**
  - `Markdown` (existing, `src/domains/learning/ui/Markdown.tsx`): gains `remarkPlugins: [remarkGfm]`, an optional
    `figures` prop, `components.img` (figure or nothing) and `components.p` (unwrap a lone image). `urlTransform`
    unchanged for links.
  - `LessonFigure` (new, server, same folder, internal, not exported from the index): the `<figure>` with image,
    caption and credit line. One file; the licence → names map lives next to it or in `domain/` as a pure constant.
  - `LessonView` (existing): passes the lesson's `figures`. `GearTip` and `AssignmentBrief` pass none.
- **CSS** (`learn.module.css`): `.figure`, `.figurePortrait`, `.figCaption`, `.figCredit`, `.prose table/th/td`,
  `.prose ul/ol` and `.tipBody ul/ol` list rules, `.page .selfCheck` without `!important`. The existing `.prose img`
  rule is replaced by `.figure img`.

## 8. Bans respected

- Emoji icons: none; no icons added.
- Kicker or eyebrow labels: none. "Photo:" and "Diagram:" are run-in labels inside the credit line, like L2's "Rule:".
- Decorative monospace: none; tables use Inter with tabular numerals.
- Glass and backdrop blur: none.
- Gradient text: none.
- Breadcrumbs for wayfinding: unchanged from L2.
- Craft floor: no card around figures or tables, no coloured side border, no shadow, no modal or lightbox, no spinner
  (reserved box instead), no grey text under 4.5:1 (failed-load alt uses `--fg`), table numerals themed (tabular,
  lining). No brand colour fill behind images: the placeholder is the neutral `--line`.

## 9. Test hooks

### Unit (render to static markup, `tests/unit/learning/markdown.test.ts`)

| Case | Assert |
|---|---|
| Allowed image with entry | HTML contains one `<figure`, `<img` with `src="/lessons/<course>/<name>.webp"`, `width="1600"`, `height="1067"`, `loading="lazy"`, `decoding="async"`, `alt="<alt>"`; `<figcaption` containing the caption and "Photo: " |
| Credit links | `<a href="<author_url>" rel="noopener noreferrer">Jane Doe</a>`, likewise source site and licence name; no `target=` |
| Licence names | one case per enum value: credit text equals the §5 example |
| Cropped | credit ends with ", cropped"; `resized` and `none` do not |
| Original | "Photo: original, taken for this lesson" (`.webp`) and "Diagram: original, made for this lesson" (`.svg`); no `<a` in the figcaption |
| Non-https credit URL | that segment has no `<a` |
| Not in a paragraph | no `<p><figure` in the output |
| Rejected: external URL | no `<img`, no `<figure`, no `<p></p>` |
| Rejected: other course, no entry, empty alt, no `figures` prop | same as above |
| Table | `<table>`, `<thead>`, `<th>` present for a GFM table |
| Portrait | `height > width` entry adds the portrait class |

### Domain (`reading-time.test.ts`, `learn-page-model.test.ts`)

- `readingLabel` equals "1 min read" for a 233-word body and an empty body; "6 min read" for 1,000 words, two
  figures and one embed.

### Rendered (verifier at 390 px and 1440 px; VE later)

| Hook | Query |
|---|---|
| Figure | `getByRole('figure', { name: /The rails pull the eye/ })` |
| Photo | `within(figure).getByRole('img', { name: '<alt text>' })` |
| Credit | `within(figure).getByText(/^Photo: /)` |
| Credit links | `within(figure).getByRole('link', { name: '<author>' })`, `{ name: 'Unsplash' }`, `{ name: 'Unsplash License' }` |
| Table | `getByRole('table')`; `getByRole('columnheader', { name: 'f-number' })` (aperture lesson) |
| List markers | computed `list-style-type` of a `.prose ul` is `disc`, of a `.prose ol` is `decimal`; the list inside `getByRole('navigation', { name: 'Course outline' })` is `none` |
| Reading time | text "*N* min read" under the `h1` |
| No sideways scroll | `document.documentElement.scrollWidth <= innerWidth` at 390 px on the aperture lesson |

## 10. Open questions

Defaults below are applied in this spec; the owner may override at PR review.

1. **Credit fields required for every licence?** ADR 0023 says every photo is credited with author, source site and a
   licence link, but the Blueprint's check rules require `author`, `source_url` and `licence_url` only for
   `cc-by-4.0`. Default: the schema requires `author`, `author_url`, `source_url` and `licence_url` (all `https://`)
   for every licence except `original`; the renderer still omits a missing segment rather than printing a blank.
2. **Image inside a sentence** (`text ![alt](…) text`). A figure cannot sit inside a paragraph. The Blueprint has no
   rule. Default: the renderer renders nothing for an image that is not alone in its paragraph, and the content check
   should fail it ("put the image on its own line"); add the check rule in V1.
3. **`.svg` through `<img>`.** The §3 allowlist accepts `.svg` files, but an `<img>`-loaded SVG cannot follow
   `data-scheme` or `data-accent`, so black strokes vanish in dark mode. Default: allowed, no placeholder, and the
   file must carry its own background; theme-aware diagrams go through V2 embeds. Alternative: drop `.svg` from the
   allowlist in V1.
4. **`original` credit copy.** Default "Photo: original, taken for this lesson" / "Diagram: original, made for this
   lesson", no author shown. If the owner later adds their own photos, they may want "Photo: <owner name>".
5. **Table width rule.** Phone tables use equal-width columns. Default: authoring guidance (in `content-authoring`) of
   at most 4 columns and short cells; no check rule.
6. **Hero image.** `visual-direction.md` mentions "one hero image per lesson". V1 places figures inline where the
   author puts them; no hero slot above the body. A hero layout would be a separate design decision.
7. **Credit links in the same tab** (§4). Confirm, or switch to a new tab with a visible "opens in a new tab" cue.
