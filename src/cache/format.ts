// Time as the cache pill and its card show it.

const MINUTE = 60_000

/** The whole minutes the pill shows for `ms` left, rounded down. */
export function minutesShown(ms: number): number {
  return Math.max(0, Math.floor(ms / MINUTE))
}

/**
 * The time left in whole minutes, rounded down so the pill never shows more
 * time than is left: `47 min`, and `< 1 min` under a minute.
 */
export function minutesLeft(ms: number): string {
  const minutes = minutesShown(ms)
  return minutes < 1 ? '< 1 min' : `${minutes} min`
}

/** A moment as a 24-hour clock time in the computer's time zone: `14:52`. */
export function clockTime(at: number): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(at)
}
