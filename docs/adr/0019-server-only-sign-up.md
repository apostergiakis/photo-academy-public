# 0019 — Sign-up runs server-side with the service role; open sign-up is off

- Status: Accepted · Date: 2026-10-15 · Amends ADR 0018 (sign-up mechanism)

## Context
ADR 0018 checks an invite code in our sign-up server action, then calls `signUp` with the anon key. The 4.2
security review found that with `enable_signup = true` and confirmations off, anyone holding the project URL and
the anon key — which Supabase designs to be public — can call GoTrue's `/auth/v1/signup` directly, skip the invite
code and receive an authenticated session.

## Options
1. Accept the residual and keep the anon key and URL out of the browser forever.
2. A GoTrue "before user created" hook that checks an invite proof (availability on the hosted version:
   verification required).
3. **Turn off open sign-up and create accounts server-side with the service role after the invite check.**

## Decision
Option 3 (owner, 2026-10-15).
- `[auth] enable_signup = false` locally and in production; GoTrue's public sign-up endpoint refuses everyone.
- The sign-up server action validates fields, checks the invite code (`safeEqual`), then calls
  `auth.admin.createUser({ email: toAuthEmail(username), password, email_confirm: true })` through a
  `server-only` admin client in `src/lib/supabase/admin.ts`, then signs the user in with `signInWithPassword` on
  the user-scoped client.
- This is a **recorded exception** to secure-coding R9 ("service role only for jobs with no user"): the admin
  client is used only to create the account after the invite gate, never to read or write user data, and only from
  this one module. Any other use needs a new ADR.

## Consequences
- + The invite code is real access control; the anon key can be public without opening sign-up.
- + Probably avoids hosted email-address validation on `.invalid` (verification required at 4.7).
- − The service-role key is needed by the app server at runtime (Vercel env, server-only); a leak of that key is
  now more damaging — keep it out of every `NEXT_PUBLIC_*`, client bundle, log and test container.
- Sign-in, sessions and RLS are unchanged.
