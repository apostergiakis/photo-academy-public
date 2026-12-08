# JPEG vs RAW — research brief

- Lesson: `editing/jpeg-vs-raw` · Device: any · Drill: Same shot, two files* (title pending owner check)
- Researched: 2026-10-16 by content-researcher

## Summary

The lesson teaches that a camera can keep a finished, compressed picture (JPEG), the sensor's fuller data waiting for
development (RAW), or both from one press of the shutter. The one idea: a JPEG is a decision the camera already made
about brightness, colour and detail, while a RAW file leaves more of those decisions for the editor, at the price of a
bigger file that needs a RAW-aware program and often looks less finished at first. The beginner takeaway is practical:
RAW is not "better", it is more room to fix and a bit more work.

The Z30 side is fully sourced from Nikon: seven image quality options, a 12 or 14-bit RAW setting, an in-camera "RAW
processing" step that needs no computer, and the free NX Studio for the desktop. The phone side is split. iPhone has
Apple ProRAW on Pro models only; Pixel and Samsung have their own RAW switches; no source covers other Android brands.
Which free phone editor opens a Z30 NEF file could not be sourced, so the lesson must not promise one (the owner has
since decided how to handle this, see Resolved items). The drill needs a fallback for phones without RAW (see Drill
feasibility).

Source access note: Apple's iPhone User Guide ProRAW page returned only navigation text, so ProRAW facts rest on
Apple's support article 119916 (April 2024), which returned its body. Android Authority and Adobe's helpx pages
returned HTTP 403, and Nikon's NX Studio download-centre details page returned HTTP 404 on two URLs. Nikon USA's NX
Studio page asks for a name, email and country before download; that form was read about, never filled. No login,
purchase or terms acceptance was attempted, and no file was downloaded on purpose.

## Facts

Z30 manual pages are on onlinemanual.nikonimglib.com/z30. "SnapBridge Help" is Nikon's app help at
nikonimglib.com/snbr/onlinehelp. Both are tier 1. Rows for SnapBridge reuse the verified rows F12 to F17 of
[start-here/snapbridge.md](../start-here/snapbridge.md) and were re-fetched here.

| # | Fact (own words) | Device | Source | Confidence |
|---|---|---|---|---|
| F1 | The Z30 records stills as RAW (the spec sheet calls it NEF) at 12 or 14 bit, as JPEG, or as RAW plus JPEG in one shot, where each photo is saved in both formats. | Z30 | [Z30 manual: specifications](https://onlinemanual.nikonimglib.com/z30/en/15-08.html) | verified |
| F2 | The Z30 Image quality list has seven options, named in the manual as: RAW + JPEG fine, RAW + JPEG normal, RAW + JPEG basic, RAW, JPEG fine, JPEG normal, JPEG basic. RAW files end in .nef. No star (★) option appears in this list, so the lesson should not mention one. Path: G button, C photo shooting menu, Image quality. It is also item 3 in the still-image i menu. | Z30 | [Z30 manual: i menu, still images](https://onlinemanual.nikonimglib.com/z30/en/07-02.html), [Z30 manual: Image quality (menu entry)](https://onlinemanual.nikonimglib.com/z30/en/09-03-06.html) | verified |
| F3 | RAW + JPEG shots are two files per photo with the same base name and different extensions. During playback on the camera only the JPEG is shown; the RAW can be viewed only on a computer. Deleting the JPEG copy on the camera also deletes the RAW. | Z30 | [Z30 manual: i menu, still images](https://onlinemanual.nikonimglib.com/z30/en/07-02.html), [Z30 manual: File naming](https://onlinemanual.nikonimglib.com/z30/en/09-03-03.html) | verified |
| F4 | RAW bit depth is a separate setting: G button, C photo shooting menu, RAW recording, then 12-bit or 14-bit. Nikon says 14-bit holds more colour information and makes bigger files. | Z30 | [Z30 manual: RAW recording](https://onlinemanual.nikonimglib.com/z30/en/09-03-08.html) | verified |
| F5 | Whether Z30 NEF files are compressed, and by what method, is not stated on the RAW recording page or the spec page read. Do not say "compressed" or "uncompressed". | Z30 | [Z30 manual: RAW recording](https://onlinemanual.nikonimglib.com/z30/en/09-03-08.html), [Z30 manual: specifications](https://onlinemanual.nikonimglib.com/z30/en/15-08.html) | verification required |
| F6 | JPEG on the Z30 comes in three compression levels: fine (about 1 to 4), normal (about 1 to 8) and basic (about 1 to 16). JPEG image sizes at the default DX 3:2 area are Large 5568 x 3712 (20.7 M), Medium 4176 x 2784 (11.6 M) and Small 2784 x 1856 (5.2 M). The page does not say whether RAW follows the size setting. | Z30 | [Z30 manual: specifications](https://onlinemanual.nikonimglib.com/z30/en/15-08.html) | verified |
| F7 | Set Picture Control (a Nikon colour and contrast look: for example a flat, vivid or monochrome style) is in the photo shooting menu and in the still-image i menu (item 1), and it applies to new photos. The i menu preview lets you see changes before confirming. | Z30 | [Z30 manual: Set Picture Control](https://onlinemanual.nikonimglib.com/z30/en/09-03-11.html), [Z30 manual: i menu, still images](https://onlinemanual.nikonimglib.com/z30/en/07-02.html) | verified |
| F8 | The Z30 manual says RAW processing, in the camera or in NX Studio, can change exposure compensation, white balance and Picture Controls after the shot. The pages read do not say how a Picture Control is stored with a RAW file, so "Picture Controls are recorded in RAW" is not sourced; say only that they can be changed later. | Z30 | [Z30 manual: i menu, still images](https://onlinemanual.nikonimglib.com/z30/en/07-02.html) | verification required |
| F9 | In-camera RAW processing on the Z30 makes JPEG copies from RAW pictures taken with this camera. Path: G button, N retouch menu, RAW processing, press the right of the multi selector. Pick pictures (Select picture(s), Select date or Select folder), choose the settings, highlight EXE and press J. A preview shows the settings in effect when the shot was taken, and Original keeps them. Settings you can change: image quality and size, white balance, exposure compensation (only minus 2 to plus 2 EV), Set Picture Control, high ISO noise reduction, colour space, vignette control, Active D-Lighting and diffraction compensation. All pictures in one batch get the same settings. RAW from other cameras and non-RAW files cannot be picked. The menu item is called "RAW processing", not "NEF (RAW) processing". | Z30 | [Z30 manual: RAW processing](https://onlinemanual.nikonimglib.com/z30/en/09-07-01.html), [Z30 manual: Reset video recording menu page, retouch menu index](https://onlinemanual.nikonimglib.com/z30/en/09-04-01.html) | verified |
| F10 | RAW processing leaves the original RAW data unchanged: it writes a new JPEG copy. The Retouch menu list (RAW processing, Trim, Resize, D-Lighting, Red-eye correction, Straighten, Distortion control, Perspective control, Monochrome, Overlay pictures, Trim video) has no exposure or white balance item for an existing JPEG; that control belongs to RAW processing. | Z30 | [Z30 manual: i menu, still images](https://onlinemanual.nikonimglib.com/z30/en/07-02.html), [Z30 manual: retouch menu index](https://onlinemanual.nikonimglib.com/z30/en/09-04-01.html) | verified |
| F11 | NX Studio is Nikon's free software for Mac and Windows to view and edit pictures. It opens RAW (.nef and .nrw), JPEG and TIFF. The NX Studio 1.10.1 download page lists the Z30 among supported cameras. The Nikon USA page says the free download needs a name, email and country first, and that some functions need an internet connection. NX Studio is a computer program; there is no phone version in these sources. | Z30 | [Nikon USA: NX Studio](https://www.nikonusa.com/content/nx-studio), [Nikon Download Center: NX Studio 1.10.1](https://downloadcenter.nikonimglib.com/en/download/sw/275.html), [NX Studio Help: Supported Formats](https://nikonimglib.com/nxstdo/onlinehelp/en/supported_formats_4.html) | verified |
| F12 | NX Studio's white balance tool works only on RAW pictures and merged pixel-shift pictures; JPEG is not listed. Same row as F17 in [colour/white-balance.md](../colour/white-balance.md), whose open Z30 compatibility question F11 now settles. | Z30 | [NX Studio Help: white balance tool](https://nikonimglib.com/nxstdo/onlinehelp/en/the_white_balance_tool_25.html) | verified |
| F13 | NX Studio 1.10.1 runs on 64-bit Windows 11 (pre-installed editions only) and macOS Ventura 13, Sonoma 14, Sequoia 15 or Tahoe 26. Nikon's Z 30 download page also lists version 1.11.0 dated 2026-10-14; its supported-camera list was not read. Check Nikon's page before telling a learner a version. | Z30 | [Nikon Download Center: NX Studio 1.10.1](https://downloadcenter.nikonimglib.com/en/download/sw/275.html), [Nikon Download Center: Z 30 downloads](https://downloadcenter.nikonimglib.com/en/products/603/Z_30.html) | verified |
| F14 | SnapBridge auto upload from the camera sends JPEG at 2 megapixels whatever format and size the camera records. This is the camera-menu side (Auto select for upload). | Z30 | [Z30 manual: Connect to smart device](https://onlinemanual.nikonimglib.com/z30/en/09-06-26.html) | verified |
| F15 | SnapBridge auto download never sends RAW (NEF/NRW), TIFF or video. With RAW + JPEG recording, only the JPEG copy comes across, at 2 MP by default. | Z30 | [SnapBridge Help: Downloading Pictures as They Are Taken](https://nikonimglib.com/snbr/onlinehelp/en/downloading_pictures_as_they_are_taken_10.html) | verified |
| F16 | RAW reaches the phone only by manual download in SnapBridge. If you pick 2 MP for a RAW picture you get a small JPEG copy, not the RAW. Pick Original format for the RAW file itself. RAW files are large and slow to download, and a confirmation may appear for several at once. The Z30 is listed as supporting RAW download, with no 8 MP option. | Z30 | [SnapBridge Help: Downloading Selected Pictures](https://nikonimglib.com/snbr/onlinehelp/en/downloading_selected_pictures_11.html), [SnapBridge Help: Compatible Cameras](https://nikonimglib.com/snbr/onlinehelp/en/compatible_cameras_44.html) (the second page was read in [start-here/snapbridge.md](../start-here/snapbridge.md) F16 and F17, not re-fetched) | verified |
| F17 | Whether a Z30 NEF downloaded by SnapBridge opens in the iPhone Photos app, the Android gallery or Google Photos is not stated in any source read. | iPhone, Android | none found (see F18 to F21 for Snapseed) | verification required |
| F18 | Snapseed's help page for iOS lists the Nikon camera models whose RAW files it edits: the D-series, Coolpix and Nikon 1 models. No Z-series body, including the Z30 and Z50, is on that list, and the page is dated only by a 2026 footer and old iOS notes. It says all .dng files work. So Snapseed on iPhone cannot be promised for Z30 NEF. | iPhone | [Snapseed Help: RAW and Develop](https://support.google.com/snapseed/answer/6312515) | verified |
| F19 | The same Snapseed help page says on Android it edits DNG RAW files on any phone that can capture DNG and on most other recent phones. It names no NEF support for Android. | Android | [Snapseed Help: RAW and Develop](https://support.google.com/snapseed/answer/6312515) | verified |
| F20 | A 9to5Google report (13 July 2026) says Snapseed 4.1 for Android is rolling out with "massively expanded" RAW support. The readable part does not list formats or say whether NEF is included, and no iPhone update is mentioned. Another search result claimed NEF, ARW and other formats; that report was not readable. | Android | [9to5Google: Snapseed guide](https://9to5google.com/guides/snapseed/) | single-source |
| F21 | Snapseed's Develop tool opens automatically for RAW files and also sits under Tools. Adjustments listed: Exposure, Shadows, Highlight, Contrast, Structure, Temperature and Tint (Temperature is cool blue to warm yellow; Tint is green to magenta). | phone (all) | [Snapseed Help: RAW and Develop](https://support.google.com/snapseed/answer/6312515) | verified |
| F22 | Snapseed is free, per the same 9to5Google guide, which says Google made it free after buying it in 2012. A current store page was not read. | phone (all) | [9to5Google: Snapseed guide](https://9to5google.com/guides/snapseed/) | single-source |
| F23 | Whether free Lightroom mobile edits RAW, and what the free plan allows (including presets), could not be read: Adobe's help page returned HTTP 403 and search returned only third-party and seller pages. Do not name Lightroom mobile as a free RAW editor. | phone (all) | [Adobe Lightroom mobile help](https://helpx.adobe.com/lightroom-cc/using/lightroom-mobile-free.html) (HTTP 403, not read) | verification required |
| F24 | Apple ProRAW combines the data of a normal RAW file with Apple's image processing, in the standard DNG format, and gives more room to adjust exposure, colour and white balance. It needs an iPhone 12 Pro or later Pro model (iOS 14.3 or later); 48 MP capture needs iPhone 14 Pro or later Pro. To turn it on: Settings, Camera, Formats, then Apple ProRAW and Resolution Control under Photo Capture. In the Camera app tap the RAW icon, then shoot. File size is about 25 MB at 12 MP and about 75 MB at 48 MP, roughly 10 to 12 times a HEIF or JPEG. It does not work with Live Photos, Portrait mode or video. 48 MP is main camera at 1x only. The page also says RAW Max is Pro only. | iPhone | [Apple Support: About Apple ProRAW](https://support.apple.com/119916) | verified |
| F25 | The Apple ProRAW page is from April 2024 and names iPhone models only up to the 14 and 15 era. The current Pro line-up (iPhone 17 Pro, iPhone 18 Pro per [colour/white-balance.md](../colour/white-balance.md) F25) is not named on any Apple page read, so say "Pro models" and do not list new ones. A line on the same page about choosing a format in the Camera app mentions iPhone 14 and later; it is unclear whether a non-Pro iPhone can shoot ProRAW, so do not say so. | iPhone | [Apple Support: About Apple ProRAW](https://support.apple.com/119916) | verification required |
| F26 | Apple says the Photos app (iOS 14.3 or later, macOS Big Sur 11.1 or later) gives the best experience for ProRAW editing; other apps that support ProRAW or DNG also work. Apps without ProRAW support may show the image differently, and Apple suggests the app's auto-enhance in that case. | iPhone | [Apple Support: About Apple ProRAW](https://support.apple.com/119916) | verified |
| F27 | iPhone's default photo format is a choice at Settings, Camera, Formats: High Efficiency saves HEIF (photos) and HEVC (video); Most Compatible saves JPEG and H.264. The change affects new shots only. Apple says HEIF takes less space than JPEG at the same visual quality. HEIF is a compressed finished picture, not RAW. | iPhone | [Apple Support: Using HEIF or HEVC media](https://support.apple.com/116944) | verified |
| F28 | Pixel Camera can save RAW plus JPEG. Steps: open Camera, Settings (bottom left), More settings, under General options Advanced, switch on RAW/JPEG control; then in photo mode open Settings and switch on RAW + JPEG. The first step is not needed on Pixel 8 Pro. Models and the file type name (DNG) are not stated on either help page. | Android (Pixel) | [Pixel Camera Help: RAW + JPEG](https://support.google.com/pixelcamera/answer/2838995), [Pixel Camera Help: view and edit RAW](https://support.google.com/pixelcamera/answer/9940184) | verified |
| F29 | Which Pixel models have the RAW + JPEG setting, and that the RAW file is a DNG, are not stated by Google on the pages read. | Android (Pixel) | [Pixel Camera Help: RAW + JPEG](https://support.google.com/pixelcamera/answer/2838995) | verification required |
| F30 | In Google Photos a RAW + JPEG pair shows a RAW badge; the JPEG shows first and the second tile is the RAW. RAW files also appear under Library, Raw, are backed up when backup is on, and can be edited with Edit. A default RAW editor can be set. | Android (Pixel) | [Pixel Camera Help: view and edit RAW](https://support.google.com/pixelcamera/answer/9940184) | verified |
| F31 | Samsung Galaxy: the Expert RAW app (free from Galaxy Store, per Samsung) works on Galaxy S20 or later. Every shot saves a JPEG and a 16-bit Linear DNG RAW file; manual ISO, shutter, white balance, exposure and focus are available. Samsung says RAW keeps uncompressed sensor data for more detailed editing. A community report that newer Samsung DNG files fail in some editors is forum-only and not usable. | Android (Samsung) | [Samsung Support (CA): Expert RAW](https://www.samsung.com/ca/support/mobile-devices/professional-photography-with-galaxy-expert-raw-app/) | verified |
| F32 | RAW leaves more room than JPEG to change white balance and exposure after shooting and to recover shadows and highlights, with less grainy noise than lifting a JPEG. Three sources agree: Apple (ProRAW, exposure, colour and white balance), Samsung (more detailed editing) and Adobe (white balance, shadows and highlights). | general | [Apple Support: About Apple ProRAW](https://support.apple.com/119916), [Samsung Support (CA): Expert RAW](https://www.samsung.com/ca/support/mobile-devices/professional-photography-with-galaxy-expert-raw-app/), [Adobe: RAW vs JPEG](https://www.adobe.com/creativecloud/photography/discover/raw-vs-jpeg.html) | verified |
| F33 | A JPEG is the camera's processed, compressed version of the sensor data, so it looks more finished straight from the camera. White balance is fixed in the camera for a JPEG. Recovery of badly exposed areas in a JPEG is limited, so get the exposure right at capture; the camera's highlight indicator helps. The JPEG-side claims come from Adobe only. | general | [Adobe: RAW vs JPEG](https://www.adobe.com/creativecloud/photography/discover/raw-vs-jpeg.html) | single-source |
| F34 | A JPEG is an 8-bit file with a limited tonal range, so pushing shadows or highlights hard can cause visible banding or posterising. Adobe states this; the Z30's 12 or 14-bit RAW (F1) is the comparison. | general | [Adobe: RAW vs JPEG](https://www.adobe.com/creativecloud/photography/discover/raw-vs-jpeg.html) | single-source |
| F35 | Editing RAW in a program such as Lightroom is non-destructive: the original stays untouched and you export a new JPEG, TIFF or DNG. Adobe states this for Lightroom; for Z30 the same holds in camera and NX Studio per F8 and F10 (Nikon wording: RAW processing does not change the original). | general | [Adobe: RAW vs JPEG](https://www.adobe.com/creativecloud/photography/discover/raw-vs-jpeg.html), [Z30 manual: i menu, still images](https://onlinemanual.nikonimglib.com/z30/en/07-02.html) | single-source |
| F36 | RAW files are much bigger than JPEG and use more card and phone storage. Adobe says so without numbers. Z30 file sizes in MB were not found on any Nikon page read; a "two to six times" figure came from third-party search summaries that were not fetched. Use only Apple's ProRAW numbers (F24) and the Nikon JPEG ratios (F6). | general | [Adobe: RAW vs JPEG](https://www.adobe.com/creativecloud/photography/discover/raw-vs-jpeg.html) | single-source (bigger); numbers: verification required |
| F37 | Adobe says RAW files need processing to reach their potential and describes JPEGs as looking finished straight from the camera. It does not use the word "flat". Say "less finished", not "flat". | general | [Adobe: RAW vs JPEG](https://www.adobe.com/creativecloud/photography/discover/raw-vs-jpeg.html) | single-source |
| F38 | Whether Photo Academy's upload accepts a RAW, DNG or HEIC file is not in the docs searched (ADR 0006 describes browser resizing to 1600 px WebP and does not name accepted input types). Owner decision: the lesson makes no claim about upload formats. | general | none (internal gap) | verification required |

## Resolved items

- **SnapBridge transfer (Blueprint K9 research need, "JPEG only / reduced size by default?"):** resolved, confirmed and
  re-fetched. Auto transfer is 2 MP JPEG (F14, F15); RAW is never auto-sent; a RAW picked at 2 MP in manual download
  gives a JPEG copy; Original gives the RAW (F16). Tier 1: <https://onlinemanual.nikonimglib.com/z30/en/09-06-26.html>
  and <https://nikonimglib.com/snbr/onlinehelp/en/downloading_selected_pictures_11.html>.
- **Z30 RAW + JPEG settings (Blueprint K9):** F1 to F6. Tier 1:
  <https://onlinemanual.nikonimglib.com/z30/en/07-02.html> and <https://onlinemanual.nikonimglib.com/z30/en/09-03-08.html>.
- **Z30 NEF with NX Studio ([colour/white-balance.md](../colour/white-balance.md) F17 open point):** F11. Tier 1:
  <https://downloadcenter.nikonimglib.com/en/download/sw/275.html> lists the Z30; format support from
  <https://nikonimglib.com/nxstdo/onlinehelp/en/supported_formats_4.html>.
- **iPhone ProRAW is Pro models only (Blueprint K9):** F24, tier 1 <https://support.apple.com/119916> (iPhone 12 Pro
  and later Pro models), with the dated-page limit in F25.
- **Z30 12 or 14-bit RAW and JPEG levels:** F1, F4, F6 (confirms [colour/white-balance.md](../colour/white-balance.md)
  F16).

**Owner decisions (coordinator, 2026-10-16):**

- The course-wide free phone app is Snapseed. The lesson makes no NEF claim for it: the Z30 route feeds Snapseed
  JPEGs (F14 to F16, F21). NX Studio is the free desktop RAW route (F11). In-camera RAW processing is the
  no-computer route and is acceptable (F9). This settles F17, F18, F20 and F23 for authoring: Lightroom mobile is not
  named.
- A no-RAW phone fallback inside the drill is fine, under the same title `Same shot, two files*`.
- No claims about Photo Academy's upload formats. The lesson only says to share or upload the JPEG or HEIF. This
  closes F38 for authoring; it stays unsourced and must not be stated.
- Visuals are part of done: one clipped-highlight photo, chosen in Visuals below, paired with the `histogram-reading`
  clipped embed.

Not resolved (facts still unsourced; the decisions above only tell the author how to avoid them): F5 NEF compression,
F8 Picture Control stored in RAW, F17 Z30 NEF on a phone, F23 Lightroom mobile, F25 current ProRAW model list, F29 Pixel
models and DNG, F36 file sizes, F38 Photo Academy upload formats. Blueprint "which free editor supports presets": not
resolved here (Snapseed's Develop tool is sourced in F21, but presets or looks were not researched); it belongs to the
editing-workflow and colour-grading briefs.

## Misconceptions

| Beginners think | Why | Actually | Source |
|---|---|---|---|
| "RAW looks better straight out of camera." | RAW sounds like the high-quality option. | A JPEG has been processed by the camera and looks finished; a RAW file needs processing to reach its potential. RAW's gain is room to edit, not a nicer first look (F33, F37). | [Adobe: RAW vs JPEG](https://www.adobe.com/creativecloud/photography/discover/raw-vs-jpeg.html) |
| "RAW is always better." | More data feels like a free win. | RAW files are bigger, need a RAW-aware program and more storage, and SnapBridge will not send them by itself; for a quick share a JPEG is ready (F16, F33, F36). For a well-exposed shot with little editing the gap is small, per Adobe. | [Adobe: RAW vs JPEG](https://www.adobe.com/creativecloud/photography/discover/raw-vs-jpeg.html), [SnapBridge Help](https://nikonimglib.com/snbr/onlinehelp/en/downloading_pictures_as_they_are_taken_10.html) |
| "SnapBridge copies my RAW files to the phone." | The app advertises automatic transfer. | Auto transfer is a 2 MP JPEG and never RAW; RAW needs a manual download at Original size, and a RAW picked at 2 MP arrives as a JPEG copy (F14 to F16). | [Z30 manual](https://onlinemanual.nikonimglib.com/z30/en/09-06-26.html), [SnapBridge Help](https://nikonimglib.com/snbr/onlinehelp/en/downloading_selected_pictures_11.html) |
| "My phone shoots RAW because it has a good camera." | Phones feel like cameras. | iPhone ProRAW is on Pro models and must be switched on; Pixel needs a RAW + JPEG switch; Samsung uses the Expert RAW app. No source covers other brands (F24, F28, F31). | [Apple Support](https://support.apple.com/119916), [Pixel Camera Help](https://support.google.com/pixelcamera/answer/2838995), [Samsung Support](https://www.samsung.com/ca/support/mobile-devices/professional-photography-with-galaxy-expert-raw-app/) |
| "A HEIC or HEIF photo from my iPhone is RAW." | It is a different file type from the usual JPEG. | HEIF is a compressed, finished format that saves space; ProRAW is a separate DNG option (F24, F27). | [Apple Support: HEIF](https://support.apple.com/116944), [Apple Support: ProRAW](https://support.apple.com/119916) |
| "I can fix a white balance miss in a JPEG as easily as in RAW." | Editors show colour sliders for both. | JPEG white balance is fixed in camera and gives less room; NX Studio's white balance tool is for RAW only (F12, F33). | [NX Studio Help](https://nikonimglib.com/nxstdo/onlinehelp/en/the_white_balance_tool_25.html), [Adobe](https://www.adobe.com/creativecloud/photography/discover/raw-vs-jpeg.html) |
| "RAW saves me from any exposure mistake." | Recovery tools sound magic. | RAW gives more room, not unlimited room; a fully blown highlight has no detail to bring back, and Adobe says JPEG recovery is limited so get exposure right at capture (F32, F33). The "fully blown has no data" idea is author inference from the histogram diagram. | [Adobe](https://www.adobe.com/creativecloud/photography/discover/raw-vs-jpeg.html) |

## Gear notes

- **Nikon Z30:** Set it in G, C photo shooting menu, Image quality, or in the i menu (F2). For the drill choose RAW +
  JPEG fine (two files per shot, F3). RAW bit depth: RAW recording, 12-bit or 14-bit; leave it at the camera's
  setting unless the owner wants it taught (F4; the default is not sourced). The camera shows only the JPEG on
  playback (F3). To process a RAW without a computer: G, N retouch menu, RAW processing (F9). To open the NEF on a
  computer: NX Studio (F11). Do not claim a phone app opens Z30 NEF (F17, F18, F23). Do not mention star options
  (F2). Picture Control note: it applies to new shots and can be changed later in RAW processing (F7, F8).
- **iPhone:** Pro models only for ProRAW: Settings, Camera, Formats, Apple ProRAW and Resolution Control, then the
  RAW icon in Camera (F24). Files are about 25 MB (12 MP). Photos edits ProRAW (F26). Default HEIF versus JPEG
  switch (F27). Android gap below. iPhones without ProRAW shoot HEIF or JPEG only; the fallback drill applies.
- **Android:** Pixel: RAW/JPEG control then RAW + JPEG (F28, F30); models not sourced (F29). Samsung: Expert RAW app,
  S20 or later (F31). Other brands: not researched. Where RAW is missing the fallback applies.

## Drill feasibility

Same shot, two files: shoot one scene as two files, apply the same edit to both and compare highlights, shadows and
white balance. Suggested shape for the author (owner decisions applied: Snapseed as the phone editor, in-camera RAW
processing accepted, a no-RAW fallback inside the drill):

- **Z30 (about 45 minutes, no purchase if a computer is available):** Pick a scene with a bright sky or window and a
  shaded area. Set Image quality to RAW + JPEG fine (F2) and take two frames. Route A, with a computer: copy the
  card over USB or a reader (F11, and [start-here/snapbridge.md](../start-here/snapbridge.md) F29), open both files
  in NX Studio and push the same changes (darker highlights, lighter shadows, warmer white balance). NX Studio's white
  balance tool is RAW only (F12), so the JPEG will not match on that control; that difference is itself the
  finding. Which NX Studio controls work on a JPEG beyond the white balance tool was not researched. Route B, no
  computer (accepted by the owner): use in-camera RAW processing (F9) to make one JPEG from the RAW with a different
  exposure compensation or white balance, and compare it with the camera's own JPEG; this shows what RAW lets you
  redo but cannot be repeated on the JPEG in camera (F10). Blocker: no computer for Route A; Route B limits the edit
  to plus or minus 2 EV exposure and the F9 list. If the learner wants the edit on a phone, SnapBridge brings JPEGs
  across (F14 to F16) and Snapseed edits them (F21); no NEF claim.
- **iPhone Pro (about 45 minutes):** Turn on ProRAW (F24), shoot the same scene in ProRAW and in normal HEIF or JPEG,
  open both in Photos, push the same edit with the same sliders (F26). Photos' exact slider names on current iOS were
  not confirmed (see [colour/white-balance.md](../colour/white-balance.md) F30), so write the edit as "darken
  highlights, lift shadows, warm the colour" and tell learners to find their own sliders. Snapseed Develop is an
  alternative for ProRAW because Snapseed opens DNG files (F18).
- **Pixel and Samsung (about 45 minutes):** RAW + JPEG on a Pixel (F28), or Expert RAW on a Galaxy S20 or later (F31),
  then edit both in Snapseed Develop, whose controls are sourced (F19, F21). Models are not fully sourced for Pixel
  (F29); worded "if your camera has the setting".
- **Fallback for a phone without RAW (iPhone non-Pro, other Androids; same title):** the true comparison is not
  possible. Shoot one high-contrast scene as a normal JPEG or HEIF, then push one edit very hard (shadows up,
  highlights down, warmth up) in the Photos app or Snapseed (F21) and note where detail turns grey, banded or noisy;
  compare with a second frame shot slightly darker, if the camera app allows exposure lock (see
  [exposure-phone/exposure-lock.md](../exposure-phone/exposure-lock.md)). This shows what a JPEG can and cannot take
  (F33, F34) without claiming it is RAW.
- **Self-check questions the photos can answer (suggestions):** In which file did the bright area keep more detail
  after you darkened it? In which file did one white balance change move colour further, or leave a visible band or
  patch? Which file looked better before any editing, and which gave more room after? All three are answerable by
  looking at the two photos (the fallback version: which area lost detail first, and did the darker frame keep the
  bright part?).
- **Time:** 30 to 60 minutes fits one scene and one edit per file. Daylight indoors by a window is enough. No
  tripod, no purchase. The learner needs a RAW-capable path (computer, Route B, or a Pro iPhone, Pixel or Galaxy) for
  the real comparison; the fallback needs none.

## Sources

| Source | Tier | Used for (own words) |
|---|---|---|
| [Z30 manual: specifications](https://onlinemanual.nikonimglib.com/z30/en/15-08.html) | 1 manual | Formats, bit depth, JPEG levels and image sizes (F1, F6) |
| [Z30 manual: i menu, still images](https://onlinemanual.nikonimglib.com/z30/en/07-02.html) | 1 manual | Image quality options, RAW + JPEG behaviour, RAW processing wording (F2, F3, F8, F10) |
| [Z30 manual: Image quality (menu entry)](https://onlinemanual.nikonimglib.com/z30/en/09-03-06.html) | 1 manual | Menu path only (F2) |
| [Z30 manual: File naming](https://onlinemanual.nikonimglib.com/z30/en/09-03-03.html) | 1 manual | RAW + JPEG pair shares a name (F3) |
| [Z30 manual: RAW recording](https://onlinemanual.nikonimglib.com/z30/en/09-03-08.html) | 1 manual | 12 or 14-bit choice and path (F4) |
| [Z30 manual: Set Picture Control](https://onlinemanual.nikonimglib.com/z30/en/09-03-11.html) | 1 manual | Picture Control placement and use (F7) |
| [Z30 manual: RAW processing](https://onlinemanual.nikonimglib.com/z30/en/09-07-01.html) | 1 manual | In-camera RAW to JPEG steps, settings, limits (F9) |
| [Z30 manual: retouch menu index](https://onlinemanual.nikonimglib.com/z30/en/09-04-01.html) | 1 manual | The retouch menu item list (F9, F10) |
| [Z30 manual: Connect to smart device](https://onlinemanual.nikonimglib.com/z30/en/09-06-26.html) | 1 manual | Auto upload is 2 MP JPEG (F14) |
| [SnapBridge Help: Downloading Pictures as They Are Taken](https://nikonimglib.com/snbr/onlinehelp/en/downloading_pictures_as_they_are_taken_10.html) | 1 official help | No RAW in auto download; RAW + JPEG sends the JPEG (F15) |
| [SnapBridge Help: Downloading Selected Pictures](https://nikonimglib.com/snbr/onlinehelp/en/downloading_selected_pictures_11.html) | 1 official help | Manual RAW download, 2 MP gives a copy, Original gives RAW (F16) |
| [Nikon USA: NX Studio](https://www.nikonusa.com/content/nx-studio) | 1 | Free, formats, registration form, internet need (F11) |
| [Nikon Download Center: NX Studio 1.10.1](https://downloadcenter.nikonimglib.com/en/download/sw/275.html) | 1 | Z30 in the supported camera list; OS (F11, F13) |
| [Nikon Download Center: Z 30 downloads](https://downloadcenter.nikonimglib.com/en/products/603/Z_30.html) | 1 | NX Studio 1.11.0 dated 2026-10-14 (F13) |
| [NX Studio Help: Supported Formats](https://nikonimglib.com/nxstdo/onlinehelp/en/supported_formats_4.html) | 1 official help | NEF, JPEG, TIFF support (F11) |
| [NX Studio Help: white balance tool](https://nikonimglib.com/nxstdo/onlinehelp/en/the_white_balance_tool_25.html) | 1 official help | White balance tool is RAW only (F12) |
| [Apple Support: About Apple ProRAW](https://support.apple.com/119916) | 1 | Models, switch-on path, sizes, limits, editing (F24 to F26, F32) |
| [Apple Support: Using HEIF or HEVC media](https://support.apple.com/116944) | 1 | High Efficiency versus Most Compatible (F27) |
| [Pixel Camera Help: RAW + JPEG](https://support.google.com/pixelcamera/answer/2838995) | 1 | Steps to switch on RAW + JPEG (F28, F29) |
| [Pixel Camera Help: view and edit RAW](https://support.google.com/pixelcamera/answer/9940184) | 1 | RAW badge, Library, Raw, editing in Google Photos (F28, F30) |
| [Samsung Support (CA): Expert RAW](https://www.samsung.com/ca/support/mobile-devices/professional-photography-with-galaxy-expert-raw-app/) | 1 | Expert RAW models, JPEG + DNG output (F31, F32) |
| [Snapseed Help: RAW and Develop](https://support.google.com/snapseed/answer/6312515) | 1 | Platforms and cameras for RAW, Develop controls (F18, F19, F21) |
| [9to5Google: Snapseed guide](https://9to5google.com/guides/snapseed/) | 2 | Snapseed 4.1 Android RAW report, free (F20, F22) |
| [Adobe: RAW vs JPEG](https://www.adobe.com/creativecloud/photography/discover/raw-vs-jpeg.html) | 2 | Editing room, JPEG processed in camera, 8-bit banding, non-destructive, storage (F32 to F37) |
| [Unsplash: open blinds of window against sun rays](https://unsplash.com/photos/open-blinds-of-window-against-sun-rays-qhwrPYmQ8YY) | 1 photo page | Chosen visual: author, licence, camera, date (Visuals) |
| [start-here/snapbridge.md](../start-here/snapbridge.md) | internal brief | SnapBridge rows reused and re-confirmed (F14 to F16) |
| [colour/white-balance.md](../colour/white-balance.md) | internal brief | NX Studio RAW-only tool, iPhone Photos note (F12) |

Skipped (could not be read): Adobe helpx Lightroom mobile page (HTTP 403), Android Authority Snapseed article (HTTP
403), Apple iPhone User Guide ProRAW page (body not returned), Nikon download-centre sw/263 and products/562 pages
(HTTP 404), a Nikon NX Studio page on nikon.com (HTTP 404). Not opened as tier 4: a RawTherapee forum thread about
Samsung DNG files.

## Visuals

Researched 2026-10-16, revised the same day after the coordinator asked for one clipped-highlight photo. Licences were
read from each file page. Nothing was downloaded on purpose. The chosen photo and the Pexels candidate were viewed as
1000 px and 800 px copies that the fetch tool cached outside the repo (in the Claude tool-results folder); they are not
in the repo.

| Field | Content |
|---|---|
| Must show | A bright window in a dark room where the brightest part is pure white with no detail, so a finished JPEG cannot bring that detail back (F33). Paired with the `histogram-reading` clipped diagram. |
| Candidates | Four, in the table below. |
| Chosen | Unsplash, "open blinds of window against sun rays" by Safa. Viewed: a dark room, a window whose sky and sun are blown to plain white with a strong orange sun flare around it, a small strip of blue sky above, a beaded curtain trim. No person, text or logo. Camera shown on the page: Sony E2303 (a phone). Published 16 August 2018. Caveat for the author: the picture has a heavy dark vignette, strong warm flare and punchy colour, so it looks edited. It proves the idea of clipped white, but the caption must not call it an unedited camera JPEG, and must not claim it was shot RAW or JPEG. The page does not state exposure settings or dimensions. |
| Rejected | See Rejected below. |
| People and brands | none. No person, no logo, no readable text. |
| Diagram or demo | Existing: `histogram-reading` with `shape: clipped` (diagram, in `src/domains/learning/domain/embeds.ts`; the enum is clipped, high-key, low-key, default clipped). Place it right after the photo: a spike at the right edge means no highlight detail was recorded. "Clipped means nothing left to recover in a JPEG" is author inference from F33 and the diagram. The registry has no RAW-versus-JPEG diagram, and the drill's own photos are the real comparison. |

**Candidates:**

| # | Source page | Author | Licence on the page | Retrieved |
|---|---|---|---|---|
| 1 | [open blinds of window against sun rays](https://unsplash.com/photos/open-blinds-of-window-against-sun-rays-qhwrPYmQ8YY) (chosen) | Safa (@safabeyfendi) | Free to use under the Unsplash License; not marked Unsplash+ | 2026-10-16 |
| 2 | [Overexposed photograph of a window](https://www.pexels.com/photo/overexposed-photograph-of-a-window-13742248/) | Casey Britton | Pexels licence (page shows "Free"; terms not on the page) | 2026-10-16 |
| 3 | [Image overexposure and blown parts.jpg](https://commons.wikimedia.org/wiki/File:Image_overexposure_and_blown_parts.jpg) | Kreuzschnabel | CC BY-SA 3.0 (also GFDL and Free Art) | 2026-10-16 |
| 4 | [Overexposed photo.JPG](https://commons.wikimedia.org/wiki/File:Overexposed_photo.JPG) | Dawid Skalec | CC BY-SA 4.0 | 2026-10-16 |

**Chosen, record for the credit entry (one photo):**

| Key | Value |
|---|---|
| Direct image URL | <https://images.unsplash.com/photo-1534432189786-f47e376dc8c7?fm=jpg&q=80&w=1600&auto=format&fit=crop> (host images.unsplash.com; the page's own link uses the same photo id with w=3000; `./run content:image` resizes to 1600 px) |
| Licence enum | `unsplash` (from `src/domains/learning/domain/content.ts`: unsplash, pexels, cc0, pdm, cc-by-4.0, original) |
| licence_url | <https://unsplash.com/license> |
| author | Safa |
| author_url | <https://unsplash.com/@safabeyfendi> |
| source_url | <https://unsplash.com/photos/open-blinds-of-window-against-sun-rays-qhwrPYmQ8YY> |
| Proposed file name | `blown-window` (save as `/lessons/editing/blown-window.webp`) |
| Modification | `resized` |
| Retrieval date | 2026-10-16 |

**Caption suggestion (original words):** A bright window in a dark room. The sky and sun are pure white: the camera
recorded no detail there, and no editor can bring back what was never recorded.

**Alt text:** A dark room with one window; the sky and setting sun in the window are blown to plain white, with an
orange glow around the frame.

**Rejected:**

- Candidate 2 (Pexels, Casey Britton): viewed. It is a film-style light leak: a white and orange wash across the top
  of tall dark window frames with green trees visible in the lower panes. The brightest part is a flare, not a
  clearly blown window against a dark interior, and the room is not obviously dark. Usable as a back-up only.
- Candidate 3 (Commons, Kreuzschnabel): CC BY-SA 3.0, not on the ADR 0023 list. The file name suggests a dog photo;
  the image was not viewed.
- Candidate 4 (Commons, Dawid Skalec): CC BY-SA 4.0, not allowed; subject not stated.
- Earlier in this brief: a RAW versus JPEG pair of the same frame (Commons "Raw vs jpg.jpg", BY-SA 4.0; "Comparison -
  RAW file and after digital development in Lightroom 5.jpg", BY-SA 3.0) was rejected for licence. Searches for a CC0,
  public-domain or CC BY same-frame pair found nothing.
- Other Unsplash leads (K Adams "Sunlight streams through a window with a curtain", Zach Reiner) were not opened. The
  Joshua Earle result is marked Unsplash+, which ADR 0023 excludes.
- Making our own "after" from a source photo is not recommended. The credit `modified` field allows only none,
  resized or cropped, so an edited derivative cannot be credited as such.

**Open questions (Visuals):**

- The photo is a phone shot with a visible vignette and flare. The owner or reviewer should view it at 390 px and
  1440 px and confirm it reads as "blown white window", not as a style effect.
- The Unsplash photo page states neither dimensions nor exposure. Confirm the white area is fully clipped after
  `./run content:image` resizes it (a histogram check).

## Open questions

For the owner:

1. **Photo.** Settled by the coordinator's follow-up: the Unsplash window photo in Visuals. Remaining check: view it
   at phone and laptop width (see Visuals open questions). No same-frame RAW and JPEG pair was found.
2. **Photo Academy upload (F38).** Decided: no claim; the lesson says share or upload the JPEG or HEIF only.
3. **Phone editor for Z30 NEF (F17, F18, F20, F23).** Decided: Snapseed, no NEF claim; the Z30 route is NX Studio
   or in-camera RAW processing. A real-file test (SnapBridge Original into Snapseed or Photos) can still be done in
   the field test, but nothing depends on it.
4. **Drill shape.** Decided: Route B (in-camera RAW processing) is acceptable and the no-RAW phone fallback is in the
   drill under the same title. The title `Same shot, two files*` still needs the owner check.
5. **Which Z30 RAW default.** The default bit depth and the default Image quality setting were not found on pages
   read. The author should say "check your setting".
6. **iOS versus Android.** ProRAW is Pro iPhones only (F24); the Pixel model list and the DNG type are unsourced
   (F29); no other Android brand was researched. Which phones do the friends have (K4b Q4)?
7. **Free editor and presets (Blueprint K9).** Snapseed is the decided app; whether it has presets or looks was not
   researched here and likely belongs to the colour grading brief. Lightroom mobile's free plan (F23) is unread and
   not to be named.
8. **NX Studio.** Nikon asks for name, email and country before download (F11). The lesson should say "free; Nikon
   asks for contact details". Version 1.11.0 (2026-10-14) was not checked for the Z30; F13 rests on 1.10.1.
9. **Repo docs to update (out of my write scope).** None required by this brief; the Blueprint's SnapBridge item
   can be ticked as resolved (F14 to F16), and the colour brief's F17 open point on NX Studio is settled by F11 here.

**Orchestrator check (2026-10-16):** `blown-window.webp` was downloaded (1200 x 1600 px) and viewed at full size. The
window centre and the sky around the sun are a flat white area with no detail; the room is near black with a heavy
vignette and an orange flare. No person, text or logo. Credit `modified: resized`.
