'use client'

import { Component, type ReactNode } from 'react'

/**
 * Catches a share action that rejects after the onLine check (the network dropped mid-call) so the page keeps its
 * error boundary out of it: the controls come back with `failed` true and show the offline line.
 */
export class ShareBoundary extends Component<{ children: (failed: boolean) => ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    return this.props.children(this.state.failed)
  }
}
