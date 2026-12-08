> **Superseded (2026-10-15).** Written before ADRs 0011 (`./run` + Docker), 0014 (bounded contexts) and 0015 (docs as code) and before the UI design. Replaced by the Foundation Task Blueprint in `docs/planning/`. Kept for history; do not execute.

# Foundation (PRD 1) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A deployed, installable Photo Academy shell where users sign up / log in with a magic link, see the four-tab layout, and save a gear profile.

**Architecture:** Next.js (App Router, TypeScript, `src/` dir) on Vercel. Supabase provides auth (email magic link, token-hash flow) and Postgres with RLS; the `profiles` table is created by a trigger on signup. Gear profiles are Markdown files in `content/gear/*/profile.md`, validated at build. A hand-written service worker gives an offline fallback; a daily Vercel cron pings Supabase so the free project never pauses.

**Tech Stack:** Next.js 16.x, React, TypeScript, `@supabase/ssr` 0.12.x + `@supabase/supabase-js`, Supabase CLI (as devDependency, local stack via Docker), Zod, gray-matter, Vitest, Playwright, tsx, sharp (icon generation only), GitHub Actions.

**Spec:** [`docs/superpowers/specs/2026-10-15-photo-academy-design.md`](../specs/2026-10-15-photo-academy-design.md) · PRD: [`docs/prd/01-foundation.md`](../../prd/01-foundation.md)

## Global Constraints

- Node ≥ 20.9 (local machine has 20.18.1). Next.js 16 uses `src/proxy.ts` (formerly `middleware.ts`) exporting `proxy`.
- Hosting: Vercel Hobby (non-commercial use only). Supabase Free. Cloudflare R2 private bucket (created in Task 9, used from PRD 2).
- Secrets never committed: `.env.local`, `.env.test.local` are git-ignored; only `.env.example` is committed. Service-role key and R2 credentials server-side only — never `NEXT_PUBLIC_*`.
- Auth: email magic link only in production. Auth redirect URLs restricted to the app domain.
- Gear profiles at launch: `nikon-z30` (Z30 + 16-50 + 50-250) and `phone`.
- `profiles` columns per spec: `id, name, gear_profile, share_by_default, is_admin` (+ `created_at`). Users may not change `is_admin`.
- Tabs: Learn / Spin / Boards / Me + upload button placeholder.
- Daily cron ping keeps Supabase awake (7-day inactivity pause).
- CI runs: typecheck, lint, unit tests, content schema check (+ DB/RLS tests against local Supabase).

## Review Focus

1. **Magic link opened in a different browser than the one that requested it** (e.g. tapped in the Gmail app's in-app browser, or on desktop after requesting on phone) → user still gets logged in. Covered by token-hash flow (not PKCE) and the E2E test in Task 7 that opens the link in a fresh browser context.
2. **Expired, reused or mangled magic link** → lands on `/login` with a readable message, never a 500. Covered by Task 3 route test + Task 7 E2E.
3. **User tries to promote themselves to admin** with a direct API call (`update profiles set is_admin = true`) → rejected. Covered by Task 2 RLS test.
4. **Forged gear profile value** posted from a hand-edited form (`gear_profile=hacker`) → rejected, nothing saved. Covered by `parseGearProfile` unit test in Task 4 and the DB format check in Task 2.
5. **Keep-alive endpoint hit by a stranger** without the cron secret → 401, no DB call. Covered by `isAuthorizedCron` unit test in Task 6.

---

## File Structure

```text
.env.example                      env var names, no values
.github/workflows/ci.yml          CI pipeline
content/gear/nikon-z30/profile.md gear profile
content/gear/phone/profile.md     gear profile
playwright.config.ts
public/icons/*.png                PWA icons (generated)
public/sw.js                      service worker (offline fallback)
scripts/check-content.ts          content schema check (CI + prebuild)
scripts/make-icons.ts             one-off icon generator
src/app/layout.tsx                root layout, metadata, SW registration
src/app/manifest.ts               PWA manifest
src/app/page.tsx                  redirects to /learn
src/app/offline/page.tsx          offline fallback page
src/app/login/page.tsx            magic-link form
src/app/login/actions.ts          sendMagicLink server action
src/app/auth/confirm/route.ts     verifies token_hash, sets session
src/app/auth/logout/route.ts      signs out
src/app/(app)/layout.tsx          tab bar shell (authenticated)
src/app/(app)/learn/page.tsx      placeholder
src/app/(app)/spin/page.tsx       placeholder
src/app/(app)/boards/page.tsx     placeholder
src/app/(app)/me/page.tsx         profile + gear picker
src/app/(app)/me/actions.ts       updateGearProfile server action
src/app/api/cron/keepalive/route.ts
src/components/TabBar.tsx
src/components/SwRegister.tsx
src/lib/content/gear.ts           load + validate gear profiles
src/lib/auth/paths.ts             isPublicPath
src/lib/auth/email.ts             parseEmail
src/lib/profile/gear.ts           parseGearProfile
src/lib/cron.ts                   isAuthorizedCron
src/lib/supabase/server.ts        server client (cookies)
src/lib/supabase/client.ts        browser client
src/lib/supabase/proxy.ts         updateSession for proxy.ts
src/proxy.ts                      session refresh + auth redirect
supabase/config.toml              local stack config (generated, edited)
supabase/migrations/*_profiles.sql
supabase/templates/magic_link.html
tests/unit/*.test.ts              Vitest unit tests
tests/fixtures/gear-*/            fixture content dirs
tests/db/*.test.ts                RLS tests (need local Supabase)
tests/e2e/*.spec.ts               Playwright
vercel.json                       cron schedule
vitest.config.ts / vitest.db.config.ts
```

---

### Task 1: Scaffold app + gear profile content loader

**Files:**

- Create: project scaffold (create-next-app), `vitest.config.ts`, `.env.example`
- Create: `src/lib/content/gear.ts`, `scripts/check-content.ts`
- Create: `content/gear/nikon-z30/profile.md`, `content/gear/phone/profile.md`
- Create: `tests/fixtures/gear-valid/…`, `tests/fixtures/gear-invalid/…`
- Test: `tests/unit/gear-content.test.ts`

**Interfaces:**

- Produces:
  - `type GearProfile = { slug: string; name: string; device: 'camera' | 'phone'; lenses: string[] }`
  - `loadGearProfiles(dir?: string): GearProfile[]` — sorted by slug; throws `Error` whose message contains the offending file path on invalid frontmatter.
  - npm scripts: `dev`, `build`, `lint`, `typecheck`, `test`, `check:content`.

- [ ] **Step 1: Scaffold the project in the repo root**

The repo already contains `docs/`. Scaffold into a temp dir and move files in:

```bash
npx create-next-app@16 tmp-app --ts --eslint --app --src-dir --import-alias "@/*" --use-npm --no-tailwind --yes
rsync -a tmp-app/ ./ --exclude .git && rm -rf tmp-app
npm i zod gray-matter @supabase/supabase-js @supabase/ssr
npm i -D vitest tsx @types/node dotenv
```

Expected: `npm run dev` serves the Next.js starter on <http://localhost:3000>.

- [ ] **Step 2: Add scripts, Vitest config, env example**

In `package.json` `"scripts"`, add/ensure:

```json
"typecheck": "tsc --noEmit",
"test": "vitest run",
"check:content": "tsx scripts/check-content.ts",
"prebuild": "npm run check:content"
```

`vitest.config.ts`:

```ts
import { defineConfig } from 'vitest/config';
import path from 'node:path';

export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  test: { include: ['tests/unit/**/*.test.ts'], environment: 'node' },
});
```

`.env.example`:

```bash
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
CRON_SECRET=
# Used from PRD 2 (server only):
R2_ACCOUNT_ID=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_BUCKET=
```

Append to `.gitignore`:

```text
.env*.local
/test-results
/playwright-report
```

- [ ] **Step 3: Write fixtures and the failing test**

`tests/fixtures/gear-valid/nikon-z30/profile.md`:

```md
---
name: Nikon Z30
device: camera
lenses: ["16-50mm f/3.5-6.3", "50-250mm f/4.5-6.3"]
---
```

`tests/fixtures/gear-valid/phone/profile.md`:

```md
---
name: Phone
device: phone
---
```

`tests/fixtures/gear-invalid/broken/profile.md`:

```md
---
name: Broken
device: drone
---
```

`tests/unit/gear-content.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import path from 'node:path';
import { loadGearProfiles } from '@/lib/content/gear';

const fx = (d: string) => path.join(__dirname, '..', 'fixtures', d);

describe('loadGearProfiles', () => {
  it('loads profiles sorted by slug, defaulting lenses to []', () => {
    expect(loadGearProfiles(fx('gear-valid'))).toEqual([
      { slug: 'nikon-z30', name: 'Nikon Z30', device: 'camera', lenses: ['16-50mm f/3.5-6.3', '50-250mm f/4.5-6.3'] },
      { slug: 'phone', name: 'Phone', device: 'phone', lenses: [] },
    ]);
  });

  it('throws naming the file when frontmatter is invalid', () => {
    expect(() => loadGearProfiles(fx('gear-invalid'))).toThrow(/broken[\\/]profile\.md/);
  });

  it('loads the real content folder', () => {
    const slugs = loadGearProfiles().map((g) => g.slug);
    expect(slugs).toEqual(['nikon-z30', 'phone']);
  });
});
```

- [ ] **Step 4: Run test to verify it fails**

Run: `npm test`
Expected: FAIL — cannot resolve `@/lib/content/gear`.

- [ ] **Step 5: Implement loader and real content**

`src/lib/content/gear.ts`:

```ts
import fs from 'node:fs';
import path from 'node:path';
import matter from 'gray-matter';
import { z } from 'zod';

const Frontmatter = z.object({
  name: z.string().min(1),
  device: z.enum(['camera', 'phone']),
  lenses: z.array(z.string()).default([]),
});

export type GearProfile = { slug: string } & z.infer<typeof Frontmatter>;

const DEFAULT_DIR = path.join(process.cwd(), 'content', 'gear');

export function loadGearProfiles(dir: string = DEFAULT_DIR): GearProfile[] {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name)
    .sort()
    .map((slug) => {
      const file = path.join(dir, slug, 'profile.md');
      const parsed = Frontmatter.safeParse(matter(fs.readFileSync(file, 'utf8')).data);
      if (!parsed.success) throw new Error(`Invalid gear profile ${file}: ${parsed.error.message}`);
      return { slug, ...parsed.data };
    });
}
```

`content/gear/nikon-z30/profile.md`:

```md
---
name: Nikon Z30
device: camera
lenses: ["NIKKOR Z DX 16-50mm f/3.5-6.3 VR", "NIKKOR Z DX 50-250mm f/4.5-6.3 VR"]
---

Nikon's compact APS-C mirrorless body. Tips under `tips/` name real dials and focal lengths.
```

`content/gear/phone/profile.md`:

```md
---
name: Phone
device: phone
---

Any smartphone camera app: tap to focus, exposure slider, portrait and night modes.
```

Update the third test's expectation only if the real dir differs (it should not).

`scripts/check-content.ts`:

```ts
import { loadGearProfiles } from '../src/lib/content/gear';

const gear = loadGearProfiles();
console.log(`content ok: ${gear.length} gear profiles`);
```

- [ ] **Step 6: Run tests and checks**

Run: `npm test && npm run check:content && npm run typecheck && npm run lint`
Expected: 3 tests PASS; `content ok: 2 gear profiles`; no type or lint errors.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: scaffold Next.js app and gear profile content loader"
```

---

### Task 2: Supabase local stack + `profiles` table with RLS

**Files:**

- Create: `supabase/` (via `supabase init`), `supabase/migrations/<timestamp>_profiles.sql`
- Create: `vitest.db.config.ts`, `tests/db/setup.ts`, `tests/db/helpers.ts`
- Test: `tests/db/profiles-rls.test.ts`

**Interfaces:**

- Produces:
  - Table `public.profiles(id uuid pk → auth.users, name text, gear_profile text null, share_by_default bool, is_admin bool, created_at timestamptz)`.
  - Trigger: inserting into `auth.users` creates a `profiles` row.
  - Authenticated users may `select`/`update` only their own row, and only columns `name, gear_profile, share_by_default`.
  - npm scripts: `db:start`, `db:reset`, `db:env`, `test:db`.
  - Test helper `makeUser(): Promise<{ id: string; email: string; client: SupabaseClient }>` and `admin: SupabaseClient`.

- [ ] **Step 1: Install CLI and init**

```bash
npm i -D supabase
npx supabase init
```

Add to `package.json` scripts:

```json
"db:start": "supabase start",
"db:reset": "supabase db reset",
"db:env": "supabase status -o env > .env.test.local",
"test:db": "vitest run -c vitest.db.config.ts"
```

Run: `npm run db:start` (needs Docker running), then `npm run db:env`.
Expected: `.env.test.local` contains `API_URL`, `ANON_KEY`, `SERVICE_ROLE_KEY` (newer CLIs also print `PUBLISHABLE_KEY`/`SECRET_KEY`; the tests use `ANON_KEY`/`SERVICE_ROLE_KEY`, which local still provides — verify names in the file).

- [ ] **Step 2: Write test setup and helpers**

`vitest.db.config.ts`:

```ts
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: { include: ['tests/db/**/*.test.ts'], setupFiles: ['tests/db/setup.ts'], testTimeout: 20_000 },
});
```

`tests/db/setup.ts`:

```ts
import { config } from 'dotenv';
config({ path: '.env.test.local' });
```

`tests/db/helpers.ts`:

```ts
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';

const url = () => process.env.API_URL!;
const opts = { auth: { persistSession: false, autoRefreshToken: false } };

export const admin = (): SupabaseClient => createClient(url(), process.env.SERVICE_ROLE_KEY!, opts);
export const anon = (): SupabaseClient => createClient(url(), process.env.ANON_KEY!, opts);

// Local-only test users. Password sign-in is used here only because it is the
// simplest way to get a session in tests; production uses magic links.
export async function makeUser() {
  const email = `t-${randomUUID()}@example.test`;
  const password = randomUUID();
  const { data, error } = await admin().auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  const client = anon();
  const { error: signInError } = await client.auth.signInWithPassword({ email, password });
  if (signInError) throw signInError;
  return { id: data.user.id, email, client };
}
```

- [ ] **Step 3: Write the failing RLS test**

`tests/db/profiles-rls.test.ts`:

```ts
import { describe, it, expect, beforeAll } from 'vitest';
import { admin, anon, makeUser } from './helpers';

let a: Awaited<ReturnType<typeof makeUser>>;
let b: Awaited<ReturnType<typeof makeUser>>;

beforeAll(async () => {
  a = await makeUser();
  b = await makeUser();
});

describe('profiles', () => {
  it('creates a profile row on signup with safe defaults', async () => {
    const { data } = await admin().from('profiles').select('*').eq('id', a.id).single();
    expect(data).toMatchObject({ id: a.id, gear_profile: null, share_by_default: false, is_admin: false });
  });

  it('lets a user read only their own profile', async () => {
    const { data } = await a.client.from('profiles').select('id');
    expect(data).toEqual([{ id: a.id }]);
  });

  it('blocks updating another user', async () => {
    await a.client.from('profiles').update({ name: 'pwned' }).eq('id', b.id);
    const { data } = await admin().from('profiles').select('name').eq('id', b.id).single();
    expect(data!.name).toBe('');
  });

  it('lets a user update their own gear profile', async () => {
    const { error } = await a.client.from('profiles').update({ gear_profile: 'nikon-z30' }).eq('id', a.id);
    expect(error).toBeNull();
  });

  it('blocks self-promotion to admin', async () => {
    const { error } = await a.client.from('profiles').update({ is_admin: true }).eq('id', a.id);
    expect(error?.code).toBe('42501');
  });

  it('rejects malformed gear_profile values', async () => {
    const { error } = await a.client.from('profiles').update({ gear_profile: 'Bad Slug!' }).eq('id', a.id);
    expect(error?.code).toBe('23514');
  });

  it('shows nothing to anonymous users', async () => {
    const { data } = await anon().from('profiles').select('id');
    expect(data).toEqual([]);
  });
});
```

- [ ] **Step 4: Run test to verify it fails**

Run: `npm run test:db`
Expected: FAIL — relation `public.profiles` does not exist.

- [ ] **Step 5: Write the migration**

Run: `npx supabase migration new profiles` and fill the created file:

```sql
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null default '' check (char_length(name) <= 60),
  gear_profile text check (gear_profile ~ '^[a-z0-9-]{1,40}$'),
  share_by_default boolean not null default false,
  is_admin boolean not null default false,
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

create policy "profiles: read own" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);

create policy "profiles: update own" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- Column-level guard: users can never write is_admin, id or created_at.
revoke insert, update, delete on public.profiles from anon, authenticated;
grant update (name, gear_profile, share_by_default) on public.profiles to authenticated;

create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
```

- [ ] **Step 6: Apply and run tests**

Run: `npm run db:reset && npm run test:db`
Expected: 7 tests PASS.

- [ ] **Step 7: Commit**

```bash
git add supabase package.json package-lock.json vitest.db.config.ts tests/db
git commit -m "feat: profiles table with RLS and signup trigger"
```

---

### Task 3: Magic-link auth, session refresh, route protection

**Files:**

- Create: `src/lib/supabase/server.ts`, `src/lib/supabase/client.ts`, `src/lib/supabase/proxy.ts`, `src/proxy.ts`
- Create: `src/lib/auth/paths.ts`, `src/lib/auth/email.ts`
- Create: `src/app/login/page.tsx`, `src/app/login/LoginForm.tsx`, `src/app/login/actions.ts`, `src/app/auth/confirm/route.ts`, `src/app/auth/logout/route.ts`
- Create: `supabase/templates/magic_link.html`; Modify: `supabase/config.toml`
- Test: `tests/unit/auth-paths.test.ts`, `tests/unit/auth-email.test.ts`

**Interfaces:**

- Consumes: `profiles` trigger (Task 2).
- Produces:
  - `createClient(): Promise<SupabaseClient>` in `@/lib/supabase/server`.
  - `createClient(): SupabaseClient` in `@/lib/supabase/client`.
  - `isPublicPath(pathname: string): boolean`.
  - `parseEmail(value: unknown): string | null` — trimmed, lowercased, or `null`.
  - Routes: `GET /login`, `GET /auth/confirm?token_hash=…&type=email` → `/learn` or `/login?error=link`, `POST /auth/logout` → `/login`.

- [ ] **Step 1: Write failing unit tests**

`tests/unit/auth-paths.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { isPublicPath } from '@/lib/auth/paths';

describe('isPublicPath', () => {
  it.each(['/login', '/auth/confirm', '/auth/logout', '/offline', '/manifest.webmanifest', '/sw.js', '/icons/icon-192.png', '/api/cron/keepalive'])(
    '%s is public', (p) => expect(isPublicPath(p)).toBe(true),
  );
  it.each(['/', '/learn', '/me', '/spin', '/boards', '/loginx', '/api/uploads'])(
    '%s is protected', (p) => expect(isPublicPath(p)).toBe(false),
  );
});
```

`tests/unit/auth-email.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { parseEmail } from '@/lib/auth/email';

describe('parseEmail', () => {
  it('normalises a valid email', () => expect(parseEmail('  Me@Example.COM ')).toBe('me@example.com'));
  it.each([null, '', 'nope', 'a@', 42, 'a'.repeat(250) + '@x.io'])('rejects %s', (v) => expect(parseEmail(v)).toBeNull());
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npm test`
Expected: FAIL — modules not found.

- [ ] **Step 3: Implement the pure helpers**

`src/lib/auth/paths.ts`:

```ts
const PUBLIC_EXACT = new Set(['/login', '/offline', '/manifest.webmanifest', '/sw.js']);
const PUBLIC_PREFIXES = ['/auth/', '/icons/', '/api/cron/'];

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_EXACT.has(pathname) || PUBLIC_PREFIXES.some((p) => pathname.startsWith(p));
}
```

`src/lib/auth/email.ts`:

```ts
import { z } from 'zod';

const Email = z.string().trim().toLowerCase().max(254).email();

export function parseEmail(value: unknown): string | null {
  const r = Email.safeParse(value);
  return r.success ? r.data : null;
}
```

Run: `npm test` → Expected: PASS.

- [ ] **Step 4: Supabase clients**

`src/lib/supabase/server.ts`:

```ts
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';

export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (toSet) => {
          try {
            toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
          } catch {
            // Called from a Server Component: proxy.ts refreshes the session instead.
          }
        },
      },
    },
  );
}
```

`src/lib/supabase/client.ts`:

```ts
import { createBrowserClient } from '@supabase/ssr';

export const createClient = () =>
  createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
```

`src/lib/supabase/proxy.ts`:

```ts
import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { isPublicPath } from '@/lib/auth/paths';

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet) => {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  const { data: { user } } = await supabase.auth.getUser();

  if (!user && !isPublicPath(request.nextUrl.pathname)) {
    const url = request.nextUrl.clone();
    url.pathname = '/login';
    url.search = '';
    return NextResponse.redirect(url);
  }
  return response;
}
```

`src/proxy.ts`:

```ts
import type { NextRequest } from 'next/server';
import { updateSession } from '@/lib/supabase/proxy';

export function proxy(request: NextRequest) {
  return updateSession(request);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico).*)'],
};
```

- [ ] **Step 5: Magic-link email template (token-hash flow)**

Token-hash links work when opened in a different browser than the one that requested them (PKCE links do not) — see Review Focus #1.

`supabase/templates/magic_link.html`:

```html
<h2>Your Photo Academy login link</h2>
<p><a href="{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email">Log in to Photo Academy</a></p>
<p>This link expires in 1 hour and works once.</p>
```

In `supabase/config.toml`, set (keys exist in the generated file under `[auth]`; add the template blocks):

```toml
[auth]
site_url = "http://localhost:3000"
additional_redirect_urls = ["http://localhost:3000"]

[auth.email.template.magic_link]
subject = "Your Photo Academy login link"
content_path = "./supabase/templates/magic_link.html"

[auth.email.template.confirmation]
subject = "Your Photo Academy login link"
content_path = "./supabase/templates/magic_link.html"
```

(`confirmation` is used for a brand-new user's first link; same template keeps one code path.)

Restart: `npx supabase stop && npm run db:start`.

- [ ] **Step 6: Login page + action**

`src/app/login/actions.ts`:

```ts
'use server';
import { createClient } from '@/lib/supabase/server';
import { parseEmail } from '@/lib/auth/email';

export type LoginState = { status: 'idle' | 'sent' | 'error'; message?: string };

export async function sendMagicLink(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = parseEmail(formData.get('email'));
  if (!email) return { status: 'error', message: 'Enter a valid email address.' };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
  if (error) {
    console.error('signInWithOtp failed', error.status, error.code);
    return { status: 'error', message: 'Could not send the link. Wait a minute and try again.' };
  }
  return { status: 'sent', message: `Check ${email} for your login link.` };
}
```

`src/app/login/page.tsx` (server component reads the query, client form handles state):

```tsx
import { LoginForm } from './LoginForm';

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return <LoginForm linkError={error === 'link'} />;
}
```

`src/app/login/LoginForm.tsx`:

```tsx
'use client';
import { useActionState } from 'react';
import { sendMagicLink, type LoginState } from './actions';

export function LoginForm({ linkError }: { linkError: boolean }) {
  const [state, action, pending] = useActionState<LoginState, FormData>(sendMagicLink, { status: 'idle' });

  return (
    <main className="login">
      <h1>Photo Academy</h1>
      {linkError && <p role="alert">That login link is expired or already used. Request a new one.</p>}
      <form action={action}>
        <label htmlFor="email">Email</label>
        <input id="email" name="email" type="email" autoComplete="email" required />
        <button type="submit" disabled={pending}>{pending ? 'Sending…' : 'Email me a login link'}</button>
      </form>
      {state.message && <p role={state.status === 'error' ? 'alert' : 'status'}>{state.message}</p>}
    </main>
  );
}
```

- [ ] **Step 7: Confirm and logout routes**

`src/app/auth/confirm/route.ts`:

```ts
import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get('token_hash');
  const fail = NextResponse.redirect(new URL('/login?error=link', request.url));
  if (!tokenHash) return fail;

  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ type: 'email', token_hash: tokenHash });
  if (error) return fail;
  return NextResponse.redirect(new URL('/learn', request.url));
}
```

`src/app/auth/logout/route.ts`:

```ts
import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  return NextResponse.redirect(new URL('/login', request.url), { status: 303 });
}
```

- [ ] **Step 8: Manual check against local stack**

Create `.env.local` from `.env.test.local` values:

```bash
NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<ANON_KEY from .env.test.local>
CRON_SECRET=local-dev-secret
```

Run: `npm run dev`, open <http://localhost:3000/learn>.
Expected: redirected to `/login`. Submit an email → "Check … for your login link". Open the local mail UI (`npx supabase status` shows the Mailpit/Inbucket URL, usually <http://127.0.0.1:54324>), click the link → lands on `/learn` (404 placeholder is fine until Task 4). Visit `/auth/confirm?token_hash=garbage&type=email` → `/login?error=link` with the alert.

- [ ] **Step 9: Run checks and commit**

Run: `npm test && npm run typecheck && npm run lint`
Expected: PASS.

```bash
git add -A
git commit -m "feat: magic-link auth with token-hash flow and route protection"
```

---

### Task 4: App shell (tab bar) + Me page with gear profile

**Files:**

- Create: `src/app/page.tsx`, `src/app/(app)/layout.tsx`, `src/app/(app)/{learn,spin,boards}/page.tsx`, `src/app/(app)/me/page.tsx`, `src/app/(app)/me/actions.ts`
- Create: `src/components/TabBar.tsx`, `src/lib/profile/gear.ts`
- Modify: `src/app/globals.css` (replace starter styles), `src/app/layout.tsx` (title)
- Test: `tests/unit/profile-gear.test.ts`

**Interfaces:**

- Consumes: `loadGearProfiles()` (Task 1), `createClient()` server (Task 3), `profiles` columns (Task 2).
- Produces:
  - `parseGearProfile(value: unknown, allowed: string[]): string | null`.
  - Server action `updateGearProfile(formData: FormData): Promise<void>` (revalidates `/me`).
  - Routes `/learn`, `/spin`, `/boards`, `/me`; `/` redirects to `/learn`.

- [ ] **Step 1: Write the failing test**

`tests/unit/profile-gear.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { parseGearProfile } from '@/lib/profile/gear';

const allowed = ['nikon-z30', 'phone'];

describe('parseGearProfile', () => {
  it('accepts a known slug', () => expect(parseGearProfile('phone', allowed)).toBe('phone'));
  it.each(['hacker', '', null, 7, 'PHONE', ' phone'])('rejects %s', (v) => expect(parseGearProfile(v, allowed)).toBeNull());
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npm test` → Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

`src/lib/profile/gear.ts`:

```ts
export function parseGearProfile(value: unknown, allowed: string[]): string | null {
  return typeof value === 'string' && allowed.includes(value) ? value : null;
}
```

Run: `npm test` → Expected: PASS.

- [ ] **Step 4: Shell and placeholder pages**

`src/app/page.tsx`:

```tsx
import { redirect } from 'next/navigation';
export default function Home() { redirect('/learn'); }
```

`src/components/TabBar.tsx`:

```tsx
'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const TABS = [
  { href: '/learn', label: 'Learn', icon: '📚' },
  { href: '/spin', label: 'Spin', icon: '🎲' },
  { href: '/boards', label: 'Boards', icon: '👥' },
  { href: '/me', label: 'Me', icon: '🖼️' },
];

export function TabBar() {
  const path = usePathname();
  return (
    <nav className="tabbar" aria-label="Main">
      {TABS.slice(0, 2).map((t) => <Tab key={t.href} {...t} active={path.startsWith(t.href)} />)}
      {/* ponytail: upload lands in PRD 2; disabled placeholder keeps the layout final */}
      <button className="tab upload" disabled aria-label="Upload (coming soon)">➕</button>
      {TABS.slice(2).map((t) => <Tab key={t.href} {...t} active={path.startsWith(t.href)} />)}
    </nav>
  );
}

function Tab({ href, label, icon, active }: { href: string; label: string; icon: string; active: boolean }) {
  return (
    <Link href={href} className="tab" aria-current={active ? 'page' : undefined}>
      <span aria-hidden>{icon}</span>
      <span>{label}</span>
    </Link>
  );
}
```

`src/app/(app)/layout.tsx`:

```tsx
import { TabBar } from '@/components/TabBar';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <main className="page">{children}</main>
      <TabBar />
    </>
  );
}
```

`src/app/(app)/learn/page.tsx` (repeat for `spin` with "Spin" / "Challenge wheel arrives in PRD 4." and `boards` with "Boards" / "Shared boards arrive in PRD 5."):

```tsx
export default function LearnPage() {
  return (
    <>
      <h1>Learn</h1>
      <p>Courses arrive in PRD 2.</p>
    </>
  );
}
```

`src/app/globals.css` (replace content):

```css
:root { --bg: #fafaf9; --fg: #1c1917; --muted: #78716c; --accent: #ea580c; --line: #e7e5e4; }
@media (prefers-color-scheme: dark) {
  :root { --bg: #0c0a09; --fg: #fafaf9; --muted: #a8a29e; --accent: #fb923c; --line: #292524; }
}
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--fg); font-family: system-ui, sans-serif; }
.page { padding: 16px 16px calc(80px + env(safe-area-inset-bottom)); max-width: 720px; margin: 0 auto; }
.login { padding: 32px 16px; max-width: 420px; margin: 0 auto; display: grid; gap: 12px; }
.login form { display: grid; gap: 8px; }
input, select, button { font: inherit; padding: 10px 12px; border-radius: 8px; border: 1px solid var(--line); }
button { background: var(--accent); color: white; border: 0; cursor: pointer; }
button:disabled { opacity: .5; cursor: default; }
.tabbar { position: fixed; inset: auto 0 0 0; display: flex; justify-content: space-around; align-items: center;
  border-top: 1px solid var(--line); background: var(--bg); padding: 6px 0 calc(6px + env(safe-area-inset-bottom)); }
.tab { display: grid; justify-items: center; font-size: 12px; color: var(--muted); text-decoration: none; min-width: 56px; }
.tab[aria-current='page'] { color: var(--accent); }
.tab.upload { font-size: 20px; border-radius: 999px; width: 48px; height: 48px; }
```

- [ ] **Step 5: Me page + action**

`src/app/(app)/me/actions.ts`:

```ts
'use server';
import { revalidatePath } from 'next/cache';
import { createClient } from '@/lib/supabase/server';
import { loadGearProfiles } from '@/lib/content/gear';
import { parseGearProfile } from '@/lib/profile/gear';

export async function updateGearProfile(formData: FormData) {
  const slug = parseGearProfile(formData.get('gear_profile'), loadGearProfiles().map((g) => g.slug));
  if (!slug) throw new Error('Unknown gear profile');

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error('Not logged in');

  const { error } = await supabase.from('profiles').update({ gear_profile: slug }).eq('id', user.id);
  if (error) throw new Error('Could not save gear profile');
  revalidatePath('/me');
}
```

`src/app/(app)/me/page.tsx`:

```tsx
import { createClient } from '@/lib/supabase/server';
import { loadGearProfiles } from '@/lib/content/gear';
import { updateGearProfile } from './actions';

export default async function MePage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: profile } = await supabase.from('profiles').select('gear_profile').eq('id', user!.id).single();
  const gear = loadGearProfiles();
  const current = gear.find((g) => g.slug === profile?.gear_profile);

  return (
    <>
      <h1>Me</h1>
      <p>{user!.email}</p>

      <h2>Gear</h2>
      <p data-testid="current-gear">{current ? current.name : 'No gear profile set'}</p>
      <form action={updateGearProfile}>
        <label htmlFor="gear_profile">I shoot with</label>
        <select id="gear_profile" name="gear_profile" defaultValue={current?.slug ?? ''} required>
          <option value="" disabled>Choose…</option>
          {gear.map((g) => <option key={g.slug} value={g.slug}>{g.name}</option>)}
        </select>
        <button type="submit">Save</button>
      </form>

      <form action="/auth/logout" method="post">
        <button type="submit">Log out</button>
      </form>
    </>
  );
}
```

`user!` is safe: `proxy.ts` redirects unauthenticated requests before this page renders.

- [ ] **Step 6: Manual check**

Run: `npm run dev`, log in (as in Task 3 Step 8).
Expected: tab bar on all four tabs with active state; on Me, choose "Nikon Z30" → Save → "Nikon Z30" shown after reload; Log out → `/login`; `/me` while logged out → `/login`.

- [ ] **Step 7: Run checks and commit**

Run: `npm test && npm run typecheck && npm run lint && npm run build`
Expected: PASS; build succeeds (`prebuild` prints `content ok: 2 gear profiles`).

```bash
git add -A
git commit -m "feat: tab bar shell and gear profile on Me page"
```

---

### Task 5: Installable PWA (manifest, icons, offline fallback)

**Files:**

- Create: `src/app/manifest.ts`, `public/sw.js`, `src/components/SwRegister.tsx`, `src/app/offline/page.tsx`, `scripts/make-icons.ts`, `public/icons/*.png`
- Modify: `src/app/layout.tsx`
- Test: `tests/unit/manifest.test.ts`

**Interfaces:**

- Produces: `/manifest.webmanifest`, `/sw.js`, `/offline`, icons at `/icons/icon-192.png`, `/icons/icon-512.png`, `/icons/maskable-512.png`, `/icons/apple-touch-icon.png`.

- [ ] **Step 1: Write the failing test**

`tests/unit/manifest.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import manifest from '@/app/manifest';

describe('manifest', () => {
  const m = manifest();
  it('is installable: standalone, start_url, name', () => {
    expect(m).toMatchObject({ name: 'Photo Academy', short_name: 'Photo Academy', display: 'standalone', start_url: '/learn' });
  });
  it('has 192 and 512 icons that exist on disk, plus a maskable one', () => {
    const sizes = m.icons!.map((i) => i.sizes);
    expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']));
    expect(m.icons!.some((i) => i.purpose === 'maskable')).toBe(true);
    for (const i of m.icons!) expect(fs.existsSync(path.join('public', i.src))).toBe(true);
  });
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npm test` → Expected: FAIL — `@/app/manifest` not found.

- [ ] **Step 3: Generate icons**

```bash
npm i -D sharp
```

`scripts/make-icons.ts`:

```ts
// One-off: regenerate PWA icons from an inline SVG. Run: npx tsx scripts/make-icons.ts
import sharp from 'sharp';
import fs from 'node:fs';

const svg = (pad: number) => Buffer.from(`
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#ea580c"/>
  <circle cx="256" cy="256" r="${150 - pad}" fill="none" stroke="#fff" stroke-width="36"/>
  <circle cx="256" cy="256" r="${60 - pad / 3}" fill="#fff"/>
</svg>`);

fs.mkdirSync('public/icons', { recursive: true });
const out: [string, number, number][] = [
  ['icon-192.png', 192, 0], ['icon-512.png', 512, 0], ['maskable-512.png', 512, 40], ['apple-touch-icon.png', 180, 0],
];
(async () => {
  for (const [name, size, pad] of out) await sharp(svg(pad)).resize(size, size).png().toFile(`public/icons/${name}`);
  console.log('icons written');
})();
```

Run: `npx tsx scripts/make-icons.ts` → Expected: `icons written`, 4 PNGs in `public/icons/`.

- [ ] **Step 4: Manifest**

`src/app/manifest.ts`:

```ts
import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Photo Academy',
    short_name: 'Photo Academy',
    description: 'Learn photography by going out and shooting.',
    start_url: '/learn',
    display: 'standalone',
    background_color: '#fafaf9',
    theme_color: '#ea580c',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
```

Run: `npm test` → Expected: PASS.

- [ ] **Step 5: Service worker, registration, offline page**

`public/sw.js`:

```js
// ponytail: offline fallback only. Upload queue (IndexedDB) arrives in PRD 2.
const CACHE = 'pa-shell-v1';
const OFFLINE = '/offline';

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.add(OFFLINE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.mode !== 'navigate') return;
  e.respondWith(fetch(e.request).catch(() => caches.match(OFFLINE)));
});
```

`src/components/SwRegister.tsx`:

```tsx
'use client';
import { useEffect } from 'react';

export function SwRegister() {
  useEffect(() => {
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
  }, []);
  return null;
}
```

`src/app/offline/page.tsx`:

```tsx
export default function Offline() {
  return (
    <main className="login">
      <h1>You're offline</h1>
      <p>Photo Academy needs a connection for this page. Reconnect and try again.</p>
    </main>
  );
}
```

In `src/app/layout.tsx`, set metadata and render `<SwRegister />` inside `<body>`:

```tsx
import type { Metadata, Viewport } from 'next';
import './globals.css';
import { SwRegister } from '@/components/SwRegister';

export const metadata: Metadata = {
  title: 'Photo Academy',
  description: 'Learn photography by going out and shooting.',
  appleWebApp: { capable: true, title: 'Photo Academy', statusBarStyle: 'default' },
  icons: { apple: '/icons/apple-touch-icon.png' },
};

export const viewport: Viewport = { themeColor: '#ea580c', viewportFit: 'cover' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <SwRegister />
      </body>
    </html>
  );
}
```

- [ ] **Step 6: Manual check**

Run: `npm run build && npm start`, open <http://localhost:3000> in Chrome.
Expected: DevTools → Application → Manifest shows no installability errors; Service Worker "activated". DevTools → Network → Offline, reload `/learn` → "You're offline" page.

- [ ] **Step 7: Commit**

```bash
git add -A
git commit -m "feat: installable PWA with manifest, icons and offline fallback"
```

---

### Task 6: Keep-alive cron

**Files:**

- Create: `src/lib/cron.ts`, `src/app/api/cron/keepalive/route.ts`, `vercel.json`
- Test: `tests/unit/cron.test.ts`

**Interfaces:**

- Consumes: `CRON_SECRET` env; Supabase publishable key.
- Produces: `isAuthorizedCron(header: string | null, secret: string | undefined): boolean`; `GET /api/cron/keepalive` → 200 `{ ok: true }` | 401 | 500.

- [ ] **Step 1: Write the failing test**

`tests/unit/cron.test.ts`:

```ts
import { describe, it, expect } from 'vitest';
import { isAuthorizedCron } from '@/lib/cron';

describe('isAuthorizedCron', () => {
  it('accepts the exact bearer secret', () => expect(isAuthorizedCron('Bearer s3cret', 's3cret')).toBe(true));
  it.each([
    [null, 's3cret'], ['Bearer wrong', 's3cret'], ['s3cret', 's3cret'], ['Bearer s3cret', undefined], ['Bearer ', ''],
  ])('rejects header=%s secret=%s', (h, s) => expect(isAuthorizedCron(h, s)).toBe(false));
});
```

- [ ] **Step 2: Run to verify failure**

Run: `npm test` → Expected: FAIL — module not found.

- [ ] **Step 3: Implement**

`src/lib/cron.ts`:

```ts
import { timingSafeEqual } from 'node:crypto';

export function isAuthorizedCron(header: string | null, secret: string | undefined): boolean {
  if (!secret || !header) return false;
  const a = Buffer.from(header);
  const b = Buffer.from(`Bearer ${secret}`);
  return a.length === b.length && timingSafeEqual(a, b);
}
```

`src/app/api/cron/keepalive/route.ts`:

```ts
import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { isAuthorizedCron } from '@/lib/cron';

export async function GET(request: NextRequest) {
  if (!isAuthorizedCron(request.headers.get('authorization'), process.env.CRON_SECRET)) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  // Any query counts as activity; RLS returns 0 rows to anon, which is fine.
  const supabase = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!);
  const { error } = await supabase.from('profiles').select('id').limit(1);
  if (error) {
    console.error('keepalive failed', error.code);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
```

`vercel.json`:

```json
{ "crons": [{ "path": "/api/cron/keepalive", "schedule": "0 6 * * *" }] }
```

Vercel sends `Authorization: Bearer $CRON_SECRET` automatically when `CRON_SECRET` is set in project env.

- [ ] **Step 4: Run tests + manual check**

Run: `npm test` → Expected: PASS.
With `npm run dev`:

```bash
curl -i http://localhost:3000/api/cron/keepalive
curl -i -H "Authorization: Bearer local-dev-secret" http://localhost:3000/api/cron/keepalive  # gitleaks:allow (local dev placeholder)
```

Expected: first → 401; second → 200 `{"ok":true}`.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "feat: daily keep-alive cron for Supabase free tier"
```

---

### Task 7: End-to-end tests

**Files:**

- Create: `playwright.config.ts`, `tests/e2e/helpers.ts`, `tests/e2e/auth.spec.ts`

**Interfaces:**

- Consumes: local Supabase mail server (Mailpit API), all routes above.
- Produces: `npm run test:e2e`.

- [ ] **Step 1: Install and configure**

```bash
npm i -D @playwright/test
npx playwright install chromium
```

Add script: `"test:e2e": "playwright test"`.

`playwright.config.ts`:

```ts
import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests/e2e',
  use: { baseURL: 'http://localhost:3000' },
  webServer: { command: 'npm run build && npm start', url: 'http://localhost:3000/login', reuseExistingServer: true, timeout: 180_000 },
});
```

- [ ] **Step 2: Mail helper**

Check the mail UI port and API with `npx supabase status`. Recent CLIs ship **Mailpit** (API below); older ones ship Inbucket — if so, adapt `latestLink` to `GET /api/v1/mailbox/{name}` (verification required).

`tests/e2e/helpers.ts`:

```ts
const MAIL = process.env.MAIL_URL ?? 'http://127.0.0.1:54324';

export async function latestLink(email: string): Promise<string> {
  for (let i = 0; i < 20; i++) {
    const list = await (await fetch(`${MAIL}/api/v1/search?query=to:${encodeURIComponent(email)}`)).json();
    const id = list.messages?.[0]?.ID;
    if (id) {
      const msg = await (await fetch(`${MAIL}/api/v1/message/${id}`)).json();
      const m = /href="([^"]*\/auth\/confirm[^"]*)"/.exec(msg.HTML);
      if (m) return m[1].replace(/&amp;/g, '&');
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`no login email for ${email}`);
}

export const uniqueEmail = () => `e2e-${Date.now()}-${Math.random().toString(36).slice(2, 8)}@example.test`;
```

- [ ] **Step 3: Write the E2E specs**

`tests/e2e/auth.spec.ts`:

```ts
import { test, expect } from '@playwright/test';
import { latestLink, uniqueEmail } from './helpers';

test('logged-out user is sent to login', async ({ page }) => {
  await page.goto('/me');
  await expect(page).toHaveURL(/\/login$/);
});

test('bad link shows a readable error', async ({ page }) => {
  await page.goto('/auth/confirm?token_hash=garbage&type=email');
  await expect(page).toHaveURL(/\/login\?error=link/);
  await expect(page.getByRole('alert')).toContainText('expired or already used');
});

test('sign up, open link in another browser, set gear, log out', async ({ page, browser }) => {
  const email = uniqueEmail();
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Email me a login link' }).click();
  await expect(page.getByRole('status')).toContainText(email);

  // Review Focus #1: open the link in a fresh context (different "browser").
  const other = await (await browser.newContext()).newPage();
  await other.goto(await latestLink(email));
  await expect(other).toHaveURL(/\/learn$/);
  await expect(other.getByRole('navigation', { name: 'Main' })).toBeVisible();

  await other.getByRole('link', { name: /Me/ }).click();
  await other.getByLabel('I shoot with').selectOption('nikon-z30');
  await other.getByRole('button', { name: 'Save' }).click();
  await expect(other.getByTestId('current-gear')).toHaveText('Nikon Z30');

  await other.getByRole('button', { name: 'Log out' }).click();
  await expect(other).toHaveURL(/\/login$/);
});

test('a used link cannot be reused', async ({ page, browser }) => {
  const email = uniqueEmail();
  await page.goto('/login');
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Email me a login link' }).click();
  const link = await latestLink(email);
  await page.goto(link);
  await expect(page).toHaveURL(/\/learn$/);

  const second = await (await browser.newContext()).newPage();
  await second.goto(link);
  await expect(second).toHaveURL(/\/login\?error=link/);
});
```

- [ ] **Step 4: Run**

Run (local Supabase running, `.env.local` present): `npm run test:e2e`
Expected: 4 tests PASS. If the sign-up test hits Supabase's local email rate limit, raise `[auth.rate_limit] email_sent` in `supabase/config.toml` and restart the stack.

- [ ] **Step 5: Commit**

```bash
git add -A
git commit -m "test: e2e auth, cross-browser magic link and gear profile flow"
```

---

### Task 8: CI pipeline

**Files:**

- Create: `.github/workflows/ci.yml`

**Interfaces:**

- Consumes: npm scripts `typecheck, lint, test, check:content, db:start, db:env, test:db`.

- [ ] **Step 1: Write the workflow**

`.github/workflows/ci.yml`:

```yaml
name: CI
on:
  push: { branches: [main] }
  pull_request:

jobs:
  check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: 22, cache: npm }
      - run: npm ci
      - run: npm run typecheck
      - run: npm run lint
      - run: npm run check:content
      - run: npm test
      - run: npm run db:start
      - run: npm run db:env
      - run: npm run test:db
```

(E2E is local-only for now: it needs the full stack plus a production build. Add it to CI when PRD 2 grows the flows.)

- [ ] **Step 2: Verify locally that each command passes from a clean state**

```bash
rm -rf node_modules && npm ci && npm run typecheck && npm run lint && npm run check:content && npm test && npm run db:reset && npm run db:env && npm run test:db
```

Expected: every step PASS.

- [ ] **Step 3: Commit**

```bash
git add .github/workflows/ci.yml
git commit -m "ci: typecheck, lint, content check, unit and RLS tests"
```

After the repo is pushed to GitHub (Task 9), the first run should be green.

---

### Task 9: Production setup and deploy (manual, owner does the account steps)

Account creation, accepting terms, entering payment details and pasting keys into dashboards are done **by the owner**, not by an agent. The agent may prepare commands and verify results.

**Files:**

- Modify: `README.md` (setup section)

- [ ] **Step 1: GitHub repo** — owner creates a private repo `photo-academy` and pushes `main`. Verify CI turns green.
- [ ] **Step 2: Supabase project** — owner creates a Free project (pick an EU region if users are in Greece/EU). Then:

```bash
npx supabase login
npx supabase link --project-ref <ref>
npx supabase db push
```

Expected: `profiles` table exists in the dashboard with RLS enabled.

- [ ] **Step 3: Supabase auth settings (dashboard)**
  - Site URL = the Vercel production URL; Redirect URLs = that URL only.
  - Email templates → "Magic Link" and "Confirm signup": paste `supabase/templates/magic_link.html`.
  - **Custom SMTP:** Supabase's built-in email sender is heavily rate-limited and may only deliver to project team addresses (verification required for current rules). Configure a free SMTP provider (e.g. Resend free tier — verify current limits) so friends can receive links.
- [ ] **Step 4: Vercel project** — owner imports the GitHub repo (Hobby plan). Env vars (Production + Preview): `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `CRON_SECRET` (generate: `openssl rand -hex 32`). Deploy.
- [ ] **Step 5: Cloudflare R2** — owner creates bucket `photo-academy-shots`, leaves **public access disabled**, creates an API token scoped to that bucket (Object Read & Write). Store `R2_*` values in Vercel env (server-only names). Not used until PRD 2. Note: R2 may require a payment method on file (verification required).
- [ ] **Step 6: Verify production against PRD 1 acceptance criteria**
  - [ ] Sign up / log in / log out on phone and desktop (link opened from the phone's mail app).
  - [ ] Gear profile saved and shown on Me.
  - [ ] Install on Android (Chrome "Install app") and iOS (Safari → Share → Add to Home Screen); opens full-screen.
  - [ ] `curl -i https://<app>/api/cron/keepalive` → 401; Vercel → Cron Jobs shows the daily job; trigger it once manually → 200 in logs.
  - [ ] R2 object URL without signature is not publicly readable (bucket settings show public access off).
- [ ] **Step 7: README + commit**

Add a `## Setup` section to `README.md` listing: Node ≥ 20.9, Docker, `npm i`, `npm run db:start`, `npm run db:env`, copy keys to `.env.local` (names from `.env.example`), `npm run dev`, and the test commands. Then:

```bash
git add README.md
git commit -m "docs: local setup and deploy notes"
```
