import { expect, test } from 'claude-code/testing'

import type { FiveHourReading } from '../../types'
import { SAME_WINDOW, asReading, isSameReading, merge, ownReading } from './shared'

const HOUR = 3_600_000
const MIN = 60_000

/** 14:00 on an arbitrary day, in milliseconds. */
const T14 = Date.UTC(2026, 11, 5, 14, 0)

const reading = (fields: Partial<FiveHourReading> = {}): FiveHourReading => ({
  percentUsed: 45,
  resetsAt: T14 + 2 * HOUR,
  at: T14,
  ...fields,
})

test('a lower share of the same window keeps the higher one, in either order', () => {
  const b = reading({ percentUsed: 45, at: T14 + 2 * MIN })
  const a = reading({ percentUsed: 40, at: T14 + 3 * MIN })
  expect(merge(b, a, T14 + 3 * MIN)).toEqual(b)
  expect(merge(a, b, T14 + 3 * MIN)).toEqual(b)
})

test('the same share read again takes the newer time', () => {
  const b = reading({ at: T14 + 2 * MIN })
  const a = reading({ at: T14 + 30 * MIN })
  expect(merge(b, a, T14 + 30 * MIN)).toEqual(a)
  expect(merge(a, b, T14 + 30 * MIN)).toEqual(a)
})

test('the next window takes over from one that has reset', () => {
  const old = reading({ percentUsed: 95, resetsAt: T14, at: T14 - 10 * MIN })
  const next = reading({ percentUsed: 3, resetsAt: T14 + 5 * HOUR, at: T14 + MIN })
  expect(merge(old, next, T14 + MIN)).toEqual(next)
  expect(merge(next, old, T14 + MIN)).toEqual(next)
})

test('of two running windows, the newer reading wins', () => {
  const later = reading({ percentUsed: 60, resetsAt: T14 + 2 * HOUR, at: T14 })
  const newer = reading({ percentUsed: 10, resetsAt: T14 + HOUR, at: T14 + MIN })
  expect(merge(later, newer, T14 + MIN)).toEqual(newer)
  expect(merge(newer, later, T14 + MIN)).toEqual(newer)
})

test('a reset window loses to a running one whatever their times', () => {
  // A late measurement carrying the old window, read after the new one.
  const running = reading({ percentUsed: 2, resetsAt: T14 + 5 * HOUR, at: T14 + MIN })
  const reset = reading({ percentUsed: 97, resetsAt: T14, at: T14 + 2 * MIN })
  expect(merge(running, reset, T14 + 2 * MIN)).toEqual(running)
  expect(merge(reset, running, T14 + 2 * MIN)).toEqual(running)
})

test('two reset windows: the newer reading wins', () => {
  const a = reading({ resetsAt: T14 - HOUR, at: T14 - 2 * HOUR })
  const b = reading({ percentUsed: 10, resetsAt: T14, at: T14 - HOUR })
  expect(merge(a, b, T14)).toEqual(b)
})

test('reset times less than a minute apart are the same window', () => {
  const high = reading({ percentUsed: 50, at: T14 })
  const nearly = reading({ percentUsed: 40, resetsAt: high.resetsAt + SAME_WINDOW - 1, at: T14 + MIN })
  const apart = reading({ percentUsed: 40, resetsAt: high.resetsAt + SAME_WINDOW, at: T14 + MIN })
  expect(merge(high, nearly, T14 + MIN)).toEqual(high)
  expect(merge(high, apart, T14 + MIN)).toEqual(apart)
})

test('with either side missing, the other wins', () => {
  const a = reading()
  expect(merge(a, null, T14)).toEqual(a)
  expect(merge(null, a, T14)).toEqual(a)
  expect(merge(null, null, T14)).toBeNull()
})

test('a well-formed stored reading is used as it is', () => {
  expect(asReading(reading({ percentUsed: 37.8 }))).toEqual(reading({ percentUsed: 37.8 }))
  expect(asReading(reading({ percentUsed: 0 }))).toEqual(reading({ percentUsed: 0 }))
  expect(asReading(reading({ percentUsed: 100 }))).toEqual(reading({ percentUsed: 100 }))
  expect(asReading({ ...reading(), extra: 'dropped' })).toEqual(reading())
})

test('a stored reading with a share out of range or not a number counts as nothing stored', () => {
  for (const percentUsed of [-5, 101, '45', Number.NaN, Number.POSITIVE_INFINITY, null, undefined]) {
    expect(asReading({ ...reading(), percentUsed })).toBeNull()
  }
})

test('a stored reading with a reset or reading time missing, negative or fractional counts as nothing stored', () => {
  for (const key of ['resetsAt', 'at'] as const) {
    for (const time of [undefined, -1, 1.5, '1796475069444', Number.NaN]) {
      expect(asReading({ ...reading(), [key]: time })).toBeNull()
    }
    const { [key]: _, ...without } = reading()
    expect(asReading(without)).toBeNull()
  }
})

test('a stored value that is not an object counts as nothing stored', () => {
  for (const value of [null, undefined, 45, 'fiveHour', [45, T14, T14], true]) {
    expect(asReading(value)).toBeNull()
  }
})

test("this session's reading comes from the 5-hour window alone", () => {
  const resetsAt = '2026-12-05T15:20:00.000Z'
  const limits = [
    { kind: 'seven_day', percentUsed: 6, resetsAt: '2026-12-11T09:00:00.000Z' },
    { kind: 'five_hour', percentUsed: 37.8, resetsAt },
  ]
  expect(ownReading(limits, 'five_hour', T14)).toEqual({ percentUsed: 37.8, resetsAt: Date.parse(resetsAt), at: T14 })
})

test('without a 5-hour window, or one with no reset time we can read, there is no reading', () => {
  expect(ownReading([], 'five_hour', T14)).toBeNull()
  expect(ownReading([{ kind: 'seven_day', percentUsed: 6, resetsAt: '2026-12-11T09:00:00.000Z' }], 'five_hour', T14)).toBeNull()
  expect(ownReading([{ kind: 'five_hour', percentUsed: 6 }], 'five_hour', T14)).toBeNull()
  expect(ownReading([{ kind: 'five_hour', percentUsed: 6, resetsAt: 'soon' }], 'five_hour', T14)).toBeNull()
})

test("given the 7-day kind, this session's reading comes from the 7-day window alone", () => {
  const resetsAt = '2026-12-11T09:00:00.000Z'
  const limits = [
    { kind: 'five_hour', percentUsed: 37.8, resetsAt: '2026-12-05T15:20:00.000Z' },
    { kind: 'seven_day', percentUsed: 6, resetsAt },
  ]
  expect(ownReading(limits, 'seven_day', T14)).toEqual({ percentUsed: 6, resetsAt: Date.parse(resetsAt), at: T14 })
})

test('without a 7-day window, or one with no reset time we can read, there is no 7-day reading', () => {
  expect(ownReading([], 'seven_day', T14)).toBeNull()
  expect(ownReading([{ kind: 'five_hour', percentUsed: 6, resetsAt: '2026-12-05T15:20:00.000Z' }], 'seven_day', T14)).toBeNull()
  expect(ownReading([{ kind: 'seven_day', percentUsed: 6 }], 'seven_day', T14)).toBeNull()
  expect(ownReading([{ kind: 'seven_day', percentUsed: 6, resetsAt: 'next week' }], 'seven_day', T14)).toBeNull()
})

test("this session's share is held to 0..100", () => {
  const resetsAt = '2026-12-05T15:20:00.000Z'
  expect(ownReading([{ kind: 'five_hour', percentUsed: 104, resetsAt }], 'five_hour', T14)?.percentUsed).toBe(100)
  expect(ownReading([{ kind: 'five_hour', percentUsed: -2, resetsAt }], 'five_hour', T14)?.percentUsed).toBe(0)
})

test('two readings are the same when share, reset time and time taken match', () => {
  expect(isSameReading(reading(), reading())).toBe(true)
  expect(isSameReading(reading(), reading({ at: T14 + 1 }))).toBe(false)
  expect(isSameReading(reading(), reading({ percentUsed: 46 }))).toBe(false)
  expect(isSameReading(reading(), null)).toBe(false)
  expect(isSameReading(null, null)).toBe(true)
})
