# V4 Lesson diagrams: eight server diagrams — design spec

## 1. Subtask and sources

- Blueprint: [261016b_lesson-visuals.md](../../planning/completed/261016b_lesson-visuals.md) §1 Constraints, §3
  Mechanism, §4 V2 (incl. "V2 run") and V4
- **This file is separate from the V2 spec on purpose.** The Blueprint says V4 adds diagram sections to
  [V2-lesson-embeds.md](V2-lesson-embeds.md), but V3 runs in parallel and appends its demo sections to that file. A
  separate file avoids a merge conflict. V2 §7 "Diagram and demo style rules" is binding here; where this spec extends
  a rule, it says so and lists it under §10.
- Base specs: [V2-lesson-embeds.md](V2-lesson-embeds.md) (diagram frame, style rules, contrast table, test style);
  [V1-lesson-figures.md](V1-lesson-figures.md) (figure frame and caption type)
- Precedent code: `src/domains/learning/ui/embeds/ApertureOpenings.tsx`, `embeds.module.css`,
  `src/domains/learning/domain/embeds.ts` (registry), `src/domains/learning/domain/aperture-dof.ts`
- [visual-direction.md](../visual-direction.md): C1 Editorial, Ink default, accents and schemes, bans
- Mockups: none show a diagram. The nearest approved screen is the L2 lesson page (mockup
  [01-navigation.html](../mockups/01-navigation.html) option A); diagrams sit in its reading column like V2's
  `aperture-openings` and restyle nothing else.
- [glossary](../../engineering/glossary.md): **Diagram** (static, server-rendered embed)
- Craft floor: global `impeccable` skill, `reference/craft-floor.md` (installed, applied)
- Facts: the research briefs named in each diagram's section (§2.1 to §2.8). Every fact cites `brief file · row`;
  brief paths are under `docs/research/lessons/`.

**Placement is not part of V4.** No lesson file changes in this subtask. The R follow-ups (R2, R3, R4a, R4b, R0)
place each embed; §2 names the lesson each diagram was designed for so they know where it fits.

## 2. Layout

All eight are **diagrams** in V2's sense: server components, no `'use client'`, no JavaScript shipped, kind
`diagram` in the registry (0.2 min reading time each). Every one uses the V2 diagram frame unchanged:

```text
<figure class="figure diagram" data-embed="{name}">
  <svg role="img" aria-label="…" viewBox="0 0 320 H">
  <figcaption><p class="figCaption">fixed caption</p></figcaption>
</figure>
```

| | Phone 390 px | Tablet 768 px | Laptop 1440 px |
|---|---|---|---|
| SVG width | `width: 100%` of the column (about 358 px; scale 1.12) | `max-width: 25rem` (400 px; scale 1.25), left-aligned | same as tablet |
| 15-unit label | about 17 px | about 19 px | same as tablet |
| 13-unit word | about 14.5 px | about 16 px | same as tablet |
| Caption | V1 caption: Inter 14 px / 1.5 `--fg`, 8 px below | same | same |

No diagram needs the full column (V2 open question 6): each fits 320 units wide with at most 15 text items. Nothing
collapses or moves between breakpoints; the SVG scales as one picture. See §6 "Zoom and reflow" for the 320 px case.

**Shared drawing conventions** (V2 §7 plus the following, used by several diagrams):

- Coordinates are viewBox units, origin top-left. "Label" = `.label` (15, weight 500, `--fg`, centred), "word" =
  `.word` (13, weight 400, `--muted`, centred). `.labelStart` / `.wordStart` are the same with `text-anchor: start`.
  Text `y` is the baseline.
- **Shadow is hatching, never a darker fill.** `--bg` is white in light and near-black in dark, so "lit = `--bg`,
  shade = grey" would invert in dark mode. Shaded areas get a `--bg` fill, then a hatch pattern over it: a
  `<pattern>` (`patternUnits="userSpaceOnUse"`, 4 × 4, one 1-unit diagonal line `.strokeMuted`, round caps).
  Hatching reads as shade in both schemes. A sparse variant uses an 8 × 8 tile.
- **Scene surface** (a photo frame or phone preview) is filled `--line`, as V2's demo scene.
- **Ids** (pattern, filter) come from React `useId()` with every character outside `[a-zA-Z0-9-]` removed, as
  `ApertureDof` does, so two copies of a diagram on one page never share an id.
- **Clipping without ids:** a nested `<svg x y width height viewBox>` clips its content to its box. Use it for scene
  panels instead of `clipPath`. Nested panels carry `aria-hidden="true"`.
- Strokes inside a scaled nested SVG carry `vector-effect="non-scaling-stroke"` so widths stay 1, 1.5 or 2 units on
  screen.

### 2.1 `focal-length-view`

**Purpose.** From one spot, a longer focal length takes in a smaller piece of the same scene, so the subject fills
more of the frame. Designed for `02-lenses-and-perspective/01-perspective-and-compression` ("The long-lens picture is
just a smaller piece of the wide one") and `00-start-here/06-zoom-vs-walk` ("Zooming from one spot changes how much
of the scene fits the frame").

**Parameters:** none. Both lessons make the same claim with the same three lengths; one view serves both. The three
lengths are the Z30 kit lenses' values, so the caption and `aria-label` name that gear: `zoom-vs-walk` is a
`device: any` lesson, and a phone reader must not take 16, 50 and 250 mm as their phone's numbers.

**viewBox** `0 0 320 120`. Three panels, each 96 × 64, origins (8, 8), (112, 8), (216, 8). Each panel is a nested
`<svg x y width="96" height="64" viewBox="…">` showing the same scene at a different crop, then a root-level border
rect (96 × 64, 1.5 `--fg` stroke, no fill) drawn over it.

**Scene, local coordinates 96 × 64** (one function, rendered in all three nested SVGs; every stroke
`non-scaling-stroke`):

| Element | Geometry | Style |
|---|---|---|
| Surface | rect 0, 0, 96, 64 | fill `--line` |
| Hill | path `M0 40 Q24 30 48 38 T96 36` | 1.5 `--muted`, no fill |
| Ground | line (0, 44) to (96, 44) | 1 `--muted` |
| House | rect 12, 35, 12 × 9; roof polyline (11, 35) (18, 30) (25, 35) | 1.5 `--muted`, no fill |
| Subject tree trunk | line (60, 41) to (60, 44) | 2 `--accent`, round caps |
| Subject tree crown | circle (60, 39.5) r 1.5 | fill `--bg`, 2 `--accent` |

**Crops** (viewBox of each nested SVG; all centred on the subject point (60, 40); width = 96 × 16 / f):

| Panel | Focal length | Nested viewBox | Scale vs 16 mm |
|---|---|---|---|
| 1 | 16 mm | `0 0 96 64` | 1 |
| 2 | 50 mm | `44.64 29.76 30.72 20.48` | 3.125 |
| 3 | 250 mm | `56.928 37.952 6.144 4.096` | 15.625 |

**Guide frames** (root coordinates, 1 `--fg`, no fill, drawn after the borders): in panel 1, the 50 mm frame rect
52.64, 37.76, 30.72 × 20.48 dashed `4 3`, and the 250 mm frame rect 64.93, 45.95, 6.14 × 4.1 **solid** (a dash
pattern breaks a 6-unit rect into dots); in panel 2, the 250 mm frame rect 150.4, 33.6, 19.2 × 12.8 dashed `4 3`.

**Text:**

| Element | x, y | Class | Copy |
|---|---|---|---|
| Label 1 / 2 / 3 | 56, 92 · 160, 92 · 264, 92 | `.label` | 16 mm · 50 mm · 250 mm |
| Word 1 / 2 / 3 | 56, 110 · 160, 110 · 264, 110 | `.word` | wide · middle · long |

Emphasis (`--accent`): the subject tree only, the one thing whose size changes.

**Facts and backing:**

| Fact in the diagram | Brief · row |
|---|---|
| The Z30 kit lenses cover 16 to 50 mm and 50 to 250 mm (named in caption and `aria-label`) | `start-here/kit-lenses.md` F1, F8 |
| Angle of view narrows from 83° at 16 mm to 31° 30′ at 50 mm to 6° 30′ at 250 mm (the crops follow it) | `start-here/kit-lenses.md` F2, F9; `start-here/zoom-vs-walk.md` F7, F8 |
| From one spot, the tele frame is a smaller piece of the wide frame | `lenses-and-perspective/perspective-and-compression.md` F2; `start-here/zoom-vs-walk.md` F1, F3 |
| Crop widths: 50 mm keeps about 0.32 of the 16 mm width; 250 mm about 1/15.6 | derived from `start-here/kit-lenses.md` F2, F9: width ratio = tan(half-angle) ratio; tan 15.75° / tan 41.5° ≈ 0.319, tan 3.25° / tan 41.5° ≈ 0.064 (1/15.6). The drawn values 16/50 and 16/250 match within 1 % |
| 16 mm "wide", about 50 mm "middle", 250 mm "long" | `start-here/zoom-vs-walk.md` Gear notes (from F7, F8) |

Left out: full-frame equivalents (24–375 mm) and phone lens buttons. The lesson text covers them, and adding them
would double the labels.

### 2.2 `distance-and-blur`

**Purpose.** Same settings, same camera-to-subject distance: the farther the background sits behind the subject,
the softer it looks. Designed for `02-lenses-and-perspective/03-subject-background-distance` ("Four things that
increase background blur", the last one "the cheapest").

**Parameters:** none. The lesson's claim is one comparison.

**viewBox** `0 0 320 116`. Three columns at x offsets o = 8, 112, 216 (each 96 wide). Each column has a camera-view
panel (top) and a side map (bottom).

**Camera-view panel** (nested `<svg>` 96 × 64 at (o, 8), local coordinates, then a 1.5 `--fg` border rect):

| Element | Geometry (local) | Style |
|---|---|---|
| Surface | rect 0, 0, 96, 64 | fill `--line` |
| Background group | hill path `M0 34 Q30 24 60 32 T96 28`; ground line (40, 50) to (96, 50); three trees at x 58, 72, 86, each scaled by the column's `k` around its base (x, 50): trunk (x, 50) to (x, 50 − 8k), crown circle (x, 50 − 16k) r 8k | hill 1.5 `--muted` no fill; ground 1 `--muted`; trunks 1.5 `--muted`; crowns fill `--muted`. Group carries `filter="url(#{id}-{column})"` |
| Foreground ground | line (0, 54) to (48, 54) | 1 `--muted`, not blurred |
| Subject flower | stem (28, 54) to (28, 34), 2 `--accent` round caps; five petals, circles r 3.5 at (28, 27), (32.8, 30.5), (30.9, 36), (25.1, 36), (23.2, 30.5), fill `--bg`, 2 `--accent`; centre disc (28, 32) r 2.5 fill `--accent` | never blurred, drawn after the group |

Each filter: one `feGaussianBlur`, region `x="-10%" y="-10%" width="120%" height="120%"`. The nested SVG clips the
blur to the panel.

| Column | Background | `k` (tree scale) | `stdDeviation` | Word |
|---|---|---|---|---|
| 1 | near | 1 | 1 | near |
| 2 | farther | 0.75 | 2.5 | farther |
| 3 | far | 0.55 | 4.5 | far |

`k` and `stdDeviation` are taught values, not optics, held in a readonly const table in the component (blur bounded
0.5 to 8, as V2's demo). Trees shrink with distance so the picture does not imply that a farther background keeps its
size.

**Side map** (root coordinates): ground line (o + 4, 86) to (o + 92, 86), 1 `--muted`; camera body rect
(o + 4, 78, 10 × 8) fill `--fg` and lens rect (o + 14, 80, 3 × 4) fill `--fg`; subject dot (o + 30, 83) r 3 fill
`--accent`; background tree at x = o + 50 (near), o + 68 (farther), o + 88 (far): crown circle (x, 77) r 4 fill
`--muted`, trunk (x, 81) to (x, 86) 1.5 `--muted`. Camera and subject positions are identical in all three columns;
only the tree moves.

**Text:** words at (56, 108), (160, 108), (264, 108), `.word`: near · farther · far.

Emphasis: the subject (flower and map dot), the one thing that stays sharp.

**Facts and backing:**

| Fact in the diagram | Brief · row |
|---|---|
| A larger subject-to-background distance increases background blur, other things equal | `lenses-and-perspective/subject-background-distance.md` F6 |
| The subject stays sharp | same, F6 ("the subject must still be sharp") |
| Farther things look smaller from the same spot | `lenses-and-perspective/perspective-and-compression.md` F1 (single-source) |

Left out: the other three blur factors (aperture, focal length, camera distance) and bokeh quality. Aperture is
`aperture-dof`'s job; this diagram isolates the one control the lesson calls cheapest.

### 2.3 `light-direction`

**Purpose.** The lesson teaches three directions: front is even and flat, side shows shape, back draws a rim and
darkens the front. A fourth column shows overhead midday sun, which drops deep shadows underneath, as the light to
avoid, not a fourth direction to learn. Designed for `03-light/02-light-direction` (sections Front, Side, Back light
and the "Midday sun overhead is the one to avoid for people" sentence).

**Parameters:** none. The lesson places one comparison (R3 table: one `light-direction` embed). A per-direction
`show` enum was considered and not added (§10 question 2).

**viewBox** `0 0 320 120`. Four columns centred at cx = 40, 120, 200, 280. One hatch `<pattern>` per instance (§2
conventions). Subject: a ball, centre (cx, 44) r 16, standing on a ground line (cx − 36, 60) to (cx + 36, 60),
1 `--muted`.

**Divider:** line (240, 8) to (240, 112), 1 `--muted`, dashed `4 3`, round caps. It sets the overhead column apart
from the three taught directions, so the shape of the picture (three, then one) matches the lesson. It is drawn
before the column contents. The back column's ground line ends at x 236 and the overhead one starts at x 244, so the
divider touches neither.

**Sun glyph** (where drawn): core circle r 5 fill `--accent`; eight rays at 45° steps from r 7 to r 10, 1.5
`--accent`, round caps. Drawn before the ball, so the ball hides any part behind it.

| Column | Sun | Ball | Cast shadow (hatched, no outline) |
|---|---|---|---|
| Front (cx 40) | none in view (it is behind the camera) | fill `--bg`, outline 1.5 `--fg`, no hatching | none |
| Side (cx 120) | (cx − 28, 44), light from the left | fill `--bg`; right half `M cx 28 A16 16 0 0 1 cx 60 Z` hatched; outline 1.5 `--fg` | ellipse (cx + 20, 61) rx 14 ry 3 |
| Back (cx 200) | (cx, 26), behind the ball, lower part hidden | fill `--bg`, whole disc hatched; outline **2 `--accent`** (the rim) | ellipse (cx, 64) rx 14 ry 4, toward the camera |
| Overhead (cx 280) | (cx, 10), straight above | fill `--bg`; lower half `M cx−16 44 A16 16 0 0 0 cx+16 44 Z` hatched; outline 1.5 `--fg` | ellipse (cx, 61) rx 10 ry 2 |

**Text:**

| Element | y | Class | Copy (columns left to right) |
|---|---|---|---|
| Labels | 92 | `.label` | Front · Side · Back · Overhead |
| Words | 110 | `.word` | behind you · left or right · behind it · midday sun |

"Overhead" at 15 units is about 70 wide; centred at 280 it spans about 245 to 315 and clears the divider.

Emphasis: the light (sun glyphs) and the rim it draws.

**Facts and backing:**

| Fact in the diagram | Brief · row |
|---|---|
| Front light comes from behind the photographer, is even with few shadows, and looks flat | `light/light-direction.md` F1 |
| Side light comes from the left or right and leaves the far side in shadow, so shape shows | same, F2 |
| Back light comes from behind the subject, outlines its edges (rim light) and darkens its front | same, F4, F5 |
| Overhead midday sun drops deep shadows under the subject's features and reads as unflattering, so it is the one to avoid | same, F28 (single-source); lesson text line "Midday sun overhead is the one to avoid for people" |

Left out: the 45° versus 90° side-light difference (F3), flare (F9 to F12) and exposure for back light (F7, F8). They
are in the text and would need more panels.

### 2.4 `histogram-reading`

**Purpose.** How to read a histogram: dark tones left, midtones in the middle, bright tones right; tones piled against
an edge are clipped; high-key bunches right and low-key bunches left. Designed for `03-light/06-dynamic-range-and-hdr`
("Check, do not guess": clipping), `03-light/07-high-key-and-low-key` ("A high-key histogram bunches toward the right,
and a low-key histogram toward the left") and also fits `04-exposure-camera/06-metering-and-compensation` ("Check with
the histogram").

**Parameters:** `shape: clipped | high-key | low-key`, default `clipped`.

- `clipped` is the default because two of the three lessons teach clipping, and it shows all three zones and both
  edges.
- No `balanced` value. A centred bell would be the misconception both the HDR and metering lessons correct ("A good
  histogram sits in the middle"), and no lesson needs it.
- High-key and low-key are separate values so the author can place each beside its photo.

**viewBox** `0 0 320 132`. Plot from x 16 to 304, baseline y 104, top y 24 (80 units of height).

| Element | Geometry | Style |
|---|---|---|
| Zone dividers | lines x 112 and x 208, y 24 to 104 | 1 `--muted`, dashed `4 3` |
| Histogram area | closed path `M16 104`, then `L x (104 − h)` for the 13 points below, then `L304 104 Z` | fill `--muted`; straight segments, round joins |
| Baseline | line (16, 104) to (304, 104) | 1.5 `--fg`, drawn after the area |
| Emphasis | per shape, below | `--accent` |

Heights `h` at x = 16, 40, 64, 88, 112, 136, 160, 184, 208, 232, 256, 280, 304:

| `shape` | Heights | Emphasis |
|---|---|---|
| `clipped` | 48, 30, 16, 10, 8, 8, 10, 8, 8, 10, 16, 30, 48 | spikes: rect (16, 24, 6 × 80) and rect (298, 24, 6 × 80), fill `--accent`; words "clipped" at (40, 16) and (280, 16), `.word` |
| `high-key` | 0, 0, 2, 4, 6, 10, 16, 28, 46, 66, 76, 56, 12 | top edge of the area (the same points, open polyline) 2 `--accent` |
| `low-key` | 12, 56, 76, 66, 46, 28, 16, 10, 6, 4, 2, 0, 0 | as high-key |

The high-key and low-key ends stop at 12 units so they do not read as a pile against the edge (clipping is a separate
idea; the caption says it can be part of the look).

**Text:** words at (64, 124), (160, 124), (256, 124), `.word`: shadows · midtones · highlights. `clipped` adds the
two "clipped" words above the spikes.

**Facts and backing:**

| Fact in the diagram | Brief · row |
|---|---|
| Shadows left, midtones middle, highlights right | `exposure-camera/metering-and-compensation.md` F28 (single-source); dark left and bright right also F21 (Z30 manual, verified) |
| Bars piled against the right edge are clipped highlights, against the left clipped shadows | same, F28; `light/dynamic-range-and-hdr.md` F2, F4 |
| Clipped areas are pure white or pure black and lose detail | `light/dynamic-range-and-hdr.md` F2 |
| High-key bunches right, low-key bunches left; clipped ends can be intended | `light/high-key-and-low-key.md` F1 |
| There is no single correct shape | `exposure-camera/metering-and-compensation.md` F29 |

The word is "midtones", as the brief writes it. The diagram is a generic brightness histogram, not the Z30 screen
(`dynamic-range-and-hdr.md` F10: the live histogram's type is not sourced).

### 2.5 `stops-ladder`

**Purpose.** One stop halves (or doubles) the light, and the same step exists in aperture, shutter speed and ISO.
Designed for `04-exposure-camera/01-exposure-triangle` ("What a stop is"); also fits `07-manual` ("One stop wider
aperture needs one stop faster shutter, or a lower ISO").

**Parameters:** none. The lesson's point is that all three settings share one unit, so the three rows belong
together. A per-setting variant was considered and not added (§10 question 3).

**viewBox** `0 0 320 156` (unchanged). **Two** value columns centred at x 144 and 240 (96 apart); row labels start
at x 16 ("Aperture", the longest, ends near x 86). The step from the left column to the right one is one stop less
light.

| Element | Geometry | Style / class | Copy |
|---|---|---|---|
| Light row label | (16, 23) | `.labelStart` | Light |
| Light bars | rects centred on each column, y 12, height 12: (120, 12, 48 × 12) and (228, 12, 24 × 12) | fill `--accent` | none |
| Stop guide | line (168, 56) to (216, 56) | 1 `--muted`, round caps | none |
| Stop word | (192, 48) | `.word` | one stop |
| Row labels | (16, 88), (16, 116), (16, 144) | `.labelStart` | Aperture · Shutter · ISO |
| Aperture values | x 144, 240; y 88 | `.label` | f/5.6 · f/8 |
| Shutter values | x 144, 240; y 116 | `.label` | 1/250 s · 1/500 s |
| ISO values | x 144, 240; y 144 | `.label` | ISO 400 · ISO 200 |

Emphasis: the light bars, halving in one step. Values use V2 number format (f/5.6, 1/250 s, ISO 400).

**Facts and backing:**

| Fact in the diagram | Brief · row |
|---|---|
| A stop is one step that doubles or halves the light; one-stop changes exist in aperture, shutter and ISO | `exposure-camera/exposure-triangle.md` F11 (single-source) |
| f/5.6 and f/8 are consecutive whole stops (both in `APERTURE_STOPS` in `aperture-dof.ts`) | `exposure-camera/aperture-and-dof.md` F16 |
| One aperture stop equals one stop of shutter or ISO | `exposure-camera/aperture-and-dof.md` F17 (single-source) |
| 1/250 s to 1/500 s is one stop, equal to ISO 400 to ISO 200 | `exposure-camera/iso-and-noise.md` F17 (Nikon, verified) |
| Smaller f-number, slower shutter, higher ISO give a brighter photo | `exposure-camera/exposure-triangle.md` F12 |

**Brief gap, resolved.** `exposure-triangle.md` F18 and `shutter-speed-and-motion.md` F30 mark the shutter full-stop
sequence as verification required, so the third column (f/11, 1/1000 s, ISO 100) is removed. Every pair left is one
step backed by a verified row: the shutter and ISO pair by `iso-and-noise.md` F17, the aperture pair by
`aperture-and-dof.md` F16 and F17. `aperture-and-dof.md` F18 still marks "one aperture stop exactly halves the light"
as verification required; F16 and F17 carry the row.

### 2.6 `metering-patterns`

**Purpose.** Each metering mode measures a different part of the frame: matrix a wide area, centre-weighted the
middle, spot a small circle on the focus point. Designed for `04-exposure-camera/06-metering-and-compensation`
("Metering modes"). Names as the lesson and brief write them: Matrix, Centre-weighted, Spot.

**Parameters:** none.

**viewBox** `0 0 320 116`. Three frames 88 × 58 (3:2, the DX shape), centred at cx = 56, 160, 264, top y 8 (frame
centre y 37). Frame: rect, fill `--bg`, outline 1.5 `--fg` unless stated. Two hatch patterns per instance: dense
(4 × 4) and sparse (8 × 8).

| Frame | Measured area | Style |
|---|---|---|
| Matrix | the whole frame | frame filled with dense hatch; outline **2 `--accent`** instead of `--fg` |
| Centre-weighted | circle (cx, 37) r 16; the rest of the frame counts less | circle dense hatch with 2 `--accent` outline; rest of the frame sparse hatch |
| Spot | small circle on the focus point | focus point: square 12 × 12 centred (cx + 16, 30), 1.5 `--fg`, no fill; spot circle (cx + 16, 30) r 3.5 fill `--accent`; no hatching |

The spot sits off-centre on purpose: it shows that it follows the focus point, not the frame centre.

**Text:**

| Element | y | Class | Copy |
|---|---|---|---|
| Labels | 88 | `.label` | Matrix · Centre-weighted · Spot |
| Words | 106 | `.word` | wide area · favours middle · small circle |

"Centre-weighted" is about 120 units wide; centred at 160 it spans about 100 to 220 and clears its neighbours.

**Facts and backing:**

| Fact in the diagram | Brief · row |
|---|---|
| Matrix reads a wide area | `exposure-camera/metering-and-compensation.md` F7 |
| Centre-weighted favours the middle of the frame | same, F8 |
| Spot reads a small circle that sits on the current focus point | same, F9 |
| Every mode still aims for a middle grey (caption) | same, F24, F26 (single-source for spot) |

Left out, with reasons: **Highlight-weighted** (F10) has no fixed area; it follows the bright parts of the scene, so
any drawn pattern would invent one. The centre-weighted circle size is illustrative (the real size is set in b2, F8),
and the spot is not to scale (about 3.5 mm on the frame, F9). Matrix's internal zones are not sourced, so no grid is
drawn.

### 2.7 `mode-dial`

**Purpose.** P, S, A and M split the exposure job differently: who picks the aperture and who picks the shutter speed.
Designed for `04-exposure-camera/05-a-s-p-modes` ("The mode dial") and `00-start-here/02-camera-modes` ("The dial").
Generic: letters only, no manufacturer shape, logo or Auto/U positions. The drawing shows four of the dial's
positions; the `aria-label` and caption say so, because the real Z30 dial has eight (Auto, P, S, A, M, U1, U2, U3).

**Parameters:** none. A `selected` letter was considered; neither lesson singles one out, and an arbitrary highlight
would suggest a recommended mode.

**viewBox** `0 0 320 136`.

| Element | Geometry | Style |
|---|---|---|
| Dial | circle (56, 80) r 44 | fill `--bg`, 1.5 `--fg` |
| Inner ring | circle (56, 80) r 34 | 1 `--muted`, no fill |
| Dial letters | P (38, 67), S (74, 67), A (74, 103), M (38, 103) | `.label` |
| List letters | x 120, y 44 / 72 / 100 / 128 | `.label` |
| List text | x 140, same rows | `.wordStart` |

List rows:

| Letter | Text |
|---|---|
| P | camera picks both |
| S | you pick shutter speed |
| A | you pick aperture |
| M | you pick both |

"you pick shutter speed" is the longest line (about 150 units) and ends near x 290, inside the 320 box.

No accent: nothing on a mode dial is the one emphasised thing, and an accent letter would read as "choose this".
The diagram still follows the scheme through `--fg`, `--bg` and `--muted`.

**Facts and backing:**

| Fact in the diagram | Brief · row |
|---|---|
| The dial has more positions than these four, including Auto (caption) | `exposure-camera/a-s-p-modes.md` F1; `start-here/camera-modes.md` F1 |
| P: the camera picks both shutter speed and aperture | `exposure-camera/a-s-p-modes.md` F2; `start-here/camera-modes.md` F4 |
| S: you pick the shutter speed, the camera the aperture | `a-s-p-modes.md` F3; `camera-modes.md` F5 |
| A: you pick the aperture, the camera the shutter speed | `a-s-p-modes.md` F4; `camera-modes.md` F6 |
| M: you set both | `camera-modes.md` F7; `exposure-camera/exposure-triangle.md` F4 |

**Brief gap.** The physical order of positions on the Z30 dial is not sourced (the manual lists the positions; it
does not describe the layout). The diagram places P, S, A, M clockwise from top-left as a generic dial, and neither
the `aria-label` nor the caption claims an order or that these are all the positions. Auto and U1 to U3
(`a-s-p-modes.md` F1, `camera-modes.md` F1) are not drawn, by the Blueprint's "generic P / A / S / M" scope; the
caption names Auto as one of the others.

### 2.8 `tap-to-focus`

**Purpose.** A tap on the subject places the focus area there; locking holds focus and exposure.
Designed for `05-exposure-phone/01-tap-to-focus` ("One tap, two jobs", "Hold to keep it") and
`05-exposure-phone/02-exposure-lock` ("Lock, then slide"). Generic phone: no notch, no buttons, no platform label.

**Parameters:** none. One two-panel diagram (tap, then lock) serves both lessons; each lesson's text names its half.

**viewBox** `0 0 320 132`. Two landscape phones: body rects at (8, 8) and (164, 8), 148 × 76, rx 12, fill `--bg`,
1.5 `--fg`. Preview inside each: nested `<svg>` at (body x + 8, 14), 132 × 64, local coordinates, surface fill
`--line`, then a 1 `--fg` border rect rx 4 in root coordinates.

**Preview scene (local 132 × 64):** ground line (0, 50) to (132, 50), 1 `--muted`; shelf: rect (80, 14, 40 × 22) and
a middle line (80, 25) to (120, 25), 1.5 `--muted`, no fill; mug: rect (40, 32, 16 × 18) fill `--bg`, 1.5 `--fg`,
handle path `M56 36 a5 5 0 0 1 0 10`, 1.5 `--fg`, no fill.

| Element | Panel 1 (Tap) | Panel 2 (Lock) | Style |
|---|---|---|---|
| Focus square | rect (34, 27, 28 × 28) | same | 2 `--accent`, no fill |
| Tap ring | circle (48, 41) r 9 | none | 1.5 `--accent`, no fill |
| Padlock | none | body rect (61, 6, 10 × 8) rx 1.5; shackle path `M63 6 v-2 a3 3 0 0 1 6 0 v2` | body fill `--accent`; shackle 1.5 `--accent`, no fill |

**No exposure control is drawn.** The control beside the focus square is iPhone-only (`exposure-phone/tap-to-focus.md`
F2, `exposure-phone/exposure-lock.md` F3); on a recent Pixel, brightness is adjusted through Edit, not beside the focus
area (`exposure-lock.md` F15). A generic phone must not show it. The padlock is authored SVG, not a platform label;
the lesson text gives the iPhone words "AE/AF Lock".

**Text:**

| Element | x, y | Class | Copy |
|---|---|---|---|
| Labels | 82, 104 · 238, 104 | `.label` | Tap · Lock |
| Words | 82, 122 · 238, 122 | `.word` | sets focus · holds focus and exposure |

"holds focus and exposure" at 13 units is about 150 wide; centred at 238 it spans about 163 to 313, inside the second
phone's width (164 to 312) and the 320 box. If the rendered text overruns 164 to 312 at review, the implementer
reports back rather than shrinking the type.

Emphasis: the focus square, the tap ring and the padlock: where you chose.

**Facts and backing:**

| Fact in the diagram | Brief · row |
|---|---|
| Tapping a spot moves the focus area there | `exposure-phone/tap-to-focus.md` F1 (iPhone), F5 (Pixel) |
| A lock holds focus and exposure together | `tap-to-focus.md` F3 (iPhone), F6 (Pixel); `exposure-lock.md` F1, F2 (iPhone) |
| How you lock differs by phone (caption) | `tap-to-focus.md` F3 versus F6; Samsung unsourced, F15 |

**iOS versus Android.** iPhone locks by touch and hold and shows "AE/AF Lock" (F3); Pixel uses a tap, then a Lock
control (F6); Samsung phones have no tier-1 source (F15). So the panel is named "Lock", not "Touch and hold", and
shows no on-screen text. The tap's effect on brightness (`tap-to-focus.md` F7, single-source) and the exposure control
(iPhone-only) are left to the lesson text.

## 3. States

Diagrams are static. The only states are parameter variants and the V2 states that apply to every embed.

| State | Trigger | What shows | Primary action |
|---|---|---|---|
| Default | registered name, valid parameters | the diagram and its caption, server-rendered, no JavaScript | read |
| `histogram-reading` `shape: clipped` (default) | no `shape`, or `shape: clipped` | U-shaped histogram, accent spikes at both edges, two "clipped" words | read |
| `histogram-reading` `shape: high-key` | `shape: high-key` | hump on the right, accent top edge | read |
| `histogram-reading` `shape: low-key` | `shape: low-key` | hump on the left, accent top edge | read |
| Light / dark | `data-scheme` or system | tokens switch; shade stays hatching, so meaning holds | n/a |
| Each accent | `data-accent` ink, vermilion, cobalt | emphasis elements follow `--accent` (Ink in dark is white); `mode-dial` has none | n/a |
| Phone 390 px / laptop 1440 px | width | §2 table; no horizontal scroll at 320 px | n/a |
| Embed rejected | unknown name, extra key, bad `shape`, YAML that does not parse, or any embed in an assignment or gear tip | nothing at all (V2 §3; the content check fails first) | n/a |

Not applicable (as V2): loading skeleton (the server HTML is the content), empty, error, offline, private versus
shared Shot, optimistic updates, undo, hover, focus (no tab stop), reduced motion (nothing moves).

## 4. Interactions

None. No tab stop, no hover, no pointer handler, no transition, no timer. Focus order on the lesson page is
unchanged from V2. A screen reader reads a diagram as one image with its name, then its caption.

## 5. Copy

| Embed | `aria-label` (exact) | Caption (exact) |
|---|---|---|
| `focal-length-view` | Three frames taken from one spot with the Nikon Z30's two kit lenses. At 16 mm the whole scene fits and a distant tree is tiny. At 50 mm the frame shows a smaller piece of the same scene and the tree is bigger. At 250 mm the tree fills the frame. | Same spot, three focal lengths on the Z30's two kit lenses: a longer lens shows a smaller piece of the scene, so the subject fills more of the frame. |
| `distance-and-blur` | Three views with the same settings and the same distance to a flower. As the background moves from near to farther to far behind it, the flower stays sharp and the background gets softer. | Same settings, same subject: the farther the background sits behind it, the softer it looks. |
| `light-direction` | A ball lit from three directions, then by overhead sun. Front, light from behind you: evenly lit with few shadows. Side, light from the left: the right half is in shadow. Back, light from behind the ball: the front is dark and the edge glows as a rim. Set apart, overhead midday sun: the lower half is in shadow with a small shadow underneath; this is the light to avoid. | Three directions: front is even and flat, side shows shape, back draws a rim. Midday sun overhead drops deep shadows underneath, so avoid it for people. |
| `histogram-reading` `clipped` | Histogram with shadows on the left, midtones in the middle and highlights on the right. Tall spikes at both edges show clipped shadows and clipped highlights. | Tones piled against an edge are clipped: pure black on the left, pure white on the right, with the detail gone. |
| `histogram-reading` `high-key` | Histogram of a high-key photo: most tones bunch toward the highlights on the right. | High-key: the tones bunch to the right. Clipped highlights can be part of the look. |
| `histogram-reading` `low-key` | Histogram of a low-key photo: most tones bunch toward the shadows on the left. | Low-key: the tones bunch to the left. Clipped shadows can be part of the look. |
| `stops-ladder` | One stop halves the light. Each setting takes one step to the right, one stop darker. Aperture: f/5.6 to f/8. Shutter speed: 1/250 s to 1/500 s. ISO: 400 to 200. | One stop halves the light: f/5.6 to f/8, 1/250 s to 1/500 s, or ISO 400 to ISO 200. Any one of these steps makes the photo one stop darker. |
| `metering-patterns` | Three metering modes on a camera frame. Matrix reads a wide area. Centre-weighted favours the middle. Spot reads a small circle on the focus point. | Each mode measures a different part of the frame, and every one still aims for a middle grey. |
| `mode-dial` | Four positions of a camera mode dial: P, S, A and M. P: the camera picks the aperture and the shutter speed. S: you pick the shutter speed. A: you pick the aperture. M: you pick both. | Four of the dial's positions; the real dial has more, such as Auto. Each letter splits the job: who picks the aperture, and who picks the shutter speed. |
| `tap-to-focus` | Two phone screens. Left: a tap on a mug places a focus square there. Right: the same square with a lock, so focus and exposure are held. | Tap a spot to set focus there. Lock to hold focus and exposure; how you lock depends on your phone. |

In-diagram text, repeated from §2 for tests:

| Embed | `<text>` content |
|---|---|
| `focal-length-view` | 16 mm, 50 mm, 250 mm, wide, middle, long |
| `distance-and-blur` | near, farther, far |
| `light-direction` | Front, Side, Back, Overhead, behind you, left or right, behind it, midday sun |
| `histogram-reading` | shadows, midtones, highlights; plus "clipped" twice for `clipped` |
| `stops-ladder` | Light, one stop (once), Aperture, Shutter, ISO, f/5.6, f/8, 1/250 s, 1/500 s, ISO 400, ISO 200 |
| `metering-patterns` | Matrix, Centre-weighted, Spot, wide area, favours middle, small circle |
| `mode-dial` | P, S, A, M (dial and list), camera picks both, you pick shutter speed, you pick aperture, you pick both |
| `tap-to-focus` | Tap, Lock, sets focus, holds focus and exposure |

Rules: sentence case; units with a space (16 mm, 1/250 s, ISO 400); "f/5.6", never "F5.6"; British spelling as the
lessons (Centre-weighted, favours). No error or empty copy: a rejected embed shows nothing.

## 6. Accessibility

- **Text alternative:** each root `<svg>` has `role="img"` and the §5 `aria-label`; its `<text>` children are
  presentational under `role="img"`, and nested panels are `aria-hidden`. The figure is named by its figcaption. Each
  `aria-label` states what the diagram shows, including the variant.
- **Not by colour alone:** every accent element is also distinct in shape or words: the subject is the only tree or
  flower; the rim is the only 2-unit outline in `light-direction`; the overhead column is set apart by a dashed divider
  and the words "midday sun"; shade is hatching; clipped spikes carry the word "clipped"; halving is in bar length; the
  lock is a padlock shape; each metering area is a hatched region with an outline. `mode-dial` uses no accent.
- **Scheme safety:** no element relies on `--bg` being light. Shade is hatching (§2 conventions), so light direction
  and metering areas read the same in dark mode.
- **Targets and focus:** none; diagrams are not interactive (2.5.8 does not apply).
- **Reduced motion:** nothing animates in any mode.
- **Zoom and reflow:** the SVG scales with the column, so 200 % text zoom does not enlarge SVG text; the
  `aria-label` and the caption (real HTML text) carry every fact for readers who need larger type. At the 320 px
  minimum width a 13-unit word renders near 11.6 px; this is the trade-off V2 accepted, and the caption holds the
  meaning. At 390 px and wider no rendered text is under 14.5 px.

Contrast (tokens from `src/app/tokens.css`; graphics 3:1, text 4.5:1; values from the V2 §6 table):

| Pair | Light | Dark | Needs | Used by |
|---|---|---|---|---|
| Labels `--fg` on `--bg` | 18.9:1 | 18.9:1 | 4.5:1 | all |
| Words `--muted` on `--bg` | 5.3:1 | 6.7:1 | 4.5:1 | all |
| Hatching `--muted` on `--bg` | 5.3:1 | 6.7:1 | 3:1 | light-direction, metering-patterns |
| Divider `--muted` on `--bg` | 5.3:1 | 6.7:1 | 3:1 | light-direction |
| Histogram area `--muted` on `--bg` | 5.3:1 | 6.7:1 | 3:1 | histogram-reading |
| Accent shapes on `--bg` | Ink 18.9, vermilion 5.1, cobalt 7.1 | Ink 18.9, vermilion 6.6, cobalt 6.9 | 3:1 | stops bars, spikes, sun, rim, lock, focus square |
| Accent subject on scene `--line` | Ink 14.7, vermilion 4.4, cobalt 5.9 | Ink 13.6, vermilion 4.5, cobalt 4.8 | 3:1 | focal-length-view, distance-and-blur, tap-to-focus |
| Trees, hill `--muted` on `--line` (before blur) | 4.2:1 | 4.8:1 | 3:1 | focal-length-view, distance-and-blur (blur lowers it on purpose) |
| Borders `--fg` on `--line` | 14.7:1 | 13.6:1 | 3:1 | panels, phone previews |

## 7. Tokens and components

- **Tokens used:** `--bg`, `--fg`, `--muted`, `--line`, `--accent`, `--font-body`. No new tokens, no hard-coded
  colour, no `style` string, no opacity tricks.
- **Icons:** none from Lucide; the sun, padlock, camera and dial are authored SVG shapes, like V2's opening glyph.
- **Components (new, server, no props unless stated), in `src/domains/learning/ui/embeds/`:** `FocalLengthView.tsx`,
  `DistanceAndBlur.tsx`, `LightDirection.tsx`, `HistogramReading.tsx` (props `{ shape }`), `StopsLadder.tsx`,
  `MeteringPatterns.tsx`, `ModeDial.tsx`, `TapToFocus.tsx`. Each follows `ApertureOpenings.tsx`: `learn.figure` +
  `styles.diagram`, `data-embed`, one root `<svg role="img">`, a `figcaption` with `learn.figCaption`.
- **Registry (`domain/embeds.ts`):** eight new entries, kind `diagram`. Seven take `z.strictObject({})`;
  `histogram-reading` takes `z.strictObject({ shape: z.enum(['clipped', 'high-key', 'low-key']).default('clipped') })`.
- **`EmbedView` (`ui/embeds/index.tsx`):** eight new `case`s in the exhaustive `switch`.
- **Fixed data** (histogram heights, blur and tree-scale table, crop table) lives as readonly consts in each
  component. It is drawing data, not a domain rule, so no new `domain/` module is needed.
- **CSS (`embeds.module.css`) additions:** `.strokeFg { stroke: var(--fg) }`, `.labelStart` and `.wordStart` (as
  `.label` and `.word` with `text-anchor: start`). These are classes over existing tokens, not new tokens.
- **Reused:** `.figure`, `.figCaption` (learn); `.diagram`, `.label`, `.word`, `.round`, `.fill*`, `.strokeMuted`,
  `.strokeAccent` (embeds).

### Implementation and security notes

- No parameter except `shape` reaches a component; `shape` is a strict enum used only to pick a row from a const
  table. Nothing from content is written to an attribute string, `href`, `style`, `class` or markup.
- No `dangerouslySetInnerHTML`. No client component, no `'use client'`, no import from `server/`.
- `useId` provides the hatch pattern ids (`light-direction`, `metering-patterns`) and the blur filter ids
  (`distance-and-blur`); sanitise as `ApertureDof`. React allows `useId` in server components (§10 question 9).
- Validation: render each diagram (and each `shape`) at 390 px and 1440 px, in light and dark, with all three
  accents; read each with VoiceOver or NVDA and hear the §5 name, then the caption.

## 8. Bans respected

- Emoji icons: none; the sun, padlock, camera and dial are authored SVG.
- Kicker or eyebrow labels: none. Labels name a shape directly above them; no label sits above a heading.
- Decorative monospace: none; numbers use Inter tabular lining figures.
- Glass and backdrop blur: none. `distance-and-blur` blurs an SVG group because blur is what it teaches (as V2's
  scene); it is not a surface effect.
- Gradient text and gradients: none. The histogram has no dark-to-light strip; zones are named in words.
- Breadcrumbs for wayfinding: unchanged from L2.
- Craft floor: no card around diagrams, no coloured side border, no shadow, no unicode glyph standing in for an
  icon, no grey text under 4.5:1, no motion. No brand colour fill behind images: scene surfaces are `--line`.
- Brands: no manufacturer artwork on `mode-dial`; no platform label or device detail on `tap-to-focus`, and no
  iPhone-only exposure control.

## 9. Test hooks

### Registry (`tests/unit/learning/embeds.test.ts`, `domain/embeds.ts`)

| Case | Assert |
|---|---|
| Each of the eight names with no other key | valid; kind `diagram` |
| `name: histogram-reading` with no `shape` | valid, `shape` defaults to `clipped` |
| `shape: high-key`, `shape: low-key`, `shape: clipped` | valid |
| `shape: balanced`, `shape: High-Key`, `shape: 1`, `shape: "<b>x</b>"`, `shape: https://x` | invalid |
| Any key on the seven parameterless diagrams (`show: front`, `caption: x`) | invalid (strict object) |
| Extra key next to a valid `shape` | invalid |
| Reading time | a body with one of these embeds adds 0.2 min |

Red first: all eight names are unregistered today, so every positive case fails.

### Render to static markup (`tests/unit/learning/markdown.test.ts` style, embeds enabled)

For every diagram: `data-embed="{name}"`; exactly one `role="img"`, with the exact §5 `aria-label`; a `<figcaption`
with the exact §5 caption; every §5 `<text>` string present; no `<pre`, `<input` or `<button`; markup matches
neither `/#[0-9a-fA-F]{3,6}\b/` nor `style=`.

| Case | Extra assert |
|---|---|
| `focal-length-view` | nested viewBoxes `0 0 96 64`, `44.64 29.76 30.72 20.48`, `56.928 37.952 6.144 4.096`; `aria-label` and caption both contain "Z30" |
| `distance-and-blur` | three `stdDeviation` values 1, 2.5, 4.5 in that order; three different filter ids |
| `light-direction` | one `<pattern`; one circle with `stroke-width="2"` and the accent stroke class (the rim); `<text>` "Overhead" and "midday sun" present; no `<text>` equal to "Top" or "overhead" (lower case); one dashed line at x 240 |
| `histogram-reading` default | the `clipped` `aria-label` and two "clipped" `<text>` elements |
| `histogram-reading` `shape: high-key` / `low-key` | the matching `aria-label`; no "clipped" text |
| `stops-ladder` | exactly two accent rects, widths 48 and 24; "one stop" `<text>` exactly once; no "f/11", "1/1000 s" or "ISO 100" anywhere in the markup |
| `metering-patterns` | no "Highlight-weighted" text |
| `mode-dial` | no accent class anywhere in the markup; `aria-label` starts "Four positions of"; caption contains "the real dial has more" |
| `tap-to-focus` | no "AE/AF" text; no "reframe" anywhere in the output; no "exposure control" in the `aria-label`; accent elements are exactly the two focus squares, one tap ring and the padlock (no line or circle at local x 68) |
| Two copies of an id-using diagram in one body | pattern and filter ids are unique in the page |
| Rejected: `histogram-reading` `shape: balanced` | no `data-embed`, no `<figure`, no `<pre` |
| Embeds off (assignment, gear tip) | a valid diagram block renders nothing |

### Rendered (verifier at 390 px and 1440 px; a later E2E subtask)

| Embed | Query |
|---|---|
| `focal-length-view` | `getByRole('img', { name: /^Three frames taken from one spot with the Nikon Z30's two kit lenses/ })` |
| `distance-and-blur` | `getByRole('img', { name: /^Three views with the same settings/ })` |
| `light-direction` | `getByRole('img', { name: /^A ball lit from three directions, then by overhead sun/ })` |
| `histogram-reading` | `getByRole('img', { name: /^Histogram with shadows on the left/ })` (clipped); `/^Histogram of a high-key photo/`; `/^Histogram of a low-key photo/` |
| `stops-ladder` | `getByRole('img', { name: /^One stop halves the light/ })` |
| `metering-patterns` | `getByRole('img', { name: /^Three metering modes/ })` |
| `mode-dial` | `getByRole('img', { name: /^Four positions of a camera mode dial: P, S, A and M/ })` |
| `tap-to-focus` | `getByRole('img', { name: /^Two phone screens/ })` |
| Any | `getByRole('figure', { name: <§5 caption> })`; `scrollWidth <= innerWidth` at 390 px |

## 10. Open questions

Defaults below are applied in this spec; the owner may override at PR review.

1. **Blur in a diagram.** V2 §7 allows `feGaussianBlur` only in a demo. `distance-and-blur` needs it to show its one
   claim. Default: allowed for this diagram, fixed values from a const table, bounded 0.5 to 8 as V2. This extends a
   V2 rule; no new token or visual-direction change.
2. **`light-direction` per direction.** Default: no `show` parameter; one four-up view (three directions plus
   overhead, set apart), placed once (R3). Add `show: front | side | back | overhead` later only if the author wants
   one under each section.
3. **`stops-ladder` per setting.** Default: no parameter; all three rows always, because the lesson's point is that
   they share a unit.
4. **`histogram-reading` default and values.** Default `clipped`; no `balanced` value, since a centred bell is the
   misconception two lessons correct.
5. **The 1/1000 s column.** Resolved in round 1: `content-reviewer` rejected it, so the fallback applies (two columns,
   §2.5). A third column can return once a brief verifies the shutter full-stop sequence (`exposure-triangle.md` F18,
   `shutter-speed-and-motion.md` F30).
6. **"midtones" or "mid-tones".** Default "midtones", as `metering-and-compensation.md` F28 writes it.
7. **`mode-dial` order and scope.** Default: P, S, A, M clockwise from top-left, no Auto or U positions drawn, no
   accent. The `aria-label` says "four positions" and the caption says the real dial has more; neither claims an
   order. The real Z30 layout is not sourced.
8. **`tap-to-focus` lock label.** Default: a padlock shape and the word "Lock", no on-screen text, because iPhone
   ("AE/AF Lock", touch and hold) and Pixel (Lock control) differ and Samsung is unsourced.
9. **`useId` in server components.** Default: used for pattern and filter ids. If the build rejects it, the
   implementer reports back before switching to fixed ids, because fixed ids collide when a diagram appears twice.
10. **`focal-length-view` and phones.** Default: Z30 focal lengths only, named as the Z30 kit lenses in the caption
    and `aria-label`. A phone variant (0.5x, 1x, tele) is not added: tele factors vary by model (`zoom-vs-walk.md`
    F14), so one picture would be wrong for many phones.

## Revisions, round 1

Stage 5 `content-reviewer` findings, resolved in this file only (no other file changed).

- **HIGH, `stops-ladder`:** 1/500 s to 1/1000 s had no verified brief row. Took the §10 question 5 fallback: two
  columns (f/5.6, f/8; 1/250 s, 1/500 s; ISO 400, ISO 200; bars 48, 24), columns moved to x 144 and 240, one stop
  guide and one "one stop" word, viewBox unchanged. `aria-label`, caption, facts table, brief-gap note and test hooks
  updated.
- **HIGH, `tap-to-focus`:** the exposure control beside the focus square is iPhone-only (`tap-to-focus.md` F2,
  `exposure-lock.md` F3; Pixel adjusts brightness via Edit, `exposure-lock.md` F15). Removed from both panels, the
  `aria-label`, the caption and the "Tap" word ("sets focus"). Lock still holds focus and exposure
  (`tap-to-focus.md` F3, F6; `exposure-lock.md` F1, F2, all verified). The single-source F7 row is no longer used.
- **MEDIUM, `mode-dial`:** the drawing implied the whole dial; the Z30 dial has eight positions (`a-s-p-modes.md` F1,
  `camera-modes.md` F1). Drawing kept; `aria-label` now opens "Four positions of a camera mode dial" and the caption
  says the real dial has more, such as Auto. No order or completeness claimed.
- **MEDIUM, `light-direction`:** "Top" read as a fourth direction to learn. Column renamed "Overhead" with the word
  "midday sun" (`light-direction.md` F28), a dashed divider at x 240 sets it apart, and the `aria-label` and caption
  now present three directions plus overhead as the light to avoid (the lesson's own wording).
- **MEDIUM, `focal-length-view`:** 16, 50 and 250 mm are Z30 kit-lens values (`kit-lenses.md` F1, F8) shown in a
  `device: any` lesson. The caption and `aria-label` now name the Z30's two kit lenses. Crop ratios re-cited to
  `kit-lenses.md` F2 and F9 (tan of the half-angles), replacing the `perspective-and-compression.md` F7 citation.

**Not changed (LOW).** Listed for the record; no action this round:

- "midtones" wording in `histogram-reading`
- "middle grey" wording in the `metering-patterns` caption
- the "Light" row label in `stops-ladder`
- the sun position in the back-light column of `light-direction`

## Revisions, round 2

Stage 5 `content-reviewer` finding, resolved in this file only.

- **HIGH, `tap-to-focus`:** the `aria-label` and caption said focus and exposure "stay fixed while you reframe" for a
  generic phone. Only iPhone backs that (`exposure-phone/exposure-lock.md` F8); a Pixel lock tracks a moving subject
  (`exposure-phone/tap-to-focus.md` F5, F6). Removed the reframe claim from the `aria-label`, the caption, the Purpose
  line and the facts table (the F8 row is dropped). The `aria-label` now ends "so focus and exposure are held" and the
  caption reads "Lock to hold focus and exposure; how you lock depends on your phone." A test hook asserts no "reframe"
  in the output.
