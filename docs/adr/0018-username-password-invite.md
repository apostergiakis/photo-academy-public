# 0018 — Login with username and password, sign-up by invite code; no email

- Status: Accepted · Date: 2026-10-15 · Supersedes ADR 0010 and ADR 0017

## Context
ADR 0010 chose email magic links (token-hash flow) and ADR 0017 added a 6-digit code for the iOS home-screen app.
Both need outbound email. Production email through Resend (or any provider) requires a sending domain the owner
controls; the owner does not want to buy one. The app serves 4-5 friends.

## Options
1. **Username + password, email confirmation off, invite code for sign-up** — no email ever sent.
2. Google sign-in through Supabase OAuth — no email, but the redirect leaves an installed iOS PWA and often does
   not return (same cookie-jar problem ADR 0017 solved); needs a Google Cloud project and test-user list.
3. Firebase Google sign-in bridged into Supabase — a second auth system to map into RLS for no gain over 2.
4. Gmail SMTP with an app password — keeps magic links, but ties logins to a personal mailbox and its limits.

## Decision
Option 1.
- Users sign up with a **username** (3-20 chars, `a-z 0-9 _`, case-insensitive, unique) and a **password**
  (min 10 chars, checked by Supabase `minimum_password_length` and Zod). Supabase Auth needs an email, so the app
  derives `<username>@users.invalid` (RFC 2606 reserved TLD, can never receive mail). No real email is stored.
- **Email confirmation is off** (`[auth.email] enable_confirmations = false`, same in production). No SMTP is
  configured anywhere.
- **Sign-up requires the invite code** (`INVITE_CODE`, server-only env var, compared in constant time in the
  sign-up server action). Wrong code → generic error. The owner shares the code privately and can rotate it.
- **Sign-in** is a server action calling `signInWithPassword`; errors are generic ("Username or password is
  wrong") so usernames cannot be enumerated.
- **Forgotten password:** no self-service reset (no email). The owner resets it in the Supabase dashboard
  (Authentication → Users), documented in `docs/engineering/deployment.md`.
- Session handling is unchanged: `@supabase/ssr` cookies, `src/proxy.ts`, `getUser()` for authorisation.

## Consequences
- + Works inside the installed iOS PWA (no redirect); no domain, SMTP, templates or Mailpit flows to maintain.
- + No email addresses stored (stronger privacy).
- − Passwords must be strong and rate-limited: rely on Supabase Auth's sign-in rate limits and set them
  explicitly in `config.toml` (values: verification required); the owner is the only recovery path.
- − Disabling confirmations without SMTP has reported edge cases in Supabase (GitHub discussion #29370, issue
  #29632) — the first red test of the rework proves sign-up and sign-in work with the local stack.
- Google sign-in can be added later as an extra provider through a new ADR.
