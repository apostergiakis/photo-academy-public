# 0010 — Magic-link login with token-hash flow and custom SMTP

- Status: Accepted · Date: 2026-10-15

## Context
Users often request a login link on one device/browser and open it in another (e.g. the Gmail app's in-app browser). Supabase's default PKCE magic links fail in that case.

## Decision
Email magic links only. The email template links to `/auth/confirm?token_hash=…&type=email`; the server calls `verifyOtp`, which works in any browser. Production uses a custom SMTP provider, because Supabase's built-in sender is heavily rate-limited and may only deliver to project team addresses (verification required).

## Consequences
- + No passwords to store or reset.
- − Depends on email delivery; one more free service to configure (e.g. Resend — verify current limits).
- Social login is out of scope for v1.
