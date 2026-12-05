// What the 7-day pill shows, from the latest reading and the time: pure, so
// every state is tested without the engine. The tone and the pace words are
// the 5-hour pill's.
import type { SevenDayReading } from '../../types'
import type { CardLine } from '../band'
import { clockTime, minutesShown } from '../cache/format'
import { share } from '../five-hour/format'
import { paceLine, toneOf, type Tone } from '../five-hour/view'
import { dayDate, timeLeft } from './format'

/** What the pill shows. */
export type SevenDayView = {
  tone: Tone
  /** The share used: `37%`. */
  share: string
  /** The hover card's lines. */
  card: CardLine[]
}

const MINUTE = 60_000
const HOUR = 60 * MINUTE
export const WEEK = 7 * 24 * HOUR
/** The week's first hours, when the pace gives no color. */
const GRACE = 4 * HOUR

const percent = (value: number) => Math.min(100, Math.max(0, value))

/** Where the reading stands at `now`, or null while the pill is hidden. */
function measure(reading: SevenDayReading | null, now: number) {
  if (reading === null || reading.resetsAt <= now) return null
  const start = reading.resetsAt - WEEK
  const used = percent(reading.percentUsed)
  const passed = percent(((now - start) / WEEK) * 100)
  return {
    start,
    used,
    // Whole points to the nearest: the color and the card read the same pace.
    pace: Math.round(used - passed),
    isEarly: now < start + GRACE,
    graceEnds: start + GRACE,
  }
}

/**
 * When the share used would reach 100% at the week's average pace so far, the
 * share used over the time passed; null when the card shows none: in the first
 * 4 hours, while not ahead of the clock, or with the limit reached. Ahead of
 * the clock it falls before the reset.
 */
function runOut(at: NonNullable<ReturnType<typeof measure>>, now: number): number | null {
  if (at.isEarly || at.pace <= 0 || at.used >= 100) return null
  return at.start + ((now - at.start) * 100) / at.used
}

/** Whether two moments fall on the same calendar day in the computer's time zone. */
function isSameDay(a: number, b: number): boolean {
  return new Date(a).toDateString() === new Date(b).toDateString()
}

/** What the pill shows, or null when it is hidden: no reading, or its week has reset. */
export function sevenDayView(reading: SevenDayReading | null, now: number): SevenDayView | null {
  const at = measure(reading, now)
  if (reading === null || at === null) return null
  const reset = `${dayDate(reading.resetsAt)} at ${clockTime(reading.resetsAt)}, in ${timeLeft(reading.resetsAt - now)}`
  const out = runOut(at, now)
  const read = isSameDay(reading.at, now) ? '' : ` ${dayDate(reading.at)}`
  return {
    tone: toneOf(at.used, at.pace, at.isEarly),
    share: share(at.used),
    card: [
      { text: at.used >= 100 ? `Limit reached · resets ${reset}` : `Resets ${reset}` },
      { text: paceLine(at.pace, at.isEarly, at.graceEnds) },
      ...(out === null ? [] : [{ text: `Runs out ${dayDate(out)} around ${clockTime(out)} at this pace` }]),
      { text: `Read${read} at ${clockTime(reading.at)}`, isDim: true },
    ],
  }
}

/**
 * How long until the timer should next look, in milliseconds. Shown: until
 * the minute of the time left next drops, the first 4 hours end, or the reset,
 * whichever comes first (at most a minute), so the card's time left, pace and
 * run-out time follow within a minute. Hidden with a reading (its week has
 * reset): a minute, since another session may read the next one. No reading:
 * at once the first time, so a new process shows the stored reading within a
 * moment; once the store was read, a minute.
 */
export function nextLook(reading: SevenDayReading | null, now: number, hasLooked: boolean): number {
  if (reading === null) return hasLooked ? MINUTE : 0
  const at = measure(reading, now)
  if (at === null) return MINUTE
  const left = reading.resetsAt - now
  const minutes = minutesShown(left)
  const minuteDrops = minutes >= 1 ? left - minutes * MINUTE + 1 : left
  return at.isEarly ? Math.min(minuteDrops, at.graceEnds - now) : minuteDrops
}
