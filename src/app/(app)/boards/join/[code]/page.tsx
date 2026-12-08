import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { BOARD_COPY, joinBoardAction, JoinBoard, JoinInvalid, joinBoardPreview } from '@/domains/challenges'

// A generic title and no Open Graph data: the page says nothing about the Board until the signed-in user sees it.
export const metadata: Metadata = { title: BOARD_COPY.join.title, robots: { index: false, follow: false } }

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  const preview = await joinBoardPreview(code)
  if (!preview.ok) {
    // proxy.ts sends signed-out visitors to /login first; this is the fallback. A code that reached the RPC is a valid path.
    if (preview.error === 'unauthenticated') redirect(`/login?next=${encodeURIComponent(`/boards/join/${code}`)}`)
    throw new Error('join preview failed') // boards/join/[code]/error.tsx; no code or database detail in the message
  }
  if (!preview.board) return <JoinInvalid />
  return <JoinBoard code={code} name={preview.board.name} join={joinBoardAction} />
}
