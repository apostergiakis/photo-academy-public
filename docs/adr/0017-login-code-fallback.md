# 0017 — Login email carries a 6-digit code as well as the link

- Status: Accepted · Date: 2026-10-15 · Amends ADR 0010

## Context
ADR 0010 chose magic links only, with the token-hash flow so a link works in any browser. On iOS, a link tapped in
Mail opens in Safari, and an installed PWA has its own cookie store: the learner logs in in Safari and stays
logged out in the home-screen app. The PWA is the main way learners post from the field (ADR 0002).

## Decision
The login email contains both the token-hash link (ADR 0010) and Supabase's 6-digit code (`{{ .Token }}`).
`/login` accepts the code after an email is submitted and verifies it server-side with `verifyOtp` (type `email`).
Same expiry and single use as the link; no passwords.

## Consequences
- + Login works inside the installed PWA on iOS and on any device without opening the link.
- − A second credential path to test and rate-limit (OTP brute force is limited by Supabase's auth rate limits;
  confirm local and production settings — verification required).
- Email templates (`magic_link`, `confirmation`) show the code prominently with the link below.
