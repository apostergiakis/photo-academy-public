# Visual direction — C1 Editorial

Decided 2026-10-15 (brainstorming, visual companion).

- **Feel:** a calm photography magazine. White, photo-first, generous space.
- **Type:** Instrument Serif (display titles, italic accent words) + Inter (UI and body). Free Google Fonts. Alternatives accepted by owner: Newsreader + Source Sans 3.
- **Photos:** one hero image per lesson; walls as clean grids; EXIF in small UI text.
- **Colour:** **Ink** by default — pure black/white, no brand colour competing with photos.
- **Themes (user setting on Me):** accent `ink` (default) · `vermilion` (#c93a19 / dark #ff6a45) · `cobalt` (#2448d6 / dark #7d95ff); scheme `system` (default) · `light` · `dark`. Implemented as CSS custom properties (`--accent`, `--bg`, `--fg`…) switched by `data-accent` / `data-scheme` on `<html>`. Stored on the profile so laptop and phone match. Dark token values, accent primitives and contrast ratios: [spec 4.5 §6](specs/4.5-appearance.md); `theme-color` follows the applied scheme and the manifest stays light.
- **Layout:** responsive — desktop (app nav · course outline · reading column · drill rail), tablet (outline drawer), phone (bottom tabs). See spec §7.

Rejected: A Darkroom, B Field notebook, C2 Swiss grid, C3 Contact sheet.

## Navigation & signature (decided 2026-10-15)

- **Desktop:** left sidebar, Lucide line icons + text labels (Learn · Spin · Boards · Friends · My shots), collapsible to icons; "Up next" assignment card pinned at the sidebar bottom; avatar/settings below it.
- **Phone:** bottom tab bar, icon + label, centre camera button (Post shot), 44px+ targets. Friends has no tab; the top bar holds a Friends link beside Me.
- **Wayfinding:** breadcrumbs, never eyebrow/kicker labels above headings.
- **Signature move — frame slots:** every assignment shows its target as empty frames that fill with the learner's shots (dashed "+" for missing). Used in Up next, assignment walls, course outline.
- **Bans (impeccable craft floor + ui-ux-pro-max):** emoji icons, kickers, decorative monospace, glass, gradient text.

## Approved mockups (2026-10-15)

Fragments rendered by the brainstorming visual companion; open in a browser (photos are picsum placeholders, names/numbers are synthetic).

- `mockups/01-navigation.html` — nav option A chosen (sidebar + bottom tabs, frame slots)
- `mockups/02-wall-lightbox-upload.html` — assignment wall, lightbox, phone upload sheet
- `mockups/03-spin-board.html` — Spin (one reel + optional twist), board
- `mockups/04-board-modes.html` — new-board form, same vs separate targets
- `mockups/05-learn-home-me.html` — Learn home, Me/settings

## Open

- ~~Type pairing~~ → Instrument Serif + Inter
- ~~Accent colour + dark mode~~ → Ink default, themes on demand
- ~~Screens~~ → approved, see mockups/. Lesson reading page detail and empty/error states to be designed per PRD.

## Spin (decided 2026-10-15)

- One subject reel by default; the modifier reel appears only via "Add a twist" (optional, removable). Board targets follow the same rule: modifier off unless the creator adds one.
