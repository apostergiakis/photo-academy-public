import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import type { NextUp, ResumeLesson } from '../domain/progress'
import styles from './learn.module.css'

/** The "Next unread lesson" line under the Learn home heading; an open drill of the lesson just read comes first. */
export function ResumeLine({ resume, practise }: { resume?: ResumeLesson | null; practise?: NextUp | null }) {
  if (practise) {
    return (
      <p className={styles.resume}>
        <Link href={practise.assignment.href}>
          <span className={styles.resumeLabel}>Practise </span>
          <span className={styles.resumeTitle}>{practise.assignment.title}</span>
          <span className={styles.resumeLabel}> before moving on</span>
          <ArrowRight aria-hidden="true" size={16} strokeWidth={1.75} />
        </Link>
        <span className={styles.resumeLabel}> · {practise.courseTitle}</span>
      </p>
    )
  }
  if (!resume) return null
  return (
    <p className={styles.resume}>
      <Link href={resume.href}>
        <span className={styles.resumeLabel}>Next unread lesson: </span>
        <span className={styles.resumeTitle}>{resume.title}</span>
        <ArrowRight aria-hidden="true" size={16} strokeWidth={1.75} />
      </Link>
      <span className={styles.resumeLabel}> · {resume.courseTitle}</span>
    </p>
  )
}
