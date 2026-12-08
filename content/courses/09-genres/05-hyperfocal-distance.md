---
title: Hyperfocal distance
device: camera
order: 5
assignments: [near-to-far]
figures:
  - src: /lessons/genres/pond-near-to-far.webp
    caption: "A rock in the water at the front and a mountain far behind both look sharp at f/11."
    width: 1600
    height: 1147
    credit:
      author: Trougnouf (Benoit Brummer)
      author_url: https://commons.wikimedia.org/wiki/User:Trougnouf
      source_url: https://commons.wikimedia.org/wiki/File:Suobbattj%C3%A5hk%C3%A5_stream_and_the_Tjakkeli_mountain_during_golden_hour,_Sarek_National_Park_(DSCF2833).jpg
      licence: cc-by-4.0
      licence_url: https://creativecommons.org/licenses/by/4.0/
      modified: resized
      retrieved: "2026-10-17"
---

This lesson is for the Nikon Z30 and its 16-50 kit lens. You want a landscape with something
close and something far, and both sharp. The trick is to pick your zoom and aperture first, then focus at one special
distance. Everything from about half that distance out to the horizon looks acceptably sharp. That distance is the
hyperfocal distance, written H.

![A still pond at sunset with a grey rock in the water at the front, spruce trees on the far bank and a dark mountain under a pink sky, all in clear detail.](/lessons/genres/pond-near-to-far.webp)

## Why not focus on the horizon?

Focus on the far horizon and the nearest thing that looks sharp is H away, so the foreground goes soft. Focus nearer
than H and the far background softens. Focus at H and sharpness runs from about H/2 out to infinity.

## The sum, and a table

Here is the formula, with every length in millimetres.

```text
H = f² / (N × c) + f
```

Here f is the real focal length of the lens, N is the f-number and c is the circle of confusion, the biggest blur
spot that still passes for a sharp point. Use the lens's real focal length, not the full-frame equivalent. Many
sources drop the last `+ f` because it is small.

The circle of confusion depends on print size and viewing distance, so it is a convention, not a law of physics. For
DX cameras like the Z30, 0.02 mm is the usual value, and that is what the table uses. We assume the Z30 fits it, since it is
the same DX format.

| Zoom and f-number | Focus at (H) | Sharp from about |
|---|---|---|
| 16 mm, f/8 | 1.6 m | 0.8 m |
| 16 mm, f/11 | 1.2 m | 0.6 m |
| 24 mm, f/8 | 3.6 m | 1.8 m |
| 24 mm, f/11 | 2.6 m | 1.3 m |
| 50 mm, f/11 | 11.4 m | 5.7 m |

Zoom in and H moves farther away, and stop down and it comes closer. A stricter choice of c pushes H farther out. With
c = 0.015 mm, 16 mm at f/8 gives 2.1 m instead of 1.6 m.

Avoid the very smallest openings, such as f/22, which soften detail. Sharpness peaks in the middle of the range, so f/8 to f/11 is the usual choice here.

```embed
name: aperture-dof
start: 11
```

## Work in this order

1. **Zoom first, then aperture.** Pick your zoom, then f/8 or f/11, and do not touch the zoom again. Changing either
   changes H. Most landscapes sit at f/8 to f/11.
2. **Find H.** Estimate the distance, then check the photo. A tape measure helps, but measuring in the field is
   imprecise.
3. **Place a marker** such as your bag at that distance, and focus on it by hand. Switch to manual focus, put the
   focus point on the marker and turn the lens ring. Press X to magnify the view. Touch cannot focus in manual mode.
4. **Shoot, then zoom in on playback.** Press X on the picture and check the nearest object and the far horizon.

When unsure, focus a little beyond H, since an error on the short side pulls the far limit off infinity. Another
trick: work out H for f/8 and shoot at f/11 for some margin.

## Be honest about "sharp"

Acceptably sharp means sharp enough for a modest print. The far edge of the zone is only just sharp. Zoomed in to 100
percent on the screen, the near and far edges may look soft even when a print would look fine. Judge sharpness on
the photo you took.

The simpler "focus a third of the way in" rule is only a rough guess. It ignores your zoom and aperture and fails
when something close has to stay sharp.

## When not to use it

With a strong close foreground, focus closer even if the far end softens. With no close foreground, focus on your
main subject instead.

## Your drill

Near to far has you shoot one scene three ways and compare. The gear tip shows the focus peaking setting that helps in
manual focus.
