# Portrait mode pitfalls — research brief

- Lesson: `exposure-phone/portrait-mode-pitfalls` · Device: phone · Drill: Fake bokeh check
- Researched: 2026-10-16 by content-researcher

## Summary

Portrait mode does not use a wide lens opening. The phone estimates how far each part of the scene is, picks out the
subject, and blurs the rest in software. The lesson rests on one idea: the blur is a guess, so it fails where the
guess is hard (hair, glasses, see-through things, thin gaps), and the learner can check and soften those failures.
Coverage is iPhone-first (owner decision Q4). Apple pages are tier 1; Android is covered only for Pixel, and the
Samsung gap is recorded in Open questions.

Access note: Apple's iPhone User Guide pages for iOS 15 and later returned only navigation text to the fetch tool,
so only the iOS 13 and iOS 14 guide pages and the Apple Support article 102398 (published 2025-02-27) were read in
full. Facts that rest on pages not read in full are marked verification required.

## Facts

| # | Fact (own words) | Device | Source | Confidence |
|---|---|---|---|---|
| F1 | Portrait mode keeps the subject sharp and blurs the background, imitating shallow depth of field. | iPhone | [iPhone User Guide, take Portrait mode photos (iOS 14)](https://support.apple.com/guide/iphone/take-portrait-mode-photos-iphd7d3a91a2/14.0) | verified |
| F2 | Portrait mode (rear camera) exists on iPhone 7 Plus, 8 Plus, X and later, and SE (2nd generation) and later. Selfie Portrait needs iPhone X or later. | iPhone | [Use Portrait mode on your iPhone](https://support.apple.com/en-us/102398) | verified |
| F3 | On iPhone XR, SE (2nd generation) and later, and 16e, the rear camera must detect a person's face before it takes a Portrait photo. So a pet or object may not get the effect on those models. | iPhone | [Use Portrait mode on your iPhone](https://support.apple.com/en-us/102398) | verified |
| F4 | The Camera app warns when the subject is too close, too far, or the scene is too dark. Apple's article gives no distance numbers. | iPhone | [Use Portrait mode on your iPhone](https://support.apple.com/en-us/102398) | verified |
| F5 | Depth Control (blur strength) can be set before the shot on iPhone XS, XR and later: tap the control at the top right in Portrait mode and slide. Source is the iOS 14 guide; the Photos edit path is in F6. | iPhone | [iPhone User Guide, take Portrait mode photos (iOS 14)](https://support.apple.com/guide/iphone/take-portrait-mode-photos-iphd7d3a91a2/14.0) | verified |
| F6 | After the shot: open the photo in Photos, Edit, tap Depth Control, drag the slider, Done. A grey dot marks the original blur level. | iPhone | [Use Portrait mode on your iPhone](https://support.apple.com/en-us/102398) | verified |
| F7 | The effect can be removed and restored later: Edit, tap Portrait, Done. The original is not lost. | iPhone | [Use Portrait mode on your iPhone](https://support.apple.com/en-us/102398) | verified |
| F8 | The Depth Control slider in Photos is labelled with f-numbers; lower means more blur (reported range f/1.4 to f/16 on iPhone XS-era coverage). Apple pages read did not state the f-number labels. | iPhone | [Macworld, how to manage Depth Control](https://www.macworld.com/article/2310091/how-to-manage-depth-control-in-iphone-photos.html) (seen in search results only, page not fetched) | verification required |
| F9 | On newer iPhones, the focus point of a Portrait photo can be changed in Photos after the shot by tapping a new subject, and the blur updates. Reported as iPhone 13 and later on iOS 16 and later, and extended to some others in iOS 17. Apple's guide section exists (title "Change the focus point of a portrait" seen in search results) but the body was not read. | iPhone | [Edit Portrait mode photos on iPhone](https://support.apple.com/guide/iphone/edit-portrait-mode-photos-iph310a9a220/ios) (body not fetched); [Tom's Guide](https://www.tomsguide.com/how-to/use-portrait-mode-focus-and-depth-control-on-iphone) (headline only fetched) | verification required |
| F10 | On recent iPhones, depth data may be recorded in plain Photo mode when a person (or pet) is prominent, so the Portrait effect can be added later. Apple's page says the Depth button appears when this applies. Exact models and the Settings toggle name not confirmed. | iPhone | [Take portraits with your iPhone camera](https://support.apple.com/guide/iphone/take-portraits-iphd7d3a91a2/ios) (body not fetched) | verification required |
| F11 | Phones simulate Portrait blur: they capture a mostly sharp image, estimate a depth map (how far each area is), mark the subject, then blur by distance from the subject. Phones are too thin for a lens opening big enough for real shallow focus. | phone (all) | [MakeTechEasier, how phone Portrait mode fakes blur](https://maketecheasier.com/how-phone-portrait-mode-fakes-blur/); [Daily Photo Tips, Portrait mode](https://dailyphototips.com/phone-photography/portrait-mode/) | verified |
| F12 | Depth can come from two lenses, split autofocus pixels, a LiDAR sensor, or a machine-learning guess, depending on the phone. | phone (all) | [MakeTechEasier](https://maketecheasier.com/how-phone-portrait-mode-fakes-blur/) | single-source |
| F13 | Pixel 3 predicts depth with a neural network from the two slightly different views in its autofocus pixels, and combines it with a person mask. Dated 2018; current Pixels may differ. | Android (Pixel) | [Google Research, Learning to Predict Depth on the Pixel 3](https://research.google/blog/learning-to-predict-depth-on-the-pixel-3-phones/) | verified |
| F14 | Depth guessing is weak for lines that run in the same direction as the camera's two views, and in low-texture areas. Google's example: horizontal lines behind a man stayed sharp because they were judged to be at his depth. | Android (Pixel); general principle | [Google Research](https://research.google/blog/learning-to-predict-depth-on-the-pixel-3-phones/) | verified |
| F15 | Hair is the most common failure: flyaway strands stay sharp against the blurred background, or the blur cuts into hair and ears, giving a cut-out look or halo. | phone (all) | [Daily Photo Tips](https://dailyphototips.com/phone-photography/portrait-mode/); [MakeTechEasier](https://maketecheasier.com/how-phone-portrait-mode-fakes-blur/) | verified |
| F16 | Glasses and other see-through or reflective things go wrong: odd blur inside lenses, frames partly vanishing, or a lens that looks pasted on instead of showing the blurred background through it. | phone (all) | [Daily Photo Tips](https://dailyphototips.com/phone-photography/portrait-mode/); [MakeTechEasier](https://maketecheasier.com/how-phone-portrait-mode-fakes-blur/) | verified |
| F17 | Thin or small items (straps, jewellery, earrings) can be treated as background and blurred; arms, hands and held objects can end up at uneven blur levels. | phone (all) | [Daily Photo Tips](https://dailyphototips.com/phone-photography/portrait-mode/) | single-source |
| F18 | Gaps between an arm and the body (or between two objects) as a named failure: neither tier-2 source covers it directly; the closest is occlusion and thin edges. The author should describe "small gaps" only as an example to test, not as a sourced rule. | phone (all) | [MakeTechEasier](https://maketecheasier.com/how-phone-portrait-mode-fakes-blur/); [Daily Photo Tips](https://dailyphototips.com/phone-photography/portrait-mode/) | verification required |
| F19 | Hidden background behind the subject was never recorded, so the software may paint bright halos or dark fringes around the subject. Strong backlight and busy backgrounds close to the subject make edges worse. | phone (all) | [MakeTechEasier](https://maketecheasier.com/how-phone-portrait-mode-fakes-blur/); [Daily Photo Tips](https://dailyphototips.com/phone-photography/portrait-mode/) | single-source |
| F20 | Subjects and backgrounds close in colour or with similar texture confuse edge detection. | phone (all) | [Daily Photo Tips](https://dailyphototips.com/phone-photography/portrait-mode/) | single-source |
| F21 | The further the background is behind the subject, the stronger and more convincing the blur. | phone (all) | [Daily Photo Tips](https://dailyphototips.com/phone-photography/portrait-mode/) | single-source |
| F22 | Distance numbers: Apple gives none (F4). One tier-2 page gives 3-8 feet in one place and 2-8 feet in another; older press gave 8 feet for iPhone 7 Plus. Do not print numbers; tell the learner to follow the on-screen prompt. | iPhone | [Daily Photo Tips](https://dailyphototips.com/phone-photography/portrait-mode/) | verification required |
| F23 | Portrait on Pixel: open Camera, choose Portrait in the mode carousel, tap the shutter. | Android (Pixel) | [Take high quality photos on your Pixel phone or tablet](https://support.google.com/pixelcamera/answer/14106982?hl=en) | verified |
| F24 | Pixel blur after the shot: open the photo in Google Photos, Edit, Tools, Blur, move the slider. Whether a non-Portrait photo gets Blur on every Pixel was not confirmed. | Android (Pixel) | [Take high quality photos on your Pixel phone or tablet](https://support.google.com/pixelcamera/answer/14106982?hl=en) | verified |
| F25 | Pixel Tablet supports Portrait only on the front camera. | Android (Pixel Tablet) | [Take high quality photos on your Pixel phone or tablet](https://support.google.com/pixelcamera/answer/14106982?hl=en) | verified |
| F26 | Samsung Galaxy: no current Samsung support page found. Only Samsung Community posts (tier 4) describe Gallery blur editing, with paths that differ by One UI version, and a Galaxy S9 page too old to use. Do not state a Samsung path. | Android (Samsung) | [Samsung, Live focus on Galaxy S9](https://www.samsung.com/in/support/mobile-devices/how-to-take-portraits-using-live-focus-feature-in-galaxy-s9-s9-plus/) (search result only, not read) | verification required |
| F27 | Pixel Help gives no distance guidance for Portrait mode. | Android (Pixel) | [Take high quality photos on your Pixel phone or tablet](https://support.google.com/pixelcamera/answer/14106982?hl=en) | verified |

## Resolved items

- Gear note line "Portrait mode pitfalls" (phone tip topic) has no open item to settle. Resolved here: where to change the
  blur after the shot on iPhone (F6, tier 1) and on Pixel (F24, tier 1).
- `docs/curriculum.md` has no verification-required item for this lesson.

## Misconceptions

| Beginners think | Why | Actually | Source |
|---|---|---|---|
| Portrait mode gives real lens blur, like a big camera | The result looks like a camera with a wide opening, and the slider shows f-numbers | The blur is added by software from an estimated depth map (F11); the f-number is a label on that effect (F8, verification required) | MakeTechEasier, Daily Photo Tips |
| A blurred edge means the photo is bad | They see a cut-out look and blame their skill | Hair, glasses and thin gaps are known weak spots for the software (F15-F17); the learner can move, relight or soften the blur (F6) | Daily Photo Tips |
| Portrait mode cannot be undone | The result looks baked in | On iPhone the effect can be adjusted or switched off later in Photos (F6, F7); on Pixel, Google Photos edits blur (F24) | Apple Support 102398, Pixel Help |
| Closer is always better | Close-ups feel more dramatic | The app warns when the subject is too close or too far (F4); numbers differ between sources (F22) | Apple Support 102398 |
| It works on anything, including pets and plants | The effect is called Portrait, not "person" | On some iPhone models the rear camera needs a detected face (F3) | Apple Support 102398 |

## Gear notes

- **Nikon Z30:** not relevant to this lesson (phone only). A Z30 owner gets real blur from lens and aperture; link to
  the camera aperture lessons by slug only if they are on `main`.
- **iPhone (tier 1):** check Depth Control before the shot (F5, XS/XR and later) and after (F6). Face needed on
  some rear cameras (F3). Follow on-screen too-close/too-far prompts (F4). Focus change after the shot (F9) and
  automatic depth capture (F10) are verification required, so the author must not teach them as fact.
- **Android:** Pixel only (F23, F24, F27). For Samsung and others write "check your camera app" (F26). No
  Android distance guidance.
- **Model/iOS scope to state:** Portrait mode F2; Depth Control XS/XR and later (F5, from the iOS 14 guide; a newer
  Apple page was not read in full); Photos editing F6 from Apple's Feb 2025 article.

## Drill feasibility

"Fake bokeh check": take three Portrait photos and hunt for edge errors, with hair or glasses in at least one.
Feasible in 30-60 minutes at home or outside, no purchase: a willing person (or the selfie camera, F2) with hair or
glasses, then zoom into the edges on the phone. Blockers: a subject who can pose; on iPhone XR, SE and 16e the rear
camera needs a face (F3), so a plant or toy will not work there. Android: needs Portrait mode in the camera app
(Pixel confirmed, F23; others unverified). Solo variant: front-camera selfie with a window or lamp behind.

## Sources

| Source | Tier | Used for (own words) |
|---|---|---|
| [Use Portrait mode on your iPhone](https://support.apple.com/en-us/102398) | 1 | Which iPhones support Portrait; face needed on some rear cameras; too-close/too-far warnings; editing blur and removing the effect later |
| [iPhone User Guide, take Portrait mode photos (iOS 14)](https://support.apple.com/guide/iphone/take-portrait-mode-photos-iphd7d3a91a2/14.0) | 1 | What the effect does; Depth Control before the shot on XS/XR and later |
| [iPhone User Guide, edit Portrait mode photos (iOS 13)](https://support.apple.com/guide/iphone/edit-portrait-mode-photos-iph310a9a220/13.0) | 1 | Depth adjust and Portrait on/off steps in Photos (older, matches F6/F7) |
| [Edit Portrait mode photos on iPhone](https://support.apple.com/guide/iphone/edit-portrait-mode-photos-iph310a9a220/ios) and [Take portraits with your iPhone camera](https://support.apple.com/guide/iphone/take-portraits-iphd7d3a91a2/ios) | 1 | Current guide pages: body text did not load; used only to point to F9 and F10 for later checking |
| [Take high quality photos on your Pixel phone or tablet](https://support.google.com/pixelcamera/answer/14106982?hl=en) | 1 | Taking a Pixel portrait; adding blur after in Google Photos; Tablet front-camera limit |
| [Google Research, Learning to Predict Depth on the Pixel 3](https://research.google/blog/learning-to-predict-depth-on-the-pixel-3-phones/) | 1 (manufacturer technical blog, 2018) | Depth map from autofocus pixels plus person mask; failure on lines parallel to the camera views |
| [MakeTechEasier, how phone Portrait mode fakes blur](https://maketecheasier.com/how-phone-portrait-mode-fakes-blur/) | 2 | Depth-then-blur pipeline; hair, glasses, halo and low-texture failures |
| [Daily Photo Tips, Portrait mode](https://dailyphototips.com/phone-photography/portrait-mode/) | 2 | Edge failures list, background distance and lighting advice; inconsistent distance numbers |
| [Macworld, depth control](https://www.macworld.com/article/2310091/how-to-manage-depth-control-in-iphone-photos.html) and [Tom's Guide](https://www.tomsguide.com/how-to/use-portrait-mode-focus-and-depth-control-on-iphone) | 2, not read in full | Pointers only for F8 and F9; not relied on |
| [Samsung Galaxy S9 Live focus page](https://www.samsung.com/in/support/mobile-devices/how-to-take-portraits-using-live-focus-feature-in-galaxy-s9-s9-plus/) | 1, too old | Not read; no current Samsung page found |

## Open questions

- **F8, F9, F10 (iPhone):** verification required. Needs the body of Apple's current "Take portraits" and "Edit
  Portrait mode photos" pages (iOS 17 or later) to confirm the f-number labels, focus change after the shot with
  model/iOS limits, and automatic depth capture. The fetch tool returned only menus. A browser check by the owner
  could settle them; until then the lesson omits them.
- **F18, F22:** no sourced "gap between arms" rule and no sourced distance numbers. Phrase gaps as something to look
  for in the drill, and send learners to the on-screen prompt for distance.
- **Android gap (Samsung and others):** no tier-1 source for Portrait capture, blur editing or distance (F26, F27).
  Lesson line: "check your camera app". Owner to say if Samsung support pages should be sought with a browser.
- **Pixel (F24):** whether Google Photos Blur works on photos taken outside Portrait mode, and which Pixels are
  eligible, is not confirmed.
- **iOS version for the lesson:** the owner should say which iOS version the friends' iPhones run, so the author can
  state the model/iOS scope of F5 and F6.

## Visuals

Researched 2026-10-16 for subtask R4b. Licences were read from each file's own Commons page (and the Commons API
record for the Chosen file). Candidate images were viewed only for the Chosen file.

| Field | Entry |
|---|---|
| Must show | A phone Portrait-mode photo of a non-human subject with fine edges and see-through gaps (chain links): the subject sharp, the background softened. Supports F1 and F11 (blur imitates shallow focus), and shows the kind of thin, gappy subject the drill tests (F17, F18 as an example to check, not a rule). It does not prove a failure: no cut-out, halo or leftover sharp patch is visible at the viewed size (960 px wide). |
| Chosen | Portrait mode on chains (record below). The file description says it demonstrates iPhone Portrait mode on chains, and its EXIF names an iPhone 13. A steel chain runs diagonally in sharp focus; the hedge, sign, trees and ground behind are softly blurred, with round bright spots (bokeh balls) in the distance. The blur continues through the gaps inside the links, so it is a fair "what a good result looks like" figure beside the lesson's list of failures. The far end of the chain, bottom right, blurs smoothly with distance. |

**Candidates:**

| # | Source page | Author | Author profile | Licence on the file page | Retrieved |
|---|---|---|---|---|---|
| 1 | [Portrait mode on chains](https://commons.wikimedia.org/wiki/File:Portrait_mode_on_chains.jpg) | Grandmaster Huon | <https://commons.wikimedia.org/wiki/User:Grandmaster_Huon> | CC0 1.0 Universal, <https://creativecommons.org/publicdomain/zero/1.0/deed.en> | 2026-10-16 |
| 2 | [Tabby Cat on Hot Tub Cover](https://commons.wikimedia.org/wiki/File:Tabby_Cat_on_Hot_Tub_Cover.jpg) | TudorTulok | not fetched | CC BY-SA 4.0 (not on the ADR 0023 list) | 2026-10-16 |
| 3 | [Flower Take on portrait Mode](https://commons.wikimedia.org/wiki/File:Flower_Take_on_portrait_Mode.png) | Ahamed Kafir M | not fetched | CC BY-SA 4.0 (not on the ADR 0023 list) | 2026-10-16 |

**Direct image URL for Chosen** (original file, on upload.wikimedia.org, 3024 x 4032 px):

<https://upload.wikimedia.org/wikipedia/commons/4/44/Portrait_mode_on_chains.jpg>

**Chosen, record:** licence enum `cc0`; licence URL <https://creativecommons.org/publicdomain/zero/1.0/deed.en>;
author Grandmaster Huon; author profile <https://commons.wikimedia.org/wiki/User:Grandmaster_Huon>; source page
<https://commons.wikimedia.org/wiki/File:Portrait_mode_on_chains.jpg>; taken 2024-10-08; retrieval date 2026-10-16;
suggested file name `portrait-mode-chain-links`. EXIF: iPhone 13, f/1.6, ISO 50, 1/1536 s, 5.1 mm. The original
carries GPS coordinates; `./run content:image` must strip all metadata (ADR 0023). Do not copy the coordinates into
the lesson or credit record.

**Rejected:**

- Candidates 2 and 3: both are phone Portrait-mode photos (cat, flower), but CC BY-SA 4.0 is excluded by ADR 0023
  until the owner accepts it (Blueprint Q1, default no). The cat file also embeds GPS.
- Idda flower (iPhone 7 Plus Portrait mode, Commons): CC BY-SA 4.0, and the file is only 528 x 720 px. Rejected.
- Unsplash and Pexels: their pages do not state that a photo was taken in Portrait mode, so no photo there can be
  shown to be a phone Portrait photo. Not used.
- Not found: any free-licence, non-human phone Portrait photo with a clearly visible cut-out or halo artefact. The
  search was limited to a few Commons queries, so absence is not proven.

**People and brands:** none. No person in frame. A small sign and a plaque appear in the distance and lower left and
are unreadable at the viewed size; no logos seen. Reviewer to confirm at full size.

**Diagram or demo:** none (the Blueprint lists none for this lesson).

**Caption suggestion (original words):** The chain stays sharp while the hedge and sign behind it melt away, even
through the gaps between links. A fair result, and a test of fine edges worth trying yourself.

**Alt text:** A steel chain runs diagonally across the photo in sharp focus, with a blurred hedge, an information
sign, trees and a blue bin softly out of focus behind it.

**Open questions (Visuals):**

- The photo shows a good Portrait result, not a failure. If the owner wants a visible artefact figure, one needs a
  self-made photo or a CC0, PDM or CC BY phone Portrait photo that was not found here.
- The description alone states Portrait mode; the EXIF shows only an iPhone 13 with f/1.6, which the main camera also
  has outside Portrait mode. Do not claim a depth-map effect beyond the uploader's description. Single-source for
  "taken in Portrait mode".
