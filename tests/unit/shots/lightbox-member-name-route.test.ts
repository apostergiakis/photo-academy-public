import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ANNA, BEN, BOARD_ID, BOARD_NAME, SHOT_1, VIEWER } from '../../fixtures/board-page'

// B6 rework (design spec §5.7): a Shot opened from a Board wall reads "Shot by <name>" for a co-member. With no display name the
// name is "Member N" (N = joined_at rank, the same one the wall shows), never "a member". Red first: today the route reads only
// the display name (boardMemberName) and falls back to "a member". The Board's roster comes from challenges' boardRoster; the
// route builds the name with challenges' memberName.
const mocks = vi.hoisted(() => ({
  shotDetail: vi.fn(), boardRoster: vi.fn(), boardMemberName: vi.fn(), boardNames: vi.fn(), currentUserId: vi.fn(),
}))
vi.mock('next/navigation', () => ({ notFound: vi.fn() }))
vi.mock('@/domains/shots', async (orig) => ({
  ...(await orig<typeof import('@/domains/shots')>()),
  shotDetail: mocks.shotDetail,
  myReactions: async () => [],
  reactionPrompts: async () => [],
}))
vi.mock('@/domains/challenges', async (orig) => ({
  ...(await orig<typeof import('@/domains/challenges')>()),
  boardRoster: mocks.boardRoster,
  boardMemberName: mocks.boardMemberName,
  boardNames: mocks.boardNames,
}))
vi.mock('@/domains/identity', () => ({ currentUserId: mocks.currentUserId }))
vi.mock('@/domains/learning', async (orig) => ({
  ...(await orig<typeof import('@/domains/learning')>()),
  loadCatalog: async () => ({ profiles: [], courses: [], lessons: [], assignments: [], tips: [] }),
}))

const { default: Page } = await import('@/app/(app)/shots/[id]/page')

const member = (userId: string, displayName: string | null, minute: number) => ({
  userId, displayName, joinedAt: `2026-10-17T09:${String(minute).padStart(2, '0')}:00.000Z`, targetText: null, hasShot: false,
})
// Joined order: Anna (Member 1 when unnamed), the viewer, Ben.
const roster = (annaName: string | null) => [member(ANNA, annaName, 0), member(VIEWER, null, 10), member(BEN, 'Ben', 20)]
const detail = (ownerId: string) => ({
  id: SHOT_1, ownerId, taken_at: null, created_at: '2026-10-12T10:00:00Z', device_type: 'camera', aperture: null, shutter: null, iso: null,
  focal_mm: null, lens: null, fullUrl: 'https://r2.test/full', links: [], spinIds: [], boardIds: [BOARD_ID], isOwner: false, note: null,
})
const nameShownFrom = async (from: string) => {
  const el = (await Page({ params: Promise.resolve({ id: SHOT_1 }), searchParams: Promise.resolve({ from }) })) as unknown as {
    props: { children: { props: { memberName?: string | null } }[] }
  }
  return el.props.children[1]!.props.memberName
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.currentUserId.mockResolvedValue(VIEWER)
  mocks.boardNames.mockResolvedValue([{ id: BOARD_ID, name: BOARD_NAME }])
  mocks.boardMemberName.mockResolvedValue(null) // the display-name read: nobody has set one in this file's "no name" cases
  mocks.boardRoster.mockResolvedValue(roster(null))
  mocks.shotDetail.mockResolvedValue(detail(ANNA))
})

describe('/shots/[id] page: "Shot by <name>" from a Board wall', () => {
  it('names a co-member with no display name "Member N", by joined_at rank', async () => {
    expect(await nameShownFrom(`board:${BOARD_ID}`)).toBe('Member 1')
    mocks.shotDetail.mockResolvedValue(detail(BEN))
    mocks.boardRoster.mockResolvedValue([member(ANNA, null, 0), member(VIEWER, null, 10), member(BEN, null, 20)])
    expect(await nameShownFrom(`board:${BOARD_ID}:mine`)).toBe('Member 3')
  })

  it('names a co-member who set a display name by it, not "Member N"', async () => {
    mocks.boardRoster.mockResolvedValue(roster('Anna'))
    expect(await nameShownFrom(`board:${BOARD_ID}`)).toBe('Anna')
  })

  it('falls back to "a member" (null) when the roster does not hold the owner (viewer not a member: RLS returns no rows)', async () => {
    mocks.boardRoster.mockResolvedValue([])
    expect(await nameShownFrom(`board:${BOARD_ID}`)).toBeNull()
  })

  it('falls back to "a member" (null) when the roster read fails; the page still renders', async () => {
    mocks.boardRoster.mockRejectedValue(new Error('boardRoster failed (XX000)'))
    expect(await nameShownFrom(`board:${BOARD_ID}`)).toBeNull()
  })

  it('names no one when the Shot is on no Board the viewer is in (back is not a Board wall), and reads no roster', async () => {
    mocks.shotDetail.mockResolvedValue({ ...detail(ANNA), boardIds: [] })
    expect(await nameShownFrom('/learn/composition/assignments/follow-me')).toBeNull()
    expect(mocks.boardRoster).not.toHaveBeenCalled()
  })
})
