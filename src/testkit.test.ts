// The test kit's store stand-in, checked against what the engine's store does.
// A test's own hooks make no calls on `$`, so the plugin's own store calls
// drive it: each measurement with a 5-hour window reads the store versioned
// and writes it under a condition.
import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import { measured, store } from './testkit'

const HOUR = 3_600_000

/** Answers what a measurement and the clock need beneath the plugin. */
function measuring(on: On) {
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('ui.invalidate', () => ({ value: undefined }))
  return mock.clock(on, { now: HOUR })
}

test('the store stand-in starts with what it is seeded with, at version 1', async ($, on) => {
  measuring(on)
  const held = store(on, { fiveHour: { percentUsed: 50, resetsAt: 2 * HOUR, at: 0 } })

  // A lower share of the same window: what is stored stays, unwritten.
  await $.session.measure(measured(40, 2 * HOUR))
  expect(held.version('fiveHour')).toBe(1)
  expect(held.value('fiveHour')).toEqual({ percentUsed: 50, resetsAt: 2 * HOUR, at: 0 })
  expect(held.writes).toEqual([])
})

test('each write moves the version on', async ($, on) => {
  measuring(on)
  const held = store(on)

  await $.session.measure(measured(40, 2 * HOUR))
  expect(held.version('fiveHour')).toBe(1)
  await $.session.measure(measured(41, 2 * HOUR))
  expect(held.version('fiveHour')).toBe(2)
  expect(held.writes.map(write => [write.ifVersion, write.isSet])).toEqual([
    [0, true],
    [1, true],
  ])
})

test('a write at a stale version is not set', async ($, on) => {
  measuring(on)
  const held = store(on, { fiveHour: { percentUsed: 20, resetsAt: 2 * HOUR, at: 0 } })
  held.beforeWrite = () => held.put('fiveHour', { percentUsed: 30, resetsAt: 2 * HOUR, at: 1 })

  await $.session.measure(measured(40, 2 * HOUR))
  expect(held.writes.map(write => [write.ifVersion, write.isSet])).toEqual([
    [1, false],
    [2, true],
  ])
  expect(held.version('fiveHour')).toBe(3)
})

test('the switches make reads or writes reject, writing nothing', async ($, on) => {
  measuring(on)
  const held = store(on, { fiveHour: { percentUsed: 20, resetsAt: 2 * HOUR, at: 0 } })

  held.isWriteRefused = true
  await $.session.measure(measured(40, 2 * HOUR))
  held.isWriteRefused = false
  held.isReadRefused = true
  await $.session.measure(measured(41, 2 * HOUR))

  expect(held.writes).toEqual([])
  expect(held.version('fiveHour')).toBe(1)
  expect(held.value('fiveHour')).toEqual({ percentUsed: 20, resetsAt: 2 * HOUR, at: 0 })
})

test('values read back as JSON, as the store keeps them', async ($, on) => {
  measuring(on)
  const held = store(on, { other: { at: 1, dropped: undefined } })

  expect(held.value('other')).toEqual({ at: 1 })
  const read = held.value('other') as Record<string, unknown>
  read.at = 2
  expect(held.value('other')).toEqual({ at: 1 })
})
