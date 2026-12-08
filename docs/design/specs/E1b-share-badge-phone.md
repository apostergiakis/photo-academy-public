# E1b Share badge at phone width — spec delta

## 1. Subtask and sources

- Fixes a bug in [E1-share-toggle.md](E1-share-toggle.md) §2.1; everything E1 pins stands except what is below.
- Found by the S10 spin E2E: at 390 px the spin wall frames are about 114 × 86 px, the labelled pill
  ("Private" with the Lock icon) is about 78 px wide, so it and its 44 px hit area cover the thumb centre and a
  centred tap toggles sharing instead of opening the lightbox.
- [visual-direction.md](../visual-direction.md): Lucide line icons, `--bg` / `--line` / `--fg` tokens, no new colours.

## 2. Delta

| | Below 640 px | 640 px and up |
|---|---|---|
| Pill content | icon only (14 px Lock or Globe or EyeOff) | icon + word, as E1 |
| Pill size | 24 × 24 px circle, `--bg` fill, 1 px `--line` border | as E1 |
| Hit area | min 44 × 44 px at `left: 0; bottom: 0`, unchanged | as E1 |
| Accessible name | unchanged: the button's `aria-label` ("Private. Share to Everyone", "Shared. Make private") | as E1 |

- The hit area then spans x 0–44 of a frame at least 100 px wide (viewports from 360 px up; narrower is not supported), so the thumb centre (x ≥ 50) always opens the
  lightbox. Applies to every consumer of `ShareBadge`: spin wall, assignment wall and frame slots, lesson "Your
  shots", My shots, board walls.
- The word is hidden with CSS only, never removed from the DOM, and the Hidden static pill keeps its screen-reader
  text. Colour is not the only cue: the icon differs per state.
- Why not the top-left: it holds the feedback marker (E3) and the tap-target rule is easier met in one corner.

## 3. Also (LOW)

A past spin row link's accessible name is "prompt, N shots" with no space before the comma. The count text moves
from a visually hidden span to the link's `aria-label` (`pastSpinName`).
