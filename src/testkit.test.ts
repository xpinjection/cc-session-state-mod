// The test kit's store stand-in, checked against what the engine's store does.
// A test's own hooks make no calls on `$`, so the plugin's own store calls
// drive it: each measurement with a 5-hour window reads the store versioned
// and writes it under a condition. Each holds the 5-hour window alone, so the
// seven-day block writes nothing here.
import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import { fiveHourOnly, launchRow, listedAgent, measured, notificationRow, store, subagentsSession, subagentsShown, textRow } from './testkit'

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
  await $.session.measure(fiveHourOnly(measured(40, 2 * HOUR)))
  expect(held.version('fiveHour')).toBe(1)
  expect(held.value('fiveHour')).toEqual({ percentUsed: 50, resetsAt: 2 * HOUR, at: 0 })
  expect(held.writes).toEqual([])
})

test('each write moves the version on', async ($, on) => {
  measuring(on)
  const held = store(on)

  await $.session.measure(fiveHourOnly(measured(40, 2 * HOUR)))
  expect(held.version('fiveHour')).toBe(1)
  await $.session.measure(fiveHourOnly(measured(41, 2 * HOUR)))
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

  await $.session.measure(fiveHourOnly(measured(40, 2 * HOUR)))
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
  await $.session.measure(fiveHourOnly(measured(40, 2 * HOUR)))
  held.isWriteRefused = false
  held.isReadRefused = true
  await $.session.measure(fiveHourOnly(measured(41, 2 * HOUR)))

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

// The transcript and agent list stand-ins. A test's `$` has no
// `session.messages` or `agent.list`, so the subagents block's own reads drive
// them: its first read at once after the first drawing, and a read at once
// after an agent's turn.

test('a full read gives each row its uuid, and an after read only the newer rows', async ($, on) => {
  const session = subagentsSession($, on, [textRow('user', 'Look around.'), launchRow('a1')])
  await session.draw()
  await session.advance(0)

  expect(session.held.reads).toEqual([{ last: 4096 }])
  expect(session.value()).toMatchObject({ lastRow: 'row-2', isRead: true })
  expect(session.value()?.agents.map(agent => agent.id)).toEqual(['a1'])

  session.held.add(notificationRow('a1', 'completed', 40_000, 8_000), launchRow('a2'))
  await session.agentTurn('a1')
  await session.advance(0)

  expect(session.held.reads).toEqual([{ last: 4096 }, { after: 'row-2' }])
  expect(session.value()?.lastRow).toBe('row-4')
  expect(session.value()?.agents.map(agent => [agent.id, agent.end])).toEqual([
    ['a1', 'completed'],
    ['a2', null],
  ])
})

test('an after read from a row that is gone answers a deny, and the block reads in full', async ($, on) => {
  const session = subagentsSession($, on, [textRow('user', 'Look around.'), launchRow('a1')])
  await session.draw()
  await session.advance(0)

  session.held.gone.add('row-2')
  session.held.add(launchRow('a2'))
  await session.agentTurn('a1')
  await session.advance(0)

  expect(session.held.reads).toEqual([{ last: 4096 }, { after: 'row-2' }, { last: 4096 }])
  expect(session.value()?.agents.map(agent => agent.id)).toEqual(['a1', 'a2'])
})

test('the switches make transcript reads and the agent list reject', async ($, on) => {
  const session = subagentsSession($, on, [textRow('user', 'Look around.'), launchRow('a1')])
  session.held.list = [listedAgent({ id: 'a1' })]
  session.held.isReadRefused = true
  session.held.isListRefused = true
  await session.draw()
  await session.advance(0)

  expect(session.value()).toMatchObject({ agents: [], isRead: false })

  session.held.isReadRefused = false
  await session.agentTurn('a1')
  await session.advance(0)

  expect(session.value()).toMatchObject({ isRead: true })
  // The list rejects, so the agent it would show running reads as ended.
  expect((await subagentsShown($))?.texts).toEqual(['1'])
})
