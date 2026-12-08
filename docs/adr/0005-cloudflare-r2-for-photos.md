# 0005 — Cloudflare R2 for photo storage, private bucket + signed URLs

- Status: Accepted · Date: 2026-10-15

## Context
5 users × ~30 photos/week ≈ 7,800 photos/year. Supabase Free storage (1 GB) would fill in ~3.5 months.

## Decision
Store images in a **private** R2 bucket (10 GB free, zero egress). The Next.js server issues short-lived signed URLs: PUT for upload (after auth, quota, type and rate-limit checks) and GET (1 h TTL) only for shots the user may read according to RLS.

## Consequences
- + ~3 years free at resized-only sizes; then ~$0.015/GB-month.
- + Guessing an object key gives nothing: no public access.
- − Two vendors to configure. R2 may require a payment method at signup (verification required).
- − Unsharing takes effect for new URLs immediately; already-issued URLs live up to 1 h.
