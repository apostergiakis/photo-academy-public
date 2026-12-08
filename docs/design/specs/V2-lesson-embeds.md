# V2 Lesson embeds: aperture demo and openings diagram — design spec

## 1. Subtask and sources

- Blueprint: [261016b_lesson-visuals.md](../../planning/completed/261016b_lesson-visuals.md) §1 Constraints, §3
  Mechanism, §4 V2 (and V3, V4, which reuse §7 Diagram and demo style rules of this spec)
- Base specs: [V1-lesson-figures.md](V1-lesson-figures.md) (figure frame, caption type, `.prose` widths, contrast
  table); [L2-learn-pages.md](L2-learn-pages.md) (lesson page grid, reading time label)
- [visual-direction.md](../visual-direction.md): C1 Editorial, Ink default, accents and schemes, bans
- Mockups: none show a diagram or a demo. The nearest approved screen is the L2 lesson page (mockup
  [01-navigation.html](../mockups/01-navigation.html) option A); embeds sit in its reading column like V1 figures and
  restyle nothing else.
- Facts: [aperture-and-dof brief](../../research/lessons/exposure-camera/aperture-and-dof.md) F1, F3, F15, F16, F19,
  F22, F23; lesson `content/courses/04-exposure-camera/02-aperture-and-dof.md`
- Code read: `src/domains/learning/ui/{Markdown.tsx,LessonFigure.tsx,learn.module.css}`,
  `src/domains/learning/domain/reading-time.ts`, `src/app/tokens.css`
- [glossary](../../engineering/glossary.md): **Diagram** (static, server-rendered embed), **Demo** (interactive
  embed), **Figure**
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)

Scope: lesson bodies only. An `embed` block in an assignment or gear tip renders nothing and fails the content check.

## 2. Layout

Embeds live inside the existing `.prose` reading column (max 65ch; 16 px text on phone, 17 px from 768 px). No new
grid areas, no new breakpoints. Both kinds use the V1 frame: `<figure class="figure">` (24 px margin above and below
on phone, 32 px from 768 px), square corners, no border, no card, no shadow.

### Demo frame (`aperture-dof`)

DOM order, top to bottom:

```text
<figure class="figure" data-embed="aperture-dof" aria-label="Aperture demo">
  <svg class="scene" aria-hidden="true">        scene: background blurred by the stop, subject sharp
  <div class="controlHead">
    <svg class="glyph" aria-hidden="true">      aperture opening, radius by the stop
    <label for="{id}">Aperture</label>
    <span aria-hidden="true">f/5.6</span>        current value, right-aligned
  </div>
  <input type="range" id="{id}" min="0" max="6" step="1" value="{index}" aria-valuetext="f/5.6">
  <div class="scale" aria-hidden="true">3.5 4 5.6 8 11 16 22</div>
  <p class="figCaption explain" aria-live="polite">one-line explanation</p>
</figure>
```

The slider sits directly under the scene, so on a phone the thumb never covers what it changes.

| | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| Frame width | full prose column (about 358 px) | full prose column, max 65ch (about 600 px) | same as tablet (body column beside outline and rail) |
| Scene | `width: 100%`, viewBox 320 × 200 (16:10), about 358 × 224 px | about 600 × 375 px | same as tablet |
| Control head | one row, 44 px high: glyph 40 px, 8 px gap, label, value pushed right | same | same |
| Slider | full width, 44 px high hit area, 8 px below the head | same | same |
| Scale | seven f-numbers, `justify-content: space-between`, 12 px inline padding (half the thumb) so each number sits under its thumb position | same | same |
| Explanation | 15 px / 1.5 `--fg`, 8 px below the scale, `min-height: 4.5em` (3 lines) | 16 px, `min-height: 3em` (2 lines) | same as tablet |

- The explanation is below the slider and reserves its height, so a longer sentence never moves the slider under
  the learner's thumb or pushes the page while dragging.
- No edge-to-edge bleed on phone: the frame stays inside the shell padding, like V1 photos.

### Diagram frame (`aperture-openings`)

```text
<figure class="figure diagram" data-embed="aperture-openings">
  <svg role="img" aria-label="…" viewBox="0 0 320 132">
  <figcaption><p class="figCaption">fixed caption</p></figcaption>
</figure>
```

| | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| SVG width | `width: 100%` of the column (about 358 px; scale 1.12) | `max-width: 25rem` (400 px; scale 1.25), left-aligned | same as tablet |
| Label size on screen | 15-unit label about 17 px; 13-unit about 14.5 px | about 19 px and 16 px | same as tablet |
| Caption | V1 caption: Inter 14 px / 1.5 `--fg`, 8 px below | same | same |

The 25rem cap keeps SVG text near body size on wide columns; a diagram drawn at 600 px would have 24 px labels and
compete with the lesson text.

**Drawing (viewBox 320 × 132):** three columns centred at x = 56, 160, 264. Each: a lens ring (circle r 36, centre
y 48, filled `--fg`), an opening inside it (circle, radius from §9 `openingRadius`, filled `--bg`, 2-unit stroke
`--accent`), then the f-number label (15 units, 500, `--fg`, y 106) and the opening word (13 units, 400, `--muted`,
y 124), both centred.

| Column | Opening radius | Label | Word |
|---|---|---|---|
| 1 | 30 | f/2.8 | wide |
| 2 | 10.5 | f/8 | medium |
| 3 | 5.5 | f/16 | narrow |

The words are the lesson table's "Opening" column.

### Scene (demo, viewBox 320 × 200)

- **Frame surface:** full-bleed rect filled `--line` (the V1 neutral placeholder colour; never an accent fill).
- **Background group** (blurred, clipped to the scene rect so blur never bleeds past the frame): a hill line
  (1.5-unit stroke `--muted`, no fill), three trees (circle crowns r 18–24 and 1.5-unit trunks, filled `--muted`)
  at x about 200–300, ground line at y 168 (1-unit `--muted`). This group carries
  `filter="url(#{filterId})"`; the filter is one `feGaussianBlur` whose `stdDeviation` is the stop's `blur` (§9).
  Filter region `x="-10%" y="-10%" width="120%" height="120%"`.
- **Subject** (never blurred, drawn after the group): a flower at x about 96, standing on the ground line: stem and
  two leaves (2-unit stroke `--accent`, round caps), head of five round petals (filled `--bg`, 2-unit stroke
  `--accent`) around a centre disc filled `--accent`. A flower keeps the scene free of people (Blueprint Q3) and shows
  "subject sharp, background soft" without words.
- Scene brightness does not change with the stop: in A mode the camera keeps the exposure by changing the shutter
  speed (lesson, "Setting aperture on the Z30"), so a darker scene at f/22 would teach the wrong thing. Light is
  carried by the glyph and the explanation.

### Glyph (demo control head, viewBox 64 × 64, drawn at 40 × 40 px)

Lens ring circle r 28 filled `--fg`; opening circle r = the stop's `radius` (§9), filled `--bg`, 2-unit stroke
`--accent`. Same drawing as one diagram column, so the demo and the diagram read as one system. At f/22 the opening is
about 5 px wide on screen: small, still visible.

## 3. States

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Server default (JS loading, JS off, or the JS chunk failed) | first HTML; hydration not done | scene, glyph, value, scale and explanation at `start`; slider rendered at `start` with `disabled` | read; the explanation is complete on its own |
| Hydrated | client mount effect ran | same picture; slider enabled | drag, tap or use keys |
| Stop changed | slider input | scene blur, glyph opening, value, scale highlight and explanation switch to the new stop in the same frame | keep moving |
| Focus-visible | Tab to the slider | global ring: 2 px `--accent`, 2 px offset around the 44 px slider box | arrow keys |
| Hover (pointer) | pointer over the thumb | cursor `pointer`; no other change | drag |
| Reduced motion | `prefers-reduced-motion: reduce` | identical: nothing in V2 animates in any mode; values change in place | as hydrated |
| Light / dark | `data-scheme` or system | tokens switch (§6 contrast table); scene surface follows `--line` | n/a |
| Each accent | `data-accent` ink, vermilion, cobalt | subject, opening outline, thumb and focus ring follow `--accent`; Ink in dark is white | n/a |
| Phone 390 px / laptop 1440 px | width | §2 tables; no horizontal scroll at 320 px | n/a |
| Embed rejected | unknown `name`, invalid or extra parameters, YAML that does not parse, or any embed in an assignment or gear tip | **nothing at all**: no frame, no `<pre>`, no message (the content check fails the build first; this is defence in depth, as V1's rejected image) | n/a |
| Ordinary code block | fence with any other language, or none | renders as today: `<pre><code class="language-…">` | n/a |
| Diagram | registered diagram | SVG and caption; no JavaScript shipped | read |

Not applicable: loading skeleton (the server default is the content), empty state, offline (lessons are not cached;
4.6 offline page unchanged), private vs shared Shot (embeds are not Shots), optimistic updates and undo (nothing is
saved; the slider position is not stored and resets to `start` on reload).

**Pre-hydration `disabled`:** a range input moved before React hydrates would show a new position next to the
`start` text, and hydration would snap it back. Disabled until mount removes that mismatch. The disabled slider keeps
the enabled look (no opacity change), so hydration causes no visual flash.

## 4. Interactions

- **Pointer and touch:** drag the thumb or tap the track; the native range snaps to the nearest of the seven
  positions (`step="1"` over indexes 0–6). Each `input` event sets the index; everything derives from
  `APERTURE_STOPS[index]` (§9). No debounce: the blur of a 320 × 200 SVG is cheap.
- **Keyboard (native `<input type="range">`, no custom key handler):**

| Key | Result |
|---|---|
| Right or Up arrow | next stop, larger f-number (narrower opening), stops at f/22 |
| Left or Down arrow | previous stop, smaller f-number (wider opening), stops at f/3.5 |
| Home | f/3.5 |
| End | f/22 |
| Page Up / Page Down | browser default step (one or more stops); allowed, not relied on |

- Direction: left to right is f/3.5 to f/22, the same order as the lesson's whole-stop list.
- **Focus:** the slider is the only tab stop in the demo. Focus stays on it while the value changes. Diagrams have no
  tab stop.
- **Transitions:** none. Blur, radius and text switch in the same render; no CSS `transition` on any embed property,
  so reduced motion needs no special case. No autoplay, no timers.
- **Stops are positions, not equal light steps:** f/3.5 to f/4 is about a third of a stop; every other step is one
  whole stop. The slider spaces the seven positions evenly; the explanation never claims "one stop" for the first
  step.

## 5. Copy

| Element | Text |
|---|---|
| Demo figure name (`aria-label`) | Aperture demo |
| Slider label (visible) | Aperture |
| Value display and `aria-valuetext` | f/3.5 · f/4 · f/5.6 · f/8 · f/11 · f/16 · f/22 |
| Scale (visible, `aria-hidden`) | 3.5 · 4 · 5.6 · 8 · 11 · 16 · 22 |
| Diagram `aria-label` | Three lens openings side by side: f/2.8 is wide, f/8 is medium, f/16 is narrow. |
| Diagram labels | f/2.8, f/8, f/16; wide, medium, narrow |
| Diagram caption | A small f-number is a wide opening; a big f-number is a narrow one. |

Explanation per stop (one sentence, ends with a full stop, facts from the brief):

| Stop | Explanation | Brief |
|---|---|---|
| f/3.5 | Widest opening on the 16-50 kit zoom: the most light and the shallowest depth of field. | F1, F15 |
| f/4 | Wide opening: more light, a thin sharp zone and a soft background. | F15 |
| f/5.6 | Fairly wide opening: the background is still soft, but less than at f/4. | F15, F19 |
| f/8 | Middle opening: less light, and the background sits between soft and sharp. | F15, F22 |
| f/11 | Narrow opening: less light, and more of the scene looks sharp. | F15 |
| f/16 | Narrow opening: little light and deep depth of field, enough to keep a landscape sharp. | F15, F22 |
| f/22 | Narrowest opening: the least light and the deepest depth of field, but tiny openings soften detail. | F15, F23 |

- "depth of field" is lower case, as in the lesson. f-numbers are written "f/5.6", never "F5.6" or "5.6f".
- No error or empty copy: a rejected embed shows nothing (§3).
- Reading time is unchanged in format ("*N* min read"); a diagram embed adds 0.2 min (as a figure), a demo embed 0.5
  min. `readingMinutes` reads the kind from the registry; a block whose name is not registered counts as a demo (it
  fails the check anyway).

## 6. Accessibility

- **Slider:** native `<input type="range">` (role slider), named by its visible `<label for>` "Aperture",
  `aria-valuetext` "f/N" from the stop table, so screen readers announce "f/5.6", not "2". `aria-valuemin/max/now`
  come from the native `min`, `max`, `value`.
- **SVG scene and glyph: decorative** (`aria-hidden="true"`, `focusable="false"`). The text alternative is the
  explanation, which is real text present in the server HTML at `start`. Chosen over `role="img"` because a label
  that repeats the explanation would be read twice on every step.
- **Explanation:** `aria-live="polite"`, so after the slider announces "f/8" the sentence follows. The visible value
  next to the label is `aria-hidden` (it repeats `aria-valuetext`); the scale row is `aria-hidden` (it repeats the
  value range).
- **Diagram:** `<svg role="img" aria-label="…">` (§5); its `<text>` children are presentational under `role="img"`.
  The figure is named by its figcaption.
- **Targets (2.5.8):** thumb 24 × 24 px; the input box is 44 px high and full width, so the track is easy to hit on a
  phone.
- **Not by colour alone:** the current stop is shown by the value text, the scale number in weight 600 (others 400)
  and the explanation; the accent only tints.
- **Focus order** (lesson page, unchanged from L2 apart from the new stop): shell → breadcrumbs → outline → body links
  and each demo slider in DOM order → tip links → assignment links.
- **Reduced motion:** nothing animates (§4).
- **Zoom and reflow:** at 320 px and at 200 % text zoom the scale numbers may sit close; they are `aria-hidden` and
  the value display carries the same fact. No horizontal scroll.

Contrast (tokens from `src/app/tokens.css`; graphics need 3:1, text 4.5:1):

| Pair | Light | Dark | Needs |
|---|---|---|---|
| Explanation, label, value `--fg` on `--bg` | 18.9:1 | 18.9:1 | 4.5:1 |
| Scale numbers and diagram words `--muted` on `--bg` | 5.3:1 | 6.7:1 | 4.5:1 |
| Slider track `--muted` on `--bg` | 5.3:1 | 6.7:1 | 3:1 |
| Thumb `--accent` on `--bg` | Ink 18.9, vermilion 5.1, cobalt 7.1 | Ink 18.9, vermilion 6.6, cobalt 6.9 | 3:1 |
| Subject `--accent` on scene `--line` | Ink 14.7, vermilion 4.4, cobalt 5.9 | Ink 13.6, vermilion 4.5, cobalt 4.8 | 3:1 |
| Trees `--muted` on scene `--line` (before blur) | 4.2:1 | 4.8:1 | 3:1 (decorative; blur lowers it on purpose) |
| Lens ring `--fg` vs opening `--bg` | 18.9:1 | 18.9:1 | 3:1 (this edge carries the shape) |
| Opening outline `--accent` on ring `--fg` | Ink 1:1, vermilion 3.3, cobalt 2.5 | Ink 1:1, others 2.8–3.0 | none: a tint on an edge already drawn by `--bg` against `--fg` |

## 7. Tokens and components

- **Tokens used:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-body`. No new tokens, no hard-coded
  colours, no opacity tricks.
- **Icons:** none (the glyph is authored SVG, not an icon).
- **Components:**
  - `Markdown` (existing): `components.pre` returns the registered component for a `pre > code.language-embed` block
    (whole `<pre>` replaced, no wrapper), nothing for a rejected embed, and the default `<pre>` for every other block.
    A new `embeds` prop (default `false`) is `true` only from `LessonView`; `AssignmentBrief` and `GearTip` leave it
    off, so an embed there renders nothing.
  - `ApertureDof` (new, `'use client'`, `src/domains/learning/ui/embeds/ApertureDof.tsx`): props `{ start }`; state
    `index`, `ready` (false until mount, drives `disabled`). The filter id is `blur-` plus `useId()` with every
    character outside `[a-zA-Z0-9-]` removed, so `url(#…)` stays valid and server and client ids match.
  - `ApertureOpenings` (new, server, `src/domains/learning/ui/embeds/ApertureOpenings.tsx`): no props.
  - `src/domains/learning/ui/embeds/index.tsx`: `EmbedView`, an exhaustive `switch` on the embed name that returns the component. Not exported from the context index.
  - Reused: `.figure` and `.figCaption` from `learn.module.css`.
- **CSS:** new `src/domains/learning/ui/embeds/embeds.module.css`: `.diagram` (the demo figure uses the shared `.figure` only), `.scene`, `.controlHead`,
  `.glyph`, `.value`, `.slider` (with `::-webkit-slider-thumb`, `::-moz-range-thumb`, track pseudo-elements;
  `appearance: none`), `.scale`, `.scaleCurrent`, `.explain`, and the colour classes `.fillFg`, `.fillMuted`, `.fillLine`,
  `.fillAccent`, `.fillBg`, `.strokeMuted`, `.strokeAccent` (each sets `fill` or `stroke` from the token), plus `.round`, `.label` and `.word`.

### Diagram and demo style rules (V3 and V4 follow these)

| Rule | Value |
|---|---|
| viewBox | width 320 always; height a multiple of 4 fitted to the drawing; origin top-left; no root transform |
| Size | root `<svg>` `width: 100%; height: auto`; diagrams with text `max-width: 25rem`; demo scenes without text use the full column |
| Primary stroke | 1.5 units: outlines, axes, shapes |
| Guide stroke | 1 unit: ground lines, grids, leader lines; dashed `4 3` for overlays and guides |
| Emphasis stroke | 2 units, `--accent`: the one thing the diagram is about (the opening, the sharp subject, the chosen setting) |
| Caps and joins | `stroke-linecap: round; stroke-linejoin: round` (Lucide feel) |
| Fills | `--fg` (or `currentColor`) for solid shapes; `--bg` for holes and cut-outs; `--line` for neutral surfaces; `--muted` for secondary shapes; `--accent` only for the emphasis element |
| Colour source | CSS classes from `embeds.module.css`; root `color: var(--fg)`; never a hex value, never a `style` string, never a colour from content |
| Text | SVG `<text>`, `font-family: var(--font-body)`, `font-variant-numeric: tabular-nums lining-nums`; primary label 15 units weight 500 `--fg`; secondary 13 units weight 400 `--muted`; nothing below 13 units; centred under its shape; never rotated; sentence case |
| Number format | f/2.8 · 1/250 s · ISO 400 · 50 mm (space before a unit) |
| Effects | none, except a demo's bounded `feGaussianBlur` driven by a number from a pure table |
| Text alternative | diagram: `role="img"` with an `aria-label` stating what it shows; demo scene: `aria-hidden` with a live text explanation |
| Frame | `<figure class="figure …" data-embed="{name}">`; a diagram has one fixed `figcaption` sentence; no credit line (embeds are app code, not licensed images) |
| Legibility check | labels read at 390 px (13 units ≈ 14.5 px there) |
| Shared geometry | lens openings use `openingRadius(f)` (§9), so every diagram that draws an aperture matches |

### Implementation and security notes

- Parameters reach components only after the registry's strict Zod schema: `start` is one of the seven numbers. No
  parameter is ever written to `href`, `style`, `class`, an SVG attribute string or markup.
- `blur` and `radius` are numbers from the pure table, passed as numeric attributes (`stdDeviation={blur}`,
  `r={radius}`), bounded 0.5–8 and 4–24.
- No `dangerouslySetInnerHTML`. The client component imports only `domain/` (the stop table), never `server/`.
- Validation: render each stop at 390 px and 1440 px in all three accents, light and dark; keyboard Home, End and
  arrows; VoiceOver or NVDA reads "Aperture, slider, f/5.6" then the explanation.

## 8. Bans respected

- Emoji icons: none; the glyph is authored SVG.
- Kicker or eyebrow labels: none. "Aperture" is a form label beside its control, not a label above a heading.
- Decorative monospace: none; numbers use Inter tabular lining figures.
- Glass and backdrop blur: none. The scene blur is the subject being taught (depth of field), on an SVG group, not
  a backdrop filter or a surface effect.
- Gradient text: none; no gradients at all.
- Breadcrumbs for wayfinding: unchanged from L2.
- Craft floor: no card around embeds, no coloured side border, no shadow, no modal, no spinner (server default
  instead), no grey text under 4.5:1, no scattered motion (no motion), no unicode glyph standing in for an icon. No
  brand colour fill behind images: the scene surface is the neutral `--line`.

## 9. Test hooks

### Pure model (`src/domains/learning/domain/aperture-dof.ts`, unit tests with no React)

Exports: `APERTURE_STOPS` (readonly, in slider order), `stopIndex(f)` (index of a stop; the schema guarantees
membership), `openingRadius(f)` = `Math.round((84 / f) * 2) / 2` (radius in viewBox units, proportional to 1/f,
rounded to 0.5; 84 makes f/3.5 exactly 24).

| Index | `f` | `label` | `blur` (stdDeviation, scene units) | `radius` (`openingRadius`) | `explanation` |
|---|---|---|---|---|---|
| 0 | 3.5 | f/3.5 | 8 | 24 | Widest opening on the 16-50 kit zoom: the most light and the shallowest depth of field. |
| 1 | 4 | f/4 | 7 | 21 | Wide opening: more light, a thin sharp zone and a soft background. |
| 2 | 5.6 | f/5.6 | 5 | 15 | Fairly wide opening: the background is still soft, but less than at f/4. |
| 3 | 8 | f/8 | 3.5 | 10.5 | Middle opening: less light, and the background sits between soft and sharp. |
| 4 | 11 | f/11 | 2.5 | 7.5 | Narrow opening: less light, and more of the scene looks sharp. |
| 5 | 16 | f/16 | 1.5 | 5.5 | Narrow opening: little light and deep depth of field, enough to keep a landscape sharp. |
| 6 | 22 | f/22 | 0.5 | 4 | Narrowest opening: the least light and the deepest depth of field, but tiny openings soften detail. |

Model tests: seven stops in this order; `blur` and `radius` strictly decreasing; `blur` within 0.5–8, `radius` within
4–24; `stopIndex(5.6) === 2`; stepping `index + 1` from 2 gives label "f/8"; `index - 1` from 0 and `+ 1` from 6 are
out of range (the native input clamps, the model is never asked); `openingRadius(2.8) === 30`, `(8) === 10.5`,
`(16) === 5.5` (the diagram's radii).

### Registry (`domain/embeds.ts`)

| Case | Assert |
|---|---|
| `name: aperture-dof` with no `start` | valid, `start` defaults to 5.6 |
| `start: 8` | valid |
| `start: 6.3`, `start: "5.6"`, `start: 2.8` | invalid (not one of the seven numbers) |
| extra key (`caption: x`) | invalid (strict object) |
| `name: aperture-openings` with any key | invalid |
| unknown name | invalid, error names the lesson file |
| `start: "<b>x</b>"`, `start: https://x` | invalid |
| kinds | `aperture-dof` is `demo`, `aperture-openings` is `diagram` |
| reading time | body with one diagram embed adds 0.2, one demo embed adds 0.5 |

### Render to static markup (`tests/unit/learning/markdown.test.ts`, embeds enabled)

| Case | Assert |
|---|---|
| ```` ```embed ```` `name: aperture-dof`, `start: 8` | `data-embed="aperture-dof"`; `aria-label="Aperture demo"`; `<label for="X">Aperture</label>` and `<input` with `id="X"`, `type="range"`, `min="0"`, `max="6"`, `step="1"`, `value="3"`, `aria-valuetext="f/8"`, `disabled`; `stdDeviation="3.5"`; an opening circle with `r="10.5"`; the f/8 explanation inside an element with `aria-live="polite"`; `aria-hidden="true"` on the scene SVG; no `<pre` |
| Default start | `aria-valuetext="f/5.6"`, `value="2"`, `stdDeviation="5"` |
| `name: aperture-openings` | `data-embed="aperture-openings"`; `role="img"` with the §5 `aria-label`; `<text` elements containing f/2.8, f/8, f/16, wide, medium, narrow; `<figcaption` with the §5 caption; opening radii 30, 10.5, 5.5 |
| No hard-coded colour | neither embed's markup matches `/#[0-9a-fA-F]{3,6}\b/` or contains `style=` |
| Ordinary code (` ```ts `) | `<pre><code class="language-ts">` unchanged |
| Rejected: unknown name, bad `start`, extra key, invalid YAML | no `data-embed`, no `<pre`, no `<figure` |
| Embeds off (assignment, gear tip) | a valid embed block renders no `data-embed` and no `<pre` |

Interaction is not tested through DOM events (no jsdom): the model table covers what each step shows, and the
static markup proves the component renders the model's values.

### Rendered (verifier at 390 px and 1440 px; VE later)

| Hook | Query |
|---|---|
| Demo | `getByRole('figure', { name: 'Aperture demo' })` |
| Slider | `getByRole('slider', { name: 'Aperture' })`; attribute `aria-valuetext` "f/5.6"; after ArrowRight "f/8"; Home "f/3.5"; End "f/22" |
| Explanation | `within(demo).getByText(/^Middle opening:/)` after the slider reaches f/8 |
| Enabled after hydration | slider `toBeEnabled()` |
| Diagram | `getByRole('img', { name: /^Three lens openings/ })`; `getByRole('figure', { name: /small f-number is a wide opening/ })` |
| No sideways scroll | `scrollWidth <= innerWidth` at 390 px on the aperture lesson |

## 10. Open questions

Defaults below are applied in this spec; the owner may override at PR review.

1. **Stop list.** The Blueprint says "whole stops f/3.5–f/22", but f/3.5 is not a whole stop. Default: f/3.5, f/4,
   f/5.6, f/8, f/11, f/16, f/22: the kit zoom's widest opening, then the lesson's whole-stop list from f/4. The
   first step is about a third of a stop; nothing on screen calls it one stop. Alternative: f/4 to f/22 only (six
   whole stops), losing the kit-lens anchor.
2. **`start` default.** Default 5.6 (the Blueprint example). Suggested for the aperture lesson retrofit: `start: 3.5`,
   so the JS-off picture is the softest background and the sentence names the kit lens. Content author's call.
3. **No JavaScript note.** With JS off the slider stays disabled with no message. Default: no `<noscript>` line, since
   the default picture and sentence already teach. Alternative: "Turn on JavaScript to move the slider."
4. **Scene brightness.** Default: constant (A mode compensates with shutter speed). The light change is told in
   words and by the glyph only. Confirm this matches how the owner wants "more light" shown.
5. **No credit line on embeds.** Default: none, because embeds are app code, not licensed images. V1 shows
   "Diagram: original, made for this lesson" for `.svg` files; this spec does not repeat it for embeds.
6. **Diagram width cap 25rem.** Default chosen so SVG text stays near body size; V4 diagrams with more detail (for
   example the histogram) may need the full column. A diagram that does should say so in its own section here.
7. **Placement in the lesson.** Suggested: `aperture-openings` right after the f-number table; `aperture-dof` after
   "The usual whole-stop numbers…" sentence. Content author's call.
8. **`.svg` under `public/lessons/`** (V1 LOW finding, carried). Embeds make theme-aware diagrams possible without
   `.svg` files; dropping `.svg` from the V1 allowlist is now an option. Not decided here.

## 11. V3 demos: shutter speed, exposure triangle, composition grid

Added for Blueprint §4 V3. Everything in §2–§9 applies unless this section says otherwise: the `.figure` frame in
the prose column, the `.slider` styling and 24 px thumb, the reserved-height `.explain` line, disabled controls until
hydration with no look change, no transitions, tokens only, no `style=`, no hex, no `dangerouslySetInnerHTML`.

### 11.1 Sources

- Blueprint [261016b_lesson-visuals.md](../../planning/completed/261016b_lesson-visuals.md) §1 Constraints, §3
  Mechanism, §4 V3
- Lessons (facts and wording): `content/courses/04-exposure-camera/01-exposure-triangle.md` (stops double or halve
  the light), `03-shutter-speed-and-motion.md` (speed examples, 1 / (focal length × 1.5) handheld rule, VR),
  `04-iso-and-noise.md` (ISO 100–6400, noise), `content/courses/01-composition/02-rule-of-thirds.md`,
  `03-leading-lines.md` (diagonals add energy)
- Brief: [shutter-speed-and-motion](../../research/lessons/exposure-camera/shutter-speed-and-motion.md)
- Code read: `ui/embeds/{ApertureDof.tsx,embeds.module.css,index.tsx}`, `domain/{aperture-dof.ts,embeds.ts,content.ts}`,
  `ui/LessonFigure.tsx`
- Mockups: none show these demos; nearest is the L2 lesson page, as §1.

Taught values, not optics, as V2: streak lengths, effect words and meter copy are teaching scales built on the
standard rules (each whole stop doubles or halves the light; equal and opposite stops cancel). Speeds and ISO steps
are the nominal whole-stop markings (1/125 to 1/60 is called one stop).

### 11.2 Shared: choice group (new pattern, no new token)

Used by `exposure-triangle` and `composition-grid`. One option at a time, so native radios, not `aria-pressed`
buttons: arrows move and select for free, and "one of" is announced correctly.

```text
<fieldset class="choice">
  <legend>{group label}</legend>
  <label class="option"><input type="radio" name="{useId}" value="{v}" class="srOnly"> {Option}</label>
  …
</fieldset>
```

| | Phone 390 px | Tablet 768 px and laptop 1440 px |
|---|---|---|
| Legend | 15 px 500 `--fg`, 8 px above the options | 16 px |
| Options | 2 × 2 grid, 8 px gap, each 44 px min height, label centred | one row of 4, equal widths |

- Option: 1 px `--muted` border, square corners, 15 px 500 `--fg` text, no fill. Checked: fill `--accent`, text and
  border `--bg` on `--accent` fill (the filled-versus-outlined shape carries state, not hue alone).
- Focus: `.option:has(input:focus-visible)` gets the global ring (2 px `--accent`, 2 px offset). Hover: cursor
  `pointer` only.
- Radios are `disabled` until hydration (same rule as the slider); the `checked` one is the parameter's value, so JS
  off still shows which option the picture uses.

Contrast: unchecked border `--muted` on `--bg` 5.3:1 light, 6.7:1 dark; checked text `--bg` on `--accent` Ink 18.9,
vermilion 5.1 (light) / 6.65 (dark), cobalt 7.1 / 6.85; checked fill `--accent` on `--bg` as §6 thumb row. All pass.

### 11.3 `shutter-speed` demo

**Parameters:** `z.strictObject({ start: z.enum(['1/1000','1/500','1/250','1/125','1/60','1/30','1/15','1/8','1/4']).default('1/125') })`.
YAML `start: 1/4` loads as the string "1/4"; a number (`start: 0.25`) is invalid.

**DOM:**

```text
<figure class="figure" data-embed="shutter-speed" aria-label="Shutter speed demo">
  <svg class="scene" viewBox="0 0 320 200" aria-hidden="true" focusable="false">
  <div class="controlHead"><label for="{id}">Shutter speed</label><span class="value" aria-hidden="true">1/125 s</span></div>
  <input type="range" id="{id}" min="0" max="8" step="1" value="{index}" aria-valuetext="1/125 s">
  <div class="scale" aria-hidden="true"><span>1/1000 s</span><span>1/4 s</span></div>
  <div class="explain explainPair" aria-live="polite">
    <p class="figCaption">{motion sentence}</p>
    <p class="figCaption" data-shake="{steady|risk|brace}">{shake hint}</p>
  </div>
</figure>
```

No glyph in the control head (the scene is the picture). The scale shows only the two ends: nine fractions do not fit
under the thumb positions at 390 px, and the value display carries the current one.

**Scene (viewBox 320 × 200, no blur filter, never changes except the streak):**

- Surface rect `--line`; ground line y 168, 1-unit `--muted`; four fence posts at x 40, 120, 200, 280 from y 120 to
  168, 1.5-unit `--muted`. Posts are sharp at every speed: the camera is still, so only the moving subject smears
  (lesson, "Fast freezes, slow smears").
- Subject: a ball rolling left to right, drawn as one rounded rect: x 24, y 144, height 24, `rx` 12, width
  `24 + streak`, fill `--bg`, 2-unit `--accent` stroke (the emphasis element). At 1/1000 s it reads as a ball; at
  1/4 s it is a 280-unit streak ending at x 304.
- `streak = 2 ** index` (1, 2, 4 … 256): each slower whole stop doubles the time the ball moves while the shutter is
  open, so the streak doubles. No people (Q3).

| | Phone 390 px | Laptop 1440 px (tablet same) |
|---|---|---|
| Scene | full column, about 358 × 224 px | about 600 × 375 px |
| Head, slider, scale | as §2 demo rows | same |
| `.explainPair` | 15 px; `min-height: 6em` (motion up to 2 lines + hint up to 2 lines) | 16 px; `min-height: 3em` (one line each) |

**States:** server default at `start`, slider `disabled`; hydrated, slider enabled; each step switches streak, value,
both sentences and `data-shake` in one render; ends 1/1000 s (ball, "Very fast") and 1/4 s (longest streak, brace
hint). Reduced motion: identical, nothing animates (the ball never moves on its own; "static comparison"). Other rows
as §3.

**Keyboard:** Right/Up slower (towards 1/4 s), Left/Down faster, Home 1/1000 s, End 1/4 s. Left to right is fast to
slow, the lesson's list order and the drill's freeze-then-flow order.

**Copy:**

| Index | Value and `aria-valuetext` | Motion sentence | `data-shake` |
|---|---|---|---|
| 0 | 1/1000 s | Very fast: the ball looks frozen. Speeds like this stop very fast action. | steady |
| 1 | 1/500 s | Fast: the ball still looks sharp. A good start for fairly fast subjects. | steady |
| 2 | 1/250 s | Fast: about enough to stop a child on a bike. | steady |
| 3 | 1/125 s | Medium: the ball starts to stretch. Each slower step doubles the streak. | steady |
| 4 | 1/60 s | Medium: the streak is easy to see, and the still fence posts stay sharp. | risk |
| 5 | 1/30 s | Slow: at this speed even a person walking casually looks blurred. | risk |
| 6 | 1/15 s | Slow: the ball is a smear. Blur like this can show movement on purpose. | brace |
| 7 | 1/8 s | Very slow: a long smear, the look used for running water and traffic. | brace |
| 8 | 1/4 s | Very slow: the ball is a long streak, like the flow shot in your drill. | brace |

| `data-shake` | Shake hint |
|---|---|
| steady | Hand-held at 50 mm: fast enough to avoid shake. |
| risk | Hand-held at 50 mm: slower than about 1/80 s, so your own shake may show. VR helps. |
| brace | Hand-held: shake is likely. Brace the camera on a wall, post or table. |

The 1/80 s figure is the lesson's rule at the kit zoom's 50 mm end (50 × 1.5 = 75). The hint is text, so shake is
never shown by colour or picture alone; the scene keeps a still camera so it teaches one thing.

**Accessibility:** slider named "Shutter speed" by its label; `aria-valuetext` from the table; scene, value and scale
`aria-hidden`; the two-sentence `.explainPair` is the live region (polite), so a step reads "1/60 s" then both
sentences. One tab stop.

### 11.4 `exposure-triangle` demo

**Parameters:** `z.strictObject({ balance: z.enum(['none','aperture','shutter','iso']).default('none') })`. Starting
values are always the reference, so the server default is a correct exposure.

**Stop lists (whole stops, slider order left to right) and reference:**

| Setting | Index 0 … last | Reference | Brightness per step right |
|---|---|---|---|
| Aperture | f/4, f/5.6, f/8, f/11, f/16, f/22 | f/8 (index 2) | −1 stop |
| Shutter speed | 1/1000, 1/500, 1/250, 1/125, 1/60, 1/30, 1/15 s | 1/125 s (index 3) | +1 stop |
| ISO | 100, 200, 400, 800, 1600, 3200, 6400 | ISO 400 (index 2) | +1 stop |

Aperture and shutter run in the camera's and the lessons' usual order (V2 direction), so brightness rises left for
aperture and right for the others; the offset rule absorbs it. ISO 100–6400 is the range the ISO lesson's drill uses.

**Stop rule (pure, `domain/exposure-triangle.ts`):**

```ts
// a, s, i are indexes into the three lists; positive = brighter than correct.
exposureOffset({ a, s, i }) = (2 - a) + (s - 3) + (i - 2)
```

That is stops opened + stops longer + stops higher, against f/8 · 1/125 s · ISO 400. Range −8 (f/22, 1/1000 s,
ISO 100) to +9 (f/4, 1/15 s, ISO 6400). f/5.6 at 1/250 s and f/8 at 1/125 s (both ISO 400) are both 0.

**Balance (the "keep it correct while changing one" preset):** `moveSetting(state, setting, toIndex, balance)` returns
`{ state, note }`.

1. `e` = the brightness change of the move in stops (aperture `from - to`; shutter and ISO `to - from`).
2. If `balance` is `none` or equals `setting`, only that setting moves; `note` is null.
3. Otherwise the partner moves the opposite way by `e` stops (aperture index `+ e`; shutter or ISO index `- e`),
   clamped to its list. `note` = `{ partner, label, clamped }`; `clamped` is true when the partner could not move the
   full `e`, and the leftover shows on the meter.
4. Choosing a balance option never changes a value. Reset sets the reference and keeps the chosen balance.

**DOM:**

```text
<figure class="figure" data-embed="exposure-triangle" aria-label="Exposure triangle demo">
  <p class="figCaption">Correct for this scene: f/8, 1/125 s, ISO 400.</p>
  <svg class="meter" viewBox="0 0 320 44" aria-hidden="true" focusable="false">
  <p class="figCaption explain" aria-live="polite" data-offset="{n}">{note sentence} {meter sentence}</p>
  <fieldset class="choice" aria-describedby="{hintId}"><legend>Balance with</legend> Nothing · Aperture · Shutter speed · ISO</fieldset>
  <p id="{hintId}" class="figCaption muted">Pick a setting to move the opposite way, so the brightness stays the same.</p>
  3 × <div class="control">
        <div class="controlHead"><label for>{Aperture | Shutter speed | ISO}</label><span class="value" aria-hidden="true">{value}</span></div>
        <input type="range" class="slider" aria-valuetext="{value}, {effect}">
        <p class="effect" aria-hidden="true">{Effect}</p>
      </div>
  <button type="button" class="reset">Reset to f/8, 1/125 s, ISO 400</button>
</figure>
```

The meter sits on top so it stays on screen above the sliders while the learner drags any of them on a phone.

**Meter (viewBox 320 × 44, `max-width: 25rem`, has text):** baseline y 16 from x 40 to 280, 1.5-unit `--muted`; ticks
at x 40 + 40k (k 0–6), y 10–22, 1-unit `--muted`; centre tick y 4–28, 1.5-unit `--fg`; labels at y 40: "−3", "−2",
"−1" and "+1", "+2", "+3" 13 units `--muted`, "0" 15 units 500 `--fg`. Marker: circle r 7 at
`x = 160 + 40 × clamp(offset, −3, 3)`, y 16, fill `--accent` (emphasis), 2-unit `--bg` stroke so it separates from the
ticks. Under is left, over is right (number-line order; see §11.9 question 4). Beyond ±3 the marker rests on the end
tick and the sentence gives the real number.

| | Phone 390 px | Laptop 1440 px (tablet same) |
|---|---|---|
| Reference line, meter, readout | full column; meter about 358 × 49 px | meter 400 × 55 px (25rem), left-aligned |
| Readout `.explain` | 15 px, `min-height: 4.5em` | 16 px, `min-height: 3em` |
| Choice group | 2 × 2 | one row |
| Each control | head 44 px, slider 44 px, effect line 15 px `--muted`, `min-height: 1.5em`, 16 px gap between controls | same |
| Reset | 44 px high, auto width, 1 px `--muted` border, `--fg` text, no fill, 16 px above | same |

**States:**

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Server default | first HTML | reference values, marker on 0, "Correct exposure.", `balance` option checked; sliders, radios and Reset `disabled` | read |
| Hydrated | mount | same; all controls enabled | move a slider |
| Off correct | a move with balance Nothing | marker moves, readout gives stops over or under | move another setting back |
| Balanced | a move with a partner chosen | partner slider and value jump, readout "… moved to …" plus "Correct exposure." | keep moving |
| Partner at its end | partner clamped | partner stops at its end; readout says so and gives the leftover | pick another partner or reset |
| Off the meter | offset beyond ±3 | marker on the end tick; sentence names the stops | reset |
| Reset | Reset button | reference values, "Correct exposure."; focus stays on Reset | move again |
| Reduced motion, schemes, accents, widths | as §3 | nothing animates; marker jumps | n/a |

**Keyboard and focus order:** Balance group (Tab lands on the checked radio, arrows change it) → Aperture → Shutter
speed → ISO → Reset. Slider keys as §4 per list: Right/Up is the next item to the right (narrower aperture, slower
shutter, higher ISO), Home the first, End the last. Focus never moves on its own; a balanced partner changes value
without taking focus.

**Copy:**

| Element | Text |
|---|---|
| Figure name | Exposure triangle demo |
| Reference line | Correct for this scene: f/8, 1/125 s, ISO 400. |
| Choice legend and options | Balance with: Nothing · Aperture · Shutter speed · ISO |
| Choice hint | Pick a setting to move the opposite way, so the brightness stays the same. |
| Slider labels | Aperture · Shutter speed · ISO |
| Values | f/4 … f/22 · 1/1000 s … 1/15 s · ISO 100 … ISO 6400 |
| Reset | Reset to f/8, 1/125 s, ISO 400 |

Effect per value (`aria-valuetext` is "{value}, {effect}"; the visible effect line is the effect with a capital
first letter):

| Aperture | Effect | Shutter | Effect | ISO | Effect |
|---|---|---|---|---|---|
| f/4 | shallowest depth of field | 1/1000 s | freezes very fast action | ISO 100 | least noise |
| f/5.6 | shallow depth of field | 1/500 s | freezes fairly fast subjects | ISO 200 | very little noise |
| f/8 | medium depth of field | 1/250 s | stops a child on a bike | ISO 400 | little noise |
| f/11 | deep depth of field | 1/125 s | fast subjects may blur | ISO 800 | some noise |
| f/16 | deeper depth of field | 1/60 s | moving subjects blur more | ISO 1600 | more noise |
| f/22 | deepest depth of field | 1/30 s | a walking person blurs | ISO 3200 | a lot of noise |
| | | 1/15 s | movement smears; brace the camera | ISO 6400 | most noise |

Meter sentence (`meterSentence(offset)`; `{n}` is the number of stops, without a sign):

| Offset | Sentence |
|---|---|
| 0 | Correct exposure. |
| +1 | 1 stop over: twice the light of a correct exposure. |
| +2 | 2 stops over: 4 times the light of a correct exposure. |
| +3 | 3 stops over: 8 times the light of a correct exposure. |
| +4 to +9 | {n} stops over: far too bright, past the end of the meter. |
| −1 | 1 stop under: half the light of a correct exposure. |
| −2 | 2 stops under: a quarter of the light of a correct exposure. |
| −3 | 3 stops under: an eighth of the light of a correct exposure. |
| −4 to −8 | {n} stops under: far too dark, past the end of the meter. |

Note sentence (before the meter sentence, only after a balanced move):

| Case | Sentence |
|---|---|
| Partner moved the full amount | {Partner} moved to {value} to keep the brightness. |
| Partner clamped | {Partner} stopped at {value}, the end of its range, so the brightness changed. |

`{Partner}` is "Aperture", "Shutter speed" or "ISO"; `{value}` as the Values row. Example: Balance with Shutter
speed, Aperture to f/11 → "Shutter speed moved to 1/60 s to keep the brightness. Correct exposure."

**Accessibility:** three native sliders named by their labels; effects reach screen readers in `aria-valuetext`
(announced on every step), so the visible effect lines and values are `aria-hidden`; the readout is the one polite
live region and also announces a partner's silent change; the meter SVG is `aria-hidden` (the readout says the same);
the fieldset is named by its legend and described by the hint; Reset's name is its visible text. Not by colour
alone: marker position, the signed tick labels and the sentence carry the state.

### 11.5 `composition-grid` demo

**Parameters:** `z.strictObject({ image: z.string().regex(/^\/lessons\/[a-z0-9-]+\/[a-z0-9-]+\.webp$/), start: z.enum(['off','thirds','golden','diagonals']).default('thirds') })`.
Photos only (`.webp`): a grid over a diagram teaches nothing.

**Content check (`lessonEmbedProblems` gets the lesson's `figures`):**

- `image` must equal the `src` of one of this lesson's `figures` entries, or the check fails:
  `{file}: composition-grid image "{image}" is not one of this lesson's figures`.
- That entry must have a new optional `alt` field (non-empty text), or the check fails:
  `{file}: figure "{src}" is used by composition-grid and needs alt`.
- The embed counts as that figure's use in the body, so the photo is not shown twice (§11.9 question 1).

**Rendering:** `Markdown` passes the lesson's `figures` to `EmbedView`; the component receives the resolved figure
`{ src, width, height, alt, caption, credit }`, never the raw parameter. No match at render time renders nothing
(defence in depth, as §3 Embed rejected). The photo and its credit render on the server; the overlay switch is client
state.

```text
<figure class="figure" data-embed="composition-grid" aria-label="Composition grid demo">
  <div class="overlayBox">                       position: relative; width: fit-content; max-width: 100%
    <img src="{figure.src}" width height alt="{figure.alt}" loading="lazy" decoding="async">
    <svg class="overlay" data-overlay="{value}" viewBox="0 0 {width} {height}" preserveAspectRatio="none"
         aria-hidden="true" focusable="false">  absolute, inset 0, 100% × 100%, pointer-events: none; empty when off
  </div>
  <fieldset class="choice"><legend>Grid</legend> Off · Thirds · Golden ratio · Diagonals</fieldset>
  <p class="figCaption explain" aria-live="polite">{explanation}</p>
  <figcaption><p class="figCaption">{figure.caption}</p> {V1 credit line}</figcaption>
</figure>
```

The image keeps every V1 rule (`.prose img` sizing, portrait cap, reserved size from `width`/`height`). The credit
line is the V1 `Credit` (exported from `LessonFigure.tsx`), so ADR 0023's credit under every photo holds.

**Overlay drawing:** each line is drawn twice, a halo then a line, both with `vector-effect="non-scaling-stroke"`
and round caps: halo 3.5 px `--fg`, line 1.5 px `--bg` on top. One of the two contrasts at least 4.3:1 with any photo
pixel in both schemes (`--fg` and `--bg` are #111 and #fff, swapped in dark), so the grid reads on bright sky and dark
shadow alike. Solid, not the §7 dashed guide: a 1-unit dashed line breaks up on photo texture. No accent on the photo
(it would compete with the image and has no contrast guarantee there).

| Overlay | Lines (`overlayLines(kind, w, h)`) |
|---|---|
| off | none |
| thirds | x = w/3, 2w/3 (full height); y = h/3, 2h/3 (full width) |
| golden | x = 0.382w, 0.618w; y = 0.382h, 0.618h (1 − 1/φ and 1/φ, rounded to 0.1 px) |
| diagonals | (0, 0) to (w, h); (w, 0) to (0, h) |

| | Phone 390 px | Laptop 1440 px (tablet same) |
|---|---|---|
| Photo and overlay | full column (V1) | full column, max 65ch (V1) |
| Choice group | 2 × 2 under the photo | one row of 4 |
| Explanation | 15 px, `min-height: 4.5em` | 16 px, `min-height: 3em` |
| Caption and credit | V1 | V1 |

**States:**

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Server default | first HTML | photo with the `start` overlay drawn, that radio checked, radios `disabled`, its explanation, caption and credit | read |
| Hydrated | mount | same; radios enabled | pick a grid |
| Off | Off chosen | photo alone, no lines | compare with a grid |
| Thirds, Golden ratio, Diagonals | option chosen | that overlay replaces the last in one render; explanation changes | compare |
| Photo loading | lazy `<img>` | V1 reserved box; lines already drawn over it | wait |
| Photo fails to load | network | browser shows the alt in the reserved box; grid still drawn; caption and credit intact | reload the page |
| Reduced motion, schemes, accents, widths | as §3 | no fade between overlays in any mode | n/a |

**Keyboard:** one tab stop (the checked radio); arrows move through Off → Thirds → Golden ratio → Diagonals and select
as they go; Tab leaves to the next body link. Credit links follow in DOM order.

**Copy:**

| Element | Text |
|---|---|
| Figure name | Composition grid demo |
| Legend and options | Grid: Off · Thirds · Golden ratio · Diagonals |
| Photo `alt` | the figure's `alt` from frontmatter |

| Overlay | Explanation |
|---|---|
| off | Grid off: look at the photo on its own, then turn a grid on and compare. |
| thirds | Rule of thirds: two lines each way make nine equal boxes. Subjects often sit on a line or where two cross. |
| golden | Golden ratio grid: like thirds, but the lines sit closer to the centre, at about 0.38 and 0.62 of the frame. |
| diagonals | Diagonals: lines from corner to corner. Lines and subjects along them add energy. |

**Accessibility:** the photo is a real `<img>` with alt text; the overlay is decorative (`aria-hidden`) and the
explanation, live and polite, says what it shows; the radio group is named "Grid"; the checked option is shown by
fill and announced by native radio state, not colour alone.

### 11.6 Tokens and components

- **Tokens:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-body`. No new tokens.
- **Icons:** none.
- **New components (`src/domains/learning/ui/embeds/`):** `ShutterSpeed` (`'use client'`, props `{ start }`),
  `ExposureTriangle` (`'use client'`, props `{ balance }`), `CompositionGrid` (`'use client'`, props
  `{ figure, alt, start }`); each imports only its `domain/` model. `EmbedView` gains a `figures` prop and three cases.
- **New pure models (`src/domains/learning/domain/`):** `shutter-speed.ts`, `exposure-triangle.ts`,
  `composition-grid.ts` (§11.8).
- **Changed:** `figureSchema` gains optional `alt`; `lessonEmbedProblems` takes the lesson's `figures`; the "figure
  not used in body" check counts a `composition-grid` `image`; `LessonFigure.tsx` exports `Credit`.
- **New CSS classes in `embeds.module.css`:** `.explainPair`, `.choice`, `.option`, `.srOnly`, `.meter`, `.control`,
  `.effect`, `.reset`, `.overlayBox`, `.overlay`, `.halo` (stroke `--fg`), `.gridLine` (stroke `--bg`), `.strokeFg`,
  `.strokeBg`.
- **Reading time:** each of the three is a `demo` (+0.5 min); the composition-grid photo adds nothing extra.

### 11.7 Bans respected

- Emoji icons: none; all drawings are authored SVG.
- Kickers or eyebrows: none; "Balance with" and "Grid" are form legends beside their controls.
- Decorative monospace: none; tabular lining Inter figures.
- Glass and backdrop blur: none; no blur filter in any V3 demo.
- Gradient text and gradients: none.
- Breadcrumbs: unchanged.
- Craft floor: no card, side stripe, shadow, modal, spinner, autoplay or motion; no grey text under 4.5:1; no accent
  fill behind or on the learner-facing photo; nothing conveyed by colour alone.

### 11.8 Test hooks

**Pure models (unit, no React):**

| Module | Exports | Cases |
|---|---|---|
| `shutter-speed.ts` | `SHUTTER_STOPS` (`label`, `streak`, `shake`, `explanation`), `shutterIndex(label)` | 9 stops in order; `streak === 2 ** i`; `streak` 1–256; shake steady for 0–3, risk 4–5, brace 6–8; `shutterIndex('1/125') === 3` |
| `exposure-triangle.ts` | `APERTURES`, `SHUTTERS`, `ISOS` (`label`, `effect`), `REFERENCE` `{ a: 2, s: 3, i: 2 }`, `exposureOffset`, `moveSetting`, `meterSentence` | reference → 0; f/5.6 · 1/250 s · ISO 400 → 0 and f/8 · 1/125 s · ISO 400 → 0; f/8 · 1/250 s → −1; f/8 · 1/60 s → +1; f/4 · 1/15 s · ISO 6400 → +9; f/22 · 1/1000 s · ISO 100 → −8; balance shutter, aperture to f/11 → shutter 1/60 s, offset 0; balance ISO, shutter to 1/1000 s → ISO 3200, offset 0; balance aperture, ISO to 6400 → aperture f/22, `clamped`, offset +1; balance shutter, move shutter → only shutter moves, note null; `meterSentence` for 0, ±1, ±3, +4, −8 matches the table |
| `composition-grid.ts` | `OVERLAYS`, `overlayLines(kind, w, h)` | off → 0 lines; thirds → 4 at w/3, 2w/3, h/3, 2h/3; golden → 4 at 0.382 / 0.618; diagonals → 2 corner to corner |

**Registry (`domain/embeds.ts`):**

| Case | Assert |
|---|---|
| `shutter-speed` no `start`; `start: 1/4`; `start: "1/4"` | valid; default "1/125" |
| `shutter-speed` `start: 1/2000`, `start: 0.25`, extra key | invalid |
| `exposure-triangle` no `balance`; `balance: iso` | valid; default "none" |
| `exposure-triangle` `balance: flash`, `start: 8` | invalid |
| `composition-grid` `image: /lessons/composition/a.webp` | valid; `start` default "thirds" |
| `composition-grid` image `https://x/a.webp`, `/lessons/../a.webp`, `/lessons/c/a.svg`, missing; `start: grid` | invalid |
| content check | grid `image` not in the lesson's figures fails with the §11.5 message; matching figure without `alt` fails; figure used only by a grid passes "used in body" |
| kinds | all three `demo` |

**Static markup (`markdown.test.ts`, embeds on):**

| Embed | Assert |
|---|---|
| `shutter-speed` `start: 1/4` | `data-embed="shutter-speed"`; `aria-label="Shutter speed demo"`; label "Shutter speed" for a range with `min="0"`, `max="8"`, `value="8"`, `aria-valuetext="1/4 s"`, `disabled`; a rect `width="280"`; `data-shake="brace"`; both sentences inside `aria-live="polite"` |
| `shutter-speed` default | `value="3"`, `aria-valuetext="1/125 s"`, rect `width="32"`, `data-shake="steady"` |
| `exposure-triangle` default | `aria-label="Exposure triangle demo"`; 3 ranges, `aria-valuetext` "f/8, medium depth of field", "1/125 s, fast subjects may blur", "ISO 400, little noise"; `data-offset="0"` and "Correct exposure."; legend "Balance with"; radio `value="none"` `checked`; marker `cx="160"`; button "Reset to f/8, 1/125 s, ISO 400" `disabled` |
| `composition-grid` with a lesson figure | `aria-label="Composition grid demo"`; `<img` with the figure's `src`, `width`, `height`, `alt`; `data-overlay="thirds"` with 4 `.gridLine` and 4 `.halo`; legend "Grid"; radio `value="thirds"` `checked` and `disabled`; caption and credit text; `image` not in figures → no `data-embed` |
| all three | no hex colour, no `style=` |

**Rendered (verifier at 390 px and 1440 px; VE later):**

| Hook | Query |
|---|---|
| Shutter demo | `getByRole('figure', { name: 'Shutter speed demo' })`; `getByRole('slider', { name: 'Shutter speed' })` valuetext "1/125 s", ArrowRight "1/60 s", Home "1/1000 s", End "1/4 s"; `getByText(/^Hand-held: shake is likely/)` at End |
| Triangle demo | `getByRole('figure', { name: 'Exposure triangle demo' })`; `getByRole('slider', { name: 'Aperture' })`, `'Shutter speed'`, `'ISO'`; `getByRole('group', { name: 'Balance with' })`; `getByRole('radio', { name: 'Shutter speed' })`; Aperture ArrowRight then `getByText('Shutter speed moved to 1/60 s to keep the brightness. Correct exposure.')`; `getByRole('button', { name: 'Reset to f/8, 1/125 s, ISO 400' })` |
| Grid demo | `getByRole('figure', { name: 'Composition grid demo' })`; `getByRole('group', { name: 'Grid' })`; `getByRole('radio', { name: 'Golden ratio' })` then `[data-overlay="golden"]`; `getByRole('img', { name: <figure alt> })` |
| Hydration | every slider, radio and Reset `toBeEnabled()` |
| No sideways scroll | at 390 px on the shutter, triangle and rule-of-thirds lessons |

### 11.9 Open questions (V3)

Defaults are applied above; the owner may override at PR review.

1. **Alt text for the grid photo.** Default: a new optional `alt` on the `figures` entry, required when a
   `composition-grid` uses it, and the embed counts as the figure's use (photo shown once). Alternatives: keep the body
   image and accept the photo twice; or an `alt` embed parameter (breaks the "enums and bounded values only" rule).
   This is a content-schema change; confirm.
2. **Reference exposure.** Default f/8 · 1/125 s · ISO 400 (not f/5.6), so the acceptance example f/5.6 at 1/250 s
   and f/8 at 1/125 s are both exactly correct. Abstract scene; no claim that this is right for any real light.
3. **Shake hint at 50 mm only.** Default: fixed to the kit zoom's long end (about 1/80 s). Alternative: a `focal`
   parameter (16 or 50); YAGNI until a lesson needs it.
4. **Meter direction.** Default under left, over right. Nikon's exposure indicator may show + on the left by default;
   not verified for the Z30 (verification required). If it does, flip to match the camera so the demo trains the
   reading the learner will see.
5. **No brightness picture in the triangle.** Default: meter and sentences only, because tokens-only drawing with no
   opacity cannot show a convincing brighter or darker scene. Confirm.
6. **Choice group** is a new pattern (native radios styled as segments), not a new token. Confirm it may become the
   standard toggle for later embeds.
7. **PR split.** If the three demos exceed about 500 lines, ship one PR per demo (Blueprint V3); this section is
   already split per demo.
8. **Merge with V4.** This section is appended at the end of the file; V4's diagram sections, added in parallel, may
   need a trivial reorder at merge.
