/** Lets a form submit once until it is reset: a second press while the first is in flight is ignored. */
export function createSubmitGuard(): { tryStart(): boolean; reset(): void } {
  let busy = false
  return {
    tryStart: () => (busy ? false : (busy = true)),
    reset: () => void (busy = false),
  }
}
