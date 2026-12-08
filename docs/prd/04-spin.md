# PRD 4 — Spin (solo challenge wheel)

Depends on: PRD 2 (uploads) · Estimate: ~1 week

## Goal

When out, spin for a quick photo challenge, optionally timed, and post shots to it.

## User stories

- As a user, I pick one or more decks and spin to get a prompt ("Something red").
- As a user, I can add a modifier spin ("from a low angle").
- As a user, I can optionally start a timer (15 min / 1 h / today).
- As a user, I upload shots to the spin; with a timer, shots outside the window are flagged as "outside time".
- As a user, I create my own decks and prompts, and copy built-in decks to extend them.
- As a user, I see my past spins and their shots.
- As a user, I find extra built-in decks: Find the Lesson in the Wild, Alphabet Hunt, Colour Wheel, 10 Frames from one spot, Light Hunt, and a modifier deck of focal-length twists ("One lens, one hour").
- As a user, I see a golden/blue hour card with today's sun times so I know when to go out.
- As a user, I can spin with no signal because the built-in decks are available offline.

## Scope

- Tables: `decks`, `prompts`, `spins` with RLS, all owner-only. Built-in decks are content files, not rows.
- Built-in decks loaded from `content/decks/*.yml`: Colours, Subjects, Textures, Composition techniques, Modifiers, plus:
  - **Find the Lesson in the Wild**: one prompt per lesson, generated from the curriculum, linking to that lesson's wall.
  - **Alphabet Hunt**: A-Z, find a letter in the world.
  - **Colour Wheel**: 12 hues plus a complementary pair.
  - **10 Frames from one spot**: ten different photos without moving.
  - **Light Hunt**: hard light, window light, silhouette, blue hour, reflection.
  - **Focal-length twists** (modifier deck): "One lens, one hour", "Zoom with your feet"; phone-friendly wording.
- Golden/blue hour card (see below).
- Offline deck pack: built-in decks and the user's own decks cached by the service worker / IndexedDB; offline spins are queued and inserted on reconnect.
- Wheel UI (animated, respects reduced-motion).
- Timer: `timer_ends_at`; validation uses EXIF `taken_at`, fallback upload time.
- `shot_links` extended to reference a spin.

## Golden/blue hour card

Sun times are computed **on the device** (for example with SunCalc); no sun-time or location request goes to any server. The card needs a position, resolved in this order (DL-0005):

1. **Timezone (default, no prompt).** The browser's IANA timezone (`Intl.DateTimeFormat().resolvedOptions().timeZone`, e.g. `Europe/Athens`) is mapped to its principal city's coordinates from the tz database's `zone1970.tab` (public domain), bundled as a generated JSON list (~300 rows) and refreshed when tzdb updates. Times are labelled "approx." because they are for the zone's main city. Works offline.
2. **Change timezone.** The user can pick another timezone from the same list (e.g. when travelling). The pick is stored **only if the user taps "Save as my home zone"** (`profiles.home_timezone`, an IANA zone name). Otherwise it is held for the session.
3. **"Use my exact location" (optional).** Device location read at that moment, used in memory only, rounded to about 0.1 degree (roughly 10 km), never stored, logged or sent anywhere, never saved.

If device location is denied or unavailable, the card simply keeps the timezone result. The user can clear the home zone at any time.

Later (not in this PRD): city search through a free geocoding API (e.g. Open-Meteo geocoding, GeoNames data; terms and attribution verification required). It would send the typed city name to a third party, so it needs its own decision.

Privacy note (**approved by the owner 2026-10-15**; DL-0003 superseded by DL-0005; [research](../research/2026-10-15-fun-features.md)): this is the only feature that may read device location at runtime, and only on request. Photo GPS stays unstored ([ADR 0009](../adr/0009-privacy-model.md), spec §6).

## Out of scope

Shared boards (PRD 5). Weather-aware spin (later, see spec §11).

## Acceptance criteria

- [x] Spin returns a random prompt from selected decks; modifier optional. (`tests/unit/challenges/draw.test.ts`; browser: `tests/e2e/spin.spec.ts`)
- [x] Timer window check unit-tested incl. missing-EXIF fallback.
- [x] User decks private to owner (RLS test).
- [x] E2E: spin → upload 2 → shots visible on spin. (`tests/e2e/spin-shots.spec.ts`; needs R2, so local only, CI skips it)
- [x] Each new built-in deck loads and validates; Find the Lesson in the Wild has one prompt per curriculum lesson and a broken lesson slug fails the build. (`tests/unit/challenges/builtin-decks.test.ts`, `deck-schema.test.ts`; `./run checks` content check)
- [x] Sun times match a SunCalc reference for a fixed date and place (unit test: `tests/unit/challenges/sun.test.ts`, USNO reference values).
- [x] Device location is read only when the user asks, rounded before use, and never written to the DB, logs, URLs or network requests (test inspects requests and storage). (`tests/unit/challenges/location.test.ts`; `tests/e2e/spin-location.spec.ts`)
- [x] With no permission prompt, the card shows approx. times for the browser's timezone; works with the network off. (`tests/e2e/spin.spec.ts`)
- [x] The timezone list is generated from tzdb `zone1970.tab`; an unknown or missing zone falls back to the picker (unit test). (`tests/unit/identity/zones.test.ts`)
- [x] A picked zone is stored only after "Save as my home zone" and can be cleared. (`tests/e2e/spin.spec.ts`; `tests/db/home-zone-rls.test.ts`)
- [x] Denied location permission leaves the timezone result in place. (`tests/e2e/spin-location.spec.ts`)
- [ ] With the network off, a built-in deck spins; the spin syncs once online. (Chromium: `tests/e2e/spin-offline.spec.ts`. Left unticked until the owner's G8 phone field test, [S10 record](../planning/records/261016d_spin/S10.md#g8-field-test-owner).)
