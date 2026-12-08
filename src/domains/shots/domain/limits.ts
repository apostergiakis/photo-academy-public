// Spec §6. Each limit is also enforced in the shots migration (trigger or CHECK); change both together.
export const MAX_SHOTS_PER_USER = 2000
export const SHOT_QUOTA_WARN_AT = MAX_SHOTS_PER_USER * 0.8
export const UPLOAD_URLS_PER_HOUR = 60
// ADR 0020: a signed PUT URL is valid this long after its grant is issued.
export const UPLOAD_URL_TTL_S = 600
// Added to the TTL for Delete account's recent-upload guard: the URL is signed after the grant insert, and the database
// clock that stamps the grant can differ from the app clock that compares it.
export const RECENT_UPLOAD_MARGIN_S = 60
export const MAX_INPUT_BYTES = 20 * 1024 * 1024
export const MAX_LINKS_PER_SHOT = 10
export const MAX_TECHNIQUES_PER_LINK = 5
// ADR 0021: the stored outputs are JPEG only (supersedes the WebP output of ADR 0006); signed PUTs bind type and exact length.
export const UPLOAD_CONTENT_TYPES = ['image/jpeg'] as const
export const MAX_FULL_BYTES = 2 * 1024 * 1024
export const MAX_THUMB_BYTES = 200 * 1024
export const MAX_UPLOAD_ITEMS = 10
// A catalog slug, `<course>/<stem>`: shot_links.assignment_slug and each Technique (lesson slug). DL-0018.
export const LINK_SLUG = /^[a-z0-9]+(-[a-z0-9]+)*\/[a-z0-9]+(-[a-z0-9]+)*$/
export const MAX_LINK_SLUG_LENGTH = 100
