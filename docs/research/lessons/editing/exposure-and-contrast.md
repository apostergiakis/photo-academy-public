# Exposure and contrast — research brief

- Lesson: `editing/exposure-and-contrast` · Device: any · Drill: Lift it
- Researched: 2026-10-16 by content-researcher

## Summary

The lesson teaches a beginner to rescue a dark or flat photo with a few tone controls (exposure, highlights, shadows,
contrast, black point), and to check the result on the histogram, not only by eye. The one idea: an edit can move tones
that were recorded, but it cannot bring back detail the camera never kept, so fix a little, watch the edges of the
histogram, and stop before the picture looks processed.

Every phone editor sourced here has these controls under slightly different names (see Gear notes). Snapseed is the one
free app sourced with a histogram (Google help page). The Z30 has two in-camera fixes, Retouch D-Lighting (JPEG or RAW
files) and RAW processing exposure compensation (RAW only), both sourced to the Nikon manual.

Source access note: Apple's iPhone User Guide bodies returned only navigation on fetch (same as earlier briefs), so
iPhone rows rest on Apple's Mac Photos guide (read in full), a dated iPhone Photography School article, and search-result
summaries of Apple's iPhone pages (flagged). Adobe Help (HTTP 403), Lightroom Academy (title only) and Photography Life
(HTTP 402) could not be read. No login, purchase or terms acceptance was attempted.

## Facts

| # | Fact (own words) | Device | Source | Confidence |
|---|---|---|---|---|
| F1 | A histogram plots tones from dark on the left to bright on the right. A pile against the left wall means shadows clipped to pure black; against the right wall, highlights clipped to pure white. Reuse of [light/dynamic-range-and-hdr.md](../light/dynamic-range-and-hdr.md) F32 and [exposure-camera/metering-and-compensation.md](../exposure-camera/metering-and-compensation.md) F28. | general | [DPS: histograms](https://digital-photography-school.com/how-to-read-and-use-histograms/), [Snapseed Help: Using the Histogram](https://support.google.com/snapseed/answer/6155548?hl=en) | verified |
| F2 | There is no perfect histogram shape. A bell curve is common but not required, and a dark subject or snow shifts the graph on purpose. Clipping at an edge can be a creative choice. Gaps in the graph are usually harmless. | general | [DPS: histograms](https://digital-photography-school.com/how-to-read-and-use-histograms/), [Snapseed Help: Using the Histogram](https://support.google.com/snapseed/answer/6155548?hl=en) | verified |
| F3 | While editing, the histogram helps check that an adjustment is not creating areas that are too bright or too dark. DPS says screen brightness varies, so the histogram is a steadier guide to exposure than how the screen looks. | general | [DPS: histograms](https://digital-photography-school.com/how-to-read-and-use-histograms/) | single-source |
| F4 | Nikon says a camera histogram can differ from the one in imaging software, so it is a rough guide to tone spread. | Z30 | [Z30 manual: Photo information](https://onlinemanual.nikonimglib.com/z30/en/08-02.html) | verified |
| F5 | A JPEG has already thrown away much of the tonal data, so a badly overexposed sky or other bright area is hard to bring back; RAW leaves more room, and even RAW recovery has limits. DPS says this on two pages (same site). | general | [DPS: RAW vs JPEG](https://digital-photography-school.com/raw-vs-jpeg/), [DPS: fix overexposed photos](https://digital-photography-school.com/fix-overexposed-photos/) | single-source |
| F6 | The stronger claim "once a pixel is pure white no edit can restore it" is only in a search-result summary of Adobe pages (Adobe Help returned HTTP 403). Teach F5 in the softer wording ("hard or impossible to recover"), not this absolute one. | general | [Adobe Learn: RAW vs JPEG](https://helpx.adobe.com/lightroom-cc/how-to/raw-vs-jpeg.html) (not readable) | verification required |
| F7 | Lifting shadows in a dark photo makes noise visible, because there is little real picture data in those tones; it is worse if the shot was taken at a high ISO. Envato Tuts+ makes the same point: brightening an underexposed shot behaves like raising ISO. See [exposure-camera/iso-and-noise.md](../exposure-camera/iso-and-noise.md) F23. | general | [DPS: salvage an underexposed photo](https://digital-photography-school.com/salvage-exposed-photo-using-lightroom/), [Envato Tuts+: digital image noise](https://photography.tutsplus.com/articles/what-is-digital-image-noise--cms-24554) | verified |
| F8 | Restraint: make small changes, stop once it looks better, compare with the original and step away for a few minutes. Too much contrast crushes shadows and blows highlights; overdone HDR-style processing looks crunchy, over-saturated and unnatural; heavy highlight or shadow recovery can look fake. | general | [Adobe Express: photo editing tips](https://www.adobe.com/express/learn/blog/photo-editing-tips), [DPS: 5 editing mistakes](https://digital-photography-school.com/5-photo-editing-mistakes-every-beginner-must-avoid/), [DPS: fix overexposed photos](https://digital-photography-school.com/fix-overexposed-photos/) | verified |
| F9 | "Halos around edges" as a side effect of highlight, shadow or contrast sliders appears only in search-result summaries; the Adobe Express page read does not mention halos. The only halo claim sourced at tier 1 is for the Z30's in-camera HDR (see [light/dynamic-range-and-hdr.md](../light/dynamic-range-and-hdr.md) F21). Do not say sliders cause halos. | general | [Adobe Express: photo editing tips](https://www.adobe.com/express/learn/blog/photo-editing-tips) (silent on halos) | verification required |
| F10 | Most screens are too bright out of the box, which distorts how you judge an edit (a print or another screen will not match). Calibration software typically suggests about 120 cd/m² or less; that is a calibration target for a computer monitor, not a phone setting. | general | [DPS: monitor calibration](https://digital-photography-school.com/why-is-monitor-calibration-important-and-how-to-do-it/) | single-source |
| F11 | Advice to switch off phone auto-brightness or True Tone while editing, and "a dim screen makes you over-brighten", appear only in a search summary of Photography Life (HTTP 402) and forum threads. The DPS page read does not cover dim screens or auto-brightness. Not usable. | phone (all) | [Photography Life: computer settings for photo editing](https://photographylife.com/computer-settings-photo-editing) (not readable) | verification required |
| F12 | Whole-picture sliders versus local tools: the Photos, Google Photos and Snapseed Tune Image sliders apply to the whole picture (Highlights and Shadows act only on the bright or dark tones, but everywhere in the frame). Brushes, graduated filters and masks that edit one area are separate tools; Snapseed has a Selective tool and local brush. DPS names graduated filters and adjustment brushes for lifting just the foreground or subject. | general | [Apple Support: Photos on Mac, Adjust light](https://support.apple.com/guide/photos/pht806aea6a6/mac), [Snapseed Help: Tune Image](https://support.google.com/snapseed/answer/6157802?hl=en), [App Store: Snapseed](https://apps.apple.com/us/app/snapseed-photo-editor/id439438619), [DPS: salvage an underexposed photo](https://digital-photography-school.com/salvage-exposed-photo-using-lightroom/) | verified |
| F13 | Order of work: DPS (Lightroom) lowers exposure first, then highlights or whites, then restores contrast with blacks and shadows while watching the clipping warning. Adobe Express says to start with the basics (exposure, contrast, highlights and shadows, white balance) but gives no strict sequence. Treat "exposure first, then highlights and shadows, then a little contrast" as an author-chosen starting order. | general | [DPS: fix overexposed photos](https://digital-photography-school.com/fix-overexposed-photos/), [Adobe Express: photo editing tips](https://www.adobe.com/express/learn/blog/photo-editing-tips) | single-source |
| F14 | Black point sets where the darkest tones become solid black, and Apple says raising it can fix a washed-out (flat) look. Google Photos describes White point as the brightest value and Black point as the darkest. Snapseed says that if the histogram stops short of an end and you want a normal exposure, adjust until it reaches both ends. A flat photo is one whose histogram does not reach the edges (author inference from the Snapseed page). | general | [Apple Support: Photos on Mac, Adjust light](https://support.apple.com/guide/photos/pht806aea6a6/mac), [Google Photos Help: edit photos (computer)](https://support.google.com/photos/answer/6128850?hl=en&co=GENIE.Platform%3DDesktop), [Snapseed Help: Using the Histogram](https://support.google.com/snapseed/answer/6155548?hl=en) | verified |
| F15 | iPhone Photos editor: open the photo, tap Edit, then Adjust, swipe along the row of tools, tap one and drag its slider; the ring around each button shows how far it has moved, and tapping the button compares with the original. Controls named by Apple's page in a search summary: Exposure, Brilliance, Highlights; IPS (iOS 13 article, no date) lists Exposure, Brilliance, Highlights, Shadows, Contrast, Brightness and Black Point. | iPhone | [Apple Support: Edit photos and videos on iPhone](https://support.apple.com/guide/iphone/edit-photos-and-videos-iphb08064d57/ios) (body not readable; search summary only), [iPhone Photography School: edit with Photos](https://iphonephotographyschool.com/how-to-edit-photos-on-iphone/) | single-source |
| F16 | What the Light controls do (Apple, Photos on Mac, same names): Exposure lightens or darkens the whole image; Brilliance brightens dark areas, pulls in highlights and adds contrast, without adding saturation; Highlights adjusts detail in the brightest areas; Shadows in the darkest; Brightness is overall brightness; Contrast is the difference between light and dark; Black Point as in F14. IPS agrees for iPhone. Double-clicking a slider resets it on Mac. | iPhone (definitions from the Mac guide) | [Apple Support: Photos on Mac, Adjust light](https://support.apple.com/guide/photos/pht806aea6a6/mac), [iPhone Photography School: edit with Photos](https://iphonephotographyschool.com/how-to-edit-photos-on-iphone/) | verified |
| F17 | IPS says Exposure acts more on highlights than shadows, Brightness more on shadows and midtones (a gentler Exposure), and that lowering Contrast rarely helps while Brilliance often looks better than raising Contrast. Apple does not say any of this. | iPhone | [iPhone Photography School: edit with Photos](https://iphonephotographyschool.com/how-to-edit-photos-on-iphone/) | single-source |
| F18 | Photos has a one-tap automatic fix with a strength slider; afterwards you can fine-tune each tool it moved. IPS (iOS 13) calls it Auto; a search summary of Apple's iPhone page calls it Enhance; the Mac guide has an Auto button above the Light slider. The current iPhone label is not confirmed. | iPhone | [iPhone Photography School: edit with Photos](https://iphonephotographyschool.com/how-to-edit-photos-on-iphone/), [Apple Support: Photos on Mac, Adjust light](https://support.apple.com/guide/photos/pht806aea6a6/mac) | single-source (exists); current label: verification required |
| F19 | iPhone edits are non-destructive. While editing, Undo and Redo sit at the top and tapping the photo compares with the original. After saving, open the photo, tap More, choose Revert to Original (IPS iOS 13: Edit, then Revert, then Revert To Original). | iPhone | [Apple Support: Undo and revert photo edits on iPhone](https://support.apple.com/guide/iphone/undo-and-revert-photo-edits-iph2413db0ab/ios) (body not readable; search summary), [iPhone Photography School: edit with Photos](https://iphonephotographyschool.com/how-to-edit-photos-on-iphone/) | verified |
| F20 | Whether the iPhone Photos editor shows a histogram: no Apple iPhone page and no IPS page read mentions one, but silence is not proof. Photos on Mac has a histogram only inside its Levels tool. Do not write "iPhone Photos has no histogram". | iPhone | [Apple Support: Photos on Mac, Levels](https://support.apple.com/guide/photos/pht362f9034f/mac), [iPhone Photography School: edit with Photos](https://iphonephotographyschool.com/how-to-edit-photos-on-iphone/) (silent) | verification required |
| F21 | The iPhone 18 Pro and 18 Pro Max Camera app shows a histogram (Pro controls). Other iPhones: not confirmed. Reuse of [colour/white-balance.md](../colour/white-balance.md) F25. | iPhone (18 Pro and 18 Pro Max only) | [Apple Newsroom: iPhone 18 Pro](https://www.apple.com/newsroom/2026/09/apple-debuts-iphone-18-pro-and-iphone-18-pro-max/) | verified |
| F22 | Google Photos editor on Android: Edit, then Adjust lists HDR effect, Portrait light, Brightness, Contrast, Saturation, Warmth "and more". White point, Black point, Highlights and Shadows are not on the page body read. | Android (Google Photos) | [Google Photos Help: edit photos (Android)](https://support.google.com/photos/answer/6128850?hl=en&co=GENIE.Platform%3DAndroid) | verified |
| F23 | Google Photos on the computer lists Brightness, Contrast, White point, Black point, Highlights, Shadows, Saturation, Warmth, Tint, Skin tone, Blue tone, Pop, Vignette and HDR effect, with one-line meanings (see F14). | computer (Google Photos web) | [Google Photos Help: edit photos (computer)](https://support.google.com/photos/answer/6128850?hl=en&co=GENIE.Platform%3DDesktop) | verified |
| F24 | Whether the phone apps (Android, iOS) show White point, Black point, Highlights and Shadows is only supported by a 2022 9to5Google breakdown that does not name a platform. Google Photos on iPhone was not researched. | Android, iPhone | [9to5Google: Google Photos editor tools (2022)](https://9to5google.com/2022/03/23/what-can-google-photos-editor-do-heres-a-basic-editing-tools-breakdown/) | verification required |
| F25 | Google Photos Revert: tap (or click) Edit, then Revert; Cancel undoes one effect while editing; touching and holding the preview compares with the original (Android page). A photo saved as a copy cannot be undone or adjusted. Computer: Edit, Revert, then Save. | Android (Google Photos), computer | [Google Photos Help: edit photos (Android)](https://support.google.com/photos/answer/6128850?hl=en&co=GENIE.Platform%3DAndroid), [Google Photos Help: edit photos (computer)](https://support.google.com/photos/answer/6128850?hl=en&co=GENIE.Platform%3DDesktop) | verified |
| F26 | Neither Google Photos page read mentions a histogram. Do not claim one exists or does not. | Android, computer | [Google Photos Help: edit photos (Android)](https://support.google.com/photos/answer/6128850?hl=en&co=GENIE.Platform%3DAndroid) (silent) | verification required |
| F27 | Snapseed, Google's editor, is listed free on the iOS App Store with no subscriptions, purchases, ads or watermarks, and handles JPG and RAW. The Google Play listing text was seen only in a search summary with no price line. | iPhone (listing); Android | [App Store: Snapseed](https://apps.apple.com/us/app/snapseed-photo-editor/id439438619) | verified (iOS listing); Android price: verification required |
| F28 | Snapseed Tune Image: tapping it applies an automatic tone fix; swiping up or down opens the list, swiping left or right changes the value. Controls: Brightness (whole image), Contrast, Ambiance (a contrast variant balancing light across the image), Shadows, Highlights, plus Saturation and Warmth. The page names no Exposure, White point or Black point control. | phone (Snapseed) | [Snapseed Help: Tune Image](https://support.google.com/snapseed/answer/6157802?hl=en) | verified |
| F29 | Snapseed histogram: tap the histogram icon at the lower left of the main screen, tap the graph to shrink it; it stays visible in Tune Image. Left is shadows (far left pure black), right is highlights (far right pure white). The help page is old (the search tool put it around 2018), so labels may have moved. | phone (Snapseed) | [Snapseed Help: Using the Histogram](https://support.google.com/snapseed/answer/6155548?hl=en) | verified |
| F30 | Snapseed Develop opens for RAW files and offers Exposure, Shadows, Highlights, Contrast, Structure, Temperature and Tint. That is the only place in Snapseed named Exposure on the pages read. | phone (Snapseed, RAW files) | [Snapseed Help: Develop RAW](https://support.google.com/snapseed/answer/6312515?hl=en) | verified |
| F31 | Snapseed edits are a non-destructive stack. Stack Editor icon: Undo (repeatable), Redo, Revert to the unedited image (itself undoable). Saving over the original keeps the editable stack; Export makes a flattened JPEG that cannot be re-edited. The App Store listing also states non-destructive edits with revert. | phone (Snapseed) | [Snapseed Help: Undo, Redo, Revert](https://support.google.com/snapseed/answer/6181627?hl=en) (search summary), [Snapseed Help: Save, Share, Export](https://support.google.com/snapseed/answer/6155519) (search summary), [App Store: Snapseed](https://apps.apple.com/us/app/snapseed-photo-editor/id439438619) | verified |
| F32 | Lightroom mobile shows a histogram on a two-finger tap and has Exposure, Contrast, Highlights, Shadows, Whites and Blacks, and is said to be free for core editing. All of this is from search summaries (Adobe Help HTTP 403, Lightroom Academy title only). Not used as the course's free app. | phone (Lightroom mobile) | [Adobe Help: adjust light in Lightroom mobile](https://helpx.adobe.com/lightroom/mobile/adjust-light-and-color/adjust-light-in-photos.html) (not readable) | verification required |
| F33 | Z30 Retouch menu: G button, then the N (retouch) menu. Steps: choose an item, choose a picture, set options, press J to create the copy. Retouched copies are saved as new files, separate from the original, and marked with an icon. The menu is greyed out with no card or no pictures. In playback, press i and choose Retouch to retouch the picture on screen. | Z30 | [Z30 manual: The retouch menu](https://onlinemanual.nikonimglib.com/z30/en/09-07.html) | verified |
| F34 | Z30 D-Lighting (retouch): G, N retouch menu, D-Lighting, pick a picture, press the multi selector left or right to set the amount (before and after shown side by side), press J to save a copy. Nikon says it brightens shadows and suits dark or backlit pictures. The page gives no amount range and no file-type limits. | Z30 | [Z30 manual: D-Lighting](https://onlinemanual.nikonimglib.com/z30/en/09-07-04.html), [Z30 manual: The retouch menu](https://onlinemanual.nikonimglib.com/z30/en/09-07.html) | verified |
| F35 | Retouch limits on the Z30: most items can be applied to an already retouched copy, but repeated edits may lower quality or fade colours; each item can be used once on a picture (except Trim video); copies from JPEGs keep the original quality and copies from RAW are saved at JPEG fine; copies match the original size except for RAW processing, Trim and Resize. The camera may refuse pictures taken or edited on other devices. | Z30 | [Z30 manual: The retouch menu](https://onlinemanual.nikonimglib.com/z30/en/09-07.html) | verified |
| F36 | Z30 RAW processing: G, N retouch menu, RAW processing, then Select picture(s), Select date or Select folder, choose settings, EXE. Each setting can stay at Original. Settings include Exposure compensation (limited to minus 2 to plus 2 EV), White balance, Set Picture Control, Active D-Lighting, High ISO NR and others. Output is a JPEG copy; the RAW file is unchanged. Only RAW files taken with this Z30 can be chosen. | Z30 | [Z30 manual: RAW processing](https://onlinemanual.nikonimglib.com/z30/en/09-07-01.html) | verified |
| F37 | The Z30 retouch list holds RAW processing, Trim, Resize, D-Lighting, Red-eye correction, Straighten, Distortion control, Perspective control, Monochrome, Overlay pictures and Trim video. None is a contrast, highlights or black point control, so the Z30's in-camera tone fixes are D-Lighting and RAW processing only. | Z30 | [Z30 manual: contents](https://onlinemanual.nikonimglib.com/z30/en/) | verified |
| F38 | Z30 histogram display: live view via DISP only when Custom Setting d6 is On (not shown during multiple exposure with Overlay on); playback pages Highlight display and RGB histogram appear only when ticked under Playback display options (G, playback menu); X zooms the histogram to the visible area; the highlight page marks possibly overexposed areas, is a guide, and must not be called blinking. Reuse [light/dynamic-range-and-hdr.md](../light/dynamic-range-and-hdr.md) F7, F8, F11, F13, F14 and [exposure-camera/metering-and-compensation.md](../exposure-camera/metering-and-compensation.md) F14 to F22. | Z30 | [Z30 manual: The DISP button](https://onlinemanual.nikonimglib.com/z30/en/02-02.html), [Z30 manual: Photo information](https://onlinemanual.nikonimglib.com/z30/en/08-02.html) | verified |
| F39 | Active D-Lighting (a shooting setting, G, photo shooting menu, also in the i menu) is separate from the retouch D-Lighting. Its documented side effects: noise, fog, lines or uneven shading may appear; it does not apply at Hi 1 and Hi 2 ISO. Nikon's RAW processing page lists "Active D-Lighting", not plain D-Lighting. Reuse [light/dynamic-range-and-hdr.md](../light/dynamic-range-and-hdr.md) F18 and F19. | Z30 | [Z30 manual: Active D-Lighting](https://onlinemanual.nikonimglib.com/z30/en/09-03-14.html), [Z30 manual: RAW processing](https://onlinemanual.nikonimglib.com/z30/en/09-07-01.html) | verified |
| F40 | Getting Z30 pictures to a phone for editing: auto upload sends only 2 MP JPEG copies; for full size, download manually in SnapBridge and choose Original format. Reuse [start-here/snapbridge.md](../start-here/snapbridge.md) F12, F14, F15, F16. A 2 MP copy is enough to practise tone edits; keep the Original for anything to print or share large. | Z30 | [Z30 manual: Connect to smart device](https://onlinemanual.nikonimglib.com/z30/en/09-06-26.html), [SnapBridge Help: Downloading Selected Pictures](https://nikonimglib.com/snbr/onlinehelp/en/downloading_selected_pictures_11.html) | verified |
| F41 | Lowering exposure compensation moves the Z30 histogram left; raising it moves it right. This is how a beginner can make a deliberately dark practice shot. Reuse [exposure-camera/metering-and-compensation.md](../exposure-camera/metering-and-compensation.md) F22. | Z30 | [Z30 manual: Photo information](https://onlinemanual.nikonimglib.com/z30/en/08-02.html) | verified |

Counts: 41 rows. verified 27 (F1, F2, F4, F7, F8, F12, F14, F16, F19, F21 to F23, F25, F27 to F31, F33 to F41), single-source 7 (F3,
F5, F10, F13, F15, F17, F18), verification required 7 (F6, F9, F11, F20, F24, F26, F32). F18 and F27 carry a second
label inside the row.

## Resolved items

- Z30 in-camera tone tools (curriculum research need, "D-Lighting" and "NEF processing exposure compensation"): F34,
  F36, F37, tier 1 <https://onlinemanual.nikonimglib.com/z30/en/09-07-04.html> and
  <https://onlinemanual.nikonimglib.com/z30/en/09-07-01.html>. Menu path is G, N (retouch menu) for both.
- Whether Z30 retouch overwrites the original: no, it saves a new file (F33), tier 1
  <https://onlinemanual.nikonimglib.com/z30/en/09-07.html>.
- One free editor with a histogram (Q2 default in the content Blueprint): Snapseed, F27 to F29, tier 1
  <https://support.google.com/snapseed/answer/6155548?hl=en>.
- iOS Photos Light control names and meanings (curriculum research need): F15 to F17. Names for iPhone are not read from
  Apple's iPhone page itself; meanings are tier 1 from Apple's Mac guide
  <https://support.apple.com/guide/photos/pht806aea6a6/mac>.

Not resolved: F6, F9, F11, F20 (iPhone Photos histogram), F24 and F26 (Google Photos on phones), F32, current iPhone
Auto label (F18), Android price of Snapseed (F27).

## Misconceptions

| Beginners think | Why | Actually | Source |
|---|---|---|---|
| I can shoot dark and fix it later with the exposure slider | Editors have an exposure slider and a "recover" feel | Lifting a dark file shows noise, much like a high ISO; the cleaner fix is a better exposure when shooting (F7) | [DPS](https://digital-photography-school.com/salvage-exposed-photo-using-lightroom/), [Envato Tuts+](https://photography.tutsplus.com/articles/what-is-digital-image-noise--cms-24554) |
| The Highlights slider will bring back a blown white sky | The name suggests it works on anything bright | Fully lost bright areas in a JPEG are hard or impossible to restore; RAW gives more room (F5, F6) | [DPS: RAW vs JPEG](https://digital-photography-school.com/raw-vs-jpeg/) |
| A good histogram is a bell in the middle | Textbook pictures and apps show a hill | There is no ideal shape; check the edges for clipping you did not intend (F2) | [DPS](https://digital-photography-school.com/how-to-read-and-use-histograms/), [Snapseed Help](https://support.google.com/snapseed/answer/6155548?hl=en) |
| Raise Contrast to fix a flat photo | Contrast is the obvious word | Black point (or pulling the histogram to both ends) often fixes flatness; too much Contrast crushes shadows and blows highlights (F8, F14, F17) | [Apple Mac guide](https://support.apple.com/guide/photos/pht806aea6a6/mac), [Adobe Express](https://www.adobe.com/express/learn/blog/photo-editing-tips) |
| Exposure and Brightness are the same slider | Both make it lighter | Both are whole-picture, but IPS says Exposure leans on highlights and Brightness on shadows and midtones (F17, single-source) | [IPS](https://iphonephotographyschool.com/how-to-edit-photos-on-iphone/) |
| It looks right on my screen, so it is right | The screen is all they see | Screen brightness varies and most screens are too bright out of the box; check the histogram too (F3, F10) | [DPS: histograms](https://digital-photography-school.com/how-to-read-and-use-histograms/), [DPS: calibration](https://digital-photography-school.com/why-is-monitor-calibration-important-and-how-to-do-it/) |
| Editing ruins my original | Older software overwrote files | Photos, Google Photos (saved in place) and Snapseed keep the original recoverable; a Google Photos copy cannot be undone; the Z30 retouch always writes a new file (F19, F25, F31, F33) | [Apple](https://support.apple.com/guide/iphone/undo-and-revert-photo-edits-iph2413db0ab/ios), [Google Photos Help](https://support.google.com/photos/answer/6128850?hl=en&co=GENIE.Platform%3DAndroid), [Nikon](https://onlinemanual.nikonimglib.com/z30/en/09-07.html) |
| Auto is cheating, or Auto is finished | Either it feels like a shortcut, or it looks fine | Auto is a starting point; each tool it moved can be fine-tuned afterwards (F18) | [IPS](https://iphonephotographyschool.com/how-to-edit-photos-on-iphone/) |
| The Z30's D-Lighting in Retouch and Active D-Lighting are one thing | Same name | One edits a saved picture, the other is a shooting setting with its own limits (F34, F39) | [Z30 manual](https://onlinemanual.nikonimglib.com/z30/en/09-07-01.html) |

## Gear notes

- **Nikon Z30:** Check exposure while shooting with the histogram (DISP, needs d6 On) and after shooting with the
  playback histogram or highlight page (F38). In-camera fixes: Retouch D-Lighting for dark or backlit pictures (F34)
  and RAW processing exposure compensation, minus 2 to plus 2 EV, RAW files only (F36). The Z30 has no in-camera
  contrast or black point control (F37). Keep Nikon's remark that its histogram can differ from editing software (F4).
  To edit on a phone, download the Original size from SnapBridge (F40).
- **iPhone:** Photos, Edit, Adjust, swipe to the tool (F15). Names and meanings in F16; Auto label unconfirmed
  (F18); Revert in F19. No histogram is documented in the Photos editor (F20 says only "not found"); the 18 Pro
  and 18 Pro Max Camera app has one (F21). Use Snapseed for a live histogram (F29). Android gap noted below.
- **Android:** Google Photos Adjust on Android lists Brightness, Contrast, Saturation, Warmth, HDR effect, Portrait
  light and more (F22); White point, Black point, Highlights and Shadows are confirmed on the computer version only
  (F23, F24). Revert is Edit, then Revert (F25). Pixel and Samsung gallery editors were not researched; Samsung Gallery
  is an open gap. Snapseed covers Android too (F28, F29), with the Play Store price unread (F27).
- **Snapseed (phone, free on iOS):** Tune Image has Brightness, Contrast, Ambiance, Shadows and Highlights and no
  Exposure or black point control; the histogram helps instead (F28, F29). Exposure appears for RAW files in Develop
  (F30). For flat photos with no black point control, Snapseed's own advice is to stretch the graph to both ends
  with Tune Image (F14); which slider does that best was not tested.

## Drill feasibility

Lift it: take 3 to 5 of your own too-dark or flat photos and fix them with exposure, highlights, shadows, contrast and
black point, watching the histogram or clipping. Three self-check questions, answerable from the result (suggested, author
inference): (1) Does the histogram now reach both edges without a large pile at either end? (2) Can you see detail in the
brightest and darkest parts you care about? (3) Does the edited photo still look natural next to the original?

- **Z30:** Feasible in 30 to 60 minutes with no purchase. Source of photos: the learner's own earlier dark or flat
  shots; if none, make three or four on purpose with exposure compensation set minus (F41). Edit on a phone after a
  manual SnapBridge download at Original size (F40) with Photos or Snapseed, or on the camera with Retouch D-Lighting
  (F34) for one or two shots. Retouch cannot touch contrast or black point (F37), so it is a supplement.
- **iPhone:** Feasible with Photos only (F15, F16). The histogram part needs Snapseed (free, F27, F29) or the
  learner's own judgement of clipping by eye. Blocker: none; the histogram check is not available in Photos as far as
  sourced (F20).
- **Android:** Feasible with Google Photos for Brightness and Contrast (F22). White point, Black point, Highlights and
  Shadows may not be present on every phone (F24), so Snapseed (F28) is the safer shared tool. Blocker: Samsung
  Gallery and Pixel editor names are unresearched.
- Time: three to five photos at about 5 to 10 minutes each fits. A learner with no dark or flat photos has a
  documented way to make some (F41); no purchase needed.

## Sources

| Source | Tier | Used for (own words) |
|---|---|---|
| [Z30 manual: The retouch menu](https://onlinemanual.nikonimglib.com/z30/en/09-07.html) | 1 manual | How retouch copies work, limits, i-button route (F33, F35) |
| [Z30 manual: D-Lighting](https://onlinemanual.nikonimglib.com/z30/en/09-07-04.html) | 1 manual | Path, preview, brightens shadows (F34) |
| [Z30 manual: RAW processing](https://onlinemanual.nikonimglib.com/z30/en/09-07-01.html) | 1 manual | Steps, settings, plus or minus 2 EV, RAW only (F36, F39) |
| [Z30 manual: contents](https://onlinemanual.nikonimglib.com/z30/en/) | 1 manual | List of retouch items (F37) |
| [Z30 manual: Photo information](https://onlinemanual.nikonimglib.com/z30/en/08-02.html) | 1 manual | Playback histogram, highlight page, differs from software (F4, F38, F41) |
| [Z30 manual: The DISP button](https://onlinemanual.nikonimglib.com/z30/en/02-02.html) | 1 manual | Live histogram condition (F38), from earlier briefs |
| [Z30 manual: Active D-Lighting](https://onlinemanual.nikonimglib.com/z30/en/09-03-14.html) | 1 manual | Shooting-time D-Lighting (F39), from the light brief |
| [Z30 manual: Connect to smart device](https://onlinemanual.nikonimglib.com/z30/en/09-06-26.html) | 1 manual | Auto upload is 2 MP JPEG (F40), from the snapbridge brief |
| [SnapBridge Help: Downloading Selected Pictures](https://nikonimglib.com/snbr/onlinehelp/en/downloading_selected_pictures_11.html) | 1 official help | Original format manual download (F40), from the snapbridge brief |
| [Apple Support: Photos on Mac, Adjust light](https://support.apple.com/guide/photos/pht806aea6a6/mac) | 1 | Definitions of Exposure, Brilliance, Highlights, Shadows, Brightness, Contrast, Black Point, Auto (F12, F14, F16, F18) |
| [Apple Support: Photos on Mac, Levels](https://support.apple.com/guide/photos/pht362f9034f/mac) | 1 | Mac histogram sits in Levels (F20) |
| [Apple Support: Edit photos and videos on iPhone](https://support.apple.com/guide/iphone/edit-photos-and-videos-iphb08064d57/ios) | 1, body unreadable | Path and sliders by search summary only (F15) |
| [Apple Support: Undo and revert photo edits on iPhone](https://support.apple.com/guide/iphone/undo-and-revert-photo-edits-iph2413db0ab/ios) | 1, body unreadable | Undo, Redo, Revert to Original by search summary (F19) |
| [Apple Newsroom: iPhone 18 Pro](https://www.apple.com/newsroom/2026/09/apple-debuts-iphone-18-pro-and-iphone-18-pro-max/) | 1 | Histogram in 18 Pro camera (F21), from the white-balance brief |
| [Google Photos Help: edit photos (Android)](https://support.google.com/photos/answer/6128850?hl=en&co=GENIE.Platform%3DAndroid) | 1 | Adjust list on Android, Revert (F22, F25, F26) |
| [Google Photos Help: edit photos (computer)](https://support.google.com/photos/answer/6128850?hl=en&co=GENIE.Platform%3DDesktop) | 1 | Full Adjust list with White and Black point, revert (F14, F23, F25) |
| [Snapseed Help: Tune Image](https://support.google.com/snapseed/answer/6157802?hl=en) | 1 | Snapseed tone controls (F12, F28) |
| [Snapseed Help: Using the Histogram](https://support.google.com/snapseed/answer/6155548?hl=en) | 1 | Open and read the histogram, stretch to both ends, no ideal shape (F1, F2, F14, F29) |
| [Snapseed Help: Develop RAW](https://support.google.com/snapseed/answer/6312515?hl=en) | 1 | RAW controls incl. Exposure (F30) |
| [Snapseed Help: Undo, Redo, Revert](https://support.google.com/snapseed/answer/6181627?hl=en), [Save, Share, Export](https://support.google.com/snapseed/answer/6155519) | 1, search summary | Stack Editor and Revert, Export flattens (F31) |
| [App Store: Snapseed](https://apps.apple.com/us/app/snapseed-photo-editor/id439438619) | 1 | Free, no subscriptions or ads, JPG and RAW, selective tools (F12, F27, F31) |
| [iPhone Photography School: edit with Photos](https://iphonephotographyschool.com/how-to-edit-photos-on-iphone/) | 2, dated (iOS 13) | iPhone slider list, Exposure versus Brightness, Auto, Revert (F15 to F19) |
| [DPS: histograms](https://digital-photography-school.com/how-to-read-and-use-histograms/) | 2 | Reading, clipping, no ideal shape, screen brightness (F1 to F3) |
| [DPS: RAW vs JPEG](https://digital-photography-school.com/raw-vs-jpeg/) | 2 | JPEG discards data, overexposed sky hard to recover (F5) |
| [DPS: fix overexposed photos](https://digital-photography-school.com/fix-overexposed-photos/) | 2 | Recovery limits, slider order, over-pushing (F5, F8, F13) |
| [DPS: salvage an underexposed photo](https://digital-photography-school.com/salvage-exposed-photo-using-lightroom/) | 2 | Noise when lifting shadows, local tools (F7, F12) |
| [DPS: 5 editing mistakes](https://digital-photography-school.com/5-photo-editing-mistakes-every-beginner-must-avoid/) | 2 | Restraint, overdone HDR look (F8) |
| [DPS: monitor calibration](https://digital-photography-school.com/why-is-monitor-calibration-important-and-how-to-do-it/) | 2 | Screens too bright out of the box, 120 cd/m² target (F10) |
| [Adobe Express: photo editing tips](https://www.adobe.com/express/learn/blog/photo-editing-tips) | 2 | Small changes, contrast limits, compare with original, no halo mention (F8, F9, F13) |
| [Envato Tuts+: digital image noise](https://photography.tutsplus.com/articles/what-is-digital-image-noise--cms-24554) | 2 | Brightening acts like higher ISO (F7), from the ISO brief |
| [9to5Google: Google Photos editor tools (2022)](https://9to5google.com/2022/03/23/what-can-google-photos-editor-do-heres-a-basic-editing-tools-breakdown/) | 2, dated | Lead only for phone slider names (F24) |
| Adobe Help, Lightroom Academy, Photography Life, Adobe Learn RAW vs JPEG | unreadable | Leads only: F6, F11, F32 |

Skipped: Adobe Help pages (HTTP 403), Lightroom Academy (title only), Photography Life (HTTP 402), the Apple iPhone guide
bodies (navigation text only).

## Visuals

Researched 2026-10-16. Licences were read from each Commons file page. Images were not downloaded or viewed; the pair
below is judged from the file pages (description, EXIF, edit software). The reviewer must view both files when placing
them.

| Field | Entry |
|---|---|
| Must show | The same photo before and after a tone fix: a dark, low-detail picture, then the same picture with the tones stretched so shadows and highlights show (F14, F16). |
| Candidates | Three, in the table below. |
| Chosen | Bautsch, `Kuppel.Moschee.unterbelichtet.jpg` (before) and `Kuppel.Moschee.Tonwerte.gespreizt.jpg` (after), both CC0, uploaded as two separate files. Same dome of the Sehitlik Mosque in Berlin, indoors, 12 September 2009, Nikon COOLPIX P5000 (1/60 s approx, f/2.7, ISO 88). English descriptions: "underexposed" and "underexposure corrected". The after file lists Paint.NET as the editing software and "Tonwerte gespreizt" (tonal values spread) in its name, so it is a levels stretch, which matches the black and white point idea in F14, not a highlights or shadows slider. Both 1121 by 584 px. |
| Rejected | See Rejected below. |
| People and brands | none. No person is depicted on either file page (depicts field empty); a mosque interior, not viewed. Camera and software names are in metadata only. |
| Diagram or demo | `histogram-reading` (existing, `src/domains/learning/domain/embeds.ts`): place it after the before and after photos, in the "read the histogram" step. Use `shape: clipped` where the text says a pile at an edge means lost detail (F1, F5). `shape: low-key` fits the dark "before" graph, but its caption says clipped shadows can be part of the look, which suits a creative dark photo more than an underexposed one; the author may prefer `clipped` and describe the before graph in text. Optional, pending embed: `tone-sliders` — one scene with Exposure, Highlights, Shadows, Contrast and Black point sliders and a live histogram; not in the registry, needs a V4-style micro-blueprint. Not required for the lesson. |

**Candidates:**

| # | Source page | Author | Licence on the page | Retrieved |
|---|---|---|---|---|
| 1 | [Kuppel.Moschee.unterbelichtet.jpg](https://commons.wikimedia.org/wiki/File:Kuppel.Moschee.unterbelichtet.jpg) and [Kuppel.Moschee.Tonwerte.gespreizt.jpg](https://commons.wikimedia.org/wiki/File:Kuppel.Moschee.Tonwerte.gespreizt.jpg) (chosen pair) | Bautsch (Commons user) | CC0 1.0 Universal Public Domain Dedication, both pages | 2026-10-16 |
| 2 | [Photo of a tree as overexposed - normal - underexposed.jpg](https://commons.wikimedia.org/wiki/File:Photo_of_a_tree_as_overexposed_-_normal_-_underexposed.jpg) | W.carter | CC0 1.0 | 2026-10-16 |
| 3 | [Comparison - RAW file and after digital development in Lightroom 5.jpg](https://commons.wikimedia.org/wiki/File:Comparison_-_RAW_file_and_after_digital_development_in_Lightroom_5.jpg) | Norbert Nagel | CC BY-SA 3.0 | 2026-10-16 |

**Chosen, record for the credit entries (two photos):**

| Key | Before (underexposed) | After (corrected) |
|---|---|---|
| Direct original-file URL | <https://upload.wikimedia.org/wikipedia/commons/0/06/Kuppel.Moschee.unterbelichtet.jpg> | <https://upload.wikimedia.org/wikipedia/commons/3/39/Kuppel.Moschee.Tonwerte.gespreizt.jpg> |
| Licence enum | `cc0` | `cc0` |
| licence_url | <https://creativecommons.org/publicdomain/zero/1.0/> | <https://creativecommons.org/publicdomain/zero/1.0/> |
| author | Bautsch | Bautsch |
| author_url | <https://commons.wikimedia.org/wiki/User:Bautsch> (the file page gives the link in lower case, `user:Bautsch`; profile page not opened, owner to confirm) | same |
| source_url | <https://commons.wikimedia.org/wiki/File:Kuppel.Moschee.unterbelichtet.jpg> | <https://commons.wikimedia.org/wiki/File:Kuppel.Moschee.Tonwerte.gespreizt.jpg> |
| Proposed file name | `dome-underexposed` (save as `/lessons/editing/dome-underexposed.webp`) | `dome-corrected` (save as `/lessons/editing/dome-corrected.webp`) |
| Modification | resized | resized |
| Size | 1121 x 584 px | 1121 x 584 px |
| Retrieval date | 2026-10-16 | 2026-10-16 |

**Why `modified` is `resized` for both:** the tonal edit was done by the author and published as its own file, so the
credit entry for each file describes only what we did to it (resize and WebP conversion). The `modified` field allows
only `none`, `resized` or `cropped`, so a locally made tonal "after" could not be labelled accurately. That is why two
source files are used and nothing is derived.

**Fallback if the reviewer rejects the pair on sight:** make no derivative. Use only the before file with
`histogram-reading`, or choose `none` for the photo. Do not create an "after" with sharp (for example `.linear(a, b)`,
`.modulate({ brightness })` or `.gamma()`) unless the owner first extends the `modified` enum.

**Caption suggestion (original words):** The same dome indoors, before and after a tone fix: left, underexposed and
murky; right, with the tones stretched so the darkest and brightest parts use the full range. Photo: Bautsch, Wikimedia
Commons, CC0.

**Alt text (draft, to be checked against the images):**

- Before: The inside of a mosque dome, very dark, with the pattern and edges barely visible.
- After: The same mosque dome, now clearly lit, with the pattern, edges and colours easy to see.

**Rejected:**

- Candidate 2 (tree, three exposures): CC0 and clear, but it is one tall composite (1500 by 3050 px) of three camera
  exposures, not an edit; it teaches exposure at capture, not rescuing it after.
- Candidate 3 (Lightroom comparison): shows brightening dark areas and darkening bright areas in a single side-by-side
  image, a very close fit to the lesson, but CC BY-SA 3.0 is not on the ADR 0023 list and the statue scene is also one
  file, so no clean two-file credit.
- Bautsch histogram PNGs (`Histogramm.Kuppel Moschee unterbelichtet.png`, `...Tonwerte gespreizt.png`): CC0 and match
  the pair, but only 272 by 178 px, too small to read. They do confirm the pair's before and after tone change was
  measured on a histogram (descriptions only).
- Unsplash and Pexels: no before and after pair of one photo was identified, and their licences give no right to a
  second, edited file. Not opened.

**Open questions (Visuals):**

- The pair is a 2009 compact-camera interior, 1121 by 584 px, edited in Paint.NET as a levels stretch. Is it dramatic
  enough, and is a mosque interior acceptable for a beginner course? The alternative is `none` plus `histogram-reading`.
- Commons shows the unterbelichtet JPG in file listings dated 2026 and the Tonwerte JPG 2025, while the file histories
  show 2011 uploads (re-upload or metadata edit not explained). Reviewer to re-check licence boxes and history on both
  pages and that the two files really are the same frame.
- `User:Bautsch` was not opened (as in [colour/white-balance.md](../colour/white-balance.md)). Owner to accept as author_url.
- Images were never viewed, so alt text and the claim "stretched tones, no clipped bright areas" are unconfirmed.

## Open questions

- Still verification required: F6 (pure white is unrecoverable, absolute wording), F9 (sliders cause halos), F11
  (phone auto-brightness advice), F20 (iPhone Photos histogram), F24 (Google Photos phone slider names), F26 (Google
  Photos histogram), F32 (Lightroom mobile), F18 current iPhone Auto or Enhance label, F27 Snapseed Android price.
- iOS only: iPhone Photos controls are sourced from the Mac guide, a dated IPS article and search summaries. The owner can
  settle names, Auto label and histogram on a real iPhone running the current iOS.
- Android: Google Photos on Android lists fewer sliders than the web (F22 versus F23); Samsung Gallery and Pixel's own
  editors not researched. Which phones do the friends use?
- Owner: is Snapseed the one free app for the whole course (Q2 default)? It has a histogram but no black point in Tune
  Image (F28, F29); Curves was not researched.
- Wording: "flat photo" is defined here from the histogram not reaching the edges (F14, author inference); the author
  should check it reads right on the real before photo.
- Docs for the owner to carry over: gear note rows on the Z30 retouch menu (F33 to F37) and the histogram rows (F38).

**Orchestrator check (2026-10-16):** both dome files were downloaded (1121 x 584 px each, already under the 1600 px
limit, so `modified: none`) and viewed at full size. The "before" is dark and murky throughout; the "after" shows
bright white plaster, readable gold calligraphy and blue tiles, with no part pushed to a flat white. No person.
