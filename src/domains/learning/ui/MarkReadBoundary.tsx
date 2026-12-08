'use client'

import { Component, type ReactNode } from 'react'
import styles from './progress.module.css'

/**
 * Catches a rejected "Mark as read" call (network drops after the onLine check) so it shows the offline line
 * here instead of reaching learn/error.tsx. The retry button remounts the form. Never shows the error message.
 */
export class MarkReadBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className={styles.markRead}>
        <button type="button" className={styles.markBtn} onClick={() => this.setState({ failed: false })}>
          Mark as read
        </button>
        <p role="status" className={styles.markStatus}>
          You&apos;re offline. Try again when you&apos;re back online.
        </p>
      </div>
    )
  }
}
