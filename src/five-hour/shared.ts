// The rate-limit readings the mod's sessions share, the 5-hour one and the
// seven-day block's: the check of a value read from the store, this session's
// reading of a window from Claude Code's rate limits, and the rule that says
// which of two readings wins. Pure; nothing here reads a window's length.
import type { SessionRateLimit } from 'claude-code'

import type { LimitReading } from '../../types'

/**
 * Two readings are of the same window when their reset times are less than
 * this apart. Claude Code gave the same whole minute in every reading of a
 * window (design.md, Findings); the margin keeps the rule right should it
 * round differently, and stays far below the 5 hours (or the week) between
 * one account's windows.
 */
export const SAME_WINDOW = 60_000

/** The subscription windows a block reads, as Claude Code names their kinds. */
export type WindowKind = 'five_hour' | 'seven_day'

const isTime = (value: unknown): value is number =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * A stored reading, or null when the value is not one: the store's file can
 * be edited by anyone with access to it, and an older version of the mod may
 * have written it, so it is input, checked before use.
 */
export function asReading(value: unknown): LimitReading | null {
  if (!isRecord(value)) return null
  const { percentUsed, resetsAt, at } = value
  const isWellFormed =
    typeof percentUsed === 'number' &&
    Number.isFinite(percentUsed) &&
    percentUsed >= 0 &&
    percentUsed <= 100 &&
    isTime(resetsAt) &&
    isTime(at)
  return isWellFormed ? { percentUsed, resetsAt, at } : null
}

/**
 * This session's reading of the window of `kind` from Claude Code's rate
 * limits, taken at `now`; null when they hold no such window with a reset time.
 */
export function ownReading(rateLimits: readonly SessionRateLimit[], kind: WindowKind, now: number): LimitReading | null {
  const window = rateLimits.find(limit => limit.kind === kind)
  if (window?.resetsAt === undefined) return null
  const percentUsed = Math.min(100, Math.max(0, window.percentUsed))
  return asReading({ percentUsed, resetsAt: Date.parse(window.resetsAt), at: Math.round(now) })
}

/** Whether two readings are of the same window. */
export function isSameWindow(a: LimitReading, b: LimitReading): boolean {
  return Math.abs(a.resetsAt - b.resetsAt) < SAME_WINDOW
}

/** Whether two readings say the same: share, reset time and when taken. */
export function isSameReading(a: LimitReading | null, b: LimitReading | null): boolean {
  if (a === null || b === null) return a === b
  return a.percentUsed === b.percentUsed && a.resetsAt === b.resetsAt && a.at === b.at
}

/**
 * Which of two readings wins at `now`: one whose window has reset loses to
 * one whose window has not; within the same window the higher share, and the
 * newer reading when the shares are equal; otherwise the newer reading. Within
 * a window the share only grows, so the order sessions write in cannot lower
 * it; across windows a reset or a switch of account takes over at once.
 */
export function merge(a: LimitReading | null, b: LimitReading | null, now: number): LimitReading | null {
  if (a === null) return b
  if (b === null) return a
  const isAReset = a.resetsAt <= now
  const isBReset = b.resetsAt <= now
  if (isAReset !== isBReset) return isAReset ? b : a
  if (isSameWindow(a, b) && a.percentUsed !== b.percentUsed) return a.percentUsed > b.percentUsed ? a : b
  return b.at > a.at ? b : a
}
