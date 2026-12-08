import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { currentGearProfile, loadGearProfiles } from '@/domains/identity'
import { coursePageModel, CourseView, loadCatalog, loadProgress, practiseFirst, resolveGear, resumeLesson } from '@/domains/learning'

type Props = { params: Promise<{ course: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { course } = await params
  const model = coursePageModel(await loadCatalog(), course, { status: 'none' })
  return model ? { title: `${model.title} · Photo Academy` } : {}
}

export default async function Page({ params }: Props) {
  const [{ course }, catalog, current, profiles, progress] = await Promise.all([params, loadCatalog(), currentGearProfile(), loadGearProfiles(), loadProgress()])
  const gear = resolveGear(current, profiles)
  const model = coursePageModel(catalog, course, gear, progress)
  if (!model) notFound()
  return <CourseView model={model} gearName={gear.status === 'set' ? gear.name : null} resume={resumeLesson(catalog, gear, progress)} practise={practiseFirst(catalog, gear, progress)} />
}
