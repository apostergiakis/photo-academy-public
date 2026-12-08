# Dynamic range and HDR (includes phone HDR) — research brief

- Lesson: `light/dynamic-range-and-hdr` · Device: any · Drill: Window test
- Researched: 2026-10-16 by content-researcher

## Summary

The lesson teaches that a scene can hold more brightness difference than a camera records in one shot, so a backlit
window scene loses either the bright part or the dark part unless the camera merges frames (HDR) or the
photographer chooses what to sacrifice. Phones merge frames automatically; the Nikon Z30 has an optional HDR menu
item and Active D-Lighting, and it shows a histogram while shooting (with a condition) and a highlight page in
playback. This brief owns the shared Z30 fact "live histogram and highlight warning" for K4a (rows F7 to F17).

Note for the author: `docs/research/2026-10-15-drills.md` tags the Window test as phone, while `docs/curriculum.md`
tags the lesson `any`. This brief follows the curriculum; the Z30 variant is in Drill feasibility.

All Z30 rows cite the Nikon Z 30 Reference Guide at `onlinemanual.nikonimglib.com/z30/en/`. No other Nikon body
was used.

## Facts

| # | Fact (own words) | Device | Source | Confidence |
|---|---|---|---|---|
| F1 | Dynamic range is the span of tones from the darkest shadow to the brightest highlight, in a scene or in what a camera can record. It is counted in stops, where each stop is a doubling of light. | general | [DPS: dynamic range guide](https://digital-photography-school.com/understanding-dynamic-range-photography/), [Tamron: what is dynamic range](https://www.tamron.com/global/consumer/sp/impression/detail/article-what-is-dynamic-range.html) | verified (two tier-2 agree on the span; stops are DPS only) |
| F2 | The scene's range comes from the subject and the light. When the scene's range is bigger than the camera's, bright areas can go pure white or dark areas pure black, and exposing for one end costs detail at the other. Bright overexposed areas lose colour, tone and texture. | general | [DPS](https://digital-photography-school.com/understanding-dynamic-range-photography/), [Tamron](https://www.tamron.com/global/consumer/sp/impression/detail/article-what-is-dynamic-range.html) | verified |
| F3 | Digital cameras record a narrower brightness range than the human eye. Newer cameras manage roughly 13 to 15 stops, so some high-contrast scenes now fit in one file. Avoid quoting stop numbers in the lesson. | general | [Tamron](https://www.tamron.com/global/consumer/sp/impression/detail/article-what-is-dynamic-range.html) (eye vs camera), [DPS](https://digital-photography-school.com/understanding-dynamic-range-photography/) (13 to 15 stops) | single-source (each claim has one source; Tamron is manufacturer editorial) |
| F4 | Checking the histogram while shooting helps avoid clipping at either end. | general | [DPS](https://digital-photography-school.com/understanding-dynamic-range-photography/), [Tamron](https://www.tamron.com/global/consumer/sp/impression/detail/article-what-is-dynamic-range.html) | verified |
| F5 | Options for a high-contrast scene: bracket several exposures and keep the best, blend exposures into one HDR file (usually needs a tripod and editing time), a graduated ND filter (less popular), or wait for softer light such as cloud, shade, sunrise or sunset. | general | [DPS](https://digital-photography-school.com/understanding-dynamic-range-photography/) | single-source |
| F6 | Extreme contrast can be used on purpose: expose for the highlights for a moody look, or for the shadows for a bright, airy look. | general | [DPS](https://digital-photography-school.com/understanding-dynamic-range-photography/) | single-source |
| F7 | (a) While shooting stills, the DISP button cycles the monitor through five displays: indicators on, simplified display, histogram, virtual horizon, information display. (Video mode cycles the first four.) | Z30 | [Z30 manual: The DISP button](https://onlinemanual.nikonimglib.com/z30/en/02-02.html) | verified |
| F8 | (a) The stills histogram display appears only when Custom Setting d6 "Apply settings to live view" is On, and it is hidden while Overlay shooting is on during multiple exposure. The video histogram has no such condition. | Z30 | [Z30 manual: The DISP button](https://onlinemanual.nikonimglib.com/z30/en/02-02.html) | verified |
| F9 | (a) d6 path: G button, Custom Settings menu (A), d: Shooting/display, d6 Apply settings to live view. On means the monitor preview reflects white balance, Picture Control and exposure compensation changes; Off means it does not, and a marker shows in the shooting display. | Z30 | [Z30 manual: d6](https://onlinemanual.nikonimglib.com/z30/en/09-05-28.html) | verified |
| F10 | (a) The manual pages read do not say whether the live histogram is brightness-only or per colour channel, nor whether it matches the saved photo. Do not state either in the lesson. | Z30 | [DISP page](https://onlinemanual.nikonimglib.com/z30/en/02-02.html), [d6 page](https://onlinemanual.nikonimglib.com/z30/en/09-05-28.html) (both silent) | verification required |
| F11 | (b) In full-frame playback, the photo-information pages include highlight display and an RGB histogram. To make them appear: G button, Playback menu (D), Playback display options, tick Highlight display and RGB histogram (other pages optional), then in playback press DISP or use the multi selector until the page shows. Pressing X zooms the histogram to the visible area. | Z30 | [Z30 manual: Photo information](https://onlinemanual.nikonimglib.com/z30/en/08-02.html), [Playback display options](https://onlinemanual.nikonimglib.com/z30/en/09-02-03.html) (menu path only) | verified |
| F12 | (b) Nikon says camera histograms can differ from those in editing software, so treat them as a rough guide to tone spread. | Z30 | [Z30 manual: Photo information](https://onlinemanual.nikonimglib.com/z30/en/08-02.html) | verified |
| F13 | (c) The playback highlight display page marks areas that may be overexposed and is described as a guide, not a final exposure check. It is off until enabled in Playback display options (see F11). | Z30 | [Z30 manual: Photo information](https://onlinemanual.nikonimglib.com/z30/en/08-02.html) | verified |
| F14 | (c) Whether the highlight page shows the marked areas as blinking was not confirmed in the text fetched. Do not use the word "blinking" for the Z30. | Z30 | [Photo information](https://onlinemanual.nikonimglib.com/z30/en/08-02.html) (silent on blinking) | verification required |
| F15 | (d) The only live highlight warning documented is Custom Setting g5 "Highlight display", in the g: Video group (G, A Custom Settings, g: Video, g5). It shades bright areas during video recording, Pattern 1 or 2, with a threshold (lower value marks more of the frame; 255 marks only possible overexposure). With focus peaking on in manual focus, only peaking shows unless peaking is off (d8). | Z30 | [Z30 manual: g5](https://onlinemanual.nikonimglib.com/z30/en/09-05-51.html) | verified |
| F16 | (d) The photo-mode shooting display lists no highlight display item, and the photo-mode DISP cycle has none (F7). The video-mode shooting display does list "Highlight display" linked to g5. | Z30 | [Z30 manual: Display in the monitor](https://onlinemanual.nikonimglib.com/z30/en/15-02.html), [DISP page](https://onlinemanual.nikonimglib.com/z30/en/02-02.html) | verified (as documented) |
| F17 | (d) Whether the Z30 has no zebra or live highlight warning for stills at all is a negative claim. The manual pages read do not document one, but absence on pages read is not proof. Say only "check the histogram while shooting and the highlight page in playback". | Z30 | [Manual contents](https://onlinemanual.nikonimglib.com/z30/en/) | verification required |
| F18 | (e) Active D-Lighting is present. Menu path: G button, Photo shooting menu (C), Active D-Lighting; it is also in the i menu. Settings: Auto, Extra high, High, Normal, Low, Off. Nikon describes it as keeping detail in highlights and shadows with natural contrast. | Z30 | [Z30 manual: Active D-Lighting](https://onlinemanual.nikonimglib.com/z30/en/09-03-14.html), [i menu](https://onlinemanual.nikonimglib.com/z30/en/07-02.html) (option names) | verified |
| F19 | (e) Active D-Lighting limits: in mode M, Auto equals Normal; it does not apply at Hi 1 and Hi 2 ISO (including via auto ISO); noise, fog, lines or uneven shading can appear; it works best with matrix metering. | Z30 | [Z30 manual: i menu](https://onlinemanual.nikonimglib.com/z30/en/07-02.html) | verified |
| F20 | (f) In-camera HDR is present, under the name "HDR (high dynamic range)". Path: G button, Photo shooting menu (C), HDR (high dynamic range). It merges two shots at different exposures. Settings: HDR mode (On series, On single photo, Off), Exposure differential (Auto or set value), Smoothing, Save individual pictures (RAW). Nikon suggests matrix metering. | Z30 | [Z30 manual: HDR](https://onlinemanual.nikonimglib.com/z30/en/09-03-30.html) | verified |
| F21 | (f) HDR limits: result is always saved as JPEG; optional flash will not fire; image edges are cropped; camera or subject movement ruins the result (tripod advised); halos and uneven shading can appear; works only in P, S, A, M; one frame per press in continuous release modes; Bulb and Time unavailable; cannot combine with bracketing, multiple exposure, interval timer, flicker reduction, time-lapse video or focus shift. | Z30 | [Z30 manual: HDR](https://onlinemanual.nikonimglib.com/z30/en/09-03-30.html) | verified |
| F22 | (f) The numeric Exposure differential steps and the Smoothing level names were not in the text retrieved. Do not list them. | Z30 | [Z30 manual: HDR](https://onlinemanual.nikonimglib.com/z30/en/09-03-30.html) (silent) | verification required |
| F23 | Smart HDR on iPhone XS, XR and later (iOS 14 guide): the switch is Settings, Camera, Smart HDR. Once it is turned off, an HDR button appears on the camera screen to turn HDR off or on per shot. iPhone 8, 8 Plus and X call it Auto HDR; iPhone 7 and earlier have an HDR button on the camera screen. | iPhone | [Apple: Adjust HDR camera settings (iOS 14)](https://support.apple.com/en-asia/guide/iphone/adjust-hdr-camera-settings-iph2cafe2ebc/14.0/ios) | verified (for the iOS 14 guide only; see F26) |
| F24 | By default only the HDR version of a photo is kept. A "Keep Normal Photo" option exists only on iPhone X and earlier. HDR video is a separate switch (Settings, Camera, Record Video; named for iPhone 12 models). | iPhone | [Apple (iOS 14)](https://support.apple.com/en-asia/guide/iphone/adjust-hdr-camera-settings-iph2cafe2ebc/14.0/ios) | verified (iOS 14 guide only) |
| F25 | The current iOS 18 Apple page with the same title is reachable, but its body text did not load. Only the titles Smart HDR, View Photos Outside the Frame and Prioritize Faster Shooting were visible. | iPhone | [Apple: Adjust HDR camera settings (iOS 18)](https://support.apple.com/guide/iphone/iph2cafe2ebc/18.0/ios/18.0) | verification required |
| F26 | Which current iPhones still have a Smart HDR on/off switch (iPhone 13 and later) is unsourced at tier 1. Community posts claim no switch on newer models; forum only. The drill's "HDR on vs off" may not be possible on some iPhones. | iPhone | [Apple Community thread](https://discussions.apple.com/thread/254160210) (tier 4, not usable as sole source) | verification required |
| F27 | Google's description of HDR+ (2014, for Nexus phones): a burst of short, equal-exposure frames is aligned to the sharpest frame and averaged, which cuts noise, keeps bright skies from blowing out and lets shadowed subjects brighten with less loss. Concept only; the date and models are old. | Android | [Google Research: HDR+ (Levoy, 2014)](https://research.google/blog/hdr-low-light-and-high-dynamic-range-photography-in-the-google-camera-app/) | verified (concept; not current Pixel controls) |
| F28 | Current Pixel controls for HDR+ (on/off, any Ultra HDR switch) are not documented on the Pixel Camera Help page read, which mentions no HDR. Pixel behaviour in the lesson must stay at "the camera combines frames automatically", cited to F27. | Android (Pixel) | [Pixel Camera Help: high quality photos](https://support.google.com/pixelcamera/answer/14106982) (silent) | verification required |
| F29 | The separate Camera from Google app (non-Pixel phones) has an HDR toggle at the top of the screen, or Settings, HDR Enhance, On/Off, described for wide-colour photos. | Android (not Pixel) | [Camera from Google Help: HDR](https://support.google.com/camerafromgoogle/answer/10306136?hl=en) | verified |
| F30 | On the Galaxy S24 Ultra, Samsung lists Auto HDR inside the Camera Assistant add-on (install from Galaxy Store, then Camera Settings, Camera Assistant), described as capturing more detail in bright and dark areas. Default and on/off behaviour not stated. | Android (Samsung S24 Ultra only) | [Samsung UK: Camera Assistant on S24 Ultra](https://www.samsung.com/uk/support/mobile-devices/how-to-use-camera-assistant-on-your-galaxy-s24-ultra/) | verified (S24 Ultra only) |
| F31 | Samsung's built-in HDR behaviour across other Galaxy models and current One UI (default, toggle location, backlit advice) is not sourced at tier 1. The Samsung community FAQ that might cover it returned 403. | Android (Samsung) | [Samsung Community FAQ](https://eu.community.samsung.com/t5/tips-how-to/galaxy-camera-faq-post-processing/ba-p/13924269) (not readable) | verification required |
| F32 | A histogram plots tones from dark on the left to bright on the right, with midtones between. When the graph is pushed against the left wall, shadows are clipped to pure black; against the right wall, highlights are clipped to pure white. So in the window scene, the crushed room shows as a pile at the left edge and the blown window as a pile at the right edge. A pile at an edge can be intended (see F6 and the high-key row in the sibling brief). Added 2026-10-16 for the `histogram-reading` demo. Sibling cross-reference: `light/high-key-and-low-key.md` F1 (histogram bunches right for high-key, left for low-key). | general | [DPS, Understanding histograms](https://digital-photography-school.com/understanding-histograms/); [SLR Lounge, Histogram definition](https://slrlounge.com/glossary/histogram-definition-photography/) | verified |

Counts: 32 rows — verified 21, single-source 3 (F3, F5, F6), verification required 8 (F10, F14, F17, F22, F25, F26, F28, F31).

## Resolved items

Settled from the gear note's verification-required list, each with its tier-1 source:

- Live histogram while shooting (stills): present, via DISP, only when d6 is On (F7, F8, F9). Source: [DISP page](https://onlinemanual.nikonimglib.com/z30/en/02-02.html).
- Histogram and highlight display in playback: present, enabled in Playback display options (F11, F13). Source: [Photo information](https://onlinemanual.nikonimglib.com/z30/en/08-02.html).
- Zebra or live highlight warning for stills: only a video highlight display (g5) is documented (F15, F16). Source: [g5](https://onlinemanual.nikonimglib.com/z30/en/09-05-51.html). The negative stays open (F17).
- Active D-Lighting: present with six settings (F18). Source: [i menu](https://onlinemanual.nikonimglib.com/z30/en/07-02.html).
- In-camera HDR: present (F20, F21). Source: [HDR](https://onlinemanual.nikonimglib.com/z30/en/09-03-30.html).

Not resolved: F10, F14, F17, F22 (Z30), F25, F26, F28, F31 (phone).

## Misconceptions

| Beginners think | Why | Actually | Source |
|---|---|---|---|
| The camera records what the eye sees | The eye adjusts instantly to bright and dark | Cameras record a narrower brightness range than the eye, so a bright window and a dark room can't both be fully kept | F3 (Tamron) |
| HDR is a special mode they must switch on | Older phones and menus offered an HDR button | Current iPhones and Pixels merge frames automatically; the Z30 needs HDR turned on in the menu (F20, F23, F27) | F20, F23, F27 |
| A good histogram sits in the middle with nothing touching the edges | Common rule of thumb | It is a check for accidental clipping; extreme exposure can be a creative choice (F6) | F4, F6 |
| Highlight display or the histogram is a final verdict | They look like scores | Nikon calls the highlight page a guide and warns histograms can differ from editing software | F12, F13 |

## Gear notes

- **Nikon Z30:** To judge a backlit scene while shooting, press DISP until the histogram shows; it needs d6 On (F7 to F9). To use the highlight page and RGB histogram in playback, enable both in Playback display options (F11). For HDR, use the Photo shooting menu item; it saves JPEG, needs P, S, A or M, crops edges and wants a still camera (F20, F21). Active D-Lighting is a gentler alternative (F18, F19). No stills zebra is documented (F16); do not claim there is none (F17). Kit lenses do not change this advice.
- **iPhone:** Smart HDR can be turned off on models XS, XR and later in Settings, Camera (F23); the default state is not stated by Apple. Current-iOS and current-model scope is open (F25, F26). Apple documents HDR video separately (F24).
- **Android:** Pixel merges frames automatically per Google (F27), but current Pixel controls are unsourced (F28). Non-Pixel phones with the Camera from Google app have an HDR toggle (F29). Samsung: only the S24 Ultra Camera Assistant Auto HDR is sourced (F30). Android HDR on/off is not confirmed for current phones, so the lesson must not promise a toggle. This is the Android gap.

## Drill feasibility

Window test (backlit person, HDR on vs off, 2 shots per curriculum note). Doable in 30 to 60 minutes at home with a window and a willing person, no purchase.

- **Z30:** Turn HDR on in the Photo shooting menu, use P, S, A or M, hold still or brace (a table is enough) and take one shot with HDR Off and one with HDR On (F20, F21). Edge crop and JPEG-only are expected. Active D-Lighting is an alternative comparison. Check each shot with the histogram or the playback highlight page (F7, F11).
- **iPhone:** The on-vs-off comparison needs the Smart HDR switch (iPhone XS, XR and later per the iOS 14 guide), and may be unavailable on some current iPhones (F23, F26). Fallback: the same window shot, comparing what the phone does when the exposure is set on the face versus on the window (this uses tap-to-expose, which this brief did not source; the lesson author must check K4b's brief before using it, or use the comparison without the tap).
- **Android:** Same caveat as iPhone; the toggle exists on Camera from Google and some Samsung setups but is not confirmed for Pixel or current Samsung (F28 to F31). The drill may need the fallback comparison: shot with the person against the window versus the person turned side-on.

Blocker: not every phone has an HDR off switch. The drill wording must not require one.

## Sources

| Source | Tier | Used for (own words) |
|---|---|---|
| [Z30 manual: The DISP button](https://onlinemanual.nikonimglib.com/z30/en/02-02.html) | 1 manual | The stills DISP cycle and the histogram conditions (F7, F8) |
| [Z30 manual: d6 Apply settings to live view](https://onlinemanual.nikonimglib.com/z30/en/09-05-28.html) | 1 manual | d6 path and what the live preview reflects (F9) |
| [Z30 manual: Photo information (playback)](https://onlinemanual.nikonimglib.com/z30/en/08-02.html) | 1 manual | Playback highlight and RGB histogram pages, how to enable, caveats (F11 to F13) |
| [Z30 manual: Playback display options](https://onlinemanual.nikonimglib.com/z30/en/09-02-03.html) | 1 manual | Menu path D, Playback display options (F11) |
| [Z30 manual: Display in the monitor](https://onlinemanual.nikonimglib.com/z30/en/15-02.html) | 1 manual | Photo vs video shooting-display items; highlight display listed only for video (F16) |
| [Z30 manual: g5 Highlight display](https://onlinemanual.nikonimglib.com/z30/en/09-05-51.html) | 1 manual | Video-only highlight shading, path, patterns, threshold (F15) |
| [Z30 manual: Active D-Lighting](https://onlinemanual.nikonimglib.com/z30/en/09-03-14.html) | 1 manual | Photo shooting menu path (F18) |
| [Z30 manual: The i menu](https://onlinemanual.nikonimglib.com/z30/en/07-02.html) | 1 manual | Active D-Lighting settings and limits (F18, F19) |
| [Z30 manual: HDR](https://onlinemanual.nikonimglib.com/z30/en/09-03-30.html) | 1 manual | HDR path, options, limits (F20, F21) |
| [Z30 manual: contents](https://onlinemanual.nikonimglib.com/z30/en/) | 1 manual | Which pages exist; no histogram or zebra entry in the contents (F17) |
| [Apple: Adjust HDR camera settings (iOS 14)](https://support.apple.com/en-asia/guide/iphone/adjust-hdr-camera-settings-iph2cafe2ebc/14.0/ios) | 1 official | Smart HDR switch, per-shot HDR button, default saving (F23, F24) |
| [Google Research: HDR+ (2014)](https://research.google/blog/hdr-low-light-and-high-dynamic-range-photography-in-the-google-camera-app/) | 1 official | How frame merging works and what it helps (F27) |
| [Camera from Google Help: HDR](https://support.google.com/camerafromgoogle/answer/10306136?hl=en) | 1 official | HDR toggle in the non-Pixel app (F29) |
| [Samsung UK: Camera Assistant on S24 Ultra](https://www.samsung.com/uk/support/mobile-devices/how-to-use-camera-assistant-on-your-galaxy-s24-ultra/) | 1 official | Auto HDR location, one model (F30) |
| [DPS: dynamic range guide](https://digital-photography-school.com/understanding-dynamic-range-photography/) | 2 tutorial | Concept, stops, clipping, handling options (F1 to F6) |
| [Tamron: what is dynamic range](https://www.tamron.com/global/consumer/sp/impression/detail/article-what-is-dynamic-range.html) | 2 tutorial (manufacturer editorial) | Second source for concept, clipping, histogram check, eye vs camera (F1 to F4) |
| [DPS: Understanding histograms](https://digital-photography-school.com/understanding-histograms/) | 2 tutorial | Left is shadows, right is highlights; clipping at the left or right edge (F32) |
| [SLR Lounge: Histogram definition](https://slrlounge.com/glossary/histogram-definition-photography/) | 2 tutorial | Black-to-white axis; left wall is pure-black clipping, right wall is pure-white clipping (F32) |

Tried and not usable: Cambridge in Colour dynamic range tutorial (HTTP 403), Photography Life (HTTP 402),
Samsung Community FAQ (HTTP 403), Pixel Help "pixelphone/answer/9937037" (404), Apple iOS 16 and iOS 18 pages
(body text did not load), PetaPixel histogram guide (HTTP 403), Photofocus histogram page (HTTP 404).

## Open questions

Tally: verified 21 (F1, F2, F4, F7, F8, F9, F11, F12, F13, F15, F16, F18, F19, F20, F21, F23, F24, F27, F29, F30, F32), single-source 3 (F3, F5, F6), verification required 8 (F10, F14, F17, F22, F25, F26, F28, F31) = 32 rows.

Verification required, for the owner:

1. F10: live histogram type and whether it matches the saved photo. Check on the owner's Z30.
2. F14: does the playback highlight page blink? Check on the owner's Z30. The K4a brief inherits this.
3. F17: no stills zebra claim. A tier-1 negative needs a camera check or a Nikon statement.
4. F22: HDR Exposure differential values and Smoothing level names (optional; check on camera).
5. F25 and F26: current iPhone HDR switch scope, a fetch of the iOS 18 Apple page body, or a model check on a friend's phone.
6. F28 and F31: current Pixel and Samsung HDR controls, an Android device check by a friend, or a Pixel Help or Samsung page that loads.
7. Android gap: no tier-1 source confirms an HDR on/off switch on current Pixel or typical Samsung phones.
8. The Window test device tag differs between the drills note (phone) and the curriculum (any). Confirm that the Z30 variant is wanted.
9. The tap-to-expose fallback in Drill feasibility is not sourced here; K4b owns it.

## Visuals

Researched 2026-10-16 for retrofit subtask R3. Licences below were read from each photo's own page (Unsplash photo
pages, Commons file pages). Photos were viewed as 800 px previews; the full-size original was not opened.

| Field | Entry |
|---|---|
| Must show | A scene with more brightness range than one exposure keeps: a bright window gone pure white while the room around it falls to near black (lesson, "The window problem"; supports F2). No identifiable people, no logos or brands. |
| Candidates | See the **Candidates** table below. |
| Chosen | Jun Ren, "Sunlight streams through a window into a dark room" (candidate 1). Viewed: a room interior with two tall windows; the sunlit panes are plain white with no sky or glass detail and a lens-flare streak crosses the larger window, while the walls, curtains and desk are almost black with only a faint warm tone and a few desk outlines. One frame, so it shows the cost of the window problem, not a fix. The page gives no EXIF beyond the title and description (no focal length, shutter or aperture), so quote none. The lesson says whichever end you favour costs detail at the other (F2); here the window is clipped and the room is crushed, so the caption should say one exposure could not keep both, not which end the photographer chose. |
| Rejected | Candidate 2 (Tobias Rademacher): clear pure-white window, but it is a cropped view of a painted ceiling and a small arched window with no room context, so it reads as a decor shot more than a room-and-window scene. Candidate 3 (KC Shum): wide dark interior with a bright window band at the far end, a good second choice, but the window panes keep a visible grid and the whole frame is heavily darkened, so clipping at the window is less plain. Also viewed and dropped: Emanuel Haas (night exterior with a lit window, not an interior); Fumiaki Hayashi (dark room, small garden view with detail, window not blown out); Koty Zea (a light patch on a wall, no window shown). Commons: the bracketed series found (Stable P1000984 to P1000986, the EV test series, Viborg Cathedral, Exposure.jpg, Dawn image sequence) are CC BY-SA, GFDL or CC BY-SA 2.5 or 3.0, so off the ADR 0023 list; the Hospitalkirche Hof HDR files (CC BY 4.0) are merged church interiors, not window-versus-room pairs; Golden Chapel, Recife (CC0) is a stitched, merged panorama. No Commons bracketed pair or single-versus-HDR pair on the ADR 0023 list that also shows a window problem was found. |
| People and brands | None in the Chosen photo. No readable logos or text visible at preview size. Reviewer to confirm at full size. |
| Diagram or demo | `histogram-reading` is placed in the "Check, do not guess" section. Its copy that dark tones sit at the left and bright tones at the right, with clipped shadows piling at the left edge and clipped highlights at the right, is supported by F32. |

**Candidates:**

| # | Source page | Author | Author profile | Licence on the photo's own page | Retrieved |
|---|---|---|---|---|---|
| 1 | [Sunlight streams through a window into a dark room](https://unsplash.com/photos/sunlight-streams-through-a-window-into-a-dark-room-uWodkAzIXYM) | Jun Ren | <https://unsplash.com/@renjunn> | Free to use under the Unsplash License, <https://unsplash.com/license> | 2026-10-16 |
| 2 | [A window in a dark room with a light shining through it](https://unsplash.com/photos/a-window-in-a-dark-room-with-a-light-shining-through-it-jNKkXa6ze9A) | Tobias Rademacher | <https://unsplash.com/@tobbes_rd> | Free to use under the Unsplash License, <https://unsplash.com/license> | 2026-10-16 |
| 3 | [A dark, dimly lit room with a window](https://unsplash.com/photos/a-dark-dimly-lit-room-with-a-window-fXzemSBlKbI) | KC Shum | <https://unsplash.com/@kcshum> | Free to use under the Unsplash License, <https://unsplash.com/license> | 2026-10-16 |

**Chosen, record:**

| Field | Value |
|---|---|
| Source page | <https://unsplash.com/photos/sunlight-streams-through-a-window-into-a-dark-room-uWodkAzIXYM> |
| Direct original-file URL | <https://images.unsplash.com/photo-1763098844247-141e76ea20fb> |
| Licence enum | `unsplash` |
| Licence URL | <https://unsplash.com/license> |
| Author | Jun Ren |
| Author URL | <https://unsplash.com/@renjunn> |
| Published (page) | 2025-11-14 |
| Proposed file name | `window-blown-out-dark-room` (saved as `/lessons/light/window-blown-out-dark-room.webp`) |

**Gap for the owner:** no matched bracketed pair or single-versus-HDR pair on the ADR 0023 list was found, so the
lesson gets one single-exposure example. The lesson text does not need a pair. A pair would need the owner's own
shots (the Window test drill produces exactly that).
