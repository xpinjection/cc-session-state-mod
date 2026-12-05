import { expect, test } from 'claude-code/testing'

import { clockTime, minutesLeft, minutesShown } from './format'

const MIN = 60_000
const SEC = 1_000

test('minutes left are whole minutes, rounded down', () => {
  expect(minutesLeft(47 * MIN + 40 * SEC)).toBe('47 min')
  expect(minutesLeft(3 * MIN + 20 * SEC)).toBe('3 min')
  expect(minutesLeft(10 * MIN)).toBe('10 min')
  expect(minutesLeft(9 * MIN + 59 * SEC)).toBe('9 min')
  expect(minutesLeft(60 * MIN)).toBe('60 min')
})

test('under a minute left reads < 1 min', () => {
  expect(minutesLeft(40 * SEC)).toBe('< 1 min')
  expect(minutesLeft(59_999)).toBe('< 1 min')
  expect(minutesLeft(MIN)).toBe('1 min')
})

test('the minutes shown never go below zero', () => {
  expect(minutesShown(-5 * SEC)).toBe(0)
  expect(minutesShown(2 * MIN + 1)).toBe(2)
})

test('a clock time is 24-hour hours and minutes in the local time zone', () => {
  expect(clockTime(new Date(2026, 11, 5, 14, 52, 30).getTime())).toBe('14:52')
  expect(clockTime(new Date(2026, 11, 5, 9, 5).getTime())).toBe('09:05')
  expect(clockTime(new Date(2026, 11, 5, 0, 0).getTime())).toBe('00:00')
})
