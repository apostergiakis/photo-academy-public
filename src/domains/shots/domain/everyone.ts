import { shotDate, shotHref, type WallShot } from './walls'

export type WallView = 'everyone' | 'mine'
export type WallDevice = 'all' | 'camera' | 'phone'
export type WallTab = { key: WallView; label: string; href: string; current: boolean }
export type DeviceItem = { key: WallDevice; label: string; href: string; current: boolean }
export type WallSection = {
  tabs: WallTab[]
  segment: DeviceItem[] | null
  help: string | null
  empty: { text: string; showAllHref: string | null } | null
}

/** Spec E3 §5.1: the strings of the assignment page's shots section. */
export const EVERYONE_COPY = {
  sectionHeading: 'Shots on this assignment',
  tabsLabel: 'Shots',
  deviceLabel: 'Device',
  deviceAll: 'All',
  deviceCamera: 'Camera',
  devicePhone: 'Phone',
  help: 'Shared by friends. Your shots are under My shots.',
  empty: 'No one has shared a shot here yet.',
  emptyCamera: 'No one has shared a camera shot here yet.',
  emptyPhone: 'No one has shared a phone shot here yet.',
  showAll: 'Show all',
  mineEmpty: 'No shots yet. Tap an empty frame above to post one.',
  error: "Couldn't load shots from friends.",
  retry: 'Try again',
} as const

type Query = { view?: string | string[]; device?: string | string[] }

/** The tab and device filter from the URL; anything unknown (or a repeated parameter) is the default, and `device` is ignored on My shots. */
export function parseWallView({ view, device }: Query): { view: WallView; device: WallDevice } {
  if (view === 'mine') return { view: 'mine', device: 'all' }
  return { view: 'everyone', device: device === 'camera' || device === 'phone' ? device : 'all' }
}

/** The tab/segment link: a query plus `#wall`; the active device is not carried to My shots. */
export function wallViewHref(view: WallView, device: WallDevice): string {
  if (view === 'mine') return '?view=mine#wall'
  return device === 'all' ? '?view=everyone#wall' : `?view=everyone&device=${device}#wall`
}

/** The Everyone thumb caption: settings, never people ("f/11 · 1/250 s · 18 mm", "Phone · 26 mm", or just the device). */
export function settingsCaption(shot: { device_type: 'camera' | 'phone'; aperture: number | null; shutter: string | null; focal_mm: number | null }): string {
  const focal = shot.focal_mm === null ? [] : [`${shot.focal_mm} mm`]
  if (shot.device_type === 'phone') return ['Phone', ...focal].join(' · ')
  const parts = [...(shot.aperture === null ? [] : [`f/${shot.aperture}`]), ...(shot.shutter === null ? [] : [`${shot.shutter} s`]), ...focal]
  return parts.length > 0 ? parts.join(' · ') : 'Camera'
}

/** Tabs, device segment, help line and empty state for the assignment page's shots section. `everyoneCount` null means unreadable. */
export function wallSection({ view, device, everyoneCount, mineCount, shown }: { view: WallView; device: WallDevice; everyoneCount: number | null; mineCount: number; shown: number }): WallSection {
  const c = EVERYONE_COPY
  const tabs: WallTab[] = [
    { key: 'everyone', label: everyoneCount === null ? 'Everyone' : `Everyone · ${everyoneCount}`, href: wallViewHref('everyone', 'all'), current: view === 'everyone' },
    { key: 'mine', label: `My shots · ${mineCount}`, href: wallViewHref('mine', 'all'), current: view === 'mine' },
  ]
  if (view === 'mine') return { tabs, segment: null, help: null, empty: shown === 0 ? { text: c.mineEmpty, showAllHref: null } : null }
  const label = { all: c.deviceAll, camera: c.deviceCamera, phone: c.devicePhone }
  const segment = (['all', 'camera', 'phone'] as const).map((key) => ({ key, label: label[key], href: wallViewHref('everyone', key), current: key === device }))
  // A filtered-empty line offers Show all only when other devices may have Shots.
  const filtered = device !== 'all' && everyoneCount !== 0
  const empty = shown > 0 ? null : filtered ? { text: device === 'camera' ? c.emptyCamera : c.emptyPhone, showAllHref: wallViewHref('everyone', 'all') } : { text: c.empty, showAllHref: null }
  return { tabs, segment, help: c.help, empty }
}

/** Spec E7: the Learn home strip's strings. */
export const RECENT_COPY = { heading: 'Recently shared by friends' } as const

export type RecentItem = { id: string; thumbUrl: string | null; name: string; caption: string; href: string }

/** Strip items: each Shot captioned with its first drill and opened from that drill's Everyone tab; a drill the catalog does not know drops the Shot. */
export function recentStrip(shots: Pick<WallShot, 'id' | 'createdAt' | 'takenAt' | 'assignmentSlugs' | 'thumbUrl'>[], drillOf: (slug: string) => { href: string; title: string } | null): RecentItem[] {
  return shots.flatMap((s) => {
    const drill = s.assignmentSlugs[0] === undefined ? null : drillOf(s.assignmentSlugs[0])
    if (!drill) return []
    return [{ id: s.id, thumbUrl: s.thumbUrl, name: `Shot by a member, ${shotDate(s)}`, caption: drill.title, href: shotHref(s.id, `${drill.href}?view=everyone#wall`) }]
  })
}
