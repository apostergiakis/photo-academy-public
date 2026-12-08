/** Radius of a lens opening in diagram units: proportional to 1/f, rounded to 0.5 (f/3.5 is exactly 24). */
export function openingRadius(f: number): number {
  return Math.round((84 / f) * 2) / 2
}

// Blur and explanation are taught values, not optics: they only need to fall steadily from f/3.5 to f/22.
const STOPS = [
  [3.5, 8, 'Widest opening on the 16-50 kit zoom: the most light and the shallowest depth of field.'],
  [4, 7, 'Wide opening: more light, a thin sharp zone and a soft background.'],
  [5.6, 5, 'Fairly wide opening: the background is still soft, but less than at f/4.'],
  [8, 3.5, 'Middle opening: less light, and the background sits between soft and sharp.'],
  [11, 2.5, 'Narrow opening: less light, and more of the scene looks sharp.'],
  [16, 1.5, 'Narrow opening: little light and deep depth of field, enough to keep a landscape sharp.'],
  [22, 0.5, 'Narrowest opening: the least light and the deepest depth of field, but tiny openings soften detail.'],
] as const

/** The aperture demo's seven stops in slider order (the first step is about a third of a stop, the rest whole stops). */
export const APERTURE_STOPS = STOPS.map(([f, blur, explanation]) => ({
  f,
  label: `f/${f}`,
  /** SVG `stdDeviation` of the scene background. */
  blur,
  /** Radius of the opening glyph, in viewBox units. */
  radius: openingRadius(f),
  explanation,
}))

/** Index of an f-number in `APERTURE_STOPS`; -1 when it is not a stop (the embed schema rules that out). */
export function stopIndex(f: number): number {
  return APERTURE_STOPS.findIndex((s) => s.f === f)
}
