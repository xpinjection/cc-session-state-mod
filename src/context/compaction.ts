// What the context share is measured against: the compaction state Claude
// Code reports with a reading, and the share of the context against it.
// Pure: the block's hooks make the calls, the pill draws the result.
import type { Compaction } from '../../types'

/** The two fields of Claude Code's summary breakdown the state comes from. */
export type CompactionFields = {
  isAutoCompactEnabled: boolean
  autoCompactThreshold?: number
}

const isPositiveCount = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value > 0

/** A share as a whole percentage, rounded to the nearest, 0 to 100. */
export const wholeShare = (share: number) => Math.min(100, Math.max(0, Math.round(share)))

/**
 * The compaction state a kept value holds, or null when it is not one. A
 * missing field is not one either; the caller tells "not known" from
 * "malformed" by whether the field is there.
 */
export function asCompaction(value: unknown): Compaction | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return null
  const { mode, at } = value as Record<string, unknown>
  if (mode === 'auto') return isPositiveCount(at) ? { mode, at } : null
  if (mode === 'manual' || mode === 'off') return { mode }
  return null
}

/**
 * The auto-compact point the breakdown reports, in whole tokens, or null
 * while auto-compact is off or no positive point is reported (read as off).
 */
export function autoCompactAt(fields: CompactionFields): number | null {
  if (fields.isAutoCompactEnabled !== true) return null
  const at = fields.autoCompactThreshold
  if (typeof at !== 'number' || !Number.isFinite(at)) return null
  const whole = Math.round(at)
  return isPositiveCount(whole) ? whole : null
}

/**
 * The compaction state from the breakdown's fields and whether `/compact` is
 * offered: auto-compact on at its point; else compaction off when `/compact`
 * is not offered, and auto-compact off when it is or that is not known (the
 * state that claims least). Null with no breakdown.
 */
export function compactionFrom(fields: CompactionFields | undefined, isCompactOffered: boolean | null): Compaction | null {
  if (fields === undefined) return null
  const at = autoCompactAt(fields)
  if (at !== null) return { mode: 'auto', at }
  return isCompactOffered === false ? { mode: 'off' } : { mode: 'manual' }
}

/**
 * The share of `tokens` in use against what `compaction` says: the
 * auto-compact point while auto-compact is on, else the window, as
 * `windowShare` gives it (Claude Code's `percent`, or the response's own).
 */
export function shareAgainst(tokens: number, windowShare: number, compaction: Compaction | null): number {
  return compaction?.mode === 'auto' ? wholeShare((tokens / compaction.at) * 100) : windowShare
}
