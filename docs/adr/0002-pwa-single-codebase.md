# 0002 — PWA, one codebase for phone and desktop

- Status: Accepted · Date: 2026-10-15

## Context
Users shoot outside, mostly uploading from a phone (camera photos arrive via Nikon SnapBridge or the phone's own camera). Signal is often weak. The team is one person.

## Options
1. Responsive website only.
2. **PWA** — responsive site + manifest + service worker (installable, offline upload queue).
3. Native iOS/Android apps + website.

## Decision
Option 2.

## Consequences
- + Installable, full-screen, offline queue; one codebase.
- − iOS may not run background sync: queued uploads send when the app is reopened (verification required on current iOS).
- Revisit native apps only if the PWA fails in real field use.
