# Learning context

The content catalog: courses, lessons, assignments and Gear tips read from `content/`
([ADR 0014](../../../docs/adr/0014-ddd-light-bounded-contexts.md),
[ADR 0007](../../../docs/adr/0007-content-as-markdown-in-repo.md)). So far only the catalog loader and its
validation, the Markdown renderer and the Learn pages (L2), progress: lessons read and assignments completed (L7),
navigation derived from them: previous and next, completion ticks and resume (N2), bookmarks (N3), and practice first (U2).

## Public exports (`index.ts`)

| Export | Kind | Does |
|---|---|---|
| `parseCourse`, `parseLesson`, `parseAssignment`, `parseGearTip` | functions | Validate one file's frontmatter with Zod; throw on invalid input |
| `Course`, `Lesson`, `Assignment`, `GearTip`, `Catalog` | types | Frontmatter plus `file` (a `Lesson` also has optional `figures`); `Course`, `Lesson` and `Assignment` carry the path-derived `slug` (a Course has no body); lessons, assignments and tips carry `body`; a `GearTip` has `profile` and `lesson` instead of a slug |
| `validateCatalog` | function | Cross-file rules; returns every problem, each naming the file and slug |
| `visibleLessons` | function | Hides lessons for the other device kind (`null` shows all); returns the shown lessons and `hiddenCount` |
| `loadCatalog` | function, server-only | Reads, parses and validates `content/` (or an explicit root); rejects naming the file and slug. The default root is memoised once per server process in production (content changes only with a deploy) and per request in dev |
| `resolveGear`, `hiddenNote`, `gearTipFor` | functions | Pure gear helpers: turn the current Gear profile and the profile list into a `Gear` (`none` and `error` show all lessons), the "N lessons hidden" note, and the exact `lesson` + `profile` Gear tip match |
| `learnHomeModel`, `coursePageModel`, `lessonPageModel`, `assignmentPageModel` | functions | Pure page models (`domain/page-model.ts`); return `null` for an unknown course, lesson or assignment (exact slug lookup), and the route calls `notFound()`. A lesson or assignment for the other device returns a model with a device note, not `null`. `coursePageModel` and `lessonPageModel` take an optional trailing `progress`: outline lessons then carry `read`, assignment items carry `complete` (both `false` without it), and `lessonPageModel` returns `prev` and `next` `PagerLink`s. `coursePageModel` lessons also carry `drillsDone`, `drillsTotal` and `milestones` (checkpoints and capstones placed after the last visible lesson they cover; unplaced ones stay in `checkpoints` and `capstones`). `lessonPageModel` also returns `practiseOpen` (a drill of the lesson is incomplete) and `drillShots` (shots its drills ask for; 0 and false when the lesson is hidden for the gear). `assignmentPageModel` returns `prev` ("Back to lesson") and `next` for drills only (via the owning lesson, first visible owner by order); checkpoints and capstones get `null` for both. See [Navigation and resume](#navigation-and-resume) `learnHomeModel`'s `gearLine` carries `showAllLink: { label: 'Show all', href: '/me' }` only in the `set` state; `LearnHomeView` renders it after "Change gear" |
| `assignmentOptions` | function | Pure: every assignment grouped by course order as `{ slug, title, courseTitle, kind, covers: { slug, title }[] }`, the upload sheet's destinations and Technique choices |
| `shotWalls`, `ShotWall` | function, type | `(catalog, links)` to the walls a shot appears on, `{ href, title, selfCheck }[]`: assignment pages (with the assignment's self-check), the lesson that owns each assignment, and lessons named in `techniques`; unknown slugs are dropped. Pure; routes pass its result to the shots lightbox, learning never imports shots |
| `Breadcrumbs` | server component | `({ crumbs: Crumb[] })`: the breadcrumb `<nav>`; the last item is the current page, and below 768 px only the last two show. The learn views use it, and `/spin/[id]` imports it from here |
| `Gear`, `Crumb`, `AssignmentItem`, `PagerLink`, `GearProfileLike`, `CurrentGearLike` | types | Page-model input and output shapes. `PagerLink` is `{ label, title, href }`; `title` is `null` only for "Back to Learn". `visibleSequence(catalog, device)` (all visible lessons, courses then lessons by `order`) is exported from `domain/page-model.ts` for `progress.ts` but not from `index.ts` |
| `LearnHomeView`, `CourseView`, `LessonView`, `AssignmentView` | server components | Render a page model (`ui/views.tsx`); routes import only these. `CourseView` takes an optional `resume` (`ResumeLesson` or `null`): the course page marks the lesson whose `href` matches "Up next" with a Start link (nothing read in this course) or Continue link, and marks nothing when the resume lesson is in another course. `LearnHomeView` takes an optional `continueCard` node, an optional `resume` (`ResumeLesson` or `null`, rendered as `ResumeLine` under the heading), an optional `rhythm` node (P5: the rhythm line, in a wrapper under the Continue card; the route passes `RhythmLine` from `up-next.tsx` because `learning` may not import `shots`), an optional `bookmarks` node (the Bookmarks section, between Continue and Courses), an optional `recent` node (E7: shots' `RecentlyShared` strip, after Bookmarks and before Courses; renders nothing when empty) and per-course `progressLabel`s, `LessonView` an optional `endOfLesson` node (the Mark as read slot, rendered inside `PractiseStep` when the lesson has a visible drill), an optional `drillSlots` (`Record<string, Thumb[]>`, thumbs per drill slug, built by the route from the shots wall) and an optional `bookmark` node (the toggle in the header's meta row), and `AssignmentView`'s `wall` an optional `completed` flag (adds "· Completed"). `LessonView` takes an optional `wall` node and `AssignmentView` an optional `wall` (`{ slots, progressLabel, extras }`) that routes build from the shots context; without it the slots stay empty. A filled slot may carry an optional `badge` node (E1: the shots context's `ShareBadge`), which `FrameSlots` renders after the slot's link, never inside it. `AssignmentView` also takes an optional `postHref`, which turns the first empty frame slot into an "Add shot" link. `LessonView` and `AssignmentView` end with a `LessonPager`. The `GearTip` component is internal |
| `LessonOutline` (internal) | server component | Course page (`variant="full"`, takes `upNext: { href, action, drill? } \| null`; action is Start, Continue or Practise; rows show unread number, half ring or tick disc, and `milestones` rows after their lesson) and lesson page (`variant="compact"`) outline. Full-variant lesson rows and every assignment row are `ListRow`s; the compact variant keeps plain links with row tints and no chevron. Assignment rows carry a Lucide kind icon (`Camera` drill, `Flag` checkpoint, `Award` capstone) and the required count ("6 shots"). Not exported from `index.ts` |
| `ListRow` (internal) | server component | U1 tappable row: marker, title link stretched over the whole row (accessible name is the title only), meta, optional Start or Continue action link, right `ChevronRight`. Used by `LessonOutline` and its assignment lists; not exported from `index.ts`. Design: [U1 spec](../../../docs/design/specs/U1-tappable-rows.md) |
| `isComplete`, `courseProgress`, `courseProgressLabel`, `shotsToGoLabel`, `nextUp` | functions | Pure progress rules (`domain/progress.ts`). `isComplete(linked, required)` is `linked >= required`. `courseProgress(catalog, courseSlug, gear, progress)` counts visible lessons read and assignments done (`null` for an unknown course); `courseProgressLabel` formats "3 of 8 lessons · 2 of 6 assignments" (`null` when nothing is read or done); `shotsToGoLabel(posted, required)` gives "2 shots to go" or "3 of 3 shots"; `nextUp(catalog, gear, progress)` is `practiseFirst`'s result when there is one, else the first visible assignment not completed (courses, then each lesson's drills, then its placed milestones, then unplaced checkpoints and capstones), or `null` when all are done. `practiseFirst(catalog, gear, progress)` is the first incomplete visible drill of the most recently read visible lesson as a `NextUp` with `practise: true`, or `null` (see [Navigation and resume](#navigation-and-resume)) `resumeLesson(catalog, gear, progress)` is the Learn home "Next unread lesson" (rules in [Navigation and resume](#navigation-and-resume)) |
| `Progress`, `CourseProgress`, `NextUp`, `ResumeLesson`, `MarkReadState`, `Thumb` | types | `Progress` holds the `readLessons` and `completedAssignments` slug sets and `readOrder`, the read lesson slugs with the latest `read_at` first (ties by slug); `NextUp` is `{ assignment, lesson, courseTitle, practise }` (`practise` is true when it came from `practiseFirst`); `ResumeLesson` is `{ title, href, courseTitle }`; `MarkReadState` is `{ status: 'idle' \| 'read' \| 'error' }`; `Thumb` is a card slot: `{ src }` (`src` null when the image is unavailable) or `null` for an empty slot |
| `loadProgress` | function, server-only | The signed-in learner's `Progress` from the two tables (per-request cache, filtered by `user_id` and by RLS); signed out gives empty sets; a database error throws. It also selects `read_at` (read-only: N2 never writes it) to fill `readOrder` |
| `recordAssignmentProgress` | function, server-only | `(linked: { assignmentSlug, count }[])`: for each exactly matching catalog assignment whose count reaches `shots_required`, inserts a row with `on conflict do nothing`. Returns `{ ok: true }` or `{ ok: false, error: 'unauthenticated' \| 'server_error' }`. Not a server action: the confirm route calls it |
| `markLessonRead` | server action | `(prev, formData)`: validates the `lesson` field with Zod, requires a signed-in user and an exact catalog lesson slug, inserts once (`on conflict do nothing`), then revalidates `/learn`. Returns a `MarkReadState` |
| `MarkReadButton`, `MarkReadBoundary` | client components | `MarkReadButton` is the Mark as read form (`useActionState`; takes `lesson`, `initiallyRead` and the action as a prop because `ui/` never imports `server/`). `MarkReadBoundary` is an error boundary around it: a rejected action call shows the offline line and a retry instead of reaching `learn/error.tsx` |
| `LessonPager`, `ResumeLine` | server components | `LessonPager` is the `<nav aria-label="Previous and next">` at the end of a lesson or drill page; it takes `prev` and `next` (each a `PagerLink` or `null`) and renders nothing when both are null; with `quietNext` (while a drill is open) the next link reads "Skip to next lesson" or "Skip to next course" and is styled quiet. `ResumeLine` is the "Next unread lesson: title · course" link under the Learn home heading; given `practise` it reads "Practise title before moving on" instead |
| `PractiseStep` (internal) | server component | U2 lesson closing step (`#practise`): "Now practise it", one drill card (the first open drill, frame slots from `drillSlots`, Open drill link), "And N more" links for other drills, then the Mark as read slot. Renders nothing without drills. Not exported from `index.ts`. Design: [U2 spec](../../../docs/design/specs/U2-practice-first.md) |
| `FriendsLink` (internal), `friends` prop | server component, prop | E3: "See what friends shot (N)" under a drill card (`PractiseStep`) and under each assignment row of the lesson rail (`AssignmentList`, small). `LessonView` takes an optional `friends` (`Record<assignmentSlug, { href, count }>`) and passes it down. The lesson route builds it from the shots context's `everyoneCount` (counts of 1 or more only; a failed count drops its link), with `href` `<assignment href>?view=everyone#wall`, so learning never imports shots. No count, or 0, renders nothing. `FriendsLink` is not exported from `index.ts`. Design: [E3 spec](../../../docs/design/specs/E3-everyone-wall.md) |
| `ContinueCard`, `UpNextCard` | server components | Presentational cards for `nextUp`'s result with `slots` and `posted`. The Learn home Continue card and the sidebar Up next card; the app composes them in `src/app/(app)/_components/up-next.tsx` because the slots need Shots |
| `bookmarksModel`, `BookmarkItem`, `BookmarkRow`, `BookmarkState` | function, types | Pure (`domain/bookmarks.ts`): `bookmarksModel(catalog, rows)` turns `BookmarkRow`s (`lesson_slug`, `created_at`) into `BookmarkItem`s (`slug`, `title`, `courseTitle`, `href`), newest first. Slugs no longer in the catalog are dropped, and the list is not gear-filtered. `BookmarkState` is `{ status: 'idle' \| 'saved' \| 'removed' \| 'error' }` |
| `loadBookmarks` | function, server-only | The signed-in learner's `BookmarkRow`s from `lesson_bookmarks` (filtered by `user_id` and by RLS); signed out gives none; a database error throws |
| `toggleBookmark` | server action | `(prev, formData)`: validates `lesson` and `bookmarked` (`'true'` or `'false'`, the desired state) with Zod, requires a signed-in user and an exact catalog lesson slug, then inserts (`on conflict do nothing`) or deletes, and revalidates `/learn`. A repeat is idempotent. Returns a `BookmarkState` |
| `BookmarkButton`, `BookmarkList` | components | `BookmarkButton` is the client toggle in the lesson header (`useActionState`; takes `lesson`, `initiallyBookmarked` and the action as a prop because `ui/` never imports `server/`). `BookmarkList` renders the Learn home Bookmarks section from `BookmarkItem`s. Design: [N3 spec](../../../docs/design/specs/N3-bookmarks.md) |
| `Markdown` | server component | Renders a Markdown `source` string with react-markdown and GFM (tables); raw HTML is never turned into elements and unsafe link URLs are dropped. Takes the lesson's `figures` and renders an image only as a figure (see [Figures](#figures)); an `embeds` prop (default `false`, set only by `LessonView`) turns on [Embeds](#embeds) |

## Routes

| Route | Shows |
|---|---|
| `/learn` | Continue card, Bookmarks section (when any), courses with progress, gear line |
| `/learn/[course]` | Tappable lesson rows with nested assignments; the resume lesson marked Up next (U1) |
| `/learn/[course]/[lesson]` | Lesson, Bookmark toggle, Gear tip, Mark as read, assignments; outline is a native `<details>` drawer below 1024 px |
| `/learn/[course]/assignments/[assignment]` | Assignment brief and frame slots; slots fill with the user's shots, each a link to its lightbox (L6), and the first empty slot links to the upload sheet (`?post`) |

Each route awaits `params`, `loadCatalog()`, `currentGearProfile()` and `loadGearProfiles()` together; the Learn home, lesson and assignment routes add `loadProgress()`. The Learn home and lesson routes also load `loadBookmarks()`; if it fails, the Learn home hides the Bookmarks section and the lesson page leaves the toggle off, and neither page errors. The Continue card is its own async component in the Learn home page, not part of that `Promise.all`.
`learn/loading.tsx` and `learn/error.tsx` (the only client component) cover loading and failure. Design:
[L2 spec](../../../docs/design/specs/L2-learn-pages.md).

## Figures

A lesson photo is a standard Markdown image in the body plus a `figures` entry in the lesson frontmatter
([DL-0017](../../../docs/ai-methodology/decision-log.md), [ADR 0023](../../../docs/adr/0023-lesson-images-free-licence.md)):

```yaml
figures:
  - src: /lessons/composition/leading-lines-railway.webp
    caption: The rails pull the eye to the far end of the frame.
    width: 1600
    height: 1067
    credit:
      author: Example Author
      author_url: https://commons.wikimedia.org/wiki/User:Example
      source_url: https://commons.wikimedia.org/wiki/File:Example.jpg
      licence: cc0           # unsplash | pexels | cc0 | pdm | cc-by-4.0 | original
      licence_url: https://creativecommons.org/publicdomain/zero/1.0/
      modified: resized      # none | resized | cropped
      retrieved: 2026-10-16
```

The file lives at `public/lessons/<course-slug>/<name>.webp` (or `.svg` for a self-made diagram). Fetch a photo with
`./run content:image` ([local development](../../../docs/engineering/local-development.md#lesson-images)).

**Rendering rules** (`ui/Markdown.tsx`, `ui/LessonFigure.tsx`): an image renders only when it is alone in its
paragraph, has alt text, its `src` matches `/lessons/<course>/<name>.webp|.svg` and a `figures` entry has that `src`.
Every other image renders nothing. A figure is `<figure>` with a plain `<img>` (width, height, `loading="lazy"`,
`decoding="async"`) and a `<figcaption>` holding the caption and a credit line. The source site and licence name come
from `licence`, never from content; only `https://` credit URLs become links. Tables render through GFM. Fenced
`embed` blocks render as described in [Embeds](#embeds).

**Reading time** (`domain/reading-time.ts`): `readingMinutes(body)` is
`max(1, round(words / 200 + 0.2 × images + 0.2 × diagrams + 0.5 × demos))`. Words come from prose only: embed blocks, image
syntax, link URLs and reference definitions are not counted (link text is). A registered `diagram` counts 0.2 and a
`demo` 0.5 (an unregistered block counts as a demo; it fails the check anyway). The page models turn it into the "N min read" label; `reading_minutes` in frontmatter fails the check.

## Embeds

A diagram or demo is a fenced `embed` block holding one YAML mapping with a `name` and that embed's parameters
([DL-0017](../../../docs/ai-methodology/decision-log.md), [V2 spec](../../../docs/design/specs/V2-lesson-embeds.md)).
The registry is `EMBEDS` in `domain/embeds.ts`: each entry has a `kind` (`diagram` is static, `demo` is
interactive) and a strict Zod parameter schema.

| Name | Kind | Parameters |
|---|---|---|
| `aperture-dof` | demo | `start`: one of 3.5, 4, 5.6, 8, 11, 16, 22 (default 5.6) |
| `aperture-openings` | diagram | none |
| `focal-length-view` | diagram | none |
| `distance-and-blur` | diagram | none |
| `light-direction` | diagram | none |
| `histogram-reading` | diagram | `shape`: `clipped`, `high-key` or `low-key`; optional, default `clipped` |
| `stops-ladder` | diagram | none |
| `metering-patterns` | diagram | none |
| `mode-dial` | diagram | none |
| `tap-to-focus` | diagram | none |
| `shutter-speed` | demo | `start`: one of 1/1000, 1/500, 1/250, 1/125, 1/60, 1/30, 1/15, 1/8, 1/4 (default 1/125) |
| `exposure-triangle` | demo | `balance`: `none`, `aperture`, `shutter` or `iso` (default `none`); reference f/8, 1/125 s, ISO 400 |
| `composition-grid` | demo | `image`: a `/lessons/<course>/<name>.webp` path equal to one of the same lesson's `figures` `src`; `start`: `off`, `thirds`, `golden` or `diagonals` (default `thirds`) |

What each diagram shows, where it suits and its limits ([V4 spec](../../../docs/design/specs/V4-lesson-diagrams.md) §2):

- `focal-length-view`: one scene, a longer focal length takes in a smaller piece. Suits perspective and zoom-vs-walk lessons. The values are the Z30 kit lenses, so place it in Z30 context.
- `distance-and-blur`: same settings, the farther the background sits behind the subject, the softer it looks. Suits subject-background distance.
- `light-direction`: front, side and back light, plus overhead midday sun as the one to avoid. Suits the light-direction lesson.
- `histogram-reading`: dark tones left, bright tones right; `clipped` piles tones on an edge, `high-key` bunches right, `low-key` bunches left. Suits dynamic range, high-key and low-key, and metering.
- `stops-ladder`: one stop halves or doubles the light, the same step in aperture, shutter speed and ISO. Shows two steps only. Suits the exposure triangle and manual mode.
- `metering-patterns`: the part of the frame matrix, centre-weighted and spot metering measure. Suits metering and compensation.
- `mode-dial`: P, S, A and M split the aperture and shutter-speed choice. Shows four of the dial's positions, not all eight. Suits camera modes and A/S/P.
- `tap-to-focus`: tap places the focus area, lock holds focus and exposure. Shows no exposure control and makes no claim that focus stays fixed on reframing (iPhone-only). Suits tap-to-focus and exposure-lock.

**Add an embed:** add an `EMBEDS` entry in `domain/embeds.ts`, a component under `ui/embeds/`, and a `case` in
`EmbedView` (`ui/embeds/index.tsx`). The `switch` is exhaustive, so a registry name without a case does not compile.
Then list it in the content-authoring skill.

**Render rules** (`ui/Markdown.tsx`): an embed renders only when `embeds` is on, which only `LessonView` passes, and
only when it parses. Anything else renders nothing: no frame, no `<pre>`. Other code blocks are unchanged. A remark
plugin drops embed blocks nested in a quote or list, so a nested block never renders.

**Check rules** (`lessonEmbedProblems`, `bodyEmbedProblems`, run by `validateCatalog`): the YAML parses (safe load
through gray-matter's engine, no `---` line, no `__proto__` key); `name` is registered; parameters match the schema,
with no extra keys; the fence starts at column 0, not in a quote or list and not indented; assignments and gear tips
hold no embeds. A `composition-grid` `image` must equal a `figures` `src` of the same lesson, and that figure needs a
non-empty `alt` (`lessonEmbedProblems` takes the lesson's `figures`). Each message names the file.

**Grid photo:** a `figures` entry may carry an optional non-empty `alt`, required when a `composition-grid` uses it.
The grid counts as that figure's use in the lesson (`embedImages(body)` in `domain/embeds.ts`, not in the barrel), so
no body image is needed. `EmbedView` takes the lesson's `figures`; `Credit` is exported from `ui/LessonFigure.tsx`.
The exposure maths is pure in `domain/exposure-triangle.ts` (`exposureOffset`, `moveSetting`, `meterSentence`,
`noteSentence`, `markerX`).

## Navigation and resume

Derived from catalog `order` and `lesson_progress`; N2 writes nothing
([DL-0023](../../../docs/ai-methodology/decision-log.md), [N2 spec](../../../docs/design/specs/N2-learn-navigation.md)).

- **Previous** stays within the course; the first lesson has none. **Next** crosses into the next course that has a
  visible lesson (label "Next course", skipping courses whose lessons are all hidden) and the last lesson ends with
  "Back to Learn".
- A lesson hidden for the current Gear (wrong device) gets no `prev` or `next`. Checkpoints and capstones get no pager.
- **Resume** (`resumeLesson`) is the first unread visible lesson after the most recently read visible lesson,
  wrapping to the first unread one; `null` when every visible lesson is read; the first visible lesson when none is
  read. Read slugs outside the visible sequence (orphaned or other device) are ignored as the anchor.
- `read_at` is insert-only, so re-reading a lesson does not move Resume.
- **Practice first (U2):** `practiseFirst` anchors on the most recently read visible lesson (same rule as Resume) and returns its first incomplete visible drill; Continue, the sidebar Up next and the Resume line prefer it. Nothing is gated: the pager only changes wording while a drill is open.
- **Where resume shows:** the Learn home `ResumeLine`, and on the course page as the "Up next" row (`CourseView`'s `resume`, from the same `resumeLesson` result; no new derivation). The word "Up next" here means the next lesson; the sidebar Up next card means the next assignment.

## Owned tables

- `lesson_progress`: one row per Lesson the user marked read (`user_id`, `lesson_slug`, `read_at`).
- `assignment_progress`: one row per Assignment the user completed (`user_id`, `assignment_slug`, `completed_at`).
- `lesson_bookmarks`: one row per Lesson the user bookmarked (`user_id`, `lesson_slug`, `created_at`).

Columns, policies and grants are in [data model](../../../docs/engineering/data-model.md#learning-progress-tables) for
the progress tables and [data model](../../../docs/engineering/data-model.md#publiclesson_bookmarks) for bookmarks.

## Rules

- **Progress is insert-only and sticky** ([DL-0013](../../../docs/ai-methodology/decision-log.md)). Owner select and insert
  only; no update or delete, so deleting a Shot does not un-complete an Assignment. Writes use
  `upsert(..., { ignoreDuplicates: true })` (`on conflict do nothing`), so a repeat keeps the first timestamp.
- **Bookmarks are owner-only and deletable**, unlike progress. Select, insert and delete; no update. The action takes
  the desired state, so a double tap is idempotent. Rows for lessons that left the catalog are ignored at render.
- **Progress is never written on a GET.** A Lesson is read only through the explicit `markLessonRead` action. An
  Assignment is recorded by the confirm route, which composes `ownLinkCounts` from shots with
  `recordAssignmentProgress`, because the contexts never import each other. If the write fails, confirm answers 500
  and the client's retry converges. Only `assignment_slug` links count, not capstone covers or Techniques.
- Slugs are permanent: progress rows are keyed by catalog slug, so renaming a lesson or assignment orphans them.
- Slugs come from the path, never from frontmatter: `NN-` prefix stripped; a lesson is `<course>/<lesson>`, an
  assignment is `<course>/<file stem>`. `Course` has no body.
- `validateCatalog` checks: duplicate slugs; a lesson's `assignments` exist in its course; `covers` resolve to
  lessons; a drill covers 1, a checkpoint 2 to 4, a capstone 1 or more lessons from its own course; a Gear tip names
  a known profile and lesson; plus the figure rules below.
- Figure rules (`domain/figures.ts`, run by `validateCatalog`; each message names the file): an image has alt text; its
  `src` is `/lessons/<this course>/<name>.webp` or `.svg`; it has a `figures` entry; it sits on its own line between
  blank lines; no duplicate `figures` entry; no `figures` entry unused in the body; images in assignments and gear
  tips are refused (lessons only for now). Images inside code are ignored.
- Credit rules (frontmatter schema): `licence` is one of `unsplash`, `pexels`, `cc0`, `pdm`, `cc-by-4.0`, `original`;
  every licence except `original` requires `author`, `author_url`, `source_url` and `licence_url`; URLs are
  `https`; `modified` and `retrieved` are required.
- File rules (`scripts/figure-files.ts`, run by `./run checks` through `scripts/check-content.ts`): each declared
  file exists under `public/` with the declared `width` and `height`, and no file under `public/lessons/` goes
  unreferenced. The check loads `sharp`.
- Frontmatter in `---js` form is refused, so content never runs code. Symlinks are skipped.
- Gear profile slugs are read from `content/gear/<slug>/` directory names, not through identity, because the content
  check runs under tsx where the `@/` alias and the identity barrel do not load (DL-0012).
- `loadCatalog` imports `server-only`; the barrel re-exports it, so client components may only `import type` from
  `@/domains/learning`.
- Reading time is computed from the body (diagram 0.2, demo 0.5 per embed); `reading_minutes` is rejected (`z.never`).
- Content is read at runtime; `next.config.ts` traces `./content/**/*` for `/learn/**` (DL-0012).

## Links

[Glossary](../../../docs/engineering/glossary.md) ·
[Decision log](../../../docs/ai-methodology/decision-log.md) ·
[Design spec §4 and §5](../../../docs/superpowers/specs/2026-10-15-photo-academy-design.md) ·
[Local development](../../../docs/engineering/local-development.md) ·
[Learn Blueprint](../../../docs/planning/completed/261015b_learn.md) ·
[L7 design spec](../../../docs/design/specs/L7-progress.md) ·
[N2 design spec](../../../docs/design/specs/N2-learn-navigation.md) ·
[U1 design spec](../../../docs/design/specs/U1-tappable-rows.md) ·
[U2 design spec](../../../docs/design/specs/U2-practice-first.md)
