# Decision Log

Append-only record of decisions that matter but do not warrant an ADR. A Blueprint's **Decision record** field
points here as `DL-NNNN`. Never rewrite or reorder entries; supersede with a new one. System-wide or
hard-to-reverse decisions go to `docs/adr/` instead.

Entry format:

```markdown
### DL-NNNN: <decision in one line>

- **Date:** YYYY-MM-DD
- **Task:** <link to the Blueprint, or what prompted it>
- **Context:** <the problem and the forces at play>
- **Decision:** <what was chosen>
- **Alternatives rejected:** <option (reason); option (reason)>
- **Rationale:** <the decisive factor>
- **Reversibility:** <Easy | Moderate | Hard — and why>
- **Consequences:** <good and bad, including follow-ups owed>
```

---

## Entries

### DL-0001: Port the AI methodology from agentic-workflows, interactive only, adapted to this stack

- **Date:** 2026-10-15
- **Task:** Methodology port requested by the owner (no Blueprint — documentation and agent config only)
- **Context:** ADR 0013 decided to reuse the owner's AI methodology from the
  agentic-workflows repo (thinking-phase → Task Blueprint →
  autonomous-execution) without its unattended path. The source version is written for a PHP multi-tenant
  monolith: Phinx migrations, PHPStan, `./do` commands, tenant isolation, EDA, Copilot issue dispatch.
- **Decision:** Port the methodology docs, the two entry-point skills, six supporting skills and eight agents.
  Adapt gates to `./run` (ADR 0011), the no-go list to Supabase RLS / service-role / applied migrations / R2 /
  secrets / force-push / merging, the strongest-tier list to RLS, migrations, auth, signed URLs and service-role
  use, and the roster to `architect`, `implementer`, `test-writer`, `code-reviewer`, `security-auditor`,
  `supabase-migration-engineer`, `technical-writer`, `refactoring-specialist`. Drop the auto-proceed bar, the
  issue template, EDA, tenant and PHP material.
- **Alternatives rejected:** Copying the source files verbatim (most rules would be wrong for this stack and
  agents would follow them); writing a new, smaller methodology from scratch (loses the review loop, run record
  and stop rules that already work for the owner).
- **Rationale:** The process is stack-independent; only the gates, risks and roster are not. Adapting those keeps
  one way of working across the owner's projects.
- **Reversibility:** Easy — documentation and agent definitions only; no application code depends on them.
- **Consequences:** Security knowledge lives in one `secure-coding` skill instead of the source's six topic skills;
  split it when it grows. Agents can only run gates once `./run` and the local Supabase stack exist (PRD 1).
  The verification and publication grants are documented, not enforced by permission config.

### DL-0002: Seven-step pipeline per subtask, tests red before build, micro-blueprint floor

- **Date:** 2026-10-15
- **Task:** Methodology update requested by the owner (no Blueprint — agent, skill and methodology docs only)
- **Context:** DL-0001's execution loop was build → review → rework. Tests were written alongside or after the
  build, so nothing showed they could fail; UI states were left to the implementer; acceptance ticks came from
  build agents' own reports; documentation was an optional add-on in the last stage; changes under 20 lines
  skipped planning entirely. Content authoring sat with the technical writer.
- **Decision:** Every subtask runs seven steps — 1 Think (`architect`, in the thinking phase), 2 Design
  (`ui-designer` writes `docs/design/specs/<subtask>.md`), 3 Tests red (`test-writer`), 4 Build from the failing
  tests (`implementer`, `supabase-migration-engineer`, `refactoring-specialist` or `content-author`), 5 Review
  (`code-reviewer` + `security-auditor` when triggered; HIGH/MEDIUM rework, max 2 rounds, both reviews repeat),
  6 Test (`verifier`, which owns acceptance-tick evidence and never fixes code), 7 Document (`technical-writer`,
  then a docs-only `code-reviewer` pass). Every code change needs at least a micro-blueprint. Subtasks carry
  **Design spec** and **Docs to update** fields. Six skills added: `rls-testing`, `supabase-migrations`,
  `nextjs-supabase-patterns`, `ui-implementation`, `content-authoring`, `e2e-verification`. The roster lives in
  [specialist-team.md](specialist-team.md).
- **Alternatives rejected:** Tests in the same step as the build (no proof a test can fail); design inside the
  implementer (states and accessibility get decided under deadline by the cheapest model); the verifier fixing
  what it finds (it would verify its own fix); red-proof via `git stash` (can drop untracked files or conflict on
  pop) — replaced by a reverse-apply on a clean, committed tree; keeping the size exemption (small changes are
  where missing negative tests hide).
- **Rationale:** Each step's output is the next step's input, so each can be checked by someone who did not
  produce it. The decisive factor is privacy: a red RLS test is the only proof the policy, not a typo, is what
  denies access.
- **Reversibility:** Easy — agent definitions, skills and docs only; no application code depends on them.
- **Consequences:** More agent dispatches per subtask (roughly double) and a commit before verification, so the
  verifier works on a clean tree. Docs written after review need their own docs-only review. Several skill paths
  (`tests/db/helpers.ts`, `playwright.config.ts`, the token file) describe the planned Foundation layout and must
  be updated when the code lands. The `impeccable` craft floor is a user-global skill, so `ui-designer` falls back
  to `visual-direction.md` bans where it is not installed.

### DL-0003: Golden-hour card reads location at use time only, or a typed place

- **Date:** 2026-10-15 · **Status:** Superseded by DL-0005
- **Context:** PRD 04 adds a golden/blue hour card. Sun times need a rough position; PRODUCT principle 3 and ADR 0009 keep photo GPS unstored.
- **Decision:** Sun times are computed on-device. Position is either read from the device at that moment (rounded, never stored, logged or sent to our servers) or typed as a place by the user. A typed place is stored on the profile only if the user taps "Save as my home place".
- **Alternatives rejected:** storing last device location (privacy); server-side lookup with coordinates (sends location off-device).
- **Consequences:** Needs a bundled place list with a compatible licence (verification required); denied permission falls back to the typed place.

### DL-0004: Content pipeline with research briefs and independent review

- **Date:** 2026-10-15 · **Status:** Accepted (owner)
- **Context:** Lessons teach facts (camera settings, Z30 menus, phone features). An author that researches, writes and judges its own work repeats its own mistakes.
- **Decision:** Content subtasks run research (`content-researcher`, brief per lesson at `docs/research/lessons/<course-slug>/<lesson-slug>.md`) → write (`content-author`, brief facts only) → independent review (`content-reviewer`, opus) → owner field test. HIGH/MEDIUM findings return to the author, max 2 rounds; an unsourceable fact is removed. Decks need no brief.
- **Alternatives rejected:** one agent researching and writing; code pipeline for content (no fact checking).
- **Consequences:** More steps per lesson; facts traceable; briefs committed with content. Brief-only facts are enforced by review, not automation.

### DL-0005: Golden-hour position from the browser timezone (tzdb), exact location optional

- **Date:** 2026-10-15 · **Status:** Accepted (owner) · Supersedes DL-0003
- **Context:** DL-0003 needed a bundled city list with an unclear licence. The owner prefers a coarse, manageable list (country or timezone) or a free external service.
- **Decision:** Default position = principal city of the browser's IANA timezone, from tzdb `zone1970.tab` (public domain), bundled as generated JSON; no permission prompt, offline. Users may pick another zone (saved as `profiles.home_timezone` only on request) or read exact device location once (never stored). City search via a free geocoding API is deferred.
- **Alternatives rejected:** country list (centroids less accurate than zone cities, and countries span zones); bundled GeoNames city dump (size, CC BY attribution upkeep); external API by default (sends data to a third party).
- **Consequences:** Times can be off by ~20-30 min at the edges of wide zones; UI labels them "approx.". No licence risk; list regenerated when tzdb changes.

### DL-0006: Local dev and CI shape

- **Date:** 2026-10-15
- **Task:** [Foundation Blueprint](../planning/current/261015a_foundation.md), subtask 4.1
- **Context:** ADR 0011 chose one `./run` script, Compose for the app and the Supabase CLI for Supabase. Details were open.
- **Decision:** Supabase commands run on the host via `npx supabase@2.121.0`; npm, next, tsc, ESLint and Vitest run in a `node:22-bookworm-slim` container; `CI=true` runs the Node tools natively. App port is bound to `127.0.0.1` and overridable with `APP_PORT` (default 3000). `.env.local` is generated from `supabase status` with the URL rewritten to `host.docker.internal`. TypeScript 6.0.3 and ESLint 9 are pinned for typescript-eslint peer compatibility. The identity barrel re-exports a server-only loader, so client components may only `import type` from `@/domains/identity` until a client-safe entry exists (revisit in 4.2).
- **Alternatives rejected:** Supabase CLI in a container (needs the Docker socket); Node on the host for everything (drifts from CI).
- **Rationale:** Same Node version locally and in CI, and no secret ever printed or committed.
- **Reversibility:** Easy, scripts and config only.
- **Consequences:** Host needs Node for `npx`. Supabase CLI ports bind to all interfaces and CLI 2.121.0 cannot restrict that (see [local-development.md](../engineering/local-development.md)).

### DL-0007: Local dev uses a dedicated R2 dev bucket, no MinIO

- **Date:** 2026-10-15
- **Task:** [Foundation Blueprint](../planning/current/261015a_foundation.md), subtask 4.1
- **Context:** Architecture left "R2 dev bucket or local stub" open.
- **Decision:** Local development uses a dedicated R2 dev bucket. No MinIO or other stub. R2 code lands in PRD 2.
- **Alternatives rejected:** MinIO (another container, behaviour differs from R2 signing).
- **Rationale:** One storage implementation to maintain; the bucket stays private ([ADR 0005](../adr/0005-cloudflare-r2-for-photos.md)).
- **Reversibility:** Easy, no R2 code exists yet.
- **Consequences:** Photo work needs R2 dev credentials and network access; creating them is owner-gated.

### DL-0008: Login switched to username/password + invite code (ADR 0018); magic-link work snapshotted

- **Date:** 2026-10-15
- **Task:** [Foundation Blueprint](../planning/current/261015a_foundation.md), subtask 4.2
- **Context:** Magic links (ADR 0010, 0017) need outbound email and a sending domain the owner will not buy.
- **Decision:** Login is username + password, sign-up needs the invite code, no email anywhere ([ADR 0018](../adr/0018-username-password-invite.md)). The magic-link build of 4.2 is snapshotted on branch `feat/magic-link-auth` at commit `962cc8a`.
- **Alternatives rejected:** Google sign-in, Firebase bridge, Gmail SMTP (see ADR 0018).
- **Rationale:** Works inside the installed iOS PWA and needs no email infrastructure.
- **Reversibility:** Moderate; Google sign-in can be added later as an extra provider by a new ADR.
- **Consequences:** The owner is the only password-reset path; ADR 0010 and 0017 are superseded.

### DL-0010: Sign-up mechanism changed to server-only (ADR 0019)

- **Date:** 2026-10-15 · **Status:** Accepted (owner)
- **Context:** 4.2 security review MEDIUM: open GoTrue sign-up with the anon key bypasses the invite code.
- **Decision:** ADR 0019 — `enable_signup = false`; admin `createUser` after the invite check, from
  `src/lib/supabase/admin.ts` only.
- **Consequences:** contract for 4.2 rework round 2; the architect's approach A is superseded by B.

### DL-0011: Sign-in rate limiting accepted as-is for now

- **Date:** 2026-10-15 · **Status:** Accepted (owner)
- **Context:** 4.2 security review MEDIUM: every sign-in reaches GoTrue from the app server's single IP, so its
  per-IP limit is one global bucket — an attacker could make everyone see "Too many attempts". Which GoTrue limiter
  governs password sign-in (token ~150 vs OTP/sign-up) is unverified.
- **Decision:** accept the risk for a 4-5 user app; no app-side throttle now. The 4.2 acceptance criterion
  "repeated failed sign-ins hit the configured rate limit" is waived and recorded as a deviation.
- **Revisit when:** a lockout or brute-force attempt is observed, or before inviting anyone beyond the friend group.
- **Consequences:** production limits are still set explicitly at 4.7 (`deployment.md`).

### DL-0015: Local auth settings and session cookie for 4.2

- **Date:** 2026-10-15 · **Status:** Accepted (owner)
- **Task:** [Foundation Blueprint](../planning/current/261015a_foundation.md), subtask 4.2
- **Context:** ADR 0018 and 0019 fix the login model; the local Supabase config and cookie still needed pinning.
- **Decision:** `[auth] enable_signup = false`; `[auth.email] enable_signup = true` (enables the email provider in CLI 2.121, needed for password sign-in); confirmations off; minimum password 10; local `sign_in_sign_ups = 1000`; `[local_smtp] enabled = false`. The session cookie is `sb-photo-academy-auth-token`, HttpOnly, SameSite Lax, Secure in production (the `@supabase/ssr` default is not HttpOnly).
- **Alternatives rejected:** `[auth.email] enable_signup = false` (blocks password sign-in); the library-default cookie.
- **Reversibility:** Easy; config and constants. Config changes need `./run down && ./run up`.
- **Consequences:** Production limits and settings are set at 4.7 (`deployment.md` lands then); local values are in [local development](../engineering/local-development.md).

### DL-0009: Theme is server-rendered from the profile row

- **Date:** 2026-10-15
- **Task:** [Foundation Blueprint](../planning/current/261015a_foundation.md), subtask 4.5
- **Context:** The learner's accent and colour scheme must follow them across laptop and phone and must not flash on
  load. An inline script or `localStorage` would need CSP relaxation and would not sync (secure-coding X4).
- **Decision:** The root layout renders `<html data-accent data-scheme>` on the server from the profile columns
  `theme_accent` and `theme_scheme`, read through a `cache()`-wrapped query. No inline script, no `localStorage`.
  `system` is handled in CSS by `prefers-color-scheme`. Profile columns land with the PRD that first uses them.
- **Alternatives rejected:** inline script reading `localStorage` (X4, no cross-device sync); cookie-only theme
  (no cross-device sync).
- **Rationale:** One source of truth, synced across devices, nothing executed before hydration.
- **Reversibility:** Easy; the columns are additive and the layout read is one function.
- **Consequences:** The root layout reads cookies, so every route is dynamic. It adds one `getUser()` per request on
  top of the proxy's; `verifiedUser()` shares it among the layout and page readers.

### DL-0014: EXIF stored as typed columns; share columns deferred to PRD 6

- **Date:** 2026-10-16 · **Status:** Accepted
- **Task:** [Learn Blueprint](../planning/completed/261015b_learn.md), subtask L3
- **Context:** The design spec §4 sketched `shots.exif (json)` and `is_shared`/`is_hidden`. PRD 2 stores only the
  ADR 0006 whitelist, and nothing reads sharing until PRD 6.
- **Decision:** `shots` has typed nullable columns `aperture`, `shutter`, `iso`, `focal_mm`, `lens` plus `taken_at`
  and `device_type`; no json blob and no GPS column. `is_shared` and `is_hidden` are added in PRD 6. Spec §4 is
  updated. Deviations recorded in [data model](../engineering/data-model.md): `shot_links` has primary key
  `(shot_id, assignment_slug)` and no separate `shot_id` index; extra checks on `shutter`, `lens`, `assignment_slug` and
  technique slugs, positive and size-capped EXIF numbers, and a 10-link cap per shot. These storage bounds exist
  because direct PostgREST inserts skip Zod and could fill the 500 MB free tier.
- **Alternatives rejected:** `exif` json (no database-level whitelist, a GPS key could be stored by a direct
  PostgREST insert); adding the share columns now (unused, and a policy decision owned by PRD 6).
- **Rationale:** Typed columns make the EXIF whitelist a schema fact that RLS and column grants enforce.
- **Reversibility:** Moderate; a new migration can add a column, but dropping stored values is a data change.
- **Consequences:** Adding an EXIF field is a migration plus a column grant. PRD 6 adds a permissive select policy
  and the share columns. Key layout and upload limits: [ADR 0020](../adr/0020-upload-and-storage-contract.md).

### DL-0016: Supabase new API keys and keep-alive RPC

- **Date:** 2026-10-15 · **Status:** Accepted (owner, option B)
- **Task:** [Foundation Blueprint](../planning/current/261015a_foundation.md), subtask 4.7
- **Context:** Production uses Supabase's new publishable and secret API keys, and the legacy JWT keys are to be
  disabled. The Free plan pauses a project without activity; a table read denied by RLS or grants rolls back and, as
  measured locally, is absent from `pg_stat_statements`, so it may not count. Supabase only says "a few user
  requests to the database per day".
- **Decision:** Rename `SUPABASE_ANON_KEY` to `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SERVICE_ROLE_KEY` to
  `SUPABASE_SECRET_KEY`; `./run up` writes them from `supabase status -o env`. Disable the legacy keys only after the
  production smoke test passes. The daily cron calls `public.keepalive()`, an anon-executable function that returns
  `1`, `security invoker`, constant body, instead of a denied table read. `CRON_SECRET` guards the route.
- **Alternatives rejected:** keep the legacy names and keys (they are being disabled); a denied table read (may not
  count as activity); a table read through a public policy (exposes data for no gain).
- **Rationale:** a successful function call is the most likely thing to count, and exposing a constant leaks nothing.
- **Reversibility:** Easy; one migration and env names. Re-enable the legacy keys in the dashboard if needed.
- **Consequences:** Verification required: that this call keeps the project from pausing. Check on day 8 after the
  first cron run; if the project is paused, supersede this entry. Owner checklist: [deployment.md](../engineering/deployment.md#owner-checklist-for-47).

### DL-0012: Content read at runtime; Markdown rendered with react-markdown, raw HTML off

- **Date:** 2026-10-16
- **Task:** [Learn Blueprint](../planning/completed/261015b_learn.md), subtask L1
- **Context:** Learn pages need lesson text from `content/` on Vercel, where file tracing cannot see files read by
  dynamic paths. Lesson Markdown must render without letting content inject HTML.
- **Decision:** `loadCatalog()` reads `content/` at runtime. `next.config.ts` lists
  `outputFileTracingIncludes` for `/learn/**` (`./content/**/*`) alongside the existing `/me` entry. Markdown
  is rendered by react-markdown in a server component with raw HTML off (`Markdown` in the learning context). The
  Vercel preview tracing check is pending (4.7); the fallback is a prebuild-generated module.
- **Run decisions (L1):**
  - (a) The loader derives Gear profile slugs from `content/gear/<slug>/` directory names instead of validating
    through `@/domains/identity`, because the content check runs under tsx, where the `@/` alias and the identity
    barrel (CSS modules) do not load. `scripts/check-content.ts` still runs identity's `loadGearProfiles`.
  - (b) `Course` has no body; an assignment slug is course plus file stem.
- **Alternatives rejected:** build-time compiled content module (extra build step, kept as fallback); raw HTML in
  Markdown (injection risk).
- **Reversibility:** Easy; one config key and one loader.
- **Consequences:** A new route outside `/learn/**` that loads the catalog needs its own tracing key. Verify on
  the Vercel preview at 4.7.

### DL-0017: Lesson figures from frontmatter credit records, embeds as fenced blocks, reading time computed

- **Date:** 2026-10-16
- **Task:** [Lesson visuals Blueprint](../planning/completed/261016b_lesson-visuals.md), subtask V1; licences and the
  asset rule are in [ADR 0023](../adr/0023-lesson-images-free-licence.md)
- **Context:** Lessons need photos, diagrams and demos with a credit the app cannot forge or lose, without letting
  Markdown pull in arbitrary images or markup. The hand-set `reading_minutes` (5 to 8) had no relation to the
  lesson length.
- **Decision:** A photo is standard Markdown image syntax in the body plus a `figures` entry in the lesson's
  frontmatter (`src`, `caption`, `width`, `height`, `credit`). The renderer drops every image that is not alone in
  its paragraph, has no alt text, has a `src` outside `/lessons/<course>/<name>.webp|.svg`, or has no `figures`
  entry. Diagrams and demos will be fenced `embed` blocks (registry and components arrive in V2). Reading time is
  computed from the body, not set in frontmatter.
- **Run decisions (V1):**
  - (a) The credit record requires `author`, `author_url`, `source_url` and `licence_url` for every licence except
    `original`, not only for CC BY.
  - (b) An image must sit on its own line between blank lines; the content check fails otherwise, so the renderer
    never has to guess at inline images.
  - (c) `.svg` is allowed in the `src` allowlist next to `.webp`, for self-made diagrams.
  - (d) Reading minutes are `max(1, round(words / 200 + 0.2 × images + 0.5 × embed blocks))`. Words come from
    prose only: embed blocks, image syntax, link URLs and reference definitions are excluded (link text counts).
    Until V2 adds the registry, every embed block counts as a demo (0.5). `reading_minutes` in frontmatter is
    rejected by `z.never`, with a message, rather than silently dropped.
  - (e) `./run content:image` follows redirects by hand and checks every hop against the three-host allowlist
    (5 hops, 25 MB, 30 s per request, `image/*` responses only). It refuses to overwrite an existing file and
    rotates by the EXIF orientation before stripping metadata.
  - (f) The content check now imports `sharp` (a devDependency) to read each declared image's size, so it runs it
    in `prebuild` on Vercel; `sharp` is not a runtime dependency of the app.
- **Alternatives rejected:** a custom `figure` Markdown directive or `remark-directive` (another dependency for what
  a standard image plus frontmatter does); credit written in the body (can be forgotten or altered per lesson);
  keeping `reading_minutes` (drifts from the text); `next/image` (a plain `<img>` with a known size needs no image optimiser or third-party fetch).
- **Rationale:** The renderer allowlist plus a frontmatter credit record keeps licence data in one validated place
  and means a wrong image path fails the check instead of rendering as a broken or foreign image.
- **Reversibility:** Moderate. Renderer and check are code; once lessons carry `figures` entries and `embed`
  blocks, changing the syntax means editing every such lesson.
- **Consequences:** Every photo needs a credit record and a file under `public/lessons/<course>/`; an unreferenced
  file fails the check. Images in assignments and gear tips are rejected for now. Verification required: that
  `sharp` loads in the Vercel `prebuild` step (checked on the PR preview).
- **Update 2026-10-16 (V2):** Embeds now exist: registry `EMBEDS` in `domain/embeds.ts`, parameters validated by
  strict Zod schemas. Reading time counts a diagram 0.2 and a demo 0.5, replacing the flat 0.5 in (d). Run
  decisions: the YAML is parsed with gray-matter's safe engine instead of importing `js-yaml`, with `---` and
  `__proto__` refused first; an embed fence that is nested in a quote or list, or indented, fails the content check
  and the renderer drops it, so only column-0 blocks render. Embeds are allowed in lessons only.

### DL-0018: `shot_links` slugs are catalog slugs `<course>/<stem>`

- **Date:** 2026-10-16 · **Status:** Accepted (orchestrator, under the owner's PRD 2 grant)
- **Task:** [Learn Blueprint](../planning/completed/261015b_learn.md), subtask LF (`fix/shot-link-slugs`)
- **Context:** L3 checked `shot_links.assignment_slug` and each Technique against the bare-stem pattern
  `^[a-z0-9]+(-[a-z0-9]+)*$` (Techniques also at most 50 characters), and the confirm schema mirrored it. The
  catalog emits assignment and lesson slugs as `<course>/<stem>`, and a capstone's Techniques are lesson slugs from
  `covers`, so no Shot could link to a real assignment. The L6 architect found it.
- **Decision:** A fix-forward migration replaces both CHECKs with
  `^[a-z0-9]+(-[a-z0-9]+)*/[a-z0-9]+(-[a-z0-9]+)*$`, at most 100 characters each. A bare stem is no longer valid.
  `LINK_SLUG` and `MAX_LINK_SLUG_LENGTH` in `shots/domain/limits.ts` (domain-internal) are the app-side copy the confirm schema uses.
- **Alternatives rejected:** storing stems only (not unique across courses); encoding `/` as `--` (the slug rule
  forbids `--`); accepting both shapes (a bare stem names no catalog entry, so it would only hide a bug).
- **Rationale:** The database should accept exactly what the catalog emits, so a wall query by slug matches.
- **Reversibility:** Easy while `shot_links` is empty; once rows exist, a change of slug shape is a data migration.
- **Consequences:** The migration re-adds the CHECKs, so it fails if a bare-stem row exists; production had none
  (uploads not live). The owner pushes it to production. Membership in the catalog is still not checked by the
  database; walls only show links whose slug the catalog knows.

### DL-0019: Upload sheet state in `?post`; queue items carry the verified user id

- **Date:** 2026-10-16 · **Status:** Accepted (orchestrator, under the owner's PRD 2 grant)
- **Task:** [Learn Blueprint](../planning/completed/261015b_learn.md), subtask L5 (`feat/upload-pipeline`)
- **Context:** The upload sheet is opened from the camera button, the sidebar and the frame slot on an assignment
  page. The queue lives in the browser's IndexedDB, which is shared by every account that signs in on that browser.
  Security review round 1 found that a queue filled under one account could be flushed under the session of another.
- **Decision:** (a) The sheet is open while the URL has the `?post` search param. There is one `UploadSheet` in the
  `(app)` layout, and every trigger is a link to `?post`. (b) Each queue item is tagged with the verified user id
  (`currentUserId()`, a `getUser()` call), not the username. (c) The sign body carries `owner`, a UUID, and the server
  answers 401 before any count or grant if it differs from the session user. (d) The client flushes only items whose
  owner is the signed-in user. (e) Signed PUT URLs may stay in IndexedDB until they expire; the client stops using
  one 540 s after signing, 60 s before the server's 600 s expiry.
- **Alternatives rejected:** sheet state in React context or a store (not linkable, lost on reload; links need no
  client state); tagging items with the username (a render-time value, not a verified identity); clearing the queue on
  sign-out (loses Shots the owner may still want; the owner decided to keep it).
- **Rationale:** A link is the simplest trigger and gives Back-button close for free. The server check is the control;
  the client tag only avoids sending the wrong account's Shots.
- **Reversibility:** Easy. Both are code, and no data depends on them.
- **Consequences:** A queued item stays on the device after sign-out and is posted when its owner signs in again. A
  signed PUT URL in IndexedDB is a bearer URL for one object until it expires (at most 600 s), bound to its content
  type and exact length; it is never logged. Ties to [ADR 0021](../adr/0021-jpeg-upload-output.md) for the content
  type.

### DL-0013: Learning owns progress; completion is stored, sticky and recorded at confirm

- **Date:** 2026-10-16 · **Status:** Accepted (orchestrator, under the owner's PRD 2 grant)
- **Task:** [Learn Blueprint](../planning/completed/261015b_learn.md), subtask L7 (`feat/learn-progress`)
- **Context:** Learners need to see which lessons they read and which assignments they completed, and the app needs
  a "next" assignment. Lessons and assignments are content, not rows (spec §4), so progress is keyed by catalog
  slug. The Shots context stores Shots and links; the Learning context knows `shots_required`.
- **Decision:** (a) `lesson_progress` and `assignment_progress` are owned by `learning`. (b) Rows are owner-only and
  insert-only: select and insert policies for the owner, no update or delete, so completion is sticky and deleting a
  Shot does not un-complete an Assignment. (c) An Assignment is recorded complete when the confirm route sees the
  user's own linked Shots reach `shots_required`; `shots` supplies the counts (`ownLinkCounts`), `learning` decides
  and writes (`recordAssignmentProgress`), and the confirm route composes the two because the contexts never import
  each other. (d) A failed progress write makes confirm answer 500; confirm is idempotent, so the client retry
  converges and the write ignores duplicates. (e) A Lesson counts as read only through the explicit "Mark as read"
  action, never on a GET, scroll or time on page. (f) Content slugs are permanent: renaming one orphans progress.
- **Alternatives rejected:** counting links at read time (loses sticky completion once a Shot is deleted); a database
  trigger on `shot_links` (the `shots_required` threshold lives in content, not the database); marking a Lesson read
  on page view (a GET that writes, and not a deliberate act); recording progress inside `confirmUpload` (shots would
  import learning).
- **Rationale:** Sticky rows keep the record honest and make the write idempotent. Composing in the route keeps
  context boundaries ([ADR 0014](../adr/0014-ddd-light-bounded-contexts.md)).
- **Reversibility:** Moderate. Tables and the sticky rule are cheap to change before many rows exist; renaming a slug
  after launch needs a data migration.
- **Consequences:** Accepted risks: a user can insert their own progress rows through the API, which only changes
  their own progress and is visible to no one else; there is no per-user row cap, as the app is invite-only. If the
  progress write fails after the Shot is stored, confirm answers 500 and the retry repairs it. The sidebar Up next
  card can be stale after an upload until the next navigation (L5 follow-up: refresh after a flush). Data model:
  [data-model.md](../engineering/data-model.md#learning-progress-tables).

### DL-0020: A capstone may cover a subset of its own course's lessons

- **Date:** 2026-10-16 · **Status:** Accepted (orchestrator, under the owner's PRD 3 grant; Content Blueprint Q1)
- **Task:** [Content Blueprint](../planning/completed/261016a_content.md), subtask K8.0
- **Context:** Course 8 "Genres" ends each genre with a small capstone (3 shots) covering one or two genre
  lessons, not the whole course. The spec said a capstone covers "the course".
- **Decision:** A `capstone` covers 1 or more lessons, all from its own course. `validateCatalog` already
  enforced exactly this since L1 (`COVERS_ARITY.capstone` is `[1, Infinity]`; a lesson from another course fails,
  naming the file and slug), with tests in `tests/unit/learning/catalog.test.ts`. K8.0 only aligns the spec,
  glossary and `content-authoring` skill. No code or database change.
- **Alternatives rejected:** a new `mini-capstone` kind (a schema, page-model and `shot_links` change for no
  behavioural difference); drills with a capstone title (loses the capstone Techniques tagging on walls).
- **Rationale:** The rule the code enforces is the one the Genres course needs; only the docs lagged.
- **Reversibility:** Easy — tightening back to "whole course" is one check, once no course has mini-capstones.
- **Consequences:** A course page can list several capstones under one heading; the course page heading still
  reads "Capstone" (singular) — a follow-up if K8a's review flags it.

### DL-0021: Code subtasks get 3 rework rounds, and rework ships its own tests

- **Date:** 2026-10-16 · **Status:** Accepted (owner, process review)
- **Context:** L4, L5, L6 and L7 all needed a third round. L5 needed four. The finding that kept reopening rounds
  was the same: the round-1 fix added a branch or helper with no test, so round 2 flagged it.
- **Decision:** Code subtasks get 3 rework rounds; content subtasks keep 2. Any new code a fix adds gets a red-first
  test from `test-writer` in the same round. Production migrations are pushed right after the PR that adds them
  merges ([deployment.md](../engineering/deployment.md)).
- **Alternatives rejected:** keep 2 and grant exceptions case by case (the orchestrator approved every exception
  anyway, so the cap meant nothing); no cap (loops never terminate).
- **Reversibility:** Easy — a docs rule.
- **Consequences:** Fewer stop-and-ask interruptions; a subtask that still has HIGH or MEDIUM after round 3 goes to
  the owner.

### DL-0022: Fast lane, per-subtask records, learner journey and PRD close

- **Date:** 2026-10-16 · **Status:** Accepted (owner, process review)
- **Context:** After about 40 subtasks:
  - K8.0 turned out to be docs-only and still went through 7 stages.
  - Every PR conflicted on the shared Blueprint Execution Records, and agents re-read 1,400-line Blueprints.
  - Blueprints sat in the wrong folder.
  - The PRDs, written feature-down, missed learner basics (next lesson, resume, bookmarks), which the owner found on
    first use.
  - Decisions made under delegation grants never reached the owner.
- **Decision:**
  1. A [fast lane](autonomous-execution.md#fast-lane) for diffs that touch only tests and docs.
  2. Execution Records in `docs/planning/records/<blueprint-stem>/<subtask-id>.md` for Blueprints created after
     2026-10-16.
  3. A *Learner journey* section in every PRD Blueprint, and a *Contract* line in each subtask's testing
     requirements.
  4. A [PRD close](autonomous-execution.md#prd-close-orchestrator): E2E, a decisions digest, the owner's demo in
     production, folder hygiene, and a friend-facing note (a one-page guide before the first friend joins).
- **Alternatives rejected:**
  - Keep a single pipeline size for everything (wasted runs).
  - Retrofit records into existing Blueprints (churn in files sessions are editing now).
- **Reversibility:** Easy. These are process docs.
- **Consequences:**
  - The orchestrator owns the PRD close.
  - Older Blueprints keep inline records until they move to `completed/`.

### DL-0023: Learn navigation and progress decisions (N1: clearing gear sets `gear_profile` to null)

- **Date:** 2026-10-16 · **Status:** Accepted (orchestrator, under the owner's PRD 2 and 3 grant)
- **Task:** [Learn navigation and progress Blueprint](../planning/completed/261016c_learn-navigation-progress.md),
  subtask N1 (`feat/gear-show-all`). N2 and N3 add their decisions to this entry as dated updates.
- **Context:** A learner who picked a Gear profile had no way back to every lesson. `profiles.gear_profile` is
  nullable and already read as "show all" on Learn, so the question was how the form says "clear" without a bad or
  empty submission clearing it by accident.
- **Decision:** Clearing gear writes `gear_profile = null` through the user's client, and only when the form value is
  the exact literal `none`. An empty, missing, unknown or non-string value is rejected, never treated as a clear.
  `none` is a reserved form value and is never stored. Null now means Show all lessons: every lesson, no Gear tips,
  for both a new account and an explicit clear. Learn home shows a "Show all" link next to "Change gear" in the
  `set` state.
- **Alternatives rejected:** treating an empty or missing value as clear (a malformed request would silently wipe
  the choice); storing `none` as a slug (a magic value in the column, and the CHECK and allowlist would both need an
  exception); a separate action or column for clearing (more surface for the same result).
- **Rationale:** An explicit literal keeps "clear" a deliberate request, and null already means "no filter".
- **Reversibility:** Easy. Code only; no migration, and the existing column grant and owner-only RLS allow the write.
- **Consequences:** `none` must never be a Gear profile slug; this is not enforced by the content check yet (follow-up
  owed). Three RLS cases in `tests/db/profiles-rls.test.ts` cover the null write. Navigation, resume, bookmark and
  slug-permanence decisions from the Blueprint's Decision record field are recorded by N2 and N3.
- **Update 2026-10-16 (N2: previous/next, ticks, resume):** Navigation and resume are derived from catalog `order`
  and `lesson_progress` with no extra writes. `read_at` is insert-only, so re-reading a lesson does not move Resume.
  Resume is the first unread visible lesson after the latest-read visible lesson, wrapping to the first unread one;
  `null` when all are read; the first visible lesson when nothing is read. Previous stays within a course; Next crosses
  courses, skipping courses whose lessons are all hidden, and ends with "Back to Learn". A lesson for the other device
  gets no pager; checkpoints and capstones get none. Drills get Back to lesson and the owner's Next. Spec:
  [N2](../design/specs/N2-learn-navigation.md).

**Update 2026-10-16, N3 (`feat/lesson-bookmarks`): lesson bookmarks.**

- **Decision:** Bookmarks are an owner-only `lesson_bookmarks` table keyed by catalog lesson slug
  (`<course>/<stem>`, the DL-0018 CHECK). Lessons only: an assignment bookmark would be a separate additive table.
  Unlike sticky progress (DL-0013), a bookmark is deletable, so the owner has select, insert and delete and there is
  no update. `toggleBookmark` takes the desired state (`bookmarked` is `'true'` or `'false'`), so a double tap or retry
  is idempotent. Rows whose lesson left the catalog are ignored at render and never shown as broken links. Lesson slugs
  are permanent once published, so a rename orphans bookmarks the same way it orphans progress.
- **Alternatives rejected:** a toggle action that flips whatever is stored (a double tap would undo itself); cascading
  or cleaning orphan rows (needs a catalog-aware job for a private, harmless row); one combined table for lessons and
  assignments (a second slug namespace in one CHECK).
- **Reversibility:** Moderate. Dropping the table loses saved bookmarks only; no other table references it.
- **Accepted risk:** a signed-in user can insert a CHECK-valid slug that is not in the catalog straight through
  PostgREST. The row is private to them and ignored at render, the same as the L7 progress tables.
- **Evidence:** `tests/db/bookmarks-rls.test.ts`; table and policies in
  [data model](../engineering/data-model.md#publiclesson_bookmarks).

### DL-0024: Progress belongs to the shots context

- **Date:** 2026-10-16 · **Status:** Accepted (owner, PRD 7 gates)
- **Task:** [Progress Blueprint](../planning/completed/261016f_progress.md), subtask P1 (`feat/progress-tables`).
- **Context:** The glossary listed Before/after pair and Rhythm under a `progress` context, but ADR 0014 has four
  contexts and `progress` is not one of them.
- **Decision:** Before/after pairs, Self-critique, A year ago and Rhythm live in the `shots` context; the glossary's
  `progress` label was a slip, not a fifth context. `shot_notes` and `shot_pairs` read by their own `owner_id`,
  never through `shots` visibility, so PRD 6 sharing cannot expose them. A note is saved by update then insert
  (retry the update once on `23505`), not upsert, because the update grant is `self_critique` only.
- **Alternatives rejected:** a `progress` context (needs a superseding ADR for no gain); `learning` owning rhythm
  (it would read `shots` across the boundary); widening the update grant to allow upsert (lets `shot_id` and
  `owner_id` change).
- **Reversibility:** Moderate. Two additive tables, dropped by a later migration.
- **Consequences:** No owner_id index on `shot_notes` (reads by `shot_id`; cascade bounded by the 2,000-Shot quota).
  PRD 6's sharing subtask adds the shared-viewer cases to the RLS tests (G9).
- **Evidence:** `tests/db/shot-notes-rls.test.ts`, `tests/db/shot-pairs-rls.test.ts`; tables in
  [data model](../engineering/data-model.md#shot-progress-tables).

### DL-0025: Rhythm definition

- **Date:** 2026-10-16 · **Status:** Accepted (owner, PRD 7 gate G4)
- **Task:** [Progress Blueprint](../planning/completed/261016f_progress.md), subtask P5 (recorded at P1).
- **Context:** PRD 7 says four dots for the last four weeks, but a week needs a start day and a timezone, and no
  timezone is stored.
- **Decision:** Rhythm is rolling 7-day windows ending now, by `shots.created_at`. A Shot counts when it has at least
  one `shot_links` row. Spin and board destinations stay `shot_links` rows; a PRD that adds a separate link table
  updates the rhythm query and its test. Nothing is stored and no streak value exists.
- **Alternatives rejected:** calendar Monday-to-Sunday weeks (needs a week start and a timezone); a rhythm or streak
  table (invites streak mechanics).
- **Reversibility:** Easy. A pure function and a query.
- **Consequences:** Uploading old photos counts as practice that week.

### DL-0026: Self-check persistence is deferred out of PRD 7

- **Date:** 2026-10-16 · **Status:** Accepted (owner, PRD 7 gate G5)
- **Task:** [Progress Blueprint](../planning/completed/261016f_progress.md), subtask P1.
- **Context:** L6 left the lightbox self-check list read-only and proposed persistence for PRD 7. PRD 7 does not list
  it.
- **Decision:** Self-check answers are not saved in PRD 7. When built they belong to `learning`, with their own table
  and RLS test, not to `shot_notes`. The glossary's Self-check entry now says the list is read-only.
- **Alternatives rejected:** storing answers in `shot_notes` (mixes a `learning` concept into a `shots` table).
- **Reversibility:** Easy. Nothing was built.
- **Consequences:** None for PRD 7.

### DL-0032: Home zone list generated from vendored tzdb; stored canonical, allowlist in code

- **Date:** 2026-10-17 · **Status:** Accepted (S8 + S9)
- **Task:** [Spin Blueprint](../planning/completed/261016d_spin.md), subtasks S8 and S9.
- **Context:** The golden-hour card needs a zone list with coordinates and a saved Home zone, with no runtime
  dependency and no device GPS.
- **Decision:** The zone list is generated from tzdata 2026e `zone1970.tab` and `backward`, vendored in
  `vendor/tzdb/` (public domain), into `src/domains/identity/data/zones.generated.json`. Aliases are included (G5)
  and filtered to names matching the zone pattern. The canonical name is stored (`Asia/Calcutta` becomes
  `Asia/Kolkata`). The database CHECK is shape-only; the allowlist lives in `saveHomeZone` and `homeZone()`.
  Validation is a hand-rolled allowlist (type, length, pattern, Map lookup) rather than Zod, because an exact
  allowlist is stricter; this is an accepted exception to "Zod at every boundary". The actions do not call
  `revalidatePath`; S9 decides.
- **Decision (S9, sun times):** The sun maths is in-repo (`challenges/domain/sun.ts`, NOAA-style) with no
  dependency. Reference values in the unit test come from USNO's published API, because NOAA's calculator has no API;
  the tolerance is 2 minutes. Times are for the local solar day in the position's zone: the solar day whose noon falls
  on today's civil date there. The actions still do not call `revalidatePath`: the card holds the result in state.
- **Alternatives rejected:** allowlist in the database CHECK (every tzdb refresh would need a migration); Zod
  enum over the list (not stricter than a Map lookup); a sun-times library (a dependency for about 70 lines).
- **Rationale:** An exact Map lookup cannot admit an unlisted zone, and a shape-only CHECK stays valid across tzdb
  refreshes.
- **Reversibility:** Easy. A generated file and two small actions.
- **Consequences:** The list is refreshed by hand ([local development](../engineering/local-development.md#zone-list-tzdb));
  a drift test guards it. A zone removed from the list reads back as `null` until the user picks again.

### DL-0034: A context may expose a client-safe entry, `client.ts`

- **Date:** 2026-10-17 · **Status:** Accepted (architect ruling under the owner's "just go", 2026-10-17; flag for the
  PRD decisions digest)
- **Task:** [Spin Blueprint](../planning/completed/261016d_spin.md), subtask S9.
- **Context:** The client `GoldenHourCard` needs zone lookups offline, including aliases such as `Asia/Calcutta`. The
  identity barrel (`index.ts`) re-exports server-only modules, so a client component can only `import type` from it
  (DL-0006).
- **Decision:** A context may add `src/domains/<context>/client.ts`, a client-safe public entry that re-exports only
  pure `domain/` items. Other contexts import from `index.ts` or `client.ts`, never from `domain/`, `server/` or
  `ui/` directly. This supersedes DL-0006's "import type only" limit for contexts that provide a `client.ts`.
  Identity's `client.ts` exports `resolveZone`, `zoneCoords`, `zoneOptions` and `ZoneInfo`.
- **Alternatives rejected:** the page passes the zone table as props (duplicates the alias logic and adds about 25 KB
  to every Spin payload).
- **Reversibility:** Easy. One file and its guard.
- **Consequences:** `tests/unit/identity/client-entry.test.ts` fails if `client.ts` or anything it imports reaches
  `server/`, `ui/`, `server-only`, `next/*` or Supabase. AGENTS.md "Code rules" and the identity README name the entry.
- **Update 2026-10-17 (S7):** [DL-0051](#dl-0051-a-contexts-clientts-may-also-re-export-browser-only-client-modules) lets
  `client.ts` also re-export browser-only `client/` modules, so "only pure `domain/` items" above is now "pure
  `domain/` items and browser-only `client/` modules".

### DL-0035: Share choice travels with the queued upload; the cap triggers detect a signed-in caller

- **Date:** 2026-10-17 · **Status:** Accepted (owner, Community Blueprint approval 2026-10-16)
- **Task:** [Community Blueprint](../planning/completed/261016e_community.md), subtask E1.
- **Context:** A Shot is created by `create_shot` after the browser queue uploads it, possibly long after the learner
  chose whether to share. Separately, the cap triggers run before the RLS `with check`, so a signed-in caller holding
  a foreign owner id could tell a cap error (`53400`) from a policy error (`42501`); E3 exposes owner ids.
- **Decision:** The sheet's share choice is stored on the queue item (`isShared`) and sent to confirm, which passes it
  to `create_shot` as `p_is_shared` (default false; an explicit null stores false; the first value wins on a retry).
  The column default is private. An item queued before E1 has no `isShared` and posts private. The three cap triggers
  (`shots`, `shot_links`, `upload_grants`) return early when `current_setting('role')` is `authenticated` and the row
  belongs to someone else, so RLS answers `42501`. The service role and the owner's own rows still hit the caps. A
  future definer function that inserts into a capped table for another user must enforce its own limit.
- **Alternatives rejected:** keeping the nine-argument `create_shot` beside the new one (`PGRST203` for callers that
  omit `p_is_shared`, so the old function is dropped and recreated).
- **Reversibility:** Moderate. Dropping the columns and restoring the old function is a new migration; queued items
  with `isShared` would be ignored.
- **Consequences:** Deploy order: push the migration before the code that sends `p_is_shared`. Details in the
  [data model](../engineering/data-model.md#publicshots).
- **Evidence:** `tests/db/sharing-rls.test.ts`, `tests/db/create-shot.test.ts`, `tests/unit/shots/client/queue.test.ts`.

### DL-0031: A Shot linked to a not-yet-synced spin gets a retryable error and waits for the spin

- **Date:** 2026-10-17
- **Task:** [Spin Blueprint](../planning/completed/261016d_spin.md), subtask S5 (S7 owns the attempt cap).
- **Context:** A spin id is generated on the device, and the spin may still be queued to sync when the learner posts
  Shots to it. `create_shot` inserts `shot_links.spin_id`, which references `spins`, so a link to a spin the server has
  not stored yet cannot succeed. A spin owned by someone else must look identical, or the function becomes an oracle
  for other users' spin ids.
- **Decision:** `create_shot` raises errcode `SP001` ("spin not found or not yet synced") when a link names a spin that
  is not the caller's own, before inserting any link. The confirm route maps it to `spin_pending`, HTTP 503. The browser
  queue already treats any non-4xx confirm answer as transient and retries with backoff, so the Shot retries until the
  spin lands. Ordering spin sync ahead of uploads arrives with the offline spinner (S7).
- **Alternatives rejected:** a 4xx answer (the queue would mark the item failed, losing a Shot that is fine); creating a
  placeholder spin row from the Shot (spins are immutable snapshots, and the client owns their content); a distinct
  error for a foreign spin (an oracle).
- **Rationale:** One retryable answer covers both the benign case and the hostile one, with no client change.
- **Reversibility:** Easy. One error mapping and one raise in the function body.
- **Consequences:** A spin that can never sync leaves its Shots retrying forever until S7 adds an attempt cap, after
  which the item is marked failed. Details: [data model](../engineering/data-model.md#publiccreate_shot).
- **Update 2026-10-17 (S7):** The upload flush now backs off an item per `spin_pending` answer without stopping the
  run, and marks the item failed (`spin_pending`) after 3 such answers; Shots linked to a spin still in the device's
  spin queue wait without an attempt, and spins sync before uploads ([DL-0030](#dl-0030-offline-deck-pack-a-public-offline-spinner-a-narrow-worker-cache-owner-tagged-queues)).
- **Evidence:** `tests/db/create-shot-spin.test.ts`, `tests/unit/shots/confirm-links.test.ts`.

### DL-0033: The outside-time flag is computed on read, from `taken_at ?? created_at`

- **Date:** 2026-10-17
- **Task:** [Spin Blueprint](../planning/completed/261016d_spin.md), subtask S5.
- **Context:** The spin wall labels a Shot "Outside time" when it was taken before the spin started or after its timer
  ended. A Shot's EXIF `taken_at` can be missing, and the device clock can be wrong.
- **Decision:** `outsideTime` in `src/domains/challenges/domain/timer.ts` takes `t = taken_at ?? created_at` and returns
  true unless `spun_at <= t <= timer_ends_at` (both ends inclusive). A spin with no timer is never flagged. The flag is
  computed when the wall is rendered and is not stored.
- **Alternatives rejected:** a stored column (it would go stale if the rule changes, and needs a backfill); `created_at`
  only (a Shot posted later than it was taken would always read as late); flagging untimed spins (there is no window to
  be outside of).
- **Rationale:** The rule is a pure function of values already stored, so changing it later needs no migration.
- **Reversibility:** Easy. A pure function and its unit test.
- **Consequences:** When EXIF is missing, the flag reflects upload time, so a Shot posted after the timer reads as
  outside time. The label never removes a Shot from the spin.
- **Evidence:** `tests/unit/challenges/outside-time.test.ts`.

### DL-0050: `shot_links.spin_id` is selectable; shared Shots will expose opaque spin ids

- **Date:** 2026-10-17 · **Status:** Accepted under the owner's delegation grant; flagged for objection
- **Task:** [Spin Blueprint](../planning/completed/261016d_spin.md), subtask S5 (gate G2).
- **Context:** `shot_links` has per-column select grants, and the select policy follows the Shot's visibility. S5 grants
  select on `spin_id` so the owner's walls and the lightbox can read it. Since PRD 6 E3 lets others read a shared Shot, the
  `shot_links.spin_id` values of that Shot are readable with it.
- **Decision:** Grant select and insert on `spin_id` to `authenticated` and accept the later exposure. The ids are
  opaque, and `spins` stays owner-only (its select policy never widens), so a reader of a shared Shot learns that the
  Shot is on some spin but not the prompt, twist or time. The shots context returns `spinIds` only to the owner.
- **Alternatives rejected:** withholding the select grant (the owner's own reads would need a security-definer
  function); a separate owner-only table for spin links (a second link store, and two caps to keep in step).
- **Rationale:** The exposure is an opaque uuid with no join target for a non-owner, which is less than the rest of a
  shared Shot already shows.
- **Reversibility:** Moderate. Revoking the column grant is a new migration, but the owner's reads would then need
  another path.
- **Consequences:** S5 adds the RLS test asserting this accepted behaviour (a reader of a shared Shot sees `spin_id`
  values and still cannot read the spin). Revisit if a later PRD makes spins shareable.

### DL-0038: Everyone is anonymous and leaves out your own Shots; a lost Shot is `gone`, shown as a 200 page

- **Date:** 2026-10-17 · **Status:** Accepted (owner, Community Blueprint approval 2026-10-16; "just go" 2026-10-17)
- **Task:** [Community Blueprint](../planning/completed/261016e_community.md), subtask E3 (G2, G5). Run record:
  [E3](../planning/records/261016e_community/E3.md).
- **Context:** Mockup 02 shows author names, but no public name exists (G2). Own Shots are on My shots already (G5).
  A repeat Report gets `42501`, not `23505`, because the first Report hides the Shot and the insert policy requires
  `not is_hidden`. The lightbox must answer for a Shot the viewer cannot read without confirming it exists.
- **Decision:** Everyone is anonymous: thumbnails show settings, never people, and the lightbox says "Shot by a
  member" (no `display_name`, subtask E3b not built). `everyoneWall` and `everyoneCount` leave out the viewer's own
  Shots (`owner_id <> user`); the tab order follows mockup 02 (Everyone first, then My shots). `reportShot` maps
  `42501` to `gone` ("no longer on Everyone"); `23505` stays `already`, reachable only if a Shot is un-hidden while
  its Report is open. The lightbox route renders "This shot is no longer shared" with HTTP 200, not `notFound()`, so
  the page can carry the Back link; it is identical for a private, hidden, deleted or unknown Shot, so the status
  leaks nothing. A hidden own Shot's share switch allows turning sharing off only.
- **Alternatives rejected:** author names through a definer `author_names` (needs a user-chosen public name, a
  separate subtask); own Shots on Everyone (duplicates My shots, and the report control would need an owner guard);
  `notFound()` for the gone page (no Back link, and a 404 is a bare dead end); a disabled switch on a hidden Shot (the
  line "you can keep it private" would be untrue).
- **Reversibility:** Easy. Names are a later additive subtask; the status and the mapping are code only.
- **Consequences:** Reporters see "gone" for a repeat Report instead of "already reported" in the normal case. Until
  E4 the owner resolves Reports with the two SQL statements in the
  [data model](../engineering/data-model.md#admin-review-e4).
- **Evidence:** `tests/db/reports-rls.test.ts`, `tests/db/everyone-rls.test.ts`, `tests/unit/shots/report-shot.test.ts`,
  `tests/unit/shots/lightbox-route.test.ts`.

### DL-0045: Board code: its own term, owner-readable table, no direct update, rotated when the owner removes a member

- **Date:** 2026-10-17 · **Status:** Accepted (owner gate G2, 2026-10-17). The rotation on owner removal was decided
  during B2 under the owner's "just go" delegation; flag it for the PRD decisions digest
- **Task:** [Boards Blueprint](../planning/completed/261016g_boards.md), subtask B2.
- **Context:** A Board needs a join secret that members cannot read, and "Invite code" already means the sign-up
  secret. A member the owner removes still holds the link and could rejoin at once.
- **Decision:** The term is **Board code** (glossary; the UI says "Invite link"). It lives in `board_codes`, whose
  only select policy is the owner's, with no insert, update or delete grant for any user: `create_board` writes it and
  `regenerate_board_code` replaces it, so a chosen (guessable) code is impossible. It is 10 bytes from
  `extensions.gen_random_bytes` as 20 hex characters (80 bits); a collision fails the unique index and the caller
  retries. Regenerating kills the old code at once. When the owner removes a member, `remove_board_member` rotates the
  code in the same transaction; a member who leaves keeps the code and can rejoin with the link they have. Every join
  failure is one error, `P0001 board_code_invalid`, and `join_board_preview` returns a row only when joining would
  succeed.
- **Alternatives rejected:** an `invite_code` column on `boards` (grants are per role, so every member reads it, or
  nobody does); a definer getter (more surface); codes derived by HMAC from an env secret (rotating the secret kills
  every link); letting the owner choose or edit the code (not CSPRNG); no rotation on removal (the removed member
  rejoins).
- **Rationale:** A separate table is the only way to hide the code from members, and no direct write is the only way
  to guarantee its entropy. One error keeps a code from being probed.
- **Reversibility:** Moderate. A new migration can change the storage or the rotation rule; issued codes keep working
  until replaced.
- **Consequences:** The owner's removal changes the invite link for everyone who has not joined yet; B6's UI should
  say so. Never log a code. See [ADR 0036](../adr/0036-board-membership-and-board-reads.md) and the
  [data model](../engineering/data-model.md#boards-tables).
- **Evidence:** `tests/db/board-codes-rls.test.ts`, `tests/db/board-rpcs.test.ts`, `tests/db/board-members-rls.test.ts`.

### DL-0046: The Board timer is display only; closed is derived on read

- **Date:** 2026-10-17 · **Status:** Accepted (owner gate G8, 2026-10-17)
- **Task:** [Boards Blueprint](../planning/completed/261016g_boards.md), subtasks B1 and B2.
- **Context:** Weekly Boards must end after seven days and a Board can carry a timer. Hosting is the free tier, so no
  cron is available to flip a status. A learner on weak signal whose upload lands a minute late must not lose the
  Shot.
- **Decision:** The timer (`timer_minutes`, counted from `created_at`) only drives a "Time's up" display; posting stays
  allowed. A Board is closed when `closed_at` is set or `ends_at` has passed, derived on every read: the pure
  `boardStatus` (B1) and `private.board_is_open` (B2). Nothing stores a status. The owner closes with `close_board`
  (closing again keeps the first `closed_at`); a closed Board cannot be reopened.
- **Alternatives rejected:** a stored `status` column (needs a cron); a blocking timer (late uploads lose Shots).
- **Rationale:** Deriving closed from two timestamps needs no job and cannot drift.
- **Reversibility:** Easy. The rule is two helpers and a display.
- **Consequences:** Every place that asks "is it open" must call `board_is_open` or `boardStatus`; B3's posting
  check reuses the helper.
- **Evidence:** `tests/unit/challenges/`, `tests/db/boards-rls.test.ts`, `tests/db/board-rpcs.test.ts`.

### DL-0037: Reaction prompts live in `content/`; keys are format-checked in the DB and membership-checked in the action; the owner's view is deduplicated on the server

- **Date:** 2026-10-17 · **Status:** Accepted (owner, Community Blueprint approval 2026-10-16, G10 default accepted;
  "just go" 2026-10-17). The prompt list (G6) is flagged for the owner's approval on PR #101.
- **Task:** [Community Blueprint](../planning/completed/261016e_community.md), subtask E5 (G6, G10). Run record:
  [E5](../planning/records/261016e_community/E5.md).
- **Context:** A Reaction is feedback for the photographer alone: never counted, never named, never timed. The prompt
  set should change without a migration, and the owner must not learn who reacted.
- **Decision:** Prompts are in `content/reactions/prompts.md` (`{ key, label }`, 6 to 8, original text), loaded and
  validated by `reactionPrompts` and the content check. The database checks a `prompt_key`'s shape only (kebab-case,
  at most 50 characters); `toggleReaction` checks membership. Reads drop keys no longer in the file. Only `shot_id`
  and `prompt_key` are granted, so `reactor_id` and `created_at` answer `42501`. `ownerReactions` returns distinct
  prompts in prompt-file order. Session decisions under "just go":
  - `toggleReaction` takes a third field, `on` (`1` or `0`), the state the viewer wants, so a retry or double tap
    cannot flip a chip back.
  - Retracting after the Shot is unshared or hidden is not required. The reactor's row is unreadable to them then, so
    the delete removes nothing, without an error; re-sharing makes it retractable again.
  - The owner's "Feedback on this shot" section is hidden when there is no feedback, because an empty state reads like a
    missing score.
  - The Feedback marker (a yes/no, no count) shows on own thumbnail grids only (My shots, the assignment My shots tab,
    the lesson's own wall), not on frame slots.
- **Alternatives rejected:** prompts in a table (a migration and an admin screen for a list of eight); a database
  check of the key set (every new prompt would need a migration); a definer retract for an invisible row (a write path
  for a row the caller cannot see); a "No feedback yet" line (reads as a score); the definer-RPC read for G10 (closes
  counts, order and grouping, but adds a function for a friends group).
- **Rationale:** Content-as-data keeps prompts editable in a pull request, and the column grant, not the app, keeps
  reactors anonymous (ADR 0009).
- **Reversibility:** Easy for prompts, copy and the marker. A switch to the definer read is a later migration plus a
  change in `reaction-reads.ts`.
- **Consequences:** LOW, accepted (G10): the owner's raw API returns one row per reactor, so it gives a per-prompt count of reactors, and its order can group by
  reactor, so a request can show that one unnamed person gave two prompts. No name, time or `reactor_id` is
  reachable, and ordering or filtering on them fails with `42501`. The owner acknowledges this on the PR. Renaming a
  key orphans past Reactions (they are dropped when read).
- **Evidence:** `tests/db/reactions-rls.test.ts`, `tests/unit/shots/reaction-prompts.test.ts`,
  `tests/unit/shots/toggle-reaction.test.ts`, `tests/unit/shots/owner-reactions.test.ts`.

### DL-0036: Admin review removes a Shot from Everyone instead of deleting it; the admin Report read is narrower

- **Date:** 2026-10-17 · **Status:** Accepted (owner, Community Blueprint approval 2026-10-16; "just go" 2026-10-17)
- **Task:** [Community Blueprint](../planning/completed/261016e_community.md), subtask E4 (G1, G4, G7). Run record:
  [E4](../planning/records/261016e_community/E4.md).
- **Context:** The PRD story says the admin restores or deletes a reported Shot. Deleting another member's photo is
  destructive and needs a second admin-delete path. [ADR 0032](../adr/0032-community-visibility-and-moderation.md)
  says the admin reads reports and that the RPC is the first public definer function; it does not fix the error order
  or the read's scope.
- **Decision:** Two actions through `public.resolve_shot_reports(p_shot_id, p_action)`. `restored` clears `is_hidden`;
  `removed` keeps the Shot hidden and stored, so it is off Everyone and the owner keeps it in My shots and can delete
  it (G1). Either closes every open Report on the Shot. The RPC raises `42501` (not an admin), then `22023` (bad
  action), then `P0002` (the Shot is not shared), so a non-admin learns nothing about the Shot. The admin reads
  Reports only while the Shot is shared (`reports: admin reads`), narrower than ADR 0032's wording and the
  Blueprint's: a Shot made private leaves the queue with its Reports, and the RPC will not act on it. The admin
  reads Reports through a column grant that omits `reporter_id` (G4). `private.is_admin()` is granted to `authenticated`
  only for execute; E4 adds no schema grant of its own (B2's `grant usage on schema private` covers it). The admin is made by one owner SQL statement after merge (G7).
  There is no admin delete, no `adminDeleteShot` and no admin `delete` policy on `shots`.
- **Alternatives rejected:** destroy the Shot and its R2 objects through an admin delete path (irreversible, a second
  destructive path, and the owner could not appeal); an admin read of every Report regardless of the Shot (a private
  Shot's Reports would linger and be actionable); an admin update grant on `is_hidden` (grants are per role, so
  owners could clear their own hide).
- **Reversibility:** Easy for the action set and the read scope (a later migration and code); admin delete can be added
  as a separate subtask. The admin id is data, not code.
- **Consequences:** ADR 0032 is accepted and not edited; where it says the admin reads all reports or that a SQL runbook
  covers restores until E4, this entry and the [data model](../engineering/data-model.md#admin-review-e4) are
  current. The E3 SQL runbook is gone; DL-0038's link to it now lands on the data model page without that section.
  The owner must run the G7 statement after merge, or no one can review.
- **Evidence:** `tests/db/admin-review-rls.test.ts`, `tests/db/profiles-rls.test.ts`,
  `tests/unit/shots/admin-review.test.ts`, `tests/unit/shots/admin-review-route.test.ts`,
  `tests/unit/identity/is-admin.test.ts`.

### DL-0048: `shot_links.board_id` and `board_cell_id` are selectable; shared Shots will expose opaque Board ids

- **Date:** 2026-10-17 · **Status:** Accepted under the owner's "just go" delegation; flagged for objection
- **Task:** [Boards Blueprint](../planning/completed/261016g_boards.md), subtask B3.
- **Context:** `shot_links` has per-column select grants, and the select policy follows the Shot's visibility. B3 grants
  select on `board_id` and `board_cell_id` so the owner's walls, the lightbox and the Board wall can read them. Since
  PRD 6 E3 lets any signed-in user read a shared Shot, the Board ids of that Shot's links are readable with it.
- **Decision:** Grant select and insert on both columns to `authenticated` (no update) and accept the exposure, as
  [DL-0050](#dl-0050-shot_linksspin_id-is-selectable-shared-shots-will-expose-opaque-spin-ids) did for `spin_id`. The
  ids are opaque and `boards` and `board_cells` stay member-only, so an Everyone reader of a shared Shot that is also
  on a Board learns that the Shot is on some Board, not its name, members, rules or cells. The same holds for a Board
  member reading a co-member's private Shot through `shots: board members read`: they see all of that Shot's link rows,
  so the `board_id` of other Boards they are not in, the `spin_id`, and the assignment slugs and techniques. All are
  opaque or non-sensitive (Boards are member-only, Spins owner-only), and this is accepted.
- **Alternatives rejected:** withholding the select grant (the owner's and members' reads would need a
  security-definer function); a separate Board-links table (a second link store, and two caps to keep in step).
- **Rationale:** The exposure is an opaque uuid with no join target for a non-member, which is less than the rest of a
  shared Shot already shows.
- **Reversibility:** Moderate. Revoking the column grants is a new migration, but reads would then need another path.
- **Consequences:** `tests/db/everyone-rls.test.ts` pins the readable column list (it now includes both columns), and
  `tests/db/shot-links-board-rls.test.ts` covers the posting rules. Revisit if Boards ever become discoverable.
- **Evidence:** `tests/db/everyone-rls.test.ts`, `tests/db/shot-links-board-rls.test.ts`,
  `tests/db/shots-board-rls.test.ts`.

### DL-0049: Member names through a definer `board_member_names`, and the draw and Blind Swap pairing run in SQL from a `board_prompts` snapshot

- **Date:** 2026-10-17 · **Status:** Accepted under the owner's "just go" delegation; flagged for objection. The
  security-auditor's B5 MEDIUM findings drove the SQL move; those reviews are an input, not a sign-off, and the owner
  (Security) still decides the accepted risks below
- **Task:** [Boards Blueprint](../planning/completed/261016g_boards.md), subtask B5 (gates G4, G5 and G11).
- **Context:** Board members need to see each other's names, but `profiles` is owner-only and holds
  `home_timezone`, which no co-member may read. B5 also needs per-member targets and a Blind Swap pairing that a
  caller cannot steer. The first design drew in TypeScript and sent the target's text and the swap pairs to the RPCs,
  so any member calling the RPC directly could write an arbitrary target or choose their own pairing.
- **Decision:** (1) `profiles.display_name` (G5) is read by co-members only through `board_member_names(board_id)`, a
  `security definer` function that returns `user_id` and `display_name` for the Board's members and nothing for a
  non-member. (2) The Board's Prompt pool is snapshotted once into `board_prompts` by `set_board_pool`; `set_member_target`
  draws from it in SQL (`pg_catalog.random()`, preferring Prompts no other member holds) and copies the text from it;
  `creator` mode may only pick a ref in it. `start_swap` shuffles the members with `gen_random_uuid()` order and pairs
  each with the next in the cycle, so the caller supplies neither a text, a ref (drawn sources) nor a pairing. (3) Draws
  use built-in decks only; a user-deck uuid in `deck_refs` is ignored, which closes B2's LOW about user decks.
  (4) Every function that decides who joins or what is drawn (`set_board_pool`, `set_member_target`, `start_swap`,
  `join_board`, `remove_board_member`) takes `FOR NO KEY UPDATE` on the Board row. (5) A started swap blocks joining
  (`board_code_invalid`, the same as a wrong code) and, on an open Board, `remove_board_member` (`swap_started`),
  because removing a member would orphan a recipient.
- **Alternatives rejected:** a `security_invoker` view over `profiles` (it needs a select policy that lets co-members
  read the row, and then `home_timezone` is one column grant from leaking; a definer function returns only the two
  columns); a column-limited `profiles` policy for members (RLS has no column filter, and column grants are per role);
  drawing in TypeScript and sending the text (a direct RPC call could write any target); letting the client send the
  swap pairs with a SQL derangement check (a member could pick a pairing, including who spins for them); reading the pool
  from decks at draw time (decks are content files, which SQL cannot read, and a user deck would expose another
  member's Prompts).
- **Rationale:** The database is the only boundary a direct caller cannot skip (ADR 0004, 0009), so anything that
  decides what a member shoots or who spins for whom has to be decided there. A narrow definer function is the least
  surface that shares one column.
- **Reversibility:** Moderate. The functions and tables can be replaced by a later migration; targets already drawn
  are snapshots and stay valid.
- **Accepted risks (verification required from Security):**
  - The creator supplies their own Board's pool, so a creator can put any text of up to 120 characters on their
    members' targets. The text is shown only to that Board's members, who joined the creator's Board by link; no
    other user's text or deck is read.
  - With 2 or 3 members the Blind Swap pairing can be worked out by elimination (G4 holds from 4 members). The pairs
    are never shown or readable to anyone but the spinner.
  - `display_name` can mimic a label. The CHECK rejects `You` and `Member N` (any case) and the parser rejects Unicode
    format characters; look-alike names built from other characters are accepted and the text is always escaped.
  - A deadlock between `join_board` (code row, then Board row) and `remove_board_member` (Board row first) is possible
    in a rare race; Postgres aborts one call with `40P01` and the actions report "unavailable".
  - `random()` is not a CSPRNG; the draw is a game, not a secret.
- **Consequences:** `createBoardAction` must store the pool (it retries `set_board_pool` once and rejects more than
  2000 prompts); a Board whose pool failed to store recovers when the owner next draws (the draw re-snapshots on
  `pool_empty`). B1's `drawMemberTarget` and `derangement` remain as reference rules the SQL re-implements. B6 owns the
  UI for a blocked removal or leave after the swap starts. [ADR 0036](../adr/0036-board-membership-and-board-reads.md)
  says targets are "kept unique by the database" and that B5 resolves user decks through the owner's RLS; both stand in
  spirit (the SQL draw prevents repeats, user decks are not drawn), but the details are as written here, and the ADR is
  not edited. Data details: [data model](../engineering/data-model.md#boards-tables).
- **Evidence:** `tests/db/board-targets-rls.test.ts`, `tests/db/board-swaps-rls.test.ts`,
  `tests/db/board-prompts-rls.test.ts`, `tests/db/board-member-names-rls.test.ts`, `tests/db/board-code-race.sh`,
  `tests/unit/challenges/targets.test.ts`, `tests/unit/identity/display-name.test.ts`.

### DL-0030: Offline deck pack: a public `/offline` spinner, a narrow worker cache, owner-tagged queues

- **Date:** 2026-10-17 · **Status:** Accepted under the owner's "just go" delegation (G3 = A approved 2026-10-16);
  flagged for objection. The residual risks below are for the owner to accept. Number reserved in the Spin Blueprint,
  hence out of numeric order.
- **Task:** [Spin Blueprint](../planning/completed/261016d_spin.md), subtask S7.
- **Context:** A learner who opens the app with no signal should still be able to spin, and a spin made offline must
  reach the server once, under the right account, before any Shot that links to it. The service worker must not become
  a store of personal data, and a shared phone must not leak one account's data to another.
- **Decision:**
  - **Page and worker cache.** `/offline` server-renders a public spinner of the built-in decks and reads no session.
    The worker fetches it with `credentials: 'omit'` and caches only `/offline` plus the same-origin
    `/_next/static/*` URLs found in that HTML, served cache-first by exact URL. App HTML, API answers, RSC payloads and
    personal data are never cached. `SwRegister` posts `pa-refresh-offline` when the app opens online; the worker
    rebuilds the whole cache or keeps the old one, and skips the refresh when the cached `Date` header is under 10
    minutes old.
  - **Own decks.** IndexedDB `photo-academy-decks`, tagged with the server-verified owner. Log out clears them
    (`SignOutForm`, waits at most 1 second), and `forgetOthers` runs on every signed-in layout mount.
  - **Spin queue.** IndexedDB `photo-academy-spins`. A cold `/offline` spin is tagged with the last verified owner;
    `POST /api/spins` still checks that owner against the session, so a spin is never saved to another account.
    Spins sync before uploads (`runOnce` in the flusher), have no give-up cap, and a final 4xx (any but 401, 408, 429)
    drops the spin. `src/proxy.ts` redirects a signed-out POST, so the queue sends `redirect: 'manual'` and treats a
    redirect as 401 (item kept).
  - **Uploads that link a queued spin** wait without an attempt; a `spin_pending` answer backs off that item only, and
    the third one fails it with `spin_pending`.
- **Alternatives rejected:** `Clear-Site-Data` on sign-out (it would also wipe the upload queue, DL-0019); caching app
  HTML or API answers for a warmer offline start (personal data in a shared cache); a retry cap on spins (a spin
  made on a train would be lost); a `src/lib` pre-flush registry (a runner argument is simpler and testable); caching
  `/offline` with cookies (the theme or session would enter the cached copy).
- **Rationale:** Cache-first by exact URL means the worker can only ever return a file it fetched cookie-less from
  `/offline`. The server's owner check, not the device tag, decides whose spin it is.
- **Residual risks (owner to accept):** device-level. The last owner and own decks survive a sign-out made without
  JavaScript or past the 1-second timeout, so another person on that phone can see the previous learner's own decks on
  `/offline` and queue spins as that learner. The server owner check holds, so a spin never lands in another account.
  A 403, 404 or 405 from an edge layer drops a queued spin.
- **Reversibility:** Moderate. The worker rules are one file and a cache-name bump; queue and deck-cache records live
  on devices.
- **Consequences:** Own decks reach the cache only from `/spin` (S6). The cold `/offline` page has no upload sheet:
  posting a Shot to an unsynced spin is the warm-app path (DL-0031). The verifier lists the worker cache; there is no
  unit seam for `public/sw.js`. iOS may evict the pack after weeks unused (verification required).
- **Evidence:** `tests/unit/challenges/client/`, `tests/unit/shots/client/flush-spin-pending.test.ts`,
  `tests/unit/challenges/offline-page.test.ts`; [S7 record](../planning/records/261016d_spin/S7.md).

### DL-0051: A context's `client.ts` may also re-export browser-only `client/` modules

- **Date:** 2026-10-17 · **Status:** Accepted (architect ruling under the owner's "just go"); amends
  [DL-0034](#dl-0034-a-context-may-expose-a-client-safe-entry-clientts)
- **Task:** [Spin Blueprint](../planning/completed/261016d_spin.md), subtask S7.
- **Context:** The upload sheet (shots) must list spins that are only in the device's spin queue, and the flusher must
  sync them first. Both need challenges' queue functions, which are browser-only and not `domain/` items, and shots may
  import another context only through `index.ts` or `client.ts`.
- **Decision:** `challenges/client.ts` also re-exports the browser-only modules in `challenges/client/`
  (`spin-queue.ts`, `deck-cache.ts`; idb-keyval is allowed). `index.ts` does not re-export them, so server code never
  loads IndexedDB code. The guard test `tests/unit/challenges/client-entry.test.ts` fails if `client.ts` or anything
  it reaches imports `server/`, `ui/`, `next/*`, `server-only` or Supabase, and it also scans type-only imports, so
  `BoardError` moved to `challenges/domain/boards.ts`.
- **Alternatives rejected:** shots reaching into `challenges/client/` directly (breaks ADR 0014); passing queue items
  through props from a challenges component (the sheet reads them on mount and on queue change, so it needs the
  store).
- **Rationale:** One public client entry per context stays the rule; its allowed content widens from pure `domain/`
  items to anything browser-only and server-free.
- **Reversibility:** Easy. One file and its guard.
- **Consequences:** AGENTS.md "Code rules" and the challenges README name the wider entry. A module under `client/`
  must not import server code even for types.

### DL-0047: The Guess spoiler is hidden in the UI only; guesses are readable by the guesser only

- **Date:** 2026-10-17 · **Status:** Accepted under the owner's "just go" delegation (Boards gates G1 to G12 accepted
  2026-10-17); flagged for objection at PR review
- **Task:** [Boards Blueprint](../planning/completed/261016g_boards.md), subtask B8.
- **Context:** Guess the Technique asks a member to name the technique of a co-member's tagged Board Shot before
  seeing the answer. The tags (`shot_links.techniques`) and the EXIF are ordinary columns that every co-member can
  already read under the Board read rules (ADR 0036). Hiding them in the database would need a column split or a view
  and would change every read that shows tags.
- **Decision:** The spoiler is hidden in the UI only: the lightbox omits the EXIF list and the answer until the viewer
  has guessed, and the open state ships no answer in its HTML. A co-member can still read the tags and EXIF through
  the API; this is game state, not access control. A guess is protected: `technique_guesses` has no owner policy, so
  only the guesser reads their row and the Shot's owner sees no counts or guessers, and there is no update or delete,
  so a guess is final. The section is an inline lightbox section at every width (no phone sheet) and shows only when
  the lightbox was opened from a Board wall. A missing or malformed `from` falls back to the Shot's first Board wall
  (existing `lightboxModel` behaviour), so the section still shows.
- **Alternatives rejected:** hiding tags and EXIF in the database with a column split or view (large change for a game,
  and tags are not private data); a phone sheet (the lightbox has no sheet and a modal for one radio choice is
  heavy); hiding EXIF everywhere the viewer could guess (spoils nothing a member could not read anyway and hides
  data on other walls); showing the owner guess counts (PRD 5 forbids it).
- **Rationale:** The privacy boundary stays where ADR 0004 and 0009 put it, in RLS on the guess itself. The tags are
  readable by design, so a UI-only spoiler costs no access control and no migration of existing reads.
- **Reversibility:** Easy for the UI. Moving the spoiler into the database later is a new migration and a change to
  the shots reads.
- **Consequences:** A member who calls the API can read the answer; the game relies on good faith. Opened from
  Everyone or an assignment wall, the same Shot shows EXIF and no Guess. Members keep guessing on a closed Board.
  Shipped detail: the section's top margin is a fixed 24 px, where the [B8 spec](../design/specs/B8-guess-technique.md)
  §2.2 asked for 32 px under a visible EXIF list; accepted as shipped.
- **Evidence:** `tests/db/technique-guesses-rls.test.ts`, `tests/unit/challenges/guess-model.test.ts`,
  `tests/unit/challenges/guess-action.test.ts`, `tests/unit/shots/lightbox-guess-route.test.ts`.

### DL-0052: A declined friend request is silent and undoable

- **Date:** 2026-10-18 · **Status:** Accepted (owner gate G4 with undo)
- **Task:** [Friends Blueprint](../planning/completed/261017c_friends.md), subtask F1.
- **Context:** A decline that the requester can detect invites pressure, and a repeat request would re-notify the
  decliner. See [ADR 0038](../adr/0038-friends-and-direct-board-invites.md).
- **Decision:** A decline sets the row to `declined` and changes nothing the requester can read or call: they keep
  seeing "requested" (same `since`), and a repeat from them is ignored (`already_requested`). The decliner can
  `undo_decline` (the request is incoming again) or send their own request, which makes them friends (`accepted`).
  When the requester withdraws a declined request the row is marked `withdrawn` (hidden from both sides, counted
  nowhere) with the same empty success as withdrawing a pending one. A resend by the requester revives it silently
  with a fresh `created_at` and no new incoming request; if the decliner sends on a withdrawn row, a fresh pending
  request starts with them as requester. The pending cap (20) counts what the requester sees as "requested".
- **Alternatives rejected:** notifying the requester (G4); deleting the row on withdraw (a resend would re-notify the
  decliner); counting only `pending` in the cap (a decline would free a slot and reveal itself).
- **Rationale:** Every path the requester can observe stays identical before and after a decline.
- **Reversibility:** Moderate. The `withdrawn` column and the RPC branches would change together.
- **Consequences:** A requester declined by 20 people stays capped until they withdraw. Tests:
  `tests/db/friend-rpcs.test.ts`, `tests/db/friend-request-race.sh`.

### DL-0053: One member-insert helper for both join paths, returning a boolean

- **Date:** 2026-10-18 · **Status:** Accepted (Friends Blueprint decision, built in F3)
- **Task:** [Friends Blueprint](../planning/completed/261017c_friends.md), subtask F3.
- **Context:** A Board can now be joined by its code (`join_board`) or by accepting a creator's invite
  (`accept_board_invite`). The 12-member cap, the open and swap-started checks and the Board row lock were written
  inside `join_board`, and a second copy would drift. See [ADR 0038](../adr/0038-friends-and-direct-board-invites.md).
- **Decision:** `private.add_board_member(p_board_id, p_user_id) returns boolean` takes the Board row `FOR NO KEY
  UPDATE` and holds those rules for both paths. It returns `false` and changes nothing when the Board is missing,
  closed, swap-started or full for a non-member; `true` for an existing member (idempotent) or after the insert, and on
  `true` deletes the pair's `board_invites` row. No client role can execute it. `join_board` keeps its signature, its
  code-row `FOR SHARE` and its one `board_code_invalid`, and calls the helper. Lock order in every F3 function:
  friendships, `board_codes`, boards, then `board_members` and `board_invites`; `invite_to_board` and
  `accept_board_invite` take the friendship row `FOR SHARE` first, and `accept_board_invite` locks the invite row
  `FOR UPDATE` after the Board.
- **Alternatives rejected:** direct `board_members` insert in the invite RPC (two copies of the cap and swap rules); a
  helper that raises (the Blueprint's first plan: each caller would need an exception-catching subtransaction to turn it
  into its own error, `board_code_invalid` or `board_invite_invalid`).
- **Rationale:** One place for the rules and the lock means an invite can never admit someone the link would refuse, and
  each caller keeps its one generic error.
- **Reversibility:** Moderate. A later migration can restore the B5 body of `join_board` and drop the helper and the
  invite RPCs.
- **Consequences:** The Blueprint said `void` and raise; the shipped helper returns `boolean`. The existing race
  script `tests/db/board-code-race.sh` stays unchanged and must keep passing. Tests: `tests/db/board-invite-rpcs.test.ts`,
  `tests/db/board-rpcs.test.ts`.

### DL-0054: In-app notifications are counts read on navigation, one RPC per context, fail-soft; no realtime, no push

- **Date:** 2026-10-18
- **Task:** [Friends Blueprint](../planning/completed/261017c_friends.md), subtask F2 (Friends page, nav entry and
  request badge); the Board invite count in F4 follows the same rule.
- **Context:** A Friend request, and later a Board invite, must be noticed without the learner opening the page that
  holds it. The app has no notification store, no email (ADR 0018) and no realtime channel, and the `(app)` layout
  already reads a few small values per request.
- **Decision:** A notification is a count. The `(app)` layout and Me read it on every navigation through one RPC per
  context (`incoming_friend_request_count()` in `identity`; the Board invite count in `challenges`) and show it as a
  badge. A failed read hides the badge and nothing else: the layout catches it, rethrows Next's control-flow errors
  with `unstable_rethrow`, logs a message with no username and carries on, as it does for `openBoards()`. No realtime
  subscription, no push, no per-notification rows.
- **Alternatives rejected:** Supabase Realtime (a second connection and policy surface for a badge that is correct
  after the next click); web push (permission prompt, service-worker work and no email fallback for a
  few-learner app); a notifications table (state to keep in step with the rows it mirrors); a client poll (cost
  without need).
- **Rationale:** The truth already lives in the request and invite rows under RLS. A count over them cannot drift,
  adds one cheap query per navigation and needs no new infrastructure.
- **Reversibility:** Easy. The badge is one prop on the nav and Me; realtime or push can be added later behind the
  same count.
- **Consequences:** A new request shows after the next navigation or refresh, not instantly. Each new notification
  source adds one RPC to the layout's `Promise.all`; the count is a number only, so it carries no names. Evidence:
  `tests/unit/app/app-layout-friends.test.ts`, [F2 record](../planning/records/261017c_friends/F2.md).

### DL-0055: Board members without a display name show as their username, not "Member N"

- **Date:** 2026-10-18
- **Task:** [Board member names Blueprint](../planning/current/261018a_board-member-names.md); owner report "when in a
  board i do not see the name of the other user, just 'member'".
- **Context:** Sign-up asks only for a username ([ADR 0018](../adr/0018-username-password-invite.md)), so most members
  have no `display_name` and the Boards Blueprint D7 fallback ("Member N",
  [261016g](../planning/completed/261016g_boards.md)) names almost everyone that way.
- **Decision:** `board_member_names` returns `(user_id, username, display_name)`. The name shown is "You", then the
  trimmed display name, then the username, then "Member N" only when both are missing. This replaces D7. The username
  is the local part of `auth.users.email` only when the domain is `users.invalid`, else null; this is stricter than
  the `split_part` derivation in the F1 and F3 RPCs, which stay as they are. The Me hint and cleared status say
  members see the username.
- **Alternatives rejected:** keep "Member N"; friends-only usernames (a non-friend co-member without a display name
  stays unnamed).
- **Rationale:** The username is already the handle members use for each other, and the membership check is
  unchanged, so a non-member still reads nothing.
- **Reversibility:** Easy. A new migration re-creates the function without `username`.
- **Consequences:** Anyone holding a Board code sees up to eleven usernames. Recorded in
  [ADR 0039](../adr/0039-board-members-see-usernames.md), which supersedes the Visibility rule of ADR 0038 for Board
  members. Evidence: `tests/db/board-member-names-rls.test.ts`.

### DL-0056: Up to one hour of residual access after Disable

- **Date:** 2026-10-19
- **Task:** [Admin users Blueprint](../planning/completed/261019a_admin-users.md), subtask 4.0; owner decision.
- **Context:** Disable should stop a user. GoTrue ban blocks sign-in and token refresh, but an access token already
  issued stays valid until it expires (`jwt_expiry = 3600`).
- **Decision:** Disable sets `ban_duration` through `updateUserById` and relies on `getUser()` in the app. No session
  revocation and no ban check in RLS. Up to one hour of residual access is accepted.
- **Alternatives rejected:** revoking sessions (a further admin call and more service-role surface); a ban check in
  every RLS policy (widens and slows every policy for a few-learner app).
- **Rationale:** The users are a handful of friends; a one-hour window is a low risk next to the cost of changing
  every policy.
- **Reversibility:** Easy. A shorter `jwt_expiry` or a session revocation can be added later.
- **Consequences:** A disabled user's open app may keep working for up to an hour. Open question: whether `getUser()`
  rejects a banned user's still-valid token. Subtask 4.2 tests it against the local stack and the answer is recorded
  here. Recorded in [ADR 0040](../adr/0040-admin-account-management.md).
- **Answer (subtask 4.2, 2026-10-19):** the characterisation test `tests/db/admin-auth-behaviour.test.ts` shows that
  `getUser()` rejects a banned user's still-valid token (403 `user_banned`), and refresh and sign-in fail at once. App
  pages and actions therefore stop immediately. Only a direct PostgREST call that carries a pre-ban token keeps RLS
  reads working until the token expires (one hour at most). ADR 0040 still calls this question open; the accepted ADR is
  not edited, and this entry is where the answer lives.

### DL-0057: Delete is composed by a route-level server action and purges R2 from `upload_grants`

- **Date:** 2026-10-19
- **Task:** [Admin users Blueprint](../planning/completed/261019a_admin-users.md), subtask 4.0.
- **Context:** Deleting an account must remove its R2 objects (shots context) and its auth user (identity context).
  Contexts import each other only through `index.ts` (ADR 0014), and `r2.ts` has no list operation.
- **Decision:** A server action in `src/app/(app)/admin/users/delete-action.ts` composes the two, as
  `/admin/reports` does ([DL-0036](decision-log.md)). It checks the caller, refuses an admin
  target, matches the typed username, calls shots' `purgeOwnerObjects`, then identity's `deleteAccount`. The purge
  derives keys from `upload_grants` through a gated RPC, not from ListObjectsV2.
- **Alternatives rejected:** identity importing shots (breaks ADR 0014); a prefix list in R2 (new signed call, possible
  token change, authorisation in app code only).
- **Rationale:** `upload_grants` is permanent and every PUT needs a grant, so it names every object the app wrote.
  R2 goes before Auth, so a failure leaves a retryable account instead of orphaned objects.
- **Reversibility:** Moderate for the code; each executed delete is irreversible.
- **Consequences:** Pruning `upload_grants` while their objects can exist is forbidden. Recorded in
  [ADR 0040](../adr/0040-admin-account-management.md).

### DL-0058: Board Shot batching is set on the row at insert

- **Date:** 2026-10-19
- **Task:** [Notifications Blueprint](../planning/current/261019b_notifications.md), subtask N0; owner gate G3.
- **Context:** A busy Board would send one push per Shot. Members should get one push per burst and still see every
  Shot in the in-app list.
- **Decision:** The `shot_links` trigger sets `push_due = false` on a `board_shot` row when an earlier `board_shot`
  row for the same recipient and Board with `push_due` exists in the last 30 minutes. Otherwise `push_due = true`.
  The dispatcher claims only `push_due` rows.
- **Alternatives rejected:** batching in the dispatcher (needs state between calls); a scheduled digest (needs a cron
  or queue, which the free tiers do not give).
- **Rationale:** The decision sits in the database, in the same transaction as the insert, and needs no extra
  invocation.
- **Reversibility:** Easy. A new migration changes the window or drops the check.
- **Consequences:** Two Shots inserted at the same instant can both see no earlier row and both push. Accepted; an
  advisory lock on (recipient, Board) is added only if seen. Recorded in
  [ADR 0041](../adr/0041-web-push-notifications.md).

### DL-0059: Push is best effort; writes that skip a server action get a row but no push

- **Date:** 2026-10-19
- **Task:** [Notifications Blueprint](../planning/current/261019b_notifications.md), subtask N0.
- **Context:** Dispatch is scheduled by the server action that raised the event. `shot_links` accepts direct inserts
  under RLS, so a row can be written without any server action.
- **Decision:** Triggers write the in-app row for every path. Only the four server actions call
  `after(() => dispatchNotifications(user.id))`. A direct `shot_links` insert gets a row and no push. There are no
  retries and no queue.
- **Alternatives rejected:** a public webhook or `pg_net` so every write pushes (a secret and a public route, see
  ADR 0041); a retry queue (not available on the free tiers).
- **Rationale:** The app's own paths use the server actions, and the in-app list stays complete either way. Web Push
  is best effort by nature.
- **Reversibility:** Easy. A scheduled sweep of unpushed rows can be added later.
- **Consequences:** A push can be lost when a function instance dies inside `after()`; the row remains. Recorded in
  [ADR 0041](../adr/0041-web-push-notifications.md).

### DL-0060: Custom install help in Me

- **Date:** 2026-10-19
- **Task:** [Notifications Blueprint](../planning/current/261019b_notifications.md), subtask N0 (built in N3).
- **Context:** iOS delivers Web Push only to the Home Screen app, and Safari has no install prompt. The
  [offline spec](../design/specs/4.6-offline.md) listed a custom install button or banner as out of scope.
- **Decision:** The Notifications section in Me shows install help. Where the browser fires `beforeinstallprompt`, an
  "Install app" button calls the saved event's `prompt()` from the click. On iOS Safari, a two-step guide shows Share,
  then Add to Home Screen. An installed app shows no install help.
- **Alternatives rejected:** relying on the browser's own install UI only (iOS has none, and push would stay
  unreachable for iPhone users); a global install banner (noise outside the one place it is needed).
- **Rationale:** Push on iPhone needs the install, so the help belongs next to the switch that needs it.
- **Reversibility:** Easy. It is one section of one component.
- **Consequences:** Partly reverses the "no custom install button or banner" scope line of
  `docs/design/specs/4.6-offline.md`; that spec is left as written. Recorded in
  [ADR 0041](../adr/0041-web-push-notifications.md).

### DL-0061: Admin account rules for rename taken, reset and rename on admins

- **Date:** 2026-10-19
- **Task:** [Admin users Blueprint](../planning/completed/261019a_admin-users.md), subtask 4.2.
- **Context:** The admin actions call `auth.admin.updateUserById`. For a rename to an existing Username, GoTrue answers
  the email clash with an uncoded 500. PRD 8's user story refuses only disable and delete for admin accounts ("I cannot disable or delete an admin account"). In the 2026-10-19 brainstorm the coordinator recommended that the owner can still reset their own password and rename themself; the owner did not object. The applied
  migration's comment on `admin_target_is_admin` says the server refuses "ban, reset or delete".
- **Decision:** `renameAccount` pre-checks `taken` in the app by reading `admin_accounts()` for the username. Reset and
  rename are allowed on admin accounts; only disable and delete refuse an admin target.
- **Alternatives rejected:** mapping the uncoded 500 to `taken` (it would hide real server errors); refusing reset and
  rename on admins (it would stop the owner resetting their own password or renaming themself).
- **Rationale:** The pre-check gives a precise message; the PRD defines which actions are safe on admins.
- **Reversibility:** Easy. Both are checks in `server/admin-accounts.ts`.
- **Owner confirmed (2026-10-19, in chat):** "reset and rename stay allowed on admin accounts."
- **Consequences:** A concurrent rename to the same name can still reach GoTrue and return `server_error`; the
  pre-check is not atomic. The migration comment is left as written (applied migrations are never edited). Recorded in
  [ADR 0040](../adr/0040-admin-account-management.md).

### DL-0062: Account delete disables first and waits out open upload links

- **Date:** 2026-10-19
- **Task:** [Admin users Blueprint](../planning/completed/261019a_admin-users.md), subtask 4.4, rework round 1.
- **Context:** Security audit, MEDIUM: during the R2 purge the target could still get a new upload grant, or finish an
  upload with a PUT URL issued up to 600 s earlier. After `deleteUser` the grant row is gone and the new object is
  orphaned, out of reach of any later purge. Code review, MEDIUM: `admin_upload_grant_ids` had no order, so paged
  reads could duplicate or skip ids.
- **Decision:** `deleteAccountAction` first disables (bans) the account through identity's `disableAccount`. A ban
  blocks new grants because `getUser()` rejects banned tokens (DL-0056). It then refuses with
  `recent_upload` while the newest grant (`admin_last_grant_at`) is inside the upload URL lifetime plus a 60 s clock-skew margin (`UPLOAD_URL_TTL_S` + `RECENT_UPLOAD_MARGIN_S`, 11
  minutes); the admin retries after 11 minutes and the account stays disabled. `admin_upload_grant_ids` is re-created with `order by shot_id`, and
  the purge fails closed on duplicate ids.
- **Alternatives rejected:** a ListObjectsV2 sweep (needs a list call and a possible R2 token change, see
  [ADR 0040](../adr/0040-admin-account-management.md) option 3); a second purge only (still leaves a window).
- **Rationale:** The ban closes new grants, and the wait covers URLs already issued, using only the grant table the
  purge already trusts.
- **Reversibility:** Easy. It is one step in the route action and two small functions.
- **Approver:** the owner, as Security approver for the service-role flow.
- **Consequences:** A delete can be refused for up to 11 minutes after the account's last upload request, and a
  refused delete leaves the account disabled. Migration `20261019183513_admin_delete_guards.sql`. Amends the delete
  order of ADR 0040 and [ADR 0042](../adr/0042-account-delete-call-site.md) (ADRs themselves unedited).

### DL-0063: A push endpoint moves to the next account that registers it on a shared device

- **Date:** 2026-10-19
- **Task:** [Notifications Blueprint](../planning/current/261019b_notifications.md), subtask N1; owner-accepted via the
  orchestrator.
- **Context:** `push_subscriptions.endpoint` is unique. Two members who sign in on the same browser get the same
  endpoint, so the second registration would fail, and the first member would keep receiving the second's pushes.
- **Decision:** `register_push_subscription` upserts by endpoint for the caller and moves an existing row to them.
  Holding the endpoint is the proof of the device; the previous account stops receiving pushes there.
- **Alternatives rejected:** failing the second registration (the new member never gets pushes, the old member keeps
  getting the other's); deleting on sign-out (needs a signed-in call at the moment the session ends).
- **Rationale:** The push service delivers to the device, not the account.
- **Reversibility:** Easy. A new migration replaces the function.
- **Consequences:** An attacker who learns another device's endpoint could take its row over. The endpoint is a secret
  and is only readable by its owner, but this was raised by the automated commit security review and by
  security-auditor round 2. **Follow-up required in N3:** allow takeover only when the caller supplies the row's
  current `p256dh` and `auth` (the same browser holds the same keys), through a new migration with a red-first test.
  Recorded in [ADR 0041](../adr/0041-web-push-notifications.md).

### DL-0064: The Board Shot batching window survives unlink, Shot delete and leave

- **Date:** 2026-10-19
- **Task:** [Notifications Blueprint](../planning/current/261019b_notifications.md), subtask N1.
- **Context:** DL-0058 reads the last 30 minutes of due `board_shot` rows. Deleting those rows (unlink, Shot delete,
  leaving a Board) erased the anchor, so a member could unlink and repost, or leave and rejoin, to buy a second push.
- **Decision:** `private.board_push_windows` keeps the newest `created_at` of the due rows a cleanup deletes, per
  recipient and Board, written by the `shot_links` and `board_members` delete triggers before they delete.
  `raise_notification` also checks it. `notifications.shot_id` is a deferrable foreign key without cascade, so the
  trigger runs before any cleanup could erase the window.
- **Alternatives rejected:** `on delete cascade` on `shot_id` (can run before the trigger and lose the window); keeping
  the deleted rows (they would show in the list for a Shot that is gone).
- **Rationale:** The window is small metadata and keeps the DL-0058 guarantee on every path.
- **Reversibility:** Easy. A new migration drops the table and the checks.
- **Consequences:** A leaver's own window row stays until the Board or account is deleted; its 30-minute expiry and
  the account-delete path with Shots are untested from a test client. Recorded in
  [ADR 0041](../adr/0041-web-push-notifications.md).

### DL-0065: The Apple push host in the endpoint allowlist is too narrow; widen it in N3

- **Date:** 2026-10-19
- **Task:** [Notifications Blueprint](../planning/current/261019b_notifications.md), subtask N2 (the check), N3 (the fix).
- **Context:** The N1 `push_subscriptions.endpoint` CHECK accepts four push-service hosts (SSRF control, ADR 0041). The
  orchestrator checked them on 2026-10-19. Apple's WWDC22 session
  [Meet Web Push for Safari](https://developer.apple.com/videos/play/wwdc2022/10098/) says servers that restrict push
  endpoints should allow any subdomain of `push.apple.com`. The CHECK allows only `web.push.apple.com`. FCM
  (`fcm.googleapis.com`) and Mozilla (`updates.push.services.mozilla.com`) match secondary sources
  ([Pushpad](https://pushpad.xyz/blog/web-push-what-is-an-endpoint/)) but have no vendor-doc citation yet; WNS
  `*.notify.windows.com` is unverified.
- **Decision:** N3's migration widens the Apple clause to any subdomain of `push.apple.com`, with red-first tests. It
  ships in the same migration as the takeover tightening ([DL-0063](decision-log.md)) and is a required N3 item. The
  other hosts stay **verification required** until checked against vendor docs or the N5 real-device test.
- **Alternatives rejected:** an app-side host re-check (the database CHECK already binds every role, including the
  service role); dropping the allowlist (it is the SSRF control).
- **Rationale:** The mismatch fails closed: a Safari endpoint on another subdomain is refused, so iPhone cannot
  subscribe, but nothing unsafe is stored.
- **Reversibility:** Easy. A new migration replaces the CHECK.
- **Consequences:** Until N3 ships, an iPhone whose endpoint is not on `web.push.apple.com` cannot subscribe. A
  migration that changes the CHECK needs a security review. Recorded in
  [ADR 0041](../adr/0041-web-push-notifications.md).

### DL-0066: At the device cap, registering evicts the caller's oldest subscription

- **Date:** 2026-10-19
- **Task:** [Notifications Blueprint](../planning/current/261019b_notifications.md), subtask N3; owner-delegated
  orchestrator decision (designer question 2).
- **Context:** N1 caps a user at 10 `push_subscriptions` and refused the 11th. A member who lost a phone or reinstalls
  often could not free a slot: stale rows leave only on a `404` or `410`, and Me has no device list.
- **Decision:** `register_push_subscription` keeps the caller's 9 newest rows and adds the new one, so they end at 10.
  A direct insert at 10 still raises `23514` (the trigger is unchanged). Because the RPC no longer raises it for the
  cap, `23514` from the RPC means the endpoint host is not allowed.
- **Alternatives rejected:** refusing at 10 (locks out the owner of a lost phone); a device list in Me (more UI for a
  v1 with a handful of members).
- **Rationale:** The oldest row is the likeliest to be dead, and the member never sees a dead end.
- **Reversibility:** Easy. A new migration replaces the function.
- **Consequences:** An eleventh active device is not silently kept beyond 10; the oldest stops receiving pushes. Recorded
  in [ADR 0041](../adr/0041-web-push-notifications.md).

### DL-0067: No DOM test environment; click flows are pinned on a pure controller

- **Date:** 2026-10-19
- **Task:** [Notifications Blueprint](../planning/current/261019b_notifications.md), subtask N3.
- **Context:** The unit tests run in Node with no DOM, and the Turn on and Install flows depend on browser objects
  (permission, `pushManager`, `beforeinstallprompt`).
- **Decision:** The flows live in pure functions and `createPushDevice(deps)` (`domain/push-device.ts`,
  `notification-outcomes.ts`, `install-help.ts`) that take the browser objects as dependencies, and unit tests drive
  them with fakes. The markup is tested with `renderToStaticMarkup`. The React wiring (effects, handlers, focus) is
  covered by the verifier's manual pass and the N5 E2E with a VAPID key.
- **Alternatives rejected:** adding jsdom or a component test library (a new dependency, which needs owner approval,
  for one section); skipping tests for the click flows.
- **Rationale:** The decisions that can go wrong are in the pure part; the wiring is thin.
- **Reversibility:** Easy. A DOM environment can be added later without changing the controller.
- **Consequences:** The On state, the kind switches in a browser and the blocked help are not reachable by a unit test
  without a VAPID key; N5 checks them.

### DL-0068: The open route is a GET that marks one row read

- **Date:** 2026-10-19
- **Task:** [Notifications Blueprint](../planning/current/261019b_notifications.md), subtask N4 (security-auditor LOW-1).
- **Context:** A push click can only open a URL, so `/notifications/open/<id>` must work as a GET. A GET with a side
  effect breaks the state-changing-request rule (secure-coding S3), and a cross-site link could trigger it.
- **Decision:** Accept it as a documented S3 exception. The route takes only a uuid, finds the row in the caller's own
  `my_notifications()` (so another member's id matches nothing), marks that one row read and redirects to an allowlisted
  database path. List rows link with a plain anchor, never a prefetched link.
- **Alternatives rejected:** a POST-only route (a notification click cannot send one); an intermediate confirm page
  (an extra step for every push).
- **Rationale:** The impact is limited to marking a known, own row read; nothing is created, deleted or disclosed, and
  the redirect target never comes from the request.
- **Reversibility:** Easy. A confirm page can replace it.
- **Consequences:** A link placed on another site can mark one of the member's rows read if they hold its id, which
  only the recipient has. Recorded in [ADR 0041](../adr/0041-web-push-notifications.md).
