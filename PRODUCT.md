# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js (App Router, TypeScript) PWA on Vercel Hobby; Supabase (auth + Postgres with RLS); Cloudflare R2 for photos. See `docs/adr/`.

## Users

Beginner photographers: the owner (Nikon Z30 with 16-50 and 50-250 lenses, total beginner) plus 4-5 friends, some shooting only on a phone. They study lessons on a laptop or PC at home, then go outside to shoot the assignment and upload from a phone (camera photos reach the phone via Nikon SnapBridge).

## Product Purpose

Teach photography by getting learners out to shoot. Lessons (theory, tips) lead to practical assignments (drills, checkpoints, capstones) whose photos are posted to walls the learner can revisit. A challenge wheel and shared boards make quick practice playful and social. Success: the learner goes out and completes assignments regularly and can see their progress over time.

## Positioning

Practice-first: every lesson ends in a concrete shooting assignment with a wall, self-check and EXIF, instead of theory-only tutorials or a generic photo-sharing feed.

## Operating Context

- Studying: laptop/PC, reading lessons, reviewing own and others' shots.
- Shooting: outdoors, phone in hand, often weak signal; uploads queue offline.
- Social: small groups on shared boards (same or per-member targets, optional timer).

## Capabilities and Constraints

- Curriculum as Markdown in the repo (Courses 0-10 incl. Lenses & Perspective and Seeing & Storytelling, ~69 lessons across camera and phone tracks; see docs/curriculum.md); lessons tagged any / camera / phone; gear profiles add device-specific tips.
- Shots are private by default; one-tap share; board members see board shots; GPS never stored; resized images only.
- Desktop and phone are both first-class layouts.
- Free hosting tiers; non-commercial for now.
- Terminology: see `docs/engineering/glossary.md`.

## Brand Commitments

Name: "Photo Academy". No logo or fixed voice yet.
Owner-pinned visual direction (2026-10-15): C1 Editorial — Ink palette (black/white) by default with optional vermilion/cobalt accent themes and light/dark; Instrument Serif + Inter. See `docs/design/visual-direction.md`.

## Evidence on Hand

No real lesson content, photos, users or testimonials yet. Mockups use labelled placeholder photos (picsum). Do not invent learner counts, reviews or results.

## Product Principles

1. Get them outside: every screen should make the next shooting task obvious.
2. Photos first: UI never competes with the learner's images.
3. Private by default: nothing personal is shared without a deliberate tap.
4. Works for any camera: phone users are never second-class.
5. Progress you can see: past shots and completed assignments stay easy to revisit.

## Accessibility & Inclusion

WCAG 2.2 AA target (docs/engineering/practices.md).
