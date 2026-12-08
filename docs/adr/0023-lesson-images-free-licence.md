# 0023 — Lesson images: free-licence example photos, self-hosted and credited (extends 0007)

- Status: Accepted · Date: 2026-10-16 · Extends [ADR 0007](0007-content-as-markdown-in-repo.md)

## Context

[ADR 0007](0007-content-as-markdown-in-repo.md) keeps lesson text original. [PRD 03](../prd/03-content.md) adds
that lesson images are the owner's own photos or self-made diagrams. The owner has no photos of their own and
reviewed the rendered aperture lesson on 2026-10-16: lessons need visual aids. Owner decision, 2026-10-16: real
example photos that correctly show the technique ("we need to find the right ones"), plus diagrams and
interactive demos where they improve a lesson.

Photo Academy is private and non-commercial: about six invited users, Vercel Hobby, and a private GitHub
repository (`apostergiakis/photo-academy`, checked 2026-10-16).

## Options

1. Keep the rule: diagrams only, no photos until the owner has their own.
2. **Allow example photos from a short list of free licences, downloaded once, self-hosted and credited.**
3. Hotlink or embed photos from the source sites.

## Decision

Option 2. Option 1 leaves the composition and light courses without the thing they teach. Option 3 sends every
learner's browser to a third party, breaks offline use and, for Unsplash, is an API-only pattern
([Unsplash API guidelines](https://help.unsplash.com/en/articles/2511245-unsplash-api-guidelines)).

### Licences that qualify

| Licence | Source | Credit required by the licence | Notes |
|---|---|---|---|
| Unsplash License | unsplash.com (not Unsplash+) | No, "appreciated" | No compiling images to replicate a similar or competing service; no selling unmodified copies; does not cover people, trademarks or artworks shown ([licence](https://unsplash.com/license), [terms §5, §8](https://unsplash.com/terms)) |
| Pexels License | pexels.com | No | No selling unaltered copies, no implied endorsement by people or brands shown, no redistribution on other stock platforms, no bulk copying ([licence](https://www.pexels.com/license/), [terms §5, §8](https://www.pexels.com/terms-of-service/)) |
| CC0 1.0 | Wikimedia Commons | No | Publicity, privacy and trademark rights may still apply ([deed](https://creativecommons.org/publicdomain/zero/1.0/)) |
| Public Domain Mark 1.0 | Wikimedia Commons | No | Same caveat ([deed](https://creativecommons.org/publicdomain/mark/1.0/)) |
| CC BY 4.0 | Wikimedia Commons | Yes: creator, licence with link, link to the work, note if modified | §3(a) ([legal code](https://creativecommons.org/licenses/by/4.0/legalcode.en)) |

**Excluded:** Unsplash+ ([Unsplash+ licence](https://unsplash.com/plus/license)); any NC or ND licence; files not
hosted on commons.wikimedia.org itself (other Wikimedia wikis host non-free files,
[Commons reuse guide](https://commons.wikimedia.org/wiki/Commons:Reusing_content_outside_Wikimedia)); CC BY-SA
until the owner accepts it (below). Commons itself accepts no NC-only or ND files
([Commons:Licensing](https://commons.wikimedia.org/wiki/Commons:Licensing)).

**CC BY-SA 4.0 is not on the list yet.** ShareAlike applies only to adapted material
([BY-SA legal code §3(b)](https://creativecommons.org/licenses/by-sa/4.0/legalcode.en)), and a collection may keep
its own licence ([CC FAQ](https://creativecommons.org/faq/)), so an unmodified BY-SA photo beside our text should
not make the lesson BY-SA. A crop is an adaptation, though, and "arranged" is not defined. Adding BY-SA is a
small follow-up ADR if the owner wants it.

### Rules

- **Credit every photo, whatever the licence.** A caption line under the photo: author, source site, licence name
  linking to the licence. CC BY adds the link to the work and "cropped" when cropped. Resizing and format
  conversion are technical changes that do not create adapted material (CC BY 4.0 §2(a)(4)), so they need no
  note.
- **A credit record per image** in the lesson's frontmatter: file, author, author URL, source page URL, licence,
  licence URL, modification (`none`, `resized` or `cropped`), retrieval date. The content check enforces it. The
  lesson's research brief keeps the same record plus why the photo shows what the lesson claims.
- **No identifiable people, logos or brands by default.** None of these licences clears personality or trademark
  rights (Unsplash terms §5, Pexels terms §5, the CC0 deed). Backs, silhouettes, crowds at a distance, hands and
  animals are fine.
- **People only where the lesson needs them** (owner, 2026-10-16): a lesson that teaches photographing people,
  such as portrait or street, may use a photo of an identifiable person when its licence permits that use. Skip
  Commons files tagged [Personality rights](https://commons.wikimedia.org/wiki/Template:Personality_rights), and
  never use a person in a way Pexels or Unsplash bars (implied endorsement, a bad light). Each exception is recorded
  in the lesson's brief and listed in its pull request.
- **Download once, never hotlink.** One photo at a time from its source page, only photos a research brief selected.
  No scraping, no bulk or systematic copying (Unsplash terms §8, Pexels terms §8). Resize to at most 1600 px on
  the long edge, encode WebP, strip all metadata, commit under `public/lessons/<course-slug>/`. The original is
  not committed.
- **Self-made diagrams** are original work, credited as such, and drawn as theme-aware SVG.
- Photos are for teaching inside the app only: no selling, no prints, no stock-style gallery, no AI training set.

## Consequences

- \+ Lessons can show the technique they teach, from day one, without the owner's own photos.
- \+ Self-hosting keeps learners' browsers off third-party hosts and works offline.
- − Every photo carries a credit record, a brief entry and a reviewer check.
- − Unsplash and Pexels do not define "compilation" or "standalone" distribution. A few dozen lesson photos in a
  private repo and a login-gated app are unlikely to be either, but this is a reading of the terms, not a ruling.
- If the repository becomes public or the app commercial, revisit this ADR (Legal review).
- PRD 03's image rule now points here.
- This is not a legal sign-off. Licence pages retrieved 2026-10-16.
