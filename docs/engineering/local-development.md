# Local development

How to run Photo Academy on your machine. The decision behind it is [ADR 0011](../adr/0011-local-dev-docker-compose.md);
the Foundation choices are in [DL-0006](../ai-methodology/decision-log.md).

## Prerequisites

- Docker Desktop with about 5 GB free disk. The app, `npm`, `tsc`, ESLint and Vitest all run in containers.
- Node on the host, only because `./run` calls the Supabase CLI through `npx supabase@2.121.0` (pinned in `run`).
  Any current Node LTS on the host is enough. The app runs on Node 22 in the container (and in CI and Vercel);
  nothing else runs on the host Node.

## Commands

Every dev task goes through `./run` (AGENTS.md → Commands).

| Command | Does |
|---|---|
| `./run init` | First time: `npm ci` in the container, then `supabase db reset` |
| `./run up` | Start Supabase if stopped, write `.env.local`, start the app container, print URLs |
| `./run down` | Stop the app container and the Supabase stack |
| `./run status` | Show containers and whether Supabase is running |
| `./run logs [service]` | Follow Compose logs |
| `./run sh` | Shell in a one-off app container |
| `./run npm <args>` | `npm` in the container |
| `./run checks` | typecheck, lint, content check, unit tests |
| `./run test <path>` | Vitest scoped to a path |
| `./run test:db` | Vitest against the local stack (`vitest.db.config.ts`; reads `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY` and `SUPABASE_SECRET_KEY` from `.env.local`; the secret key is used only by `tests/db/helpers.ts` `admin()` to create test users, and every access assertion goes through publishable-key user clients) |
| `./run test:e2e` | Playwright in the `e2e` container; needs `./run up` first and receives `INVITE_CODE` by name only |
| `./run db:rls-check` | Fail, naming them, if any `public` table has row level security disabled (queries the local `supabase_db_photo-academy` container) |
| `./run docs:check` | Relative-link check (`scripts/check-links.ts`) over `docs/`, `content/`, `README.md`, `AGENTS.md`, then markdownlint-cli2 (pinned in `run`, fetched by `npx`) with `.markdownlint-cli2.jsonc` |
| `./run content:image <source-url> <course-slug> <name>` | Fetch one free-licence photo into `public/lessons/<course-slug>/<name>.webp`. Needs network. See [Lesson images](#lesson-images) |
| `./run r2:smoke` | Owner-only check of the real dev bucket (not CI); needs `.env.r2.local`. See [R2 dev bucket](#r2-dev-bucket) |
| `./run db:reset` | Reset the local database, re-apply migrations and seed (destroys local data) |
| `./run db:migration <name>` | Create `supabase/migrations/<timestamp>_<name>.sql` |
| `./run db:types` | Regenerate `src/lib/database.types.ts` from the local schema (generated: never hand-edit; the server client in `src/lib/supabase/server.ts` is typed with it) |

With `CI=true` the Node tools run natively instead of in a container.

Two lock tests run by hand against the local stack and are not part of `./run test:db` or CI: `bash
tests/db/board-code-race.sh` (join versus code rotation, B2) and `bash tests/db/board-post-race.sh` (a post versus
`remove_board_member`, B3; `--without-lock` shows the failure the lock prevents). Run them after changing either
function or `private.can_post_to_board`.

## CI

Two workflows run on every pull request and on pushes to `main`:

| Workflow | Job | Runs |
|---|---|---|
| `ci.yml` | `checks` | `./run checks`, `./run docs:check` |
| `ci.yml` | `secrets` | gitleaks over the commits of the PR or push; a manual run (`workflow_dispatch`) scans the full history |
| `db-e2e.yml` | `db-and-e2e` | `./run up`, `./run db:rls-check`, `./run test:db`; plus the full `./run test:e2e` when the PR has the `e2e` label |

`db-e2e.yml` is skipped when a change touches only `docs/`, `.agents/`, `.claude/` or root Markdown. Lessons in
`content/` are app input, so they still trigger it.

CI uses only the Supabase stack it starts on the runner: no repository secrets and no production keys. With
`CI=true`, `./run up` starts Supabase (about 70 s on a runner), writes `.env.local` and starts no app
container (and keeps `127.0.0.1` in `SUPABASE_URL`). `./run test:e2e` runs Playwright on the runner, and
`playwright.config.ts` `webServer` builds and serves the app. Playwright traces are not uploaded, because they hold
typed test credentials.

E2E runs only on a PRD's final PR (ADR 0022): add the `e2e` label to that PR, and CI runs the full suite. Adding
the label to an open PR starts a run; other labels do not. Without the label, CI runs no E2E. Run the suite
locally with `./run test:e2e` in the PRD's E2E subtask. `tests/e2e/smoke.spec.ts` is the Foundation smoke flow
(sign up → shell → My shots → Me → gear → Appearance → axe in light and dark → reload → log out → sign in again).
`learn.spec.ts` is PRD 2's Learn flow (device filter, Mark as read, Next and Previous, Bookmark, Resume, axe in light
and dark, keyboard path). `shots.spec.ts` covers posting, the metadata-free stored file, wall isolation, the unsigned
URL and the offline queue; it needs the R2 dev bucket, so it skips when `.env.r2.local` is absent and CI skips it
(G5). `tests/e2e/boards/` is PRD 5's Boards suite (create and join, invite links, isolation, removal and closing, Photo
Bingo, Blind Swap, weekly extra credit, Guess the Technique, plus `helpers.ts`); it needs R2 too, so it is local only.
`a11y-keyboard`, `pwa` and `theme-nojs` hold the browser-only checks.

Local E2E needs resources: Chromium wants about 1 GB of `/dev/shm`, and the app container can be killed for lack of
memory under load (several signed-in contexts, a busy host). Run the specs on a quiet machine, one project at a time.
Every spec creates its users through invite-code sign-up and deletes them from the shared local database after the run.

If port 3000 is taken, run `APP_PORT=3020 ./run test:e2e`. WebKit is not covered for uploads (Playwright WebKit cannot
store Blobs in IndexedDB), so check iPhone Safari by hand.

Dependabot (`.github/dependabot.yml`) opens weekly update PRs for npm and GitHub Actions. Actions are pinned by
commit SHA.

Markdown lint skips ADRs 0001–0019: they were accepted before the gate and ADRs are never edited. New ADRs are
linted.

## Ports and URLs

| Service | URL |
|---|---|
| App | `http://localhost:3000`, or `APP_PORT` if set (`APP_PORT=3100 ./run up`) |
| Studio | `http://127.0.0.1:54323` |

`./run` exports `SUPABASE_AUTH_SITE_URL` from `APP_PORT`, and `config.toml` reads it for `site_url`. Login uses no
redirects (ADR 0018).

## Environment variables

`./run up` writes `.env.local` (git-ignored, mode 600) from `supabase status -o env` (`PUBLISHABLE_KEY` and `SECRET_KEY`, CLI 2.121.0). It never prints a value. The
container reaches Supabase through the host, so `127.0.0.1` and `localhost` in the URL become `host.docker.internal`.
[`.env.example`](../../.env.example) lists the names only.

| Name | Notes |
|---|---|
| `SUPABASE_URL` | Required |
| `SUPABASE_PUBLISHABLE_KEY` | Required. The `sb_publishable_…` key; replaced `SUPABASE_ANON_KEY` |
| `SUPABASE_SECRET_KEY` | Replaced `SUPABASE_SERVICE_ROLE_KEY`. Server-only; never `NEXT_PUBLIC_*`. Sign-up needs it: the one allowed use is `src/lib/supabase/admin.ts` ([ADR 0019](../adr/0019-server-only-sign-up.md)) |
| `INVITE_CODE` | Required, server-only, at least 16 characters. `./run up` keeps the existing value or generates one (`openssl rand -hex 16`); `.env.local` stays mode 600 and the value is never printed |
| `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Optional Web Push keys ([ADR 0041](../adr/0041-web-push-notifications.md)). **All or none:** unset means push is off and `dispatchNotifications` does nothing; a half-set or malformed value makes `serverEnv()` throw for every server path, not only push. The private key is 43 and the public key 87 base64url characters; the subject is `mailto:` or `https://`. `NEXT_PUBLIC_VAPID_PUBLIC_KEY` is the one `NEXT_PUBLIC_*` value allowed, because it is public by design. Generate the pair once with `./run npm exec -- web-push generate-vapid-keys`, keep it outside the repo and never commit the values |
| `CRON_SECRET` | Optional locally, at least 16 characters; empty counts as unset. Without it `/api/cron/keepalive` always answers 401. Required in production ([deployment.md](deployment.md#keep-alive)) |

The e2e container gets `INVITE_CODE` by name, not `.env.local`. Production keys never go in `.env.local`.

[`src/lib/env.ts`](../../src/lib/env.ts) validates them with Zod; its error names the variables, not their values.

## R2 dev bucket

R2 values live in `.env.r2.local`, not `.env.local`, because `./run up` rewrites `.env.local`. It matches
`.env*.local`, so git ignores it. `docker-compose.yml` loads it into the app container with `env_file` (optional
file; needs Docker Compose 2.24 or newer). Without it the upload routes answer 503.

| Name | Notes |
|---|---|
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | Server-only, never `NEXT_PUBLIC_*`. Use the dev bucket `photo-academy-shots-dev` and its own token ([deployment.md](deployment.md#4-cloudflare-r2-prd-2)) |
| `R2_PUBLIC_DEV_URL` | Optional, read only by `./run r2:smoke`. Set it only if the bucket ever had an `r2.dev` URL |

The endpoint is `https://<account>.r2.cloudflarestorage.com`. For an EU-jurisdiction bucket it is
`<account>.eu.r2.cloudflarestorage.com`; change it in one place, `objectUrl` in
[`r2.ts`](../../src/domains/shots/server/r2.ts).

Bucket CORS must allow `PUT` with the `content-type` header from `http://localhost:3000` (add `APP_PORT`'s origin if
you change it).

`./run r2:smoke` runs [`scripts/r2-smoke.ts`](../../scripts/r2-smoke.ts) against the real bucket and prints PASS or
FAIL with statuses only, never a URL or value:

| Check | Proves |
|---|---|
| a | A signed PUT with matching type and length succeeds |
| b | The S3 endpoint refuses an unsigned GET. This is not proof the bucket is private |
| b2 | The `r2.dev` URL refuses the object; runs only when `R2_PUBLIC_DEV_URL` is set, otherwise a note asks you to confirm in the dashboard that no Public Development URL or custom domain exists |
| c | A signed GET returns 200 with `image/webp` |
| d | A signed PUT with a different content type is refused (403) |
| e | A body longer than the signed length is refused. **If this fails, L5 is blocked** until another control is recorded in [ADR 0020](../adr/0020-upload-and-storage-contract.md) |
| f | The test objects are removed |

## Supabase stack

`supabase/config.toml` disables what the app does not use: Storage, Realtime, Edge Runtime, Analytics, the pooler,
and the external auth providers. Auth, Postgres and Studio run. Mailpit is off (`[local_smtp] enabled = false`):
no email is ever sent ([ADR 0018](../adr/0018-username-password-invite.md)). Photos go to R2, not Supabase Storage
([ADR 0005](../adr/0005-cloudflare-r2-for-photos.md)).

### Auth settings

| Setting | Value | Why |
|---|---|---|
| `[auth] enable_signup` | `false` | Public sign-up is closed; accounts are created server-side after the invite check ([ADR 0019](../adr/0019-server-only-sign-up.md)) |
| `[auth.email] enable_signup` | `true` | In CLI 2.121 this enables the email provider, so `false` would also block password sign-in |
| `enable_confirmations` | `false` | No email is sent |
| `minimum_password_length` | `10` | Matches `domain/credentials.ts` |
| `sign_in_sign_ups` | `1000` | Local only: E2E creates and signs in many users. Production limits are set at 4.7 (DL-0011) |

Changes to `config.toml` take effect only after `./run down && ./run up`.

`./run up` hides `supabase start` output because the CLI writes the keys to stderr. If it fails, run
`npx supabase@2.121.0 start` yourself.

## Troubleshooting

If saves stall or the app stops responding after a long session, the app container may have been OOM-killed. Check
with `docker inspect -f '{{.State.OOMKilled}}' photo-academy-app-1`, then run `./run up`.

## Content check

`./run checks` and `prebuild` run `scripts/check-content.ts` through `tsx --conditions=react-server`, which lets
`server-only` modules load. It validates `content/gear/*/profile.md` through identity, then loads the whole catalog (courses, lessons, assignments, gear tips; cross-references and slugs) through `loadCatalog` from `src/domains/learning/server/catalog.ts`. It also loads `content/reactions/prompts.md` through shots (`loadReactionPrompts`: 6 to 8 prompts, key format and uniqueness, a label each). It prints `content check: N gear profiles, N courses, N lessons, N assignments, N gear tips, N decks, N prompts, N reaction prompts ok`, or fails naming the file and slug. It also checks each lesson's figures against `public/lessons/` (file exists, declared size, no unreferenced file), which loads `sharp` (a devDependency), so `prebuild` needs it installed.

## Zone list (tzdb)

The Home zone list is generated from vendored time zone data, not fetched at runtime. To refresh it, follow the
steps in [vendor/tzdb/README.md](../../vendor/tzdb/README.md); the generator step is:

```bash
./run npm exec -- tsx scripts/generate-zones.ts
```

Commit `vendor/tzdb/` and the regenerated `src/domains/identity/data/zones.generated.json` together. The drift
test in `tests/unit/identity/zones.test.ts` fails when they disagree.

## Lesson images

```bash
./run content:image <source-url> <course-slug> <name>
```

Downloads one photo, resizes it to at most 1600 px on the long edge (never upscaling), writes WebP quality 80 to
`public/lessons/<course-slug>/<name>.webp` and prints `width` and `height` for the lesson's `figures` entry. Rules
([DL-0017](../ai-methodology/decision-log.md), [ADR 0023](../adr/0023-lesson-images-free-licence.md)):

- The source URL must be `https` on `images.unsplash.com`, `images.pexels.com` or `upload.wikimedia.org`; redirects
  are followed by hand and every hop must stay on those hosts (at most 5 hops, 25 MB, 30 seconds per request,
  `image/*` responses only).
- `<course-slug>` and `<name>` match `[a-z0-9-]+`.
- It refuses to overwrite an existing file; delete it first on purpose.
- The EXIF orientation is applied, then all metadata is dropped.
- It needs network access, so it is not part of `./run checks`.

## Tests

Vitest runs `tests/unit/**/*.test.ts`. `server-only` is aliased to a stub so server modules are unit-testable. The
`e2e` Compose service sits behind the `e2e` profile so the Playwright image is only pulled when used.

## App icons

The PWA icons in `public/icons/` are generated and committed. To regenerate them (for example after a logo change):

```bash
./run npm exec -- tsx scripts/generate-icons.tsx
```

It needs network access: the script fetches the OFL-licensed Instrument Serif TTF at generation time. The font is not
committed. Commit the regenerated PNGs.

A new icon file in `public/icons/` must also be added to `isPublicPath`
(`src/domains/identity/domain/public-paths.ts`), which lists each icon path exactly; otherwise the proxy redirects it
to `/login`.

The service worker (`public/sw.js`) names its cache with `PREFIX` (`offline-v2`). The worker rebuilds the cache itself
when the app opens online (at most every 10 minutes by the cached `Date` header, all-or-nothing), so a page change
needs no bump. Bump `PREFIX` only when the worker's caching rules change: activate deletes every cache that does not
start with it. See [DL-0030](../ai-methodology/decision-log.md).

## Security note

- The app port is bound to `127.0.0.1`.
- Supabase CLI ports 54321 to 54323 (API, Postgres with the default superuser, Studio without auth)
  bind to all interfaces. CLI 2.121.0 cannot restrict that. On untrusted networks, enable the macOS
  firewall or run `./run down`.
- The container runs as root, which Docker Desktop on macOS maps to your user for the bind mount.
- Never paste `.env.local` contents into issues, logs or chats.
