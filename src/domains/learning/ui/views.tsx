import type { ReactNode } from 'react'
import Link from 'next/link'
import { AlertCircle, ArrowDown } from 'lucide-react'
import type { assignmentPageModel, coursePageModel, learnHomeModel, lessonPageModel } from '../domain/page-model'
import type { NextUp, ResumeLesson } from '../domain/progress'
import type { Thumb } from './ThumbStrip'
import { Breadcrumbs } from './Breadcrumbs'
import type { Friends } from './FriendsLink'
import { AssignmentBrief, type AssignmentWall } from './AssignmentBrief'
import { CourseCard } from './CourseCard'
import { DeviceNote } from './DeviceNote'
import { GearTip } from './GearTip'
import { AssignmentList, LessonOutline } from './LessonOutline'
import { LessonPager } from './LessonPager'
import { Markdown } from './Markdown'
import { PractiseStep } from './PractiseStep'
import { ResumeLine } from './ResumeLine'
import styles from './learn.module.css'

type HomeModel = ReturnType<typeof learnHomeModel>
type HomeCourse = HomeModel['courses'][number] & { progressLabel?: string | null }

/** Learn home: heading, optional Continue card, gear line, course rows or the empty message. */
export function LearnHomeView({
  model,
  continueCard,
  resume,
  practise,
  bookmarks,
  rhythm,
  recent,
}: {
  practise?: NextUp | null
  model: Omit<HomeModel, 'courses'> & { courses: HomeCourse[] }
  continueCard?: ReactNode
  resume?: ResumeLesson | null
  bookmarks?: ReactNode
  /** P5: the rhythm line, composed by the route from `shots`; sits under the Continue card. */
  rhythm?: ReactNode
  /** E7: friends' recently shared Shots, composed by the route from `shots`; renders nothing when empty. */
  recent?: ReactNode
}) {
  const { gearLine, courses } = model
  return (
    <div className={styles.page}>
      <h1>Learn</h1>
      {(resume || practise) && <ResumeLine resume={resume} practise={practise} />}
      {continueCard}
      {rhythm && <div className={styles.rhythm}>{rhythm}</div>}
      {bookmarks}
      {recent}
      <div className={styles.homeHead}>
        <h2 id="courses-heading" className={styles.h2}>
          Courses
        </h2>
        <p className={styles.gearLine}>
          {gearLine.isError && <AlertCircle aria-hidden="true" size={16} strokeWidth={1.75} />}
          <span>{gearLine.text}</span> <Link href={gearLine.link.href}>{gearLine.link.label}</Link>
          {gearLine.showAllLink && (
            <Link href={gearLine.showAllLink.href} className={styles.showAll}>
              {gearLine.showAllLink.label}
            </Link>
          )}
        </p>
      </div>
      {courses.length === 0 ? (
        <p className={styles.lead}>No courses yet. They&apos;ll appear here once the first one is published.</p>
      ) : (
        <ol aria-labelledby="courses-heading" role="list" className={styles.courses}>
          {courses.map((c) => (
            <CourseCard key={c.slug} course={c} />
          ))}
        </ol>
      )}
    </div>
  )
}

/** Course page: lesson outline with assignments, then Checkpoints and Capstone. */
export function CourseView({ model, gearName, resume, practise }: { model: NonNullable<ReturnType<typeof coursePageModel>>; gearName: string | null; resume?: ResumeLesson | null; practise?: NextUp | null }) {
  // An open drill of a lesson this course lists wins: Practise, to the drill. Otherwise only a lesson this course lists can be up next; "Start" until something here is read.
  const practiseHere = practise?.lesson && model.lessons.some((l) => l.href === practise.lesson?.href) ? practise : null
  const upNext = practiseHere?.lesson
    ? { href: practiseHere.lesson.href, action: 'Practise' as const, drill: { href: practiseHere.assignment.href, title: practiseHere.assignment.title } }
    : resume && model.lessons.some((l) => l.href === resume.href) ? { href: resume.href, action: model.lessons.some((l) => l.read) ? ('Continue' as const) : ('Start' as const) } : null
  return (
    <div className={styles.page}>
      <Breadcrumbs crumbs={model.breadcrumbs} />
      <h1>{model.title}</h1>
      <p className={styles.lead}>{model.summary}</p>
      {model.hiddenNote && <p className={styles.hiddenNote}>{model.hiddenNote}</p>}
      <h2 id="lessons-heading" className={styles.h2}>
        Lessons
      </h2>
      {model.empty === 'no-lessons' && <p className={styles.lead}>No lessons in this course yet.</p>}
      {model.empty === 'all-hidden' && (
        <p className={styles.lead}>
          None of this course&apos;s lessons are for your {gearName}. <Link href="/me">Change gear on Me</Link>
        </p>
      )}
      {model.lessons.length > 0 && <LessonOutline variant="full" lessons={model.lessons} upNext={upNext} />}
      {model.checkpoints.length > 0 && (
        <>
          <h2 className={styles.h2}>Checkpoints</h2>
          <AssignmentList items={model.checkpoints} />
        </>
      )}
      {model.capstones.length > 0 && (
        <>
          <h2 className={styles.h2}>Capstone</h2>
          <AssignmentList items={model.capstones} />
        </>
      )}
    </div>
  )
}

/** Lesson page: header, outline (drawer or column), body, tip box, assignments. One DOM, arranged by grid areas. */
export function LessonView({
  model,
  wall,
  endOfLesson,
  bookmark,
  drillSlots = {},
  friends,
}: {
  model: NonNullable<ReturnType<typeof lessonPageModel>>
  wall?: ReactNode
  endOfLesson?: ReactNode
  bookmark?: ReactNode
  drillSlots?: Record<string, Thumb[]>
  /** "See what friends shot (N)" per assignment slug; absent or 0 shows nothing. */
  friends?: Friends
}) {
  // A lesson hidden for the gear has no drill line or step (its Assignments rail still lists everything).
  const drills = model.deviceNote ? [] : model.assignments.filter((a) => a.kind === 'drill')
  const shots = `${model.drillShots} ${model.drillShots === 1 ? 'shot' : 'shots'}`
  return (
    <div className={styles.lessonGrid}>
      <header className={styles.lessonHeader}>
        <Breadcrumbs crumbs={model.breadcrumbs} />
        <h1>{model.title}</h1>
        <div className={styles.metaRow}>
          <p className={styles.meta}>{model.readingLabel}</p>
          {bookmark}
        </div>
        {drills.length > 0 && (
          <p className={styles.drillLine}>
            <a href="#practise">
              {drills.length === 1 ? `Ends with a drill: ${shots}` : `Ends with ${drills.length} drills: ${shots}`}
              <ArrowDown aria-hidden="true" size={16} strokeWidth={1.75} />
            </a>
          </p>
        )}
        {model.deviceNote && <DeviceNote text={model.deviceNote} />}
      </header>
      <details className={styles.drawer}>
        <summary>Course outline</summary>
        <LessonOutline variant="compact" lessons={model.outline} />
      </details>
      <div className={styles.column}>
        <Link href={model.courseHref} className={styles.columnTitle}>
          {model.courseTitle}
        </Link>
        <LessonOutline variant="compact" lessons={model.outline} />
      </div>
      <article className={styles.body}>
        <div className={styles.prose}>
          <Markdown source={model.body} figures={model.figures} embeds />
        </div>
        {model.tip && <GearTip tip={model.tip} />}
        {drills.length > 0 ? <PractiseStep drills={drills} slots={drillSlots} markRead={endOfLesson} friends={friends} /> : endOfLesson}
        <LessonPager prev={model.prev} next={model.next} quietNext={model.practiseOpen} />
      </article>
      {model.assignments.length > 0 && (
        <section aria-labelledby="assignments-heading" className={drills.length > 0 ? `${styles.rail} ${styles.railWide}` : styles.rail}>
          <h2 id="assignments-heading" className={styles.h2}>
            Assignments
          </h2>
          <AssignmentList items={model.assignments} withKind friends={friends} />
        </section>
      )}
      {wall && <div className={styles.wall}>{wall}</div>}
    </div>
  )
}

/** Assignment page: breadcrumbs, then the brief, in one 720 px column. `wall` fills the slots and adds extras. */
export function AssignmentView({ model, wall, postHref }: { model: NonNullable<ReturnType<typeof assignmentPageModel>>; wall?: AssignmentWall; postHref?: string }) {
  return (
    <div className={styles.page}>
      <Breadcrumbs crumbs={model.breadcrumbs} />
      <AssignmentBrief model={model} wall={wall} postHref={postHref} />
      <LessonPager prev={model.prev} next={model.next} />
    </div>
  )
}
