// The 5-hour pill's figures as text: the share used, the time left, the pace.
import { minutesShown } from '../cache/format'

/** The share used in whole percent, rounded down, so `100%` shows only once the limit is reached. */
export function share(percentUsed: number): string {
  return `${Math.max(0, Math.floor(percentUsed))}%`
}

/**
 * The time until the reset, rounded down so the pill never shows more time
 * than is left: `< 1 min`, `47 min`, then hours and minutes, `2h 22m`.
 */
export function timeLeft(ms: number): string {
  const minutes = minutesShown(ms)
  if (minutes < 1) return '< 1 min'
  if (minutes < 60) return `${minutes} min`
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`
}

/** A count of points with its singular: `1 point`, `12 points`. */
export function points(count: number): string {
  return count === 1 ? '1 point' : `${count} points`
}
