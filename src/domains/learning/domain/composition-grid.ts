export type OverlayKind = 'off' | 'thirds' | 'golden' | 'diagonals'
export type GridLine = { x1: number; y1: number; x2: number; y2: number }

export const OVERLAYS: readonly OverlayKind[] = ['off', 'thirds', 'golden', 'diagonals']

const GOLDEN = 0.382

/** Lines of a grid overlay in a w x h frame; golden ratio positions are rounded to 0.1. */
export function overlayLines(kind: OverlayKind, w: number, h: number): GridLine[] {
  if (kind === 'off') return []
  if (kind === 'diagonals')
    return [
      { x1: 0, y1: 0, x2: w, y2: h },
      { x1: w, y1: 0, x2: 0, y2: h },
    ]
  const r = (n: number) => Math.round(n * 10) / 10
  const [a, b] = kind === 'thirds' ? [1 / 3, 2 / 3] : [GOLDEN, 1 - GOLDEN]
  return [a, b].flatMap((f) => [
    { x1: r(w * f), y1: 0, x2: r(w * f), y2: h },
    { x1: 0, y1: r(h * f), x2: w, y2: r(h * f) },
  ])
}
