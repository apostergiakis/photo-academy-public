import Link from 'next/link'
import { Camera, ChevronRight, Smartphone } from 'lucide-react'
import styles from './learn.module.css'

type Course = { href: string; title: string; summary: string; countLabel: string; progressLabel?: string | null; track: 'camera' | 'phone' | null }

/** One course row on Learn home: the title link stretches over the whole row. */
export function CourseCard({ course }: { course: Course }) {
  const Icon = course.track === 'camera' ? Camera : Smartphone
  return (
    <li className={styles.courseRow}>
      <h3>
        <Link href={course.href}>{course.title}</Link>
      </h3>
      <p className={styles.courseSummary}>{course.summary}</p>
      <p className={styles.courseMeta}>
        <span>{course.progressLabel ?? course.countLabel}</span>
        {course.track && (
          <span className={styles.track}>
            <Icon aria-hidden="true" size={14} strokeWidth={1.75} />
            {course.track === 'camera' ? 'Camera track' : 'Phone track'}
          </span>
        )}
      </p>
      <ChevronRight aria-hidden="true" size={20} strokeWidth={1.75} className={styles.chevron} />
    </li>
  )
}
