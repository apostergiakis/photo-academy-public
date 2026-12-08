# U1 iPhone upload sheet sizing — design spec

## 1. Scope and sources

This repairs the inaccessible upload sheet shown in the owner's iPhone recording. It restores the
content-sized layout in [L5](L5-upload-sheet.md), following the approved
[upload mockup](../mockups/02-wall-lightbox-upload.html) and [visual direction](../visual-direction.md).
The [Blueprint](../../planning/upcoming/261020a_iphone-upload-sheet.md) owns diagnosis and execution scope.

Only the upload sheet's sizing is in scope. The invite sheet's similar CSS is a separate risk.

## 2. Layout contract

| Property | Phone, 390 px | Tablet, 768 px | Laptop, 1440 px |
|---|---|---|---|
| Position | Full-width bottom sheet | Bottom sheet, 560 px wide, horizontally centred | Centred dialog, 520 px wide |
| Height | Content-sized, capped at `90dvh` | Content-sized, capped at `80dvh` | Content-sized, capped at `80dvh` |
| Corners | Top corners 20 px | Top corners 20 px | All corners 14 px |
| Body padding | 16 px top, 18 px sides, bottom at least 22 px and the safe-area inset | 24 px, bottom at least the safe-area inset | 28 px |
| Overflow | Body scrolls inside the cap | Body scrolls inside the cap | Body scrolls inside the cap |

The scroll body's natural content must contribute to the dialog's height. Its visible height must not
collapse to its padding while its children remain clipped. Preserve shrinkability so long content fits
within the viewport cap. Do not force a mostly empty sheet to occupy the maximum height.

Preserve DOM order, title, Close, Choose photos, destination, sharing controls, Post and Posting rows.
No new copy, token, icon or component is required. Keep the existing flat scrim, themes, type and focus rings.

## 3. States and interactions

- **Empty or no destination:** expose the heading, Close and Choose photos immediately; the current
  destination and helper remain reachable. Post remains disabled according to existing rules.
- **Preparing or picked:** thumbnails and error text contribute to content height; horizontal thumbnail
  scrolling on phones remains independent of vertical body scrolling.
- **Long content:** errors, technique chips, sharing controls, banners and queued rows extend the body's
  scroll range. The last action is reachable above safe-area padding; the page behind remains inert.
- **Offline or failed:** existing note, retry and discard behaviour continues inside the same scroll area.
- **Private or shared:** retain the current sharing row and state; sizing makes no visibility decision.
- **Open and close:** retain `?post`, native `showModal()`, initial Choose photos focus, Close, Escape,
  backdrop dismissal, Back and trigger focus restoration.
- **Motion:** retain the existing slide or fade and reduced-motion override. The final sheet must be
  within its intended bounds after animation, including when motion is disabled.

## 4. Manual regression checks before and after the repair

Record browser, OS, viewport, revision and whether the app is running in Safari or installed PWA mode.
The supplied recording is visual red evidence; runtime bounds have not yet been measured.

| Check | Expected result | Failure this detects |
|---|---|---|
| Open from the Board's first empty frame and from camera | Heading, Close and Choose photos have visible usable bounds | Padding-only sheet with a working backdrop |
| Inspect dialog and body bounds after opening | Body height exceeds its vertical padding; controls lie within its visible or scrollable content | Children clipped inside a collapsed body |
| Open with short content | Sheet fits its content below the maximum height | Fixed-height replacement that changes the approved layout |
| Open with enough existing rows or errors to overflow | Dialog stays within its cap; body scrolls to the final action | Offscreen Post, clipped rows or page scrolling instead of body scrolling |
| Reach the end on a safe-area iPhone | Final action is fully usable above bottom padding | Home-indicator overlap |
| Keyboard through and dismiss, then reopen | Focus stays within the modal and returns to its trigger on close | Lost focus, trapped page or broken reopen |
| Repeat with reduced motion | Full sheet appears without a persistent translation | Animation-dependent positioning |
| Repeat at all three widths | Geometry follows section 2 without horizontal page overflow | Desktop or tablet regression |

Do not post or create queue data solely for this layout check without permission. Use an approved local
fixture or existing state for overflow. A desktop WebKit result is recorded separately from actual iPhone
confirmation; Chromium at a phone-sized viewport does not establish Safari compatibility.

## 5. Test hooks and accessibility

Use the existing accessible hooks from [L5 section 9](L5-upload-sheet.md#9-test-hooks): dialog name
`Post shots`, button `Close`, input label `Choose photos`, combobox `Posting to` and Post button name.
Inspect the Choose photos label's visible bounds rather than the deliberately hidden file input.

Native dialog containment, labelled controls, 44 px interaction targets, 48 px Post height and visible
focus remain part of acceptance. No source-text CSS assertion substitutes for measured layout or a
successful interaction. Automated E2E changes remain subject to ADR 0022's PRD-final-subtask rule.

## 6. Verification status

Design specification only. No tests, live layout measurements or application changes were performed
while writing this document. The verifier must record red and green observations without inferring
actual iPhone success from desktop results.
