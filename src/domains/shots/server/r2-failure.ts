import 'server-only'

/** Message prefix of the error `r2Config()` throws when an R2 variable is missing. */
export const R2_NOT_CONFIGURED = 'R2 not configured:'

/** Maps a thrown R2 error to a result code: missing config is r2_unavailable (503), anything else r2_error (502). */
export function r2FailureCode(e: unknown): 'r2_unavailable' | 'r2_error' {
  // Matched by message, not class: the message is the contract, so it holds across module boundaries and mocks.
  return e instanceof Error && e.message.startsWith(R2_NOT_CONFIGURED) ? 'r2_unavailable' : 'r2_error'
}
