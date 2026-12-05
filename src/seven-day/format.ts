// The 7-day pill's card as text: the time left with days, and a short day
// and date.
import { minutesShown } from '../cache/format'
import { timeLeft as hoursLeft } from '../five-hour/format'

const MINUTES_A_DAY = 24 * 60

/**
 * The time until the reset, rounded down so the card never shows more time
 * than is left: from a day `2d 16h`; under a day as the 5-hour pill gives it,
 * `14h 5m`, `47 min`, `< 1 min`.
 */
export function timeLeft(ms: number): string {
  const minutes = minutesShown(ms)
  if (minutes < MINUTES_A_DAY) return hoursLeft(ms)
  return `${Math.floor(minutes / MINUTES_A_DAY)}d ${Math.floor((minutes % MINUTES_A_DAY) / 60)}h`
}

/**
 * A moment's day in the computer's time zone, the names short and in English:
 * `Fri 11 Dec`. Put together from the parts, so the runtime's locale data can
 * neither reorder them nor add a comma.
 */
export function dayDate(at: number): string {
  const parts = new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }).formatToParts(at)
  const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(each => each.type === type)?.value ?? ''
  return `${part('weekday')} ${part('day')} ${part('month')}`
}
