import { notFound, unstable_rethrow } from 'next/navigation'
import { z } from 'zod'
import { lessonHref, outsideTime, SpinDetail, spinDetail } from '@/domains/challenges'
import { Breadcrumbs, loadCatalog } from '@/domains/learning'
import { FocusFromHash, SpinWall, spinWall, spinWallLayout } from '@/domains/shots'

type Props = { params: Promise<{ id: string }> }

export default async function Page({ params }: Props) {
  const { id } = await params
  if (!z.uuid().safeParse(id).success) notFound()
  const [spin, catalog, shots] = await Promise.all([
    spinDetail(id), // null for an absent or foreign id (RLS)
    loadCatalog(),
    spinWall(id).catch((e: unknown) => {
      unstable_rethrow(e)
      console.error('spin page: wall failed', { message: e instanceof Error ? e.message : 'unknown' })
      return null // the wall shows its failed line; the rest of the page renders
    }),
  ])
  if (!spin) notFound()
  const layout =
    shots && spinWallLayout(shots, (s) => outsideTime(s, { spunAt: spin.spun_at, timerEndsAt: spin.timer_ends_at }))
  return (
    <>
      {/* React 19 hoists this into <head>. */}
      <title>{`${spin.prompt_text} · Photo Academy`}</title>
      <SpinDetail
        spin={spin}
        breadcrumbs={<Breadcrumbs crumbs={[{ label: 'Spin', href: '/spin' }, { label: spin.prompt_text, href: null }]} />}
        lessonHref={lessonHref(spin.prompt_ref, new Set(catalog.lessons.map((l) => l.slug)))}
        nowIso={new Date().toISOString()}
        wall={<SpinWall spinId={id} layout={layout} />}
      />
      <FocusFromHash />
    </>
  )
}
