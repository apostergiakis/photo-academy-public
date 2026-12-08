export type LightboxShot = {
  id: string
  taken_at: string | null
  created_at: string
  device_type: 'camera' | 'phone'
  aperture: number | null
  shutter: string | null
  iso: number | null
  focal_mm: number | null
  lens: string | null
  /** The share flags; absent reads as private and visible. The detail query always selects them. */
  is_shared?: boolean
  is_hidden?: boolean
}
export type ShotWallRef = { href: string; title: string; selfCheck: string[] | null; kind?: 'drill' | 'checkpoint' | 'capstone' }
export type LightboxModel = {
  /** Whose Shot this is to the viewer: the owner gets the owner tools, anyone else the member view (E3). */
  viewer: 'owner' | 'other'
  tryHref: string | null
  tryLabel: 'Try this drill' | 'Try this assignment' | null
  back: string
  /** Owner arriving from a marked Bingo cell (`:card`): Back focuses that cell (`#card-<id>`), not the wall thumb. */
  fromCard?: true
  alsoOn: ShotWallRef[]
  selfCheck: string[] | null
  dateLabel: string
  deviceLabel: 'Camera' | 'Phone'
}

/** "12 October 2026"; UTC, the stored instant rather than the server's zone (design spec open question 2). */
export function dateLabel(iso: string): string {
  return new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
}

/** EXIF rows in display order; fields the shot does not have are left out. Numbers drop trailing zeros. */
export function exifRows(shot: LightboxShot): { label: string; value: string }[] {
  const rows: [string, string | null][] = [
    ['Aperture', shot.aperture === null ? null : `f/${shot.aperture}`],
    ['Shutter', shot.shutter === null ? null : `${shot.shutter} s`],
    ['ISO', shot.iso === null ? null : String(shot.iso)],
    ['Focal length', shot.focal_mm === null ? null : `${shot.focal_mm} mm`],
    ['Lens', shot.lens],
  ]
  return rows.flatMap(([label, value]) => (value === null ? [] : [{ label, value }]))
}

const ASSIGNMENT_WALL = /^\/learn\/[^/]+\/assignments\//

/** Back for another viewer: the Everyone tab of an assignment wall. `from` is matched without its query, and the query is rebuilt from allowed values only. */
function otherBack(wall: ShotWallRef | undefined, from: string | null | undefined): string {
  if (!wall) return '/learn'
  const device = new URLSearchParams(from?.split('?')[1] ?? '').getAll('device')
  const keep = device.length === 1 && (device[0] === 'camera' || device[0] === 'phone') && from?.split('?')[0] === wall.href
  return `${wall.href}?view=everyone${keep ? `&device=${device[0]}` : ''}`
}

const BOARD_WALL = /^\/boards\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
/** True for a well-formed `from=board:<uuid>[:mine|:card]`, whether or not the viewer may read that Board (the gone page names none). */
export const boardFromHref = (from: unknown): boolean => typeof from === 'string' && BOARD_FROM.test(from)

const BOARD_FROM = /^board:([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(:mine|:card)?$/

/** `from=board:<uuid>[:mine|:card]` (made by challenges' boardShotHref and cardShotHref); the id is only ever matched against this Shot's own wall hrefs. */
function boardFrom(from: string | null | undefined): { href: string; mine: boolean; card: boolean } | null {
  const m = from ? BOARD_FROM.exec(from) : null
  return m ? { href: `/boards/${m[1]}`, mine: m[2] === ':mine', card: m[2] === ':card' } : null
}

/** Back target, "Also on" walls, self-check and labels. The owner's `from` is honoured only when it is one of the shot's own walls; another viewer gets the Everyone tab and a "Try this" link (spec E3 §2.2). */
export function lightboxModel(shot: LightboxShot, walls: ShotWallRef[], from: string | null | undefined, viewer: 'owner' | 'other' = 'owner'): LightboxModel {
  const labels = { dateLabel: dateLabel(shot.taken_at ?? shot.created_at), deviceLabel: shot.device_type === 'phone' ? ('Phone' as const) : ('Camera' as const) }
  if (viewer === 'other') {
    const boardWalls = walls.filter((w) => BOARD_WALL.test(w.href))
    const named = walls.some((w) => ASSIGNMENT_WALL.test(w.href) && w.href === from?.split('?')[0])
    const board = named ? undefined : (boardWalls.find((w) => w.href === boardFrom(from)?.href) ?? boardWalls[0])
    if (board) return { viewer, tryHref: null, tryLabel: null, back: board.href, alsoOn: [], selfCheck: null, ...labels }
    const assignmentWalls = walls.filter((w) => ASSIGNMENT_WALL.test(w.href))
    const wall = assignmentWalls.find((w) => w.href === from?.split('?')[0]) ?? assignmentWalls[0]
    return {
      viewer,
      tryHref: wall?.href ?? null,
      tryLabel: wall ? (wall.kind === 'checkpoint' || wall.kind === 'capstone' ? 'Try this assignment' : 'Try this drill') : null,
      back: otherBack(wall, from),
      alsoOn: [],
      selfCheck: null,
      ...labels,
    }
  }
  const asBoard = boardFrom(from)
  const boardWall = asBoard ? walls.find((w) => w.href === asBoard.href) : undefined
  const fromWall = boardWall || walls.find((w) => w.href === from)
  return {
    viewer,
    tryHref: null,
    tryLabel: null,
    back: fromWall ? fromWall.href + (boardWall && asBoard?.mine ? '?view=mine' : '') : '/shots',
    ...(boardWall && asBoard?.card ? { fromCard: true as const } : {}),
    alsoOn: walls.filter((w) => w !== fromWall),
    selfCheck: (fromWall?.selfCheck ?? walls.find((w) => w.selfCheck)?.selfCheck) ?? null,
    ...labels,
  }
}

/** The wall ref a spin adds to a shot's walls: `/spin/<id>`, titled "Spin: <prompt>", no self-check. */
export function spinWallRef(spin: { id: string; prompt: string }): ShotWallRef {
  return { href: `/spin/${spin.id}`, title: `Spin: ${spin.prompt}`, selfCheck: null }
}

/** The wall ref a Board adds to a Shot's walls: `/boards/<id>`, titled with the Board's name, no self-check. */
export function boardWallRef(board: { id: string; name: string }): ShotWallRef {
  return { href: `/boards/${board.id}`, title: board.name, selfCheck: null }
}
