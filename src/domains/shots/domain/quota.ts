import { MAX_SHOTS_PER_USER, SHOT_QUOTA_WARN_AT } from './limits'

const n = (v: number) => v.toLocaleString('en-US')
const LIMIT = n(MAX_SHOTS_PER_USER)

/** Spec L8 §5: the quota lines on Me and in the upload sheet. */
export const QUOTA_COPY = {
  warn: `You're close to the limit of ${LIMIT} shots. Delete shots you no longer need to make room.`,
  full: `You've reached the limit of ${LIMIT} shots. Delete shots to post new ones.`,
  countFailed: "Couldn't load your storage. Reload to try again.",
}

/** The Storage count line and its two thresholds: warn from 80% of the quota, full at the quota. */
export function quotaDisplay(used: number): { label: string; warn: boolean; full: boolean } {
  return { label: `${n(used)} of ${LIMIT} shots`, warn: used >= SHOT_QUOTA_WARN_AT, full: used >= MAX_SHOTS_PER_USER }
}

/** The one line the upload sheet shows above Post, or null; hidden while the sheet is stopped on quota (that banner already says it). */
export function quotaLineFor(used: number | null, stoppedOnQuota: boolean): string | null {
  if (used === null || stoppedOnQuota) return null
  const q = quotaDisplay(used)
  return q.full ? QUOTA_COPY.full : q.warn ? QUOTA_COPY.warn : null
}
