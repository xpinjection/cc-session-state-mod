import { expect, test } from 'claude-code/testing'

import { activeTime, duration, endedTime, modelName } from './format'

const SEC = 1_000
const MIN = 60 * SEC
const HOUR = 60 * MIN

test('under a minute is whole seconds, rounded down', () => {
  expect(duration(45 * SEC)).toBe('45 s')
  expect(duration(59.9 * SEC)).toBe('59 s')
  expect(duration(0)).toBe('0 s')
})

test('under an hour is whole minutes, rounded down', () => {
  expect(duration(60 * SEC)).toBe('1 min')
  expect(duration(2 * MIN + 10 * SEC)).toBe('2 min')
  expect(duration(59 * MIN + 59 * SEC)).toBe('59 min')
})

test('from an hour is hours and minutes, rounded down', () => {
  expect(duration(HOUR + 5 * MIN + 50 * SEC)).toBe('1h 5m')
  expect(duration(HOUR)).toBe('1h 0m')
  expect(duration(3 * HOUR + 59 * MIN + 59 * SEC)).toBe('3h 59m')
})

test('a time never goes below zero', () => {
  expect(duration(-5 * SEC)).toBe('0 s')
})

test('a sign before the time tells how the agent stands: ● active, ✓ completed, ✗ failed, ■ stopped', () => {
  expect(activeTime(45 * SEC)).toBe('● 45 s')
  expect(endedTime('completed', 61_385)).toBe('✓ 1 min')
  expect(endedTime('completed', 13 * MIN + 40 * SEC)).toBe('✓ 13 min')
  expect(endedTime('failed', 45 * SEC)).toBe('✗ 45 s')
  expect(endedTime('stopped', 2 * MIN + 30 * SEC)).toBe('■ 2 min')
  expect(endedTime('completed', HOUR + 5 * MIN + 50 * SEC)).toBe('✓ 1h 5m')
})

test('a model id of the form claude-<family>-<version> reads as a name', () => {
  expect(modelName('claude-haiku-5-5')).toBe('Haiku 5.5')
  expect(modelName('claude-opus-5-5[1m]')).toBe('Opus 5.5')
  expect(modelName('claude-sonnet-5-5')).toBe('Sonnet 5.5')
  expect(modelName('claude-fable-5-2')).toBe('Fable 5.2')
  expect(modelName('claude-haiku-4-5-20251001')).toBe('Haiku 4.5')
})

test('a model id of any other form is shown as given', () => {
  expect(modelName('gpt-5')).toBe('gpt-5')
  expect(modelName('claude-opus')).toBe('claude-opus')
  expect(modelName('haiku')).toBe('haiku')
  expect(modelName('')).toBe('')
})
