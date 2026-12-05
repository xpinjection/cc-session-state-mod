// What the 5-hour pill shows, from the latest reading and the time: pure, so
// every state is tested without the engine.
import type { FiveHourReading } from '../../types'
import type { CardLine } from '../band'
import { clockTime, minutesShown } from '../cache/format'
import { points, share, timeLeft } from './format'

/** The pill's color: green while not ahead of the clock, amber ahead of it, red far ahead or nearly used up. */
export type Tone = 'green' | 'amber' | 'red'

/** The bar: solid to the lesser of the share used and the share passed, hatched to the greater. */
export type BarShape = {
  /** Where the solid part ends, in percent of the bar. */
  solid: number
  /** Where the hatched part ends, in percent of the bar. */
  hatched: number
  /** Whether the share used leads, hatched in the tone's color; else the time passed leads, hatched grey. */
  isAhead: boolean
}

/** What the pill shows. */
export type FiveHourView = {
  tone: Tone
  /** The share used: `37%`. */
  share: string
  /** The time until the reset: `2h 22m`. */
  left: string
  bar: BarShape
  /** The hover card's lines. */
  card: CardLine[]
}

const MINUTE = 60_000
export const WINDOW = 5 * 60 * MINUTE
/** The window's first minutes, when the pace gives no color. */
const GRACE = 15 * MINUTE
/** From this share used the pill is red at any time. */
const RED_USED = 90
/** Above this many points ahead of the clock the pill is red. */
const RED_PACE = 15

/** Where the reading stands at `now`, or null while the pill is hidden. */
function measure(reading: FiveHourReading | null, now: number) {
  if (reading === null || reading.resetsAt <= now) return null
  const start = reading.resetsAt - WINDOW
  const used = Math.min(100, Math.max(0, reading.percentUsed))
  const passed = Math.min(100, Math.max(0, ((now - start) / WINDOW) * 100))
  return {
    used,
    passed,
    // Whole points to the nearest: the color and the card read the same pace.
    pace: Math.round(used - passed),
    isEarly: now < start + GRACE,
    graceEnds: start + GRACE,
  }
}

/**
 * The tone: red from 90% used, or past the window's first minutes more than
 * 15 points ahead; amber ahead; else green. The 7-day pill uses it too.
 */
export function toneOf(used: number, pace: number, isEarly: boolean): Tone {
  if (used >= RED_USED || (!isEarly && pace > RED_PACE)) return 'red'
  if (!isEarly && pace > 0) return 'amber'
  return 'green'
}

/** The card's pace line; the 7-day pill's card uses it too. */
export function paceLine(pace: number, isEarly: boolean, graceEnds: number): string {
  if (isEarly) return `Pace counts from ${clockTime(graceEnds)}`
  if (pace > 0) return `${points(pace)} ahead of the clock`
  if (pace < 0) return `${points(-pace)} behind the clock`
  return 'On pace with the clock'
}

/** What the pill shows, or null when it is hidden: no reading, or its window has reset. */
export function fiveHourView(reading: FiveHourReading | null, now: number): FiveHourView | null {
  const at = measure(reading, now)
  if (reading === null || at === null) return null
  const { used, passed, pace, isEarly, graceEnds } = at
  const left = timeLeft(reading.resetsAt - now)
  const when = `at ${clockTime(reading.resetsAt)}, in ${left}`
  return {
    tone: toneOf(used, pace, isEarly),
    share: share(used),
    left,
    bar: { solid: Math.min(used, passed), hatched: Math.max(used, passed), isAhead: used > passed },
    card: [
      { text: used >= 100 ? `Limit reached · resets ${when}` : `Resets ${when}` },
      { text: paceLine(pace, isEarly, graceEnds) },
      { text: `Read at ${clockTime(reading.at)}`, isDim: true },
    ],
  }
}

/**
 * How long until the timer should next look, in milliseconds. Shown: until
 * the minute of the time left next drops, the first 15 minutes end, or the
 * reset, whichever comes first (at most a minute). Hidden with a reading (its
 * window has reset): a minute, since another session may read the next one.
 * No reading: at once the first time, so a new process shows the stored
 * reading within a moment; once the store was read, a minute.
 */
export function nextLook(reading: FiveHourReading | null, now: number, hasLooked: boolean): number {
  if (reading === null) return hasLooked ? MINUTE : 0
  const at = measure(reading, now)
  if (at === null) return MINUTE
  const left = reading.resetsAt - now
  const minutes = minutesShown(left)
  const minuteDrops = minutes >= 1 ? left - minutes * MINUTE + 1 : left
  return at.isEarly ? Math.min(minuteDrops, at.graceEnds - now) : minuteDrops
}
