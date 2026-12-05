import { expect, test } from 'claude-code/testing'

import { dayDate, timeLeft } from './format'

const DAY = 86_400_000
const HOUR = 3_600_000
const MIN = 60_000
const SEC = 1_000

test('from a day, the time left is days and hours, rounded down', () => {
  expect(timeLeft(2 * DAY + 16 * HOUR + 40 * MIN)).toBe('2d 16h')
  expect(timeLeft(3 * DAY)).toBe('3d 0h')
  expect(timeLeft(DAY)).toBe('1d 0h')
  expect(timeLeft(6 * DAY + 23 * HOUR + 59 * MIN + 59 * SEC)).toBe('6d 23h')
})

test('under a day, the time left is hours and minutes', () => {
  expect(timeLeft(14 * HOUR + 5 * MIN + 40 * SEC)).toBe('14h 5m')
  expect(timeLeft(DAY - 1)).toBe('23h 59m')
})

test('under an hour, the time left is whole minutes, and under a minute < 1 min', () => {
  expect(timeLeft(47 * MIN + 40 * SEC)).toBe('47 min')
  expect(timeLeft(40 * SEC)).toBe('< 1 min')
  expect(timeLeft(0)).toBe('< 1 min')
})

test('a day is the short weekday, the day of the month and the short month, in that order and with no comma', () => {
  expect(dayDate(new Date(2026, 11, 11, 10, 0).getTime())).toBe('Fri 11 Dec')
  expect(dayDate(new Date(2026, 11, 10, 14, 34, 50).getTime())).toBe('Thu 10 Dec')
  expect(dayDate(new Date(2026, 11, 4, 17, 58).getTime())).toBe('Fri 4 Dec')
})

test("a day is the computer's time zone's, from its first minute to its last", () => {
  expect(dayDate(new Date(2026, 11, 11, 0, 0).getTime())).toBe('Fri 11 Dec')
  expect(dayDate(new Date(2026, 11, 11, 23, 59, 59).getTime())).toBe('Fri 11 Dec')
  expect(dayDate(new Date(2026, 11, 12, 0, 0).getTime())).toBe('Sat 12 Dec')
})
