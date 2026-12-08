# Fun features and challenge ideas (research, 2026-10-15)

## Evidence summary

- Weekly cadence sustains; daily cadence burns out (52Frames FAQ/guidelines; Novak substack; #fmsphotoaday).
- Streaks/leaderboards exploit loss aversion (Decision Lab "streak creep"; ScreenWise on Duolingo) — anecdotal evidence.
- Social feedback motivates but distorts (Strava kudos studies); voting games tip to pay-to-win (GuruShots reviews).
- No-likes apps lack a cheap signal (Glass critiques); structured critique is best for beginners (NPN "how critique works").
- Hunts and rephotography get people outside (GooseChase; same-spot seasonal projects).

## Decks and board templates (content)

1. **Photo Bingo** — 3×3/5×5 grid from decks; line / full card.
2. **Find the Lesson in the Wild** — one prompt per lesson, links to its wall.
3. **Blind Swap** — each member spins a target for someone else.
4. **Weekly Board + Extra Credit** — 7-day board with optional hard twist (default board template).
5. **Alphabet Hunt** — A–Z found letters.
6. **Colour Wheel** — 12 hues + complementary pair.
7. **Same Spot, Every Season** — 4 seasonal targets, same framing.
8. **One Lens, One Hour / Zoom With Your Feet** — focal-length twists, phone-friendly.
9. **Timed Relay** — your shot's colour/subject becomes the next member's target.
10. **Trade Targets** — swap one unstarted target per board.
11. **10 Steps / 10 Frames** — 10 different photos from one spot.
12. **Light Hunt** — hard light, window light, silhouette, blue hour, reflection.

## Features

| # | Feature | Why | Effort | PRD | Risk / mitigation |
|---|---|---|---|---|---|
| 1 | Learning-prompt reactions ("Great light", "Try lower angle") | Cheap signal that teaches | S | 06 | Owner-only, no counts |
| 2 | Guess the Technique on board shots | Active recall | S | 05 | Low |
| 3 | Before/after pairs | Visible progress | S | 02 | Private |
| 4 | "A year ago" revisit + reshoot | Progress + reason to go out | S | 02 | In-app only, no push |
| 5 | Golden/blue hour card | Right time to shoot | S | 04 | On-device (SunCalc), coarse location never stored |
| 6 | Self-critique after upload | Reflection | S | 02 | Optional |
| 7 | Rhythm, not streaks ("3 of last 4 weeks") | Momentum without loss aversion | S | 02/Progress | Copy review |
| 8 | Offline deck pack | Spin without signal | S–M | 04 | Low |
| 9 | Bingo grid view on boards | Game layout | M | 05 | Low |
| 10 | Ghost overlay for reshoots | Rephotography | M | new "Field tools" | iOS PWA camera quirks; phone only |
| 11 | Opt-in critique circle with template | Structured feedback | M | 06/new | Opt-in per shot, gentle mode |
| 12 | Weather-aware spin | Removes "bad weather" excuse | M | 04 | Open-Meteo free non-commercial, attribution; rounded coords |
| 13 | Season/year recap collage | Progress moment | M | Progress | Low |
| 14 | Photo walk mode (wall reveals after timer) | Shared outing payoff | M | 05 | Free-text meeting place, no maps |

Rejected: public leaderboards, voting contests, streak freezes, guilt notifications, push notifications (for now).

Privacy check: features 5 and 12 use device location at runtime — must never be persisted or logged; owner approval needed.
