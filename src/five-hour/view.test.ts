import { expect, test } from 'claude-code/testing'

import type { FiveHourReading } from '../../types'
import { fiveHourView, nextLook } from './view'

const HOUR = 3_600_000
const MIN = 60_000
const SEC = 1_000

/** A local time on 5 December 2026, as the card's clock times read it. */
const at = (hours: number, minutes: number, seconds = 0) => new Date(2026, 11, 5, hours, minutes, seconds).getTime()

/** A window from 09:00 to 14:00. */
const reading = (percentUsed: number, fields: Partial<FiveHourReading> = {}): FiveHourReading => ({
  percentUsed,
  resetsAt: at(14, 0),
  at: at(9, 0),
  ...fields,
})

/** Three of the window's five hours passed: 60%. */
const NOON = at(12, 0)

test('with no reading the pill is hidden', () => {
  expect(fiveHourView(null, NOON)).toBeNull()
})

test('once the window has reset the pill is hidden', () => {
  expect(fiveHourView(reading(97), at(14, 0))).toBeNull()
  expect(fiveHourView(reading(97), at(14, 0) + 1)).toBeNull()
  expect(fiveHourView(reading(97), at(14, 0) - 1)?.share).toBe('97%')
})

test('the first reading of the next window shows', () => {
  const next = reading(2, { resetsAt: at(19, 5), at: at(14, 5) })
  expect(fiveHourView(next, at(14, 6))?.share).toBe('2%')
})

test('the pill shows the share rounded down and the time left', () => {
  const view = fiveHourView(reading(37.8), at(11, 37, 20))
  expect(view?.share).toBe('37%')
  expect(view?.left).toBe('2h 22m')
})

test('behind the clock the pill is green', () => {
  expect(fiveHourView(reading(37), NOON)?.tone).toBe('green')
})

test('ahead of the clock the pill is amber, up to 15 points', () => {
  expect(fiveHourView(reading(68), NOON)?.tone).toBe('amber')
  expect(fiveHourView(reading(75), NOON)?.tone).toBe('amber')
  expect(fiveHourView(reading(60.6), NOON)?.tone).toBe('amber')
})

test('on pace, rounded, the pill is green', () => {
  expect(fiveHourView(reading(60), NOON)?.tone).toBe('green')
  expect(fiveHourView(reading(60.4), NOON)?.tone).toBe('green')
})

test('more than 15 points ahead the pill is red', () => {
  expect(fiveHourView(reading(80), NOON)?.tone).toBe('red')
  expect(fiveHourView(reading(75.6), NOON)?.tone).toBe('red')
})

test('from 90% used the pill is red, behind the clock too', () => {
  expect(fiveHourView(reading(91), at(13, 45))?.tone).toBe('red')
  expect(fiveHourView(reading(90), at(13, 45))?.tone).toBe('red')
  expect(fiveHourView(reading(89.9), at(13, 45))?.tone).toBe('green')
})

test('at the limit the pill shows 100% in red', () => {
  const view = fiveHourView(reading(100), NOON)
  expect(view?.share).toBe('100%')
  expect(view?.tone).toBe('red')
})

test('in the window\'s first 15 minutes the pace gives no color', () => {
  expect(fiveHourView(reading(12), at(9, 10))?.tone).toBe('green')
  expect(fiveHourView(reading(40), at(9, 14, 59))?.tone).toBe('green')
})

test('after the first 15 minutes the pace colors the pill', () => {
  expect(fiveHourView(reading(12), at(9, 16))?.tone).toBe('amber')
  expect(fiveHourView(reading(12), at(9, 15))?.tone).toBe('amber')
})

test('90% is red in the first 15 minutes too', () => {
  expect(fiveHourView(reading(92), at(9, 5))?.tone).toBe('red')
})

test('with margin, the bar is solid to the share used and hatched to the time passed', () => {
  expect(fiveHourView(reading(37), NOON)?.bar).toEqual({ solid: 37, hatched: 60, isAhead: false })
})

test('ahead of the clock, the bar is solid to the time passed and hatched to the share used', () => {
  expect(fiveHourView(reading(68), NOON)?.bar).toEqual({ solid: 60, hatched: 68, isAhead: true })
})

test('the bar starts empty at the window\'s start and stays within the bar', () => {
  expect(fiveHourView(reading(0), at(9, 0))?.bar).toEqual({ solid: 0, hatched: 0, isAhead: false })
  expect(fiveHourView(reading(100), at(13, 59))?.bar.hatched).toBe(100)
})

/** A window that resets at 14:52, seen at 12:30: 2 h 22 min left, 52.7% passed. */
const card = (percentUsed: number, fields: Partial<FiveHourReading> = {}) =>
  fiveHourView(reading(percentUsed, { resetsAt: at(14, 52), at: at(14, 2), ...fields }), at(12, 30))?.card

test('ahead of the clock, the card gives the reset, the pace and when the reading was taken', () => {
  expect(card(65)).toEqual([
    { text: 'Resets at 14:52, in 2h 22m' },
    { text: '12 points ahead of the clock' },
    { text: 'Read at 14:02', isDim: true },
  ])
})

test('behind the clock, the card says how far behind', () => {
  expect(fiveHourView(reading(52), NOON)?.card[1]).toEqual({ text: '8 points behind the clock' })
})

test('one point ahead takes the singular', () => {
  expect(fiveHourView(reading(61), NOON)?.card[1]).toEqual({ text: '1 point ahead of the clock' })
})

test('on pace, the card says so', () => {
  expect(fiveHourView(reading(60), NOON)?.card[1]).toEqual({ text: 'On pace with the clock' })
})

test('in the first 15 minutes, the card says when the pace starts to count', () => {
  expect(fiveHourView(reading(12), at(9, 10))?.card[1]).toEqual({ text: 'Pace counts from 09:15' })
})

test('at the limit, the card says the limit is reached', () => {
  expect(card(100)?.[0]).toEqual({ text: 'Limit reached · resets at 14:52, in 2h 22m' })
})

test("the card's reading time is the reading's own", () => {
  expect(card(65, { at: at(12, 29) })?.[2]).toEqual({ text: 'Read at 12:29', isDim: true })
})

test('with no reading, the timer looks at once, then every minute once the store was read', () => {
  expect(nextLook(null, NOON, false)).toBe(0)
  expect(nextLook(null, NOON, true)).toBe(MIN)
})

test('once the window has reset, the timer looks every minute', () => {
  expect(nextLook(reading(97), at(14, 0), true)).toBe(MIN)
})

test('while shown, the timer looks when the minute of the time left drops', () => {
  expect(nextLook(reading(37), at(11, 37, 20), true)).toBe(40 * SEC + 1)
  expect(nextLook(reading(37), at(12, 0), true)).toBe(1)
})

test('under a minute left, the timer looks at the reset', () => {
  expect(nextLook(reading(37), at(13, 59, 20), true)).toBe(40 * SEC)
})

test('in the first 15 minutes, the timer also looks when they end', () => {
  expect(nextLook(reading(12), at(9, 14, 30), true)).toBe(30 * SEC)
  expect(nextLook(reading(12), at(9, 10, 20), true)).toBe(40 * SEC + 1)
})

test('the timer never waits more than a minute while shown', () => {
  for (let now = at(9, 0); now < at(14, 0); now += 7 * MIN + 13 * SEC) {
    const delay = nextLook(reading(37), now, true)
    expect(delay).toBeGreaterThan(0)
    expect(delay).toBeLessThanOrEqual(MIN)
  }
  expect(nextLook(reading(37), at(14, 0) - HOUR, true)).toBe(1)
})
