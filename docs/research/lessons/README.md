# Lesson research briefs

One brief per lesson, written by `content-researcher` at step 1 of the
[content pipeline](../../ai-methodology/specialist-team.md#content-pipeline) before any lesson text exists. The
brief is the content author's only fact source: a claim not in it does not reach a lesson, and the
`content-reviewer` traces every claim in the lesson back to a row here.

Rules live in [lesson-research](../../../.agents/skills/lesson-research/SKILL.md): source ranking, confidence
levels, the Z30 / phone split, and originality (summarise, at most one quote under 15 words). Lesson text stays
original ([ADR 0007](../../adr/0007-content-as-markdown-in-repo.md)).

## Naming

`docs/research/lessons/<course-slug>/<lesson-slug>.md`, mirroring the lesson's path in `content/` (for example
`composition/leading-lines.md` for `composition/leading-lines`), so slugs never collide across courses.

## Template

Copy this block into the new file and fill every section; write `none` rather than deleting one.

```markdown
# <Lesson title> — research brief

- Lesson: `<course-slug>/<lesson-slug>` · Device: any | camera | phone · Drill: <drill title>
- Researched: YYYY-MM-DD by content-researcher

## Summary

Two or three sentences in our own words: what the lesson must teach and the one idea it rests on.

## Facts

| # | Fact (own words) | Device | Source | Confidence |
|---|---|---|---|---|
| F1 | … | Z30 / iPhone / Android / phone (all) / general | [Title](https://…) | verified / single-source / verification required |

## Resolved items

Verification-required items from `docs/research/` or `docs/curriculum.md` this brief settled, with the Facts row
and tier-1 source. Or `none`.

## Misconceptions

| Beginners think | Why | Actually | Source |
|---|---|---|---|

## Gear notes

- **Nikon Z30:** settings, menu paths, focal lengths that change the advice (Facts row numbers).
- **Phone:** iPhone and Android separately; flag where only one is sourced.

## Drill feasibility

Can a beginner do the drill in 30–60 minutes on each device the tag allows, with no purchase? Blockers and the
phone variant.

## Sources

| Source | Tier | Used for (own words) |
|---|---|---|
| [Title](https://…) | 1 manual / 2 tutorial / 3 book via review / 4 forum | the one or two claims it supports |

## Visuals

Fill every field; write `none` and the reason when no photo, diagram or demo helps. Licence rules:
[ADR 0023](../../adr/0023-lesson-images-free-licence.md).

| Field | Content |
|---|---|
| Must show | The claim the photo proves, in one sentence from the lesson (for example "background soft, subject sharp, at a wide aperture") |
| Candidates | Up to three: source page URL, author, licence as shown on the page, retrieval date |
| Chosen | The one picked, and why it shows the claim (EXIF or description when the source gives one: focal length, aperture, shutter) |
| Rejected | Why the others failed (shows something else, identifiable person, logo, wrong licence) |
| People and brands | none / present; for a person, why the lesson needs one and that the licence permits it |
| Diagram or demo | Registry name, or "new: …" when none fits |

## Open questions

Facts still verification required, Android gaps, anything for the owner. Or `none`.
```

## Briefs

List each brief here as `- [<course-slug>/<lesson-slug>.md](<course-slug>/<lesson-slug>.md)`.

- [lenses-and-perspective/perspective-and-compression.md](lenses-and-perspective/perspective-and-compression.md)
- [lenses-and-perspective/wide-angle-distortion.md](lenses-and-perspective/wide-angle-distortion.md)
- [lenses-and-perspective/subject-background-distance.md](lenses-and-perspective/subject-background-distance.md)
- [light/hard-vs-soft-light.md](light/hard-vs-soft-light.md)
- [light/light-direction.md](light/light-direction.md)
- [light/golden-and-blue-hour.md](light/golden-and-blue-hour.md)
- [light/shadows.md](light/shadows.md)
- [light/silhouettes.md](light/silhouettes.md)
- [light/dynamic-range-and-hdr.md](light/dynamic-range-and-hdr.md)
- [light/high-key-and-low-key.md](light/high-key-and-low-key.md)
- [exposure-camera/exposure-triangle.md](exposure-camera/exposure-triangle.md)
- [exposure-camera/aperture-and-dof.md](exposure-camera/aperture-and-dof.md)
- [exposure-camera/shutter-speed-and-motion.md](exposure-camera/shutter-speed-and-motion.md)
- [exposure-camera/iso-and-noise.md](exposure-camera/iso-and-noise.md)
- [exposure-camera/a-s-p-modes.md](exposure-camera/a-s-p-modes.md)
- [exposure-camera/metering-and-compensation.md](exposure-camera/metering-and-compensation.md)
- [exposure-camera/manual.md](exposure-camera/manual.md)
- [exposure-phone/tap-to-focus.md](exposure-phone/tap-to-focus.md)
- [exposure-phone/exposure-lock.md](exposure-phone/exposure-lock.md)
- [exposure-phone/portrait-mode-pitfalls.md](exposure-phone/portrait-mode-pitfalls.md)
- [exposure-phone/night-mode.md](exposure-phone/night-mode.md)
- [exposure-phone/macro-mode.md](exposure-phone/macro-mode.md)
- [exposure-phone/live-photo-long-exposure.md](exposure-phone/live-photo-long-exposure.md)
- [composition/subject-and-subtraction.md](composition/subject-and-subtraction.md)
- [composition/rule-of-thirds.md](composition/rule-of-thirds.md)
- [composition/leading-lines.md](composition/leading-lines.md)
- [composition/framing.md](composition/framing.md)
- [composition/layering.md](composition/layering.md)
- [composition/symmetry-and-patterns.md](composition/symmetry-and-patterns.md)
- [composition/visual-weight.md](composition/visual-weight.md)
- [composition/vantage-point.md](composition/vantage-point.md)
- [composition/fill-the-frame.md](composition/fill-the-frame.md)
- [start-here/holding-steady.md](start-here/holding-steady.md)
- [start-here/camera-modes.md](start-here/camera-modes.md)
- [start-here/camera-app.md](start-here/camera-app.md)
- [start-here/kit-lenses.md](start-here/kit-lenses.md)
- [start-here/phone-lenses.md](start-here/phone-lenses.md)
- [start-here/zoom-vs-walk.md](start-here/zoom-vs-walk.md)
- [start-here/af-basics.md](start-here/af-basics.md)
- [start-here/snapbridge.md](start-here/snapbridge.md)
- [start-here/self-review.md](start-here/self-review.md)
- [motion-and-sharpness/blur-vs-shake.md](motion-and-sharpness/blur-vs-shake.md)
- [motion-and-sharpness/burst.md](motion-and-sharpness/burst.md)
- [motion-and-sharpness/panning.md](motion-and-sharpness/panning.md)
- [motion-and-sharpness/getting-sharp-shots.md](motion-and-sharpness/getting-sharp-shots.md)
- [colour/colour-harmony.md](colour/colour-harmony.md)
- [colour/white-balance.md](colour/white-balance.md)
- [colour/tonal-vs-colour-contrast.md](colour/tonal-vs-colour-contrast.md)
- [colour/colour-as-subject.md](colour/colour-as-subject.md)
- [seeing-and-storytelling/intent.md](seeing-and-storytelling/intent.md)
- [seeing-and-storytelling/working-the-scene.md](seeing-and-storytelling/working-the-scene.md)
- [seeing-and-storytelling/juxtaposition-and-odds.md](seeing-and-storytelling/juxtaposition-and-odds.md)
- [seeing-and-storytelling/sequences.md](seeing-and-storytelling/sequences.md)
- [editing/workflow-and-culling.md](editing/workflow-and-culling.md)
- [editing/jpeg-vs-raw.md](editing/jpeg-vs-raw.md)
- [editing/crop-and-straighten.md](editing/crop-and-straighten.md)
- [editing/exposure-and-contrast.md](editing/exposure-and-contrast.md)
- [editing/colour-grading.md](editing/colour-grading.md)
- [genres/portrait.md](genres/portrait.md)
- [genres/street-ethics.md](genres/street-ethics.md)
- [genres/street.md](genres/street.md)
- [genres/landscape.md](genres/landscape.md)
- [genres/hyperfocal-distance.md](genres/hyperfocal-distance.md)
- [genres/night.md](genres/night.md)
- [genres/interval-timer-time-lapse.md](genres/interval-timer-time-lapse.md)
- [genres/close-up.md](genres/close-up.md)
- [genres/manual-focus-and-peaking.md](genres/manual-focus-and-peaking.md)
- [genres/wildlife-50-250.md](genres/wildlife-50-250.md)
