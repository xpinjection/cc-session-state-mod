import { expect, test } from 'claude-code/testing'

import type { SevenDayReading } from '../../types'
import { dayDate } from './format'
import { nextLook, sevenDayView } from './view'

const DAY = 86_400_000
const HOUR = 3_600_000
const MIN = 60_000
const SEC = 1_000

/** A local time in December 2026, as the card's days and clock times read it. */
const at = (day: number, hours: number, minutes: number, seconds = 0) => new Date(2026, 11, day, hours, minutes, seconds).getTime()

/** The week from Friday 4 December 10:00 to Friday 11 December 10:00. */
const START = at(4, 10, 0)
const RESETS = at(11, 10, 0)

const reading = (percentUsed: number, fields: Partial<SevenDayReading> = {}): SevenDayReading => ({
  percentUsed,
  resetsAt: RESETS,
  at: at(8, 17, 58),
  ...fields,
})

/** Three days and twelve hours of the week passed: 50%. */
const MIDWEEK = START + 3 * DAY + 12 * HOUR

// Hidden until there is a reading.

test('with no reading the pill is hidden', () => {
  expect(sevenDayView(null, MIDWEEK)).toBeNull()
})

test('once the week has reset the pill is hidden', () => {
  expect(sevenDayView(reading(97), RESETS)).toBeNull()
  expect(sevenDayView(reading(97), RESETS + 1)).toBeNull()
  expect(sevenDayView(reading(97), RESETS - 1)?.share).toBe('97%')
})

test('the first reading of the next week shows', () => {
  const next = reading(2, { resetsAt: at(18, 10, 0), at: at(11, 10, 5) })
  expect(sevenDayView(next, at(11, 10, 6))?.share).toBe('2%')
})

// Share used.

test('the pill shows the share rounded down', () => {
  expect(sevenDayView(reading(37.8), MIDWEEK)?.share).toBe('37%')
  expect(sevenDayView(reading(99.9), MIDWEEK)?.share).toBe('99%')
  expect(sevenDayView(reading(100), MIDWEEK)?.share).toBe('100%')
})

// Colors from the pace.

test('behind the clock the pill is green', () => {
  expect(sevenDayView(reading(40), MIDWEEK)?.tone).toBe('green')
})

test('ahead of the clock the pill is amber, up to 15 points', () => {
  expect(sevenDayView(reading(58), MIDWEEK)?.tone).toBe('amber')
  expect(sevenDayView(reading(65), MIDWEEK)?.tone).toBe('amber')
})

test('on pace, rounded, the pill is green', () => {
  expect(sevenDayView(reading(50), MIDWEEK)?.tone).toBe('green')
  expect(sevenDayView(reading(50.4), MIDWEEK)?.tone).toBe('green')
})

test('more than 15 points ahead the pill is red', () => {
  expect(sevenDayView(reading(66), MIDWEEK)?.tone).toBe('red')
})

test('from 90% used the pill is red, behind the clock too', () => {
  expect(sevenDayView(reading(91), START + 6 * DAY + 12 * HOUR)?.tone).toBe('red')
  expect(sevenDayView(reading(89.9), START + 6 * DAY + 12 * HOUR)?.tone).toBe('green')
})

test('at the limit the pill shows 100% in red', () => {
  const view = sevenDayView(reading(100), MIDWEEK)
  expect(view?.share).toBe('100%')
  expect(view?.tone).toBe('red')
})

// No pace color in the week's first 4 hours.

test("in the week's first 4 hours the pace gives no color", () => {
  expect(sevenDayView(reading(6), at(4, 13, 0))?.tone).toBe('green')
  expect(sevenDayView(reading(40), at(4, 13, 59, 59))?.tone).toBe('green')
})

test('after the first 4 hours the pace colors the pill', () => {
  expect(sevenDayView(reading(6), at(4, 14, 1))?.tone).toBe('amber')
  expect(sevenDayView(reading(6), at(4, 14, 0))?.tone).toBe('amber')
})

test('90% is red in the first 4 hours too', () => {
  expect(sevenDayView(reading(92), at(4, 12, 0))?.tone).toBe('red')
})

// Hover card.

test('ahead of the clock, the card gives the reset, the pace, the run-out time and when the reading was taken', () => {
  expect(sevenDayView(reading(70, { at: at(8, 17, 58) }), at(8, 18, 0))?.card).toEqual([
    { text: 'Resets Fri 11 Dec at 10:00, in 2d 16h' },
    { text: '8 points ahead of the clock' },
    { text: 'Runs out Thu 10 Dec around 14:34 at this pace' },
    { text: 'Read at 17:58', isDim: true },
  ])
})

test('behind the clock, the card says how far behind and gives no run-out time', () => {
  const card = sevenDayView(reading(40, { at: MIDWEEK }), MIDWEEK)?.card
  expect(card?.map(line => line.text)).toEqual(['Resets Fri 11 Dec at 10:00, in 3d 12h', '10 points behind the clock', 'Read at 22:00'])
})

test('one point ahead takes the singular', () => {
  expect(sevenDayView(reading(51), MIDWEEK)?.card[1]).toEqual({ text: '1 point ahead of the clock' })
})

test('on pace, the card says so and gives no run-out time', () => {
  const card = sevenDayView(reading(50, { at: MIDWEEK }), MIDWEEK)?.card
  expect(card?.map(line => line.text)).toEqual(['Resets Fri 11 Dec at 10:00, in 3d 12h', 'On pace with the clock', 'Read at 22:00'])
})

test('in the first 4 hours, the card says when the pace starts to count and gives no run-out time', () => {
  for (const percentUsed of [6, 50]) {
    const card = sevenDayView(reading(percentUsed, { at: at(4, 12, 5) }), at(4, 12, 10))?.card
    expect(card?.map(line => line.text)).toEqual(['Resets Fri 11 Dec at 10:00, in 6d 21h', 'Pace counts from 14:00', 'Read at 12:05'])
  }
})

test('at the limit, the card says the limit is reached and gives no run-out time', () => {
  const card = sevenDayView(reading(100, { at: at(8, 17, 0) }), at(8, 17, 20))?.card
  expect(card?.map(line => line.text)).toEqual([
    'Limit reached · resets Fri 11 Dec at 10:00, in 2d 16h',
    '38 points ahead of the clock',
    'Read at 17:00',
  ])
})

test('a reading taken on an earlier day gives its day', () => {
  expect(sevenDayView(reading(30, { at: at(4, 17, 58) }), at(7, 12, 0))?.card.at(-1)).toEqual({
    text: 'Read Fri 4 Dec at 17:58',
    isDim: true,
  })
  // Today's, from its first minute, gives the time alone.
  expect(sevenDayView(reading(30, { at: at(7, 0, 0) }), at(7, 12, 0))?.card.at(-1)).toEqual({ text: 'Read at 00:00', isDim: true })
})

// Run-out time.

test("the run-out time is when the share would reach 100% at the week's average pace so far", () => {
  // 70% used 4 days and 8 hours in: 100% at 6 days, 4 hours and 34 minutes.
  expect(sevenDayView(reading(70), at(8, 18, 0))?.card[2]).toEqual({ text: 'Runs out Thu 10 Dec around 14:34 at this pace' })
})

test('as time passes with nothing used, the run-out time moves later', () => {
  expect(sevenDayView(reading(70), at(8, 19, 0))?.card[2]).toEqual({ text: 'Runs out Thu 10 Dec around 16:00 at this pace' })
})

// Day and time in the card.

test('a run-out time is given as the minute it falls in', () => {
  // 50% used 3 days, 2 hours, 17 minutes and 25 seconds in: 100% at 14:34:50 on Thursday.
  const now = START + 3 * DAY + 2 * HOUR + 17 * MIN + 25 * SEC
  expect(sevenDayView(reading(50), now)?.card[2]).toEqual({ text: 'Runs out Thu 10 Dec around 14:34 at this pace' })
})

test("the reset is given in the computer's time zone", () => {
  // 09:00 UTC on Friday 11 December, which Europe/Warsaw reads as 10:00 that day.
  const resetsAt = Date.UTC(2026, 11, 11, 9, 0)
  const local = new Date(resetsAt)
  const clock = `${String(local.getHours()).padStart(2, '0')}:${String(local.getMinutes()).padStart(2, '0')}`
  const first = sevenDayView(reading(30, { resetsAt }), MIDWEEK)?.card[0]?.text
  expect(first?.startsWith(`Resets ${dayDate(resetsAt)} at ${clock}`)).toBe(true)
  if (Intl.DateTimeFormat().resolvedOptions().timeZone === 'Europe/Warsaw') {
    expect(first?.startsWith('Resets Fri 11 Dec at 10:00')).toBe(true)
  }
})

// The timer's delay.

test('with no reading, the timer looks at once, then every minute once the store was read', () => {
  expect(nextLook(null, MIDWEEK, false)).toBe(0)
  expect(nextLook(null, MIDWEEK, true)).toBe(MIN)
})

test('once the week has reset, the timer looks every minute', () => {
  expect(nextLook(reading(97), RESETS, true)).toBe(MIN)
  expect(nextLook(reading(97), RESETS + 5 * MIN, false)).toBe(MIN)
})

test('while shown, the timer looks when the minute of the time left drops', () => {
  expect(nextLook(reading(37), at(8, 18, 0, 20), true)).toBe(40 * SEC + 1)
  expect(nextLook(reading(37), at(8, 18, 0), true)).toBe(1)
})

test('in the first 4 hours, the timer also looks when they end', () => {
  expect(nextLook(reading(6), at(4, 13, 59, 30), true)).toBe(30 * SEC)
  expect(nextLook(reading(6), at(4, 13, 10, 20), true)).toBe(40 * SEC + 1)
})

test('under a minute left, the timer looks at the reset', () => {
  expect(nextLook(reading(37), at(11, 9, 59, 20), true)).toBe(40 * SEC)
})

test('the timer never waits more than a minute while shown', () => {
  for (let now = START; now < RESETS; now += 97 * MIN + 13 * SEC) {
    const delay = nextLook(reading(37), now, true)
    expect(delay).toBeGreaterThan(0)
    expect(delay).toBeLessThanOrEqual(MIN)
  }
})
