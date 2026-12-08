# Hyperfocal distance — research brief

- Lesson: `genres/hyperfocal-distance` · Device: camera · Drill: Near to far
- Researched: 2026-10-16 by content-researcher

## Summary

The lesson teaches one trick for landscapes with something close and something far: pick the focal length and aperture
first, work out one focus distance (the hyperfocal distance, H) and focus there, so that everything from about half of
H out to the horizon looks acceptably sharp. On the Z30 with the 16-50 at 16 to 24 mm and f/8 to f/11, H is a few
metres (table in F26), small enough to pace out. "Acceptably sharp" is a convention built on a print size and a viewing
distance, not a law of physics, so the far end and the near end are only just sharp, and very small apertures trade the
extra depth for diffraction softness.

The 16-50 lens manual's parts list shows no distance scale (F12) and no Z30 distance readout is sourced (F20), so the
method is practical: put a marker at H, focus on it by hand with magnified view and peaking, shoot, then check both
ends in zoomed playback.

**Source access note.** Cambridge in Colour pages load only through its `cdn.` host, and its hyperfocal page prints no
formula. Canon Europe's hyperfocal page, Photography Life (HTTP 402) and Clifton Cameras (403) could not be fetched;
Canon figures below come from a search-tool excerpt only and carry that caveat. DOFMaster's equations are images the
fetch tool could not read. No login, purchase or terms acceptance was attempted. The formula check against Wikipedia
used only the symbols and the two forms (a formula is a fact; no wording or image was taken).

## Facts

| # | Fact (own words) | Device | Source | Confidence |
|---|---|---|---|---|
| F1 | Hyperfocal distance in millimetres is H = f² / (N × c) + f, where f is the real focal length, N the f-number and c the circle of confusion, all in millimetres. Because f is tiny next to the first term, many sources drop it and use H ≈ f² / (N × c). DOFMaster's course page prints the dropped-term form and its equations page says the approximation is good; the full form with +f is stated in readable text only on Wikipedia (formula cross-check only, nothing copied). DOFMaster's equation images were unreadable, so the full form rests on one readable source. | general | [DOFMaster: the hyperfocal](https://dofmaster.com/courses/basic/photographycourse-39.html), [DOFMaster: depth of field approximations](https://dofmaster.com/equations2.html), [Wikipedia: Hyperfocal distance](https://en.wikipedia.org/wiki/Hyperfocal_distance) | single-source |
| F2 | Focus at H and everything from about H/2 to infinity is acceptably sharp. Focus nearer than H and the distant background softens; focus farther than H and some of the far-side depth is wasted. | general | [Cambridge in Colour: hyperfocal distance](https://cdn.cambridgeincolour.com/tutorials/hyperfocal-distance.htm), [DOFMaster: hyperfocal distance guide](https://dofmaster.com/hyperfocal.html), [Fstoppers: what hyperfocal distance is](https://fstoppers.com/education/what-hyperfocal-distance-and-how-use-it-sharp-landscapes-903077), [DPS: landscape hyperfocal distance](https://digital-photography-school.com/landscape-photography-hyperfocal-distance) | verified |
| F3 | H moves farther away as you zoom in and closer as you stop down, for a fixed circle of confusion. This follows from F1 (f is squared, N sits under the line) and Canon's tutorial says the same in words (read as a search excerpt only). | general | Arithmetic from F1; [Canon Europe: hyperfocal focusing](https://www.canon-europe.com/canon-club/hyperfocal-focusing/) (HTTP 403 on fetch, search excerpt only) | single-source |
| F4 | The circle of confusion is the biggest blur spot that still passes for a point. The size depends on print size and viewing distance: Cambridge in Colour's default is an 8 x 10 inch print seen from about 25 cm, and DOFMaster calls the value a judgement call that has been argued over for decades. Fstoppers adds that the usual 0.030 mm full-frame figure assumes roughly a 10 x 8 inch print and that other formats need other values. | general | [Cambridge in Colour: depth of field](https://cdn.cambridgeincolour.com/tutorials/depth-of-field.htm), [Cambridge in Colour: diffraction](https://cdn.cambridgeincolour.com/tutorials/diffraction-photography.htm), [DOFMaster: hyperfocal distance guide](https://dofmaster.com/hyperfocal.html), [Fstoppers: hyperfocal distance](https://fstoppers.com/education/what-hyperfocal-distance-and-how-use-it-sharp-landscapes-903077) | verified |
| F5 | For APS-C / DX the usual circle of confusion is about 0.02 mm. DOFMaster lists 0.020 mm for Nikon DX DSLRs (its page divides a 0.030 mm full-frame reference by the crop multiplier, so 0.020 is 0.030 / 1.5 by our arithmetic); Cambridge in Colour uses 0.0206 mm in a note for a 1.6x crop camera; Canon's tutorial gives 0.019 mm for its APS-C bodies (search excerpt only). The Z30 is not in DOFMaster's list (it stops at older models), so applying 0.02 mm to the Z30 is our reading: same DX format. It is a convention for modest prints and screens, not a law. | Z30 (DX), general | [DOFMaster: digital camera circle of confusion](https://www.dofmaster.com/digital_coc.html), [Cambridge in Colour: depth of field](https://cdn.cambridgeincolour.com/tutorials/depth-of-field.htm), [Canon Europe: hyperfocal focusing](https://www.canon-europe.com/canon-club/hyperfocal-focusing/) (excerpt only) | verified (range 0.019 to 0.021 mm; Z30 application: author inference) |
| F6 | The standard values were set for modest prints. On a high-resolution file viewed at 100 percent they look optimistic: Fstoppers suggests setting the circle of confusion to about half in an app that allows it, which pushes H farther out, and Cambridge in Colour notes that a pixel-based circle of confusion is the right test for 100 percent screen viewing. | general | [Fstoppers: hyperfocal distance](https://fstoppers.com/education/what-hyperfocal-distance-and-how-use-it-sharp-landscapes-903077), [Cambridge in Colour: diffraction](https://cdn.cambridgeincolour.com/tutorials/diffraction-photography.htm) | verified |
| F7 | The Z30 sensor is 23.5 x 15.7 mm (Nikon DX format) with 20.9 million effective pixels. | Z30 | [Nikon Z30 manual: specifications](https://onlinemanual.nikonimglib.com/z30/en/15-08.html) | verified |
| F8 | Nikon's crop-factor article gives DX about 24 x 16 mm and works out 1.52x (it uses 1.5x in examples); it says the 16-50 acts like a 24-75 mm lens on a DX body. The article's example body is the Z fc but it states the rule for DX. | Z30 (DX) | [Nikon: what is crop factor, DX and FX explained](https://nikon.pt/pt_PT/learn-and-explore/magazine/tips-and-tricks/what-is-crop-factor-and-how-do-i-calculate-it-dx-and-fx-explained) | verified |
| F9 | Put the lens's real focal length into the formula, not the full-frame equivalent. | general | [Fstoppers: hyperfocal distance](https://fstoppers.com/education/what-hyperfocal-distance-and-how-use-it-sharp-landscapes-903077), symbol definitions in [DOFMaster: depth of field approximations](https://dofmaster.com/equations2.html) | verified |
| F10 | The NIKKOR Z DX 16-50mm VR is f/3.5 to f/6.3 at its widest opening and f/22 to f/40 at its smallest, with 7 rounded blades. The Blueprint says f/22 to f/38; Nikon's page says f/22 to f/40. Since the widest opening is never narrower than f/6.3 and the smallest never wider than f/22 (derived from the ranges), f/8 and f/11 can be set at every focal length of the zoom. | Z30 | [Nikon: 16-50mm product page](https://imaging.nikon.com/imaging/lineup/lens/z-mount/z_dx_16-50mmf35-63_vr/); same figures as [aperture-and-dof](../exposure-camera/aperture-and-dof.md) F1 | verified (ranges); f/8 and f/11 at every focal length: derived |
| F11 | The 16-50's closest focus, per the lens manual and measured from the focal plane, is about 0.25 m at 16 mm, 0.2 m at 24 mm, 0.23 m at 35 mm and 0.3 m at 50 mm. Nikon's product page quotes only the 0.2 m at 24 mm figure. The product page also describes a control ring that can be assigned to focus, ISO, aperture or exposure compensation. Same figures as [landscape.md](landscape.md) F10 and [street.md](street.md) F32. | Z30 | [NIKKOR Z DX 16-50 lens manual](https://onlinemanual.nikonimglib.com/z50/en/90_technical_notes_12.html) (read 2026-10-17 through a summarising tool); [Nikon: 16-50mm product page](https://imaging.nikon.com/imaging/lineup/lens/z-mount/z_dx_16-50mmf35-63_vr/) | verified (closest focus figures, read through a summarising tool 2026-10-17; control ring); distance scale: see F12 |
| F12 | The parts list in the 16-50 lens manual names a zoom ring, a focal-length scale and mark, a control ring, a mount mark, CPU contacts, caps and the hood. It names no focus-distance scale or window; the focal-length scale is the only scale. Nikon's product page is also silent. The lens itself was not inspected, so the lesson may say "the lens manual lists no distance scale"; it still teaches focusing on a real object. Same statement as [street.md](street.md) F15. | Z30 | [NIKKOR Z DX 16-50 lens manual](https://onlinemanual.nikonimglib.com/z50/en/90_technical_notes_12.html) (read 2026-10-17 through a summarising tool); [Nikon: 16-50mm product page](https://imaging.nikon.com/imaging/lineup/lens/z-mount/z_dx_16-50mmf35-63_vr/) (silent) | verified (manual parts list silent; lens not inspected) |
| F13 | Z30 focus modes are AF-A, AF-S, AF-C and MF (AF-F is video only). Choose the mode from the i menu, from Focus mode in the photo shooting menu, or by holding Fn2 and turning the main command dial (the default). | Z30 | [Nikon Z30 manual: Focus](https://onlinemanual.nikonimglib.com/z30/en/05-01.html), [i menu, still images](https://onlinemanual.nikonimglib.com/z30/en/07-02.html), [Focus mode (photo shooting menu)](https://onlinemanual.nikonimglib.com/z30/en/09-03-25.html) | verified |
| F14 | The i menu opens with the i button. Its default still-image list has 12 items and Focus mode is the last (twelfth). Move with the multi selector, press J to open the options, pick MF and press J. The photo shooting menu route is the G button, the C menu, then Focus mode. | Z30 | [Nikon Z30 manual: the i menu](https://onlinemanual.nikonimglib.com/z30/en/07-01.html), [i menu, still images](https://onlinemanual.nikonimglib.com/z30/en/07-02.html), [Focus mode](https://onlinemanual.nikonimglib.com/z30/en/09-03-25.html) | verified |
| F15 | Manual focus on the Z30: choose MF, place the focus point on the subject, then turn the focus or control ring on the lens until it is sharp. The focus indicator (electronic rangefinder) shows whether focus is on, in front of or behind the subject, and the point turns green when it is on. Press the X button to magnify the view for precision. Touch controls cannot focus in manual mode. | Z30 | [Nikon Z30 manual: Focus](https://onlinemanual.nikonimglib.com/z30/en/05-01.html) | verified |
| F16 | Focus peaking is Custom Setting d8 (G button, Custom Settings menu, d8): Off, or level 1 (low), 2 (standard) or 3 (high sensitivity), with a choice of outline colour. It works in manual focus. A higher level treats a bigger depth of field as in focus, so a high level can flatter a near-miss. The Focus page warns peaking may not appear if the camera cannot find outlines, so check in the shooting display. | Z30 | [Nikon Z30 manual: d8 Focus peaking](https://onlinemanual.nikonimglib.com/z30/en/09-05-30.html), [Focus](https://onlinemanual.nikonimglib.com/z30/en/05-01.html) | verified |
| F17 | Fstoppers warns that focus peaking can give false positives at small apertures and recommends confirming with magnified live view on a distant detail. | general | [Fstoppers: hyperfocal distance](https://fstoppers.com/education/what-hyperfocal-distance-and-how-use-it-sharp-landscapes-903077) | single-source |
| F18 | Z30 playback zoom: in full-frame playback press X (or stretch on screen) to zoom in, up to about 21x for a Large DX image; pan with the multi selector; press W to zoom out; half-press the shutter button or press K to return to shooting. The page does not describe checking focus; it is an inspection tool. | Z30 | [Nikon Z30 manual: playback zoom](https://onlinemanual.nikonimglib.com/z30/en/08-04.html) | verified |
| F19 | Distance measured by the camera is from the focal plane mark on the body, not the lens front. At the few-metre distances here the difference is a few centimetres, so the lesson can ignore it. | Z30 | [Nikon Z30 manual: Focus](https://onlinemanual.nikonimglib.com/z30/en/05-01.html) (mark and 16 mm flange distance); the "ignore it" step is our reading | verified (fact); advice: author inference |
| F20 | The Z30's shooting display lists focus point, focus mode, AF-area mode and tracking but no manual-focus distance readout. Nikon's Z9 and Zf manuals have a manual-focus distance display, so other Z bodies differ. Treat a Z30 readout as not available, but this is the silence of one page. | Z30 | [Nikon Z30 manual: parts of the camera](https://onlinemanual.nikonimglib.com/z30/en/02-01.html) (silent); [Nikon Z9 manual: focus distance display](https://onlinemanual.nikonimglib.com/z9/en/adding_manual_shooting_focus_distance_guid-138c14a8-2b85-f3a4-7c1c-c51d49841bfd_333.html) (search result only) | verification required |
| F21 | Whether the Z30's live view shows the picture at the aperture you set, or wide open, was not found (same gap as [aperture-and-dof](../exposure-camera/aperture-and-dof.md) F13). DOFMaster warns near objects can look soft on a screen that shows the lens wide open, and Amateur Photographer says live view behaviour differs by manufacturer. So the learner judges depth of field on the captured photo, not on live view. | Z30 | [DOFMaster: hyperfocal distance guide](https://dofmaster.com/hyperfocal.html), [Amateur Photographer: mastering hyperfocal distance](https://amateurphotographer.com/technique/camera_skills/mastering-hyperfocal-distance/) | verification required (Z30 behaviour) |
| F22 | Practical method used by three tutorials: choose focal length and aperture, get H from a chart or app, switch to manual focus, focus on something at that distance, then check by magnifying the screen on the nearest and farthest parts. DPS also checks later on a monitor and notes the screen check only catches big mistakes. | general | [Fstoppers: hyperfocal distance](https://fstoppers.com/education/what-hyperfocal-distance-and-how-use-it-sharp-landscapes-903077), [DPS: landscape hyperfocal distance](https://digital-photography-school.com/landscape-photography-hyperfocal-distance), [Amateur Photographer: mastering hyperfocal distance](https://amateurphotographer.com/technique/camera_skills/mastering-hyperfocal-distance/) | verified |
| F23 | With no distance scale the tutorials say to measure or estimate: a tape or laser measure, a pocket rangefinder, a home-made distance card, or known lengths. Measuring is imprecise in the field. | general | [DOFMaster: hyperfocal distance guide](https://dofmaster.com/hyperfocal.html), [DPS: landscape hyperfocal distance](https://digital-photography-school.com/landscape-photography-hyperfocal-distance), [Amateur Photographer: mastering hyperfocal distance](https://amateurphotographer.com/technique/camera_skills/mastering-hyperfocal-distance/) | verified |
| F24 | Errors are lopsided: focusing short of H pulls the far limit off infinity, so when unsure focus a little beyond it. DPS gives a margin trick: work out H for f/8 and shoot at f/11. DOFMaster says to focus slightly beyond and then stop down a stop. | general | [DOFMaster: hyperfocal distance guide](https://dofmaster.com/hyperfocal.html), [Fstoppers: hyperfocal distance](https://fstoppers.com/education/what-hyperfocal-distance-and-how-use-it-sharp-landscapes-903077), [DPS: landscape hyperfocal distance](https://digital-photography-school.com/landscape-photography-hyperfocal-distance) | verified |
| F25 | A simpler rule: focus about a third of the way into the scene. Improve Photography calls it a general guideline; Amateur Photographer calls it a rough starting point that ignores focal length and aperture and fails when something close must stay sharp; DPS calls it well meant but inaccurate; Fstoppers says the one-third split holds at only one distance; Cambridge in Colour calls it rarely optimal. Use it only as a quick approximation. | general | [Improve Photography: where to focus](https://improvephotography.com/769/hyperfocal-distance-wide-angle-lens-depth-of-field/), [Amateur Photographer](https://amateurphotographer.com/technique/camera_skills/mastering-hyperfocal-distance/), [DPS](https://digital-photography-school.com/landscape-photography-hyperfocal-distance), [Fstoppers](https://fstoppers.com/education/what-hyperfocal-distance-and-how-use-it-sharp-landscapes-903077), [Cambridge in Colour](https://cdn.cambridgeincolour.com/tutorials/hyperfocal-distance.htm) | verified |
| F26 | Worked table, our arithmetic from F1 with c = 0.02 mm, rounded to 0.1 m; H/2 is the near limit. The stricter figure uses c = 0.015 mm to show the number is a convention. 16 mm f/8: 16² / (8 x 0.02) + 16 = 1600 + 16 = 1616 mm, so H 1.6 m, near limit 0.8 m (stricter H 2.1 m). 16 mm f/11: 256 / 0.22 + 16 = 1164 + 16 = 1180 mm, H 1.2 m, near 0.6 m (stricter 1.6 m). 24 mm f/8: 576 / 0.16 + 24 = 3600 + 24 = 3624 mm, H 3.6 m, near 1.8 m (stricter 4.8 m). 24 mm f/11: 576 / 0.22 + 24 = 2618 + 24 = 2642 mm, H 2.6 m, near 1.3 m (stricter 3.5 m). 50 mm f/11: 2500 / 0.22 + 50 = 11364 + 50 = 11414 mm, H 11.4 m, near 5.7 m (stricter 15.2 m). Dropping the +f term lowers each H by 16, 24 or 50 mm and changes none of the rounded values above. Sanity check: DPS's own APS-C example (24 mm, f/11, a Canon body) gives about 2.7 m, close to our 2.6 m. | Z30 | Arithmetic from F1, F5, F10; cross-check [DPS: landscape hyperfocal distance](https://digital-photography-school.com/landscape-photography-hyperfocal-distance) | verified (derived; reviewer should recompute) |
| F27 | The Z30 pixel pitch is about 0.0042 mm (23.5 mm / 5568 px). A 0.02 mm circle of confusion is therefore about five pixels wide, which is why a 100 percent zoom on the near or far edge looks soft even when the print would look fine. | Z30 | Arithmetic from F7 and the Large width of 5568 px in [crop-and-straighten](../editing/crop-and-straighten.md) F7 ([Nikon Z30 manual: specifications](https://onlinemanual.nikonimglib.com/z30/en/15-08.html)) | verified (derived) |
| F28 | Hyperfocal focusing does not make the foreground and the horizon equally crisp at pixel level. The far limit sits at the edge of acceptable, so a distant background is only just sharp; DPS adds that sharpness is subjective. | general | [Cambridge in Colour: hyperfocal distance](https://cdn.cambridgeincolour.com/tutorials/hyperfocal-distance.htm), [Fstoppers](https://fstoppers.com/education/what-hyperfocal-distance-and-how-use-it-sharp-landscapes-903077), [DPS](https://digital-photography-school.com/landscape-photography-hyperfocal-distance) | verified |
| F29 | Stopping down adds depth of field but also diffraction. Fstoppers says f/16 and smaller softens the whole picture on many lenses and suggests f/8 to f/11 for most landscapes; DPS says most lenses are sharpest around f/8 to f/11; Amateur Photographer calls about f/11 the usual compromise and says to avoid f/22. Cambridge in Colour says smaller pixels show diffraction at wider apertures than larger ones (its example is about f/11 on an 8 MP Canon), and the Z30 has 20.9 MP, so do not expect the limit to sit later than f/11. An earlier brief records one tutorial putting noticeable diffraction around f/11 on APS-C. | Z30 (DX), general | [Fstoppers](https://fstoppers.com/education/what-hyperfocal-distance-and-how-use-it-sharp-landscapes-903077), [DPS](https://digital-photography-school.com/landscape-photography-hyperfocal-distance), [Amateur Photographer](https://amateurphotographer.com/technique/camera_skills/mastering-hyperfocal-distance/), [Cambridge in Colour: diffraction](https://cdn.cambridgeincolour.com/tutorials/diffraction-photography.htm); [aperture-and-dof](../exposure-camera/aperture-and-dof.md) F23, F24 | verified |
| F30 | The technique is not always the right call. With a strong close foreground, Improve Photography says to focus closer even if the distance softens; with no close foreground, Amateur Photographer says to focus on the main subject. If one frame cannot give enough sharpness, Fstoppers points to focus stacking instead of a smaller aperture (a later lesson). | general | [Improve Photography](https://improvephotography.com/769/hyperfocal-distance-wide-angle-lens-depth-of-field/), [Amateur Photographer](https://amateurphotographer.com/technique/camera_skills/mastering-hyperfocal-distance/), [Fstoppers](https://fstoppers.com/education/what-hyperfocal-distance-and-how-use-it-sharp-landscapes-903077) | single-source each; verified as a set for "not always" |
| F31 | Order of setup follows from the formula: H depends on focal length and f-number, so fix both first, then focus. Changing the zoom or aperture afterwards changes H. Whether the 16-50 shifts its focus when zoomed was not found, so the lesson should say to set zoom first and not to touch it, without claiming the lens drifts. | Z30 | Derived from F1; [DOFMaster: hyperfocal distance guide](https://dofmaster.com/hyperfocal.html) (do not refocus after setting it) | verified (order, derived); lens focus drift: verification required |

## Resolved items

- Z30 manual focus route: F13 to F15, tier 1 <https://onlinemanual.nikonimglib.com/z30/en/05-01.html> (also
  <https://onlinemanual.nikonimglib.com/z30/en/07-02.html> for the i menu item).
- Z30 focus peaking details (levels, colour, MF only): F16, tier 1
  <https://onlinemanual.nikonimglib.com/z30/en/09-05-30.html>. The gear note had only "d8, MF only".
- Z30 playback zoom (the aperture-and-dof brief left it unsourced): F18, tier 1
  <https://onlinemanual.nikonimglib.com/z30/en/08-04.html>.
- Z30 sensor size 23.5 x 15.7 mm and 20.9 MP: F7, tier 1 <https://onlinemanual.nikonimglib.com/z30/en/15-08.html>.
- 16-50 smallest aperture is f/22 to f/40, not f/22 to f/38 as the Blueprint says: F10, tier 1
  <https://imaging.nikon.com/imaging/lineup/lens/z-mount/z_dx_16-50mmf35-63_vr/>.
- The 16-50 has a control ring (Nikon page): F11. Earlier briefs said this was not sourced.
- Whether the 16-50 has a distance scale (was verification required in F12): the lens manual's parts list names none,
  F12, tier 1 <https://onlinemanual.nikonimglib.com/z50/en/90_technical_notes_12.html> (lens not inspected).
- 16-50 closest focus at 16 mm (the product page gave only 24 mm): 0.25 m, F11, tier 1, same URL.

## Misconceptions

| Beginners think | Why | Actually | Source |
|---|---|---|---|
| Focus on the horizon and everything is sharp | "Infinity" sounds like the far end of everything | Focused at infinity, the nearest sharp thing is H away, so the foreground softens; focusing at H keeps about H/2 to infinity (F2) | [Cambridge in Colour](https://cdn.cambridgeincolour.com/tutorials/hyperfocal-distance.htm) |
| Hyperfocal makes everything perfectly sharp | "Everything in focus" sounds absolute | "Acceptably sharp" is judged for a modest print; the edges are only just sharp and look soft at 100 percent (F4, F6, F28) | [Cambridge in Colour](https://cdn.cambridgeincolour.com/tutorials/hyperfocal-distance.htm), [Fstoppers](https://fstoppers.com/education/what-hyperfocal-distance-and-how-use-it-sharp-landscapes-903077) |
| The smallest aperture is best for landscapes | More depth must mean more sharpness | Diffraction softens the picture; f/8 to f/11 is the usual compromise and f/16 and f/22 are the ones to avoid (F29) | [Fstoppers](https://fstoppers.com/education/what-hyperfocal-distance-and-how-use-it-sharp-landscapes-903077), [Amateur Photographer](https://amateurphotographer.com/technique/camera_skills/mastering-hyperfocal-distance/) |
| Focus a third into the scene and you are done | It is easy to remember | It is a rough guess that ignores lens and aperture and fails with a close foreground (F25) | [DPS](https://digital-photography-school.com/landscape-photography-hyperfocal-distance), [Amateur Photographer](https://amateurphotographer.com/technique/camera_skills/mastering-hyperfocal-distance/) |
| One hyperfocal distance works for the whole lens | The lens name is one number | H changes with focal length and aperture; 16 mm f/8 is 1.6 m, 50 mm f/11 is 11.4 m (F3, F26) | Arithmetic from F1 |
| Use the 24 mm "equivalent" in the sum | DX talk is full of equivalents | Use the lens's real focal length; the crop is already in the 0.02 mm figure (F5, F9) | [Fstoppers](https://fstoppers.com/education/what-hyperfocal-distance-and-how-use-it-sharp-landscapes-903077) |
| The sharp zone is a law, 0.02 mm is a fact | Calculators print one tidy number | It is a convention that depends on print size and viewing; a stricter choice moves H farther out (F4 to F6) | [Cambridge in Colour](https://cdn.cambridgeincolour.com/tutorials/depth-of-field.htm) |
| Always use hyperfocal focusing | It sounds like a landscape rule | With no close foreground, focus on the main subject instead (F30) | [Amateur Photographer](https://amateurphotographer.com/technique/camera_skills/mastering-hyperfocal-distance/) |

## Gear notes

- **Nikon Z30:** set the focal length and an aperture of f/8 to f/11 first (F10, F26, F31). Aperture in A mode with the
  sub-command dial ([aperture-and-dof](../exposure-camera/aperture-and-dof.md) F8). Switch to MF through the i menu
  (i button, Focus mode, MF; F14) or the C menu, or hold Fn2 and turn the main command dial (F13). Put the focus point
  on the marker, turn the lens ring, press X to magnify, and watch the focus indicator or peaking (F15, F16). Use
  peaking level 1 or 2; level 3 flags a wide zone as sharp (F16). Check the result in playback with X (F18). The lens
  manual lists no distance scale (F12) and no Z30 distance readout is sourced (F20), so the lesson teaches a measured
  marker. Touch cannot focus in MF (F15). No source says a tripod is needed in daylight at f/8 to f/11.
- **Phone:** the lesson is camera only. No phone fact is sourced, and no phone variant exists for the drill (neither
  iPhone nor Android manual distance control was researched).

## Drill feasibility

Near to far: a scene with something close and something far; focus at the worked-out distance with f/8 to f/11;
check both ends.

- **Z30:** feasible in 30 to 60 minutes outdoors with the kit lens and no purchase. A good setup is 16 mm, f/8: H is
  1.6 m and the near limit 0.8 m (F26), so a foreground object at about 1 m and a far horizon fit one frame. At 24 mm,
  f/8 the numbers are 3.6 m and 1.8 m. Needs a way to measure H (a pace count or a string, our idea; F23 lists tape and
  card as common practice) and a marker to focus on, such as a bag at H.
- **Method per shot:** set zoom and f/8 or f/11, place the marker at H, MF with peaking and X magnify, shoot, zoom into
  the nearest object and the far horizon in playback (F18). Repeat once with focus on the horizon and once on the
  foreground to see the difference (our design).
- **Blockers:** needs a scene with a real foreground and a deep view (a park or trail works). Bright light keeps the
  shutter fast at f/11 handheld (exposure maths is another brief's scope). The Z30 has no sourced distance readout.
- **Phone variant:** none. Camera-only, per the curriculum.
- **Self-check questions answerable from the photo:** is the nearest object sharp when zoomed in; is the far horizon
  sharp; does the marker distance match H for the lens and f-number used. The author writes the three questions.

## Sources

| Source | Tier | Used for (own words) |
|---|---|---|
| [Nikon Z30 manual: Focus](https://onlinemanual.nikonimglib.com/z30/en/05-01.html) | 1 manual | Focus modes, MF steps, X to magnify, rangefinder indicator, peaking note, touch limit, focal plane mark (F13, F15, F16, F19) |
| [Nikon Z30 manual: i menu](https://onlinemanual.nikonimglib.com/z30/en/07-01.html), [still images](https://onlinemanual.nikonimglib.com/z30/en/07-02.html) | 1 manual | i button, Focus mode as item 12, how to pick MF (F14) |
| [Nikon Z30 manual: Focus mode](https://onlinemanual.nikonimglib.com/z30/en/09-03-25.html) | 1 manual | Menu path G, C menu, Focus mode (F13, F14) |
| [Nikon Z30 manual: d8 Focus peaking](https://onlinemanual.nikonimglib.com/z30/en/09-05-30.html) | 1 manual | Peaking levels, MF only, higher level shows more depth as sharp (F16) |
| [Nikon Z30 manual: playback zoom](https://onlinemanual.nikonimglib.com/z30/en/08-04.html) | 1 manual | X zoom, about 21x for Large, pan and exit (F18) |
| [Nikon Z30 manual: parts of the camera](https://onlinemanual.nikonimglib.com/z30/en/02-01.html) | 1 manual | Shooting display lists no MF distance readout (F20) |
| [Nikon Z30 manual: specifications](https://onlinemanual.nikonimglib.com/z30/en/15-08.html) | 1 manual | Sensor 23.5 x 15.7 mm, 20.9 MP (F7, F27) |
| [NIKKOR Z DX 16-50 lens manual](https://onlinemanual.nikonimglib.com/z50/en/90_technical_notes_12.html) | 1 manual (hosted under the Z 50 manual site; the same kit lens) | Parts list with only a focal-length scale and no distance scale; closest focus at 16, 24, 35 and 50 mm, measured from the focal plane (F11, F12) |
| [Nikon: 16-50mm product page](https://imaging.nikon.com/imaging/lineup/lens/z-mount/z_dx_16-50mmf35-63_vr/) | 1 official | Aperture range f/3.5-6.3 and f/22-40, 0.2 m at 24 mm only, control ring, no scale mentioned (F10 to F12) |
| [Nikon: what is crop factor](https://nikon.pt/pt_PT/learn-and-explore/magazine/tips-and-tricks/what-is-crop-factor-and-how-do-i-calculate-it-dx-and-fx-explained) | 1 official | DX is about 24 x 16 mm, factor about 1.5, 16-50 as 24-75 mm (F8) |
| [Cambridge in Colour: hyperfocal distance](https://cdn.cambridgeincolour.com/tutorials/hyperfocal-distance.htm) | 2 tutorial | H/2 to infinity, nearer or farther than H, edge of sharpness, one-third rarely optimal (F2, F25, F28) |
| [Cambridge in Colour: depth of field](https://cdn.cambridgeincolour.com/tutorials/depth-of-field.htm) | 2 tutorial | Circle of confusion depends on print and viewing; 8 x 10 at 25 cm; 0.0206 mm for 1.6x (F4, F5) |
| [Cambridge in Colour: diffraction](https://cdn.cambridgeincolour.com/tutorials/diffraction-photography.htm) | 2 tutorial | Diffraction shows earlier with smaller pixels; 100 percent screen needs a stricter test (F6, F29) |
| [DOFMaster: the hyperfocal](https://dofmaster.com/courses/basic/photographycourse-39.html), [equations](https://dofmaster.com/equations2.html) | 2 tool and course | Formula form and the drop-the-focal-length approximation; units (F1, F9) |
| [DOFMaster: hyperfocal distance guide](https://dofmaster.com/hyperfocal.html) | 2 tutorial | Circle of confusion is a judgement; measure or estimate; err beyond; do not refocus; wide-open screen warning (F4, F21, F23, F24) |
| [DOFMaster: digital camera circle of confusion](https://www.dofmaster.com/digital_coc.html) | 2 tool | 0.020 mm for Nikon DX DSLRs, built from 0.030 mm and the crop multiplier; no Z30 (F5) |
| [Fstoppers: what hyperfocal distance is](https://fstoppers.com/education/what-hyperfocal-distance-and-how-use-it-sharp-landscapes-903077) | 2 tutorial | Use real focal length, stricter circle for high-res, apps, peaking false positives, err long, f/8 to f/11, one-third limits, stacking (F6, F9, F17, F22, F24, F25, F28, F29, F30) |
| [DPS: landscape photography and hyperfocal distance](https://digital-photography-school.com/landscape-photography-hyperfocal-distance) | 2 tutorial | MF at H, zoom the LCD on the nearest part, calculate at f/8 shoot f/11, one-third inaccurate, APS-C example 24 mm f/11 about 2.7 m (F22, F24, F25, F26, F28, F29) |
| [Amateur Photographer: mastering hyperfocal distance](https://amateurphotographer.com/technique/camera_skills/mastering-hyperfocal-distance/) | 2 tutorial | One-third rule limits, around f/11 compromise, skip it without a foreground, live view varies (F21, F22, F25, F29, F30) |
| [Improve Photography: where to focus](https://improvephotography.com/769/hyperfocal-distance-wide-angle-lens-depth-of-field/) | 2 tutorial | One-third rule as a guideline; focus closer for a strong foreground (F25, F30) |
| [Wikipedia: Hyperfocal distance](https://en.wikipedia.org/wiki/Hyperfocal_distance) | reference (CC BY-SA, not adapted) | Cross-check of the two formula forms and symbols only; no wording used (F1) |
| [Canon Europe: hyperfocal focusing](https://www.canon-europe.com/canon-club/hyperfocal-focusing/) | 1 (Canon) via search excerpt | 0.019 mm APS-C, H grows with zoom and shrinks with aperture; page HTTP 403, not read (F3, F5) |
| [aperture-and-dof brief](../exposure-camera/aperture-and-dof.md), [crop-and-straighten brief](../editing/crop-and-straighten.md) | internal | Cited rows: 16-50 aperture range, A mode dial, diffraction on APS-C, Z30 Large width |
| [Photography Life](https://photographylife.com/hyperfocal-distance-explained), [Clifton Cameras](https://cliftoncameras.co.uk/Blog/A-Guide-to-Hyperfocal-Distance) | leads only | HTTP 402 and 403; not read, not used |

## Visuals

Researched 2026-10-16. Commons file pages (raw wikitext) and 1280 px thumbnails of the three candidates were read;
the licence line is from each page's own wikitext. This is not a legal sign-off (ADR 0023).

| Field | Content |
|---|---|
| Must show | A deep-focus landscape where a near object and the far distance both look sharp at a middle aperture, f/11 on an APS-C sensor (F2, F29). |
| Candidates | Three, all by one author: DSCF2833 (18 mm, f/11, pond with a near rock and a far mountain), DSCF2904 (32.9 mm, f/11, stony path from near rocks to a far crest), DSCF1258 (20.5 mm, f/11, peaty ground and pools to far snowy peaks). All Fujifilm X-T1, a 1.5x APS-C camera with the same crop as the Z30. Table below. |
| Chosen | DSCF2833 (pond) and DSCF2904 (stony path). EXIF gives f/11 and a wide-to-normal focal length, and both show nearby detail (the rock in the water; the stones on the path) and far ground (mountain, ridge) at a similar level of sharpness at viewing size. The focus distance is not in EXIF, and we do not know the author used hyperfocal focusing, so the caption must claim only that both ends look sharp at f/11. DSCF2833 is 1/15 s, so it was braced or on a tripod; the lesson need not say so. Two images are one more than needed; the author may use only DSCF2833. |
| Rejected | DSCF1258: the near ground is the weakest part and the scene reads as a flat moor under a distant skyline, less clear than the other two. |
| People and brands | none. No person, no readable text, no logo, no plate in any of the three. DSCF2904 has a tiny red trail marker painted on a rock, not readable text. |
| Diagram or demo | `aperture-dof` can open at `start: 11` as a recap (see Embeds check). A purpose-built demo (new: `hyperfocal-calculator`, sliders for focal length and f-number showing H and the near limit) would teach the F26 table better but is not required; the lesson works with the table. `distance-and-blur` does not fit. |

**Licence discrepancy to resolve (owner):** each file page says CC BY 4.0 (wikitext `{{self|cc-by-4.0}}`, no
personality-rights template), which is on the ADR 0023 list. But the files' embedded metadata, read through the fetch
tool, names `cc-by-sa-4.0` in a copyright field and carries a "Public Domain" tag, and Wikidata on one page lists both BY
and BY-SA. CC BY-SA is not on the list. We strip metadata before committing and the page licence is the one Commons
shows, but the mismatch is the owner's call. If it is rejected, no replacement was found (Commons searches for CC0 or
CC BY 4.0 landscapes with f/11 EXIF returned little), so the lesson would rely on the table alone.

**Candidates:**

| # | File page | Author | Licence on the page | Retrieved |
|---|---|---|---|---|
| 1 | [Suobbattjåhkå stream and the Tjakkeli mountain during golden hour, Sarek National Park (DSCF2833).jpg](https://commons.wikimedia.org/wiki/File:Suobbattjåhkå_stream_and_the_Tjakkeli_mountain_during_golden_hour,_Sarek_National_Park_(DSCF2833).jpg) (chosen) | Trougnouf (Benoit Brummer) | CC BY 4.0 | 2026-10-16 |
| 2 | [Rocky path on the Kungsleden (DSCF2904).jpg](https://commons.wikimedia.org/wiki/File:Rocky_path_on_the_Kungsleden_(DSCF2904).jpg) (chosen) | Trougnouf (Benoit Brummer) | CC BY 4.0 | 2026-10-16 |
| 3 | [Small stream and snowy peaks in Padjelanta National Park (DSCF1258).jpg](https://commons.wikimedia.org/wiki/File:Small_stream_and_snowy_peaks_in_Padjelanta_National_Park_(DSCF1258).jpg) | Trougnouf (Benoit Brummer) | CC BY 4.0 | 2026-10-16 |

**Credit record, image 1:**

| Key | Value |
|---|---|
| Commons file page | <https://commons.wikimedia.org/wiki/File:Suobbattjåhkå_stream_and_the_Tjakkeli_mountain_during_golden_hour,_Sarek_National_Park_(DSCF2833).jpg> |
| Direct original file | <https://upload.wikimedia.org/wikipedia/commons/5/52/Suobbattj%C3%A5hk%C3%A5_stream_and_the_Tjakkeli_mountain_during_golden_hour%2C_Sarek_National_Park_%28DSCF2833%29.jpg> (4553 x 3263 px) |
| Author, author URL | Trougnouf (Benoit Brummer), <https://commons.wikimedia.org/wiki/User:Trougnouf> |
| Licence, licence URL | CC BY 4.0, <https://creativecommons.org/licenses/by/4.0/> |
| EXIF (page) | Fujifilm X-T1, 18 mm (27 mm equivalent), f/11, 1/15 s, ISO 250, taken 2019-07-09 |
| Planned modification | resized (at most 1600 px, WebP, metadata stripped per ADR 0023) |
| Retrieved | 2026-10-16 |
| Suggested file name | `pond-near-to-far` (`/lessons/genres/pond-near-to-far.webp`) |
| Caption idea | A rock in the water at the front and a mountain far behind, both looking sharp. Shot at f/11 on an APS-C camera, the same sensor size as the Z30. Photo: Trougnouf (Benoit Brummer), CC BY 4.0. |
| Alt text idea | A still pond at sunset with a grey rock in the water at the front, spruce trees on the far bank and a dark mountain under a pink sky, all in clear detail. |

**Credit record, image 2:**

| Key | Value |
|---|---|
| Commons file page | <https://commons.wikimedia.org/wiki/File:Rocky_path_on_the_Kungsleden_(DSCF2904).jpg> |
| Direct original file | <https://upload.wikimedia.org/wikipedia/commons/0/00/Rocky_path_on_the_Kungsleden_%28DSCF2904%29.jpg> (4935 x 3295 px) |
| Author, author URL | Trougnouf (Benoit Brummer), <https://commons.wikimedia.org/wiki/User:Trougnouf> |
| Licence, licence URL | CC BY 4.0, <https://creativecommons.org/licenses/by/4.0/> |
| EXIF (page) | Fujifilm X-T1, 32.9 mm (49 mm equivalent), f/11, 1/250 s, ISO 200, taken 2019-07-10 |
| Planned modification | resized |
| Retrieved | 2026-10-16 |
| Suggested file name | `stony-path-near-to-far` (`/lessons/genres/stony-path-near-to-far.webp`) |
| Caption idea | Stones on the path at the bottom and the far ridge near the top, both sharp at f/11. Photo: Trougnouf (Benoit Brummer), CC BY 4.0. |
| Alt text idea | A stony path running up a grassy fell under a blue sky, with lichen-covered boulders in clear detail from the bottom of the frame to the far ridge. |

**Embeds check** (copy read in `src/domains/learning/ui/embeds/` and `src/domains/learning/domain/aperture-dof.ts`):

- `aperture-dof` (`start: 11` or `16`): fits as a short recap. Its f/11 line says more of the scene looks sharp, its
  f/16 line says deep depth of field keeps a landscape sharp, and its f/22 line says tiny openings soften detail,
  which matches F29. Two cautions: it shows blur on a flower scene, not hyperfocal focusing, and its f/3.5 line calls
  that the widest opening on the 16-50, while where f/3.5 applies along the zoom is verification required
  ([aperture-and-dof](../exposure-camera/aperture-and-dof.md) F5). The lesson should not point learners at f/3.5.
- `distance-and-blur`: does not fit. It shows a background softening as it moves away behind a sharp subject; this
  lesson is about keeping a far background sharp, so the picture argues the opposite way.
- `composition-grid`, `tap-to-focus` (phone), `focal-length-view`: not needed.

## Open questions

- **Verification required, author must not state:** that the Z30 has no MF distance readout (F20), whether Z30 live
  view shows the set aperture (F21), whether the lens shifts focus when zoomed (F31). The lens manual's parts list names
  no distance scale on the 16-50 (F12, verified from the manual; lens not inspected), so the lesson may say the manual
  lists none. The +f form of the formula rests on one readable source (F1); the lesson can say "about" and use rounded
  values.
- **Owner: licence mismatch** on the Trougnouf photos (see Visuals). Accept the page's CC BY 4.0, or drop the photos.
- **Owner: how the learner measures H.** No source gives a Z30 method; the drill suggests pacing or a string. Confirm
  a pace length on the owner's camera walk.
- **Owner: field test** on a real Z30: MF through the i menu, X magnify, peaking at level 1 or 2, and whether the 16-50
  control ring focuses smoothly. A first-hand check of the drill's marker method would settle F20 and F21, and would
  confirm F12 on the physical lens.
- **Cross-brief conflict, not changed here (out of the requested rows):** [street.md](street.md) F16 says the Z30
  manual's Focus page labels a "focus distance indicator" in manual focus, while F20 here says the Z30 shows no
  manual-focus distance readout (silence of the parts-of-the-camera page). Reconcile against the Z30 Focus page.
- **Phone:** nothing sourced; the lesson is camera only, so there is no Android gap to list.
- **Suggested changes to `docs/research/` (not made):** in the gear note add the Z30 MF and peaking route (F13 to F16),
  sensor 23.5 x 15.7 mm (F7), playback zoom with X (F18) and the 16-50 control ring (F11); correct any note that says
  f/22 to f/38 (including the K8a Blueprint wording) to f/22 to f/40 (F10).
