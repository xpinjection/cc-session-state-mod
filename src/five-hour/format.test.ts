import { expect, test } from 'claude-code/testing'

import { points, share, timeLeft } from './format'

const HOUR = 3_600_000
const MIN = 60_000
const SEC = 1_000

test('the share is whole percent, rounded down', () => {
  expect(share(37.8)).toBe('37%')
  expect(share(99.9)).toBe('99%')
  expect(share(100)).toBe('100%')
  expect(share(0)).toBe('0%')
  expect(share(7)).toBe('7%')
})

test('from an hour, the time left is hours and minutes, rounded down', () => {
  expect(timeLeft(2 * HOUR + 22 * MIN + 40 * SEC)).toBe('2h 22m')
  expect(timeLeft(4 * HOUR)).toBe('4h 0m')
  expect(timeLeft(HOUR)).toBe('1h 0m')
  expect(timeLeft(5 * HOUR)).toBe('5h 0m')
})

test('under an hour, the time left is whole minutes, rounded down', () => {
  expect(timeLeft(47 * MIN + 40 * SEC)).toBe('47 min')
  expect(timeLeft(HOUR - 1)).toBe('59 min')
  expect(timeLeft(MIN)).toBe('1 min')
})

test('under a minute, the time left reads < 1 min', () => {
  expect(timeLeft(40 * SEC)).toBe('< 1 min')
  expect(timeLeft(MIN - 1)).toBe('< 1 min')
  expect(timeLeft(0)).toBe('< 1 min')
})

test('points take their singular', () => {
  expect(points(1)).toBe('1 point')
  expect(points(12)).toBe('12 points')
  expect(points(0)).toBe('0 points')
})
