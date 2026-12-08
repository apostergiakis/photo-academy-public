# 0003 — Next.js on Vercel Hobby

- Status: Accepted · Date: 2026-10-15

## Context
Must be free for 4-5 users. Needs SSR/server actions for auth and signed-URL issuing, plus build-time Markdown content.

## Options
1. **Next.js on Vercel Hobby** — free, zero-config, cron included.
2. Next.js on Cloudflare Workers (OpenNext) — free, no commercial restriction, more setup.
3. Laravel/PHP — owner's home stack; needs paid PHP hosting + queue worker.
4. AWS (S3/CloudFront/Lambda) — new-account free plan ends after 6 months.

## Decision
Option 1.

## Consequences
- + Fastest path to a deployed PWA; daily cron available on Hobby.
- − Hobby is **non-commercial only**. If Photo Academy ever charges money, move to Vercel Pro or option 2 (new ADR).
- Next.js 16 conventions apply (e.g. `proxy.ts` instead of `middleware.ts`).
