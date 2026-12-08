// Which windows the session's account has: read from Claude Code's rate limits
// after each main-thread turn that got a reply, held as a session value
// written without `lasts`, and checked before use. The turn passes on as it
// came, whatever the read or the write does.
import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import { INTERRUPTED, TURN, agents, limitsOf, type World } from '../testkit'
import { asWindows, windowsOf } from './windows'

// The value of the rate limits.

test('both windows reported, one alone, or none', () => {
  expect(windowsOf(limitsOf('five_hour', 'seven_day'))).toEqual({ fiveHour: true, sevenDay: true })
  expect(windowsOf(limitsOf('five_hour'))).toEqual({ fiveHour: true, sevenDay: false })
  expect(windowsOf(limitsOf('seven_day'))).toEqual({ fiveHour: false, sevenDay: true })
  expect(windowsOf([])).toEqual({ fiveHour: false, sevenDay: false })
})

test('a kind beside the two windows is ignored', () => {
  expect(windowsOf(limitsOf('spend_limit'))).toEqual({ fiveHour: false, sevenDay: false })
  expect(windowsOf(limitsOf('spend_limit', 'seven_day'))).toEqual({ fiveHour: false, sevenDay: true })
})

test('a held value is read as it was written, and a malformed one as none', () => {
  expect(asWindows({ fiveHour: false, sevenDay: true })).toEqual({ fiveHour: false, sevenDay: true })
  expect(asWindows({ fiveHour: true, sevenDay: true, other: 1 })).toEqual({ fiveHour: true, sevenDay: true })
  for (const value of [
    null,
    undefined,
    true,
    'windows',
    [true, true],
    { fiveHour: true },
    { sevenDay: false },
    { fiveHour: 'yes', sevenDay: true },
    { fiveHour: true, sevenDay: 1 },
    { fiveHour: null, sevenDay: null },
  ]) {
    expect(asWindows(value)).toBeNull()
  }
})

// The turn.complete hook.

type Session = {
  world: World
  /** Each write of the session value: its value and `lasts`. */
  values: { value: unknown; lasts: unknown }[]
  /** While true, Claude Code's usage cannot be read. */
  refused: { usage: boolean }
}

/**
 * The engine beneath a session whose last response reported `rateLimits`:
 * the session's figures, a clock and the agent list for a subagent's turn,
 * and each write of the windows value. The engine answers a turn's end with
 * `engine: ` before the answer, so a test sees the result came from beneath.
 */
function session(on: On, rateLimits = limitsOf('five_hour', 'seven_day')): Session {
  const world: World = { context: { tokens: 48_000, window: 266_000 }, sessionId: 'session-1', rateLimits }
  const refused = { usage: false }
  on('session.usage', () =>
    refused.usage
      ? { deny: 'not now' }
      : { value: { startedAt: 0, context: world.context, rateLimits: world.rateLimits ?? [] } },
  )
  on('session.id', () => ({ value: world.sessionId }))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('turn.complete', (_, e) => ({ text: `engine: ${e.answer}` }))
  mock.clock(on, { now: 3_600_000 })
  on('ui.invalidate', () => ({ value: undefined }))
  agents(on)
  const values: Session['values'] = []
  on('state.set', { plugin: 'session-state', key: 'windows' }, (_, e, next) => {
    values.push({ value: e.value, lasts: e.lasts })
    return next(e)
  })
  return { world, values, refused }
}

test('a main-thread reply holds the windows its response reported', async ($, on) => {
  const { world, values } = session(on)

  expect(await $.turn.complete(TURN)).toEqual({ text: 'engine: Done.' })
  world.rateLimits = []
  expect(await $.turn.complete({ ...TURN, turnId: 'turn-2' })).toEqual({ text: 'engine: Done.' })
  world.rateLimits = limitsOf('seven_day')
  expect(await $.turn.complete({ ...TURN, turnId: 'turn-3' })).toEqual({ text: 'engine: Done.' })

  expect(values.map(write => write.value)).toEqual([
    { fiveHour: true, sevenDay: true },
    { fiveHour: false, sevenDay: false },
    { fiveHour: false, sevenDay: true },
  ])
})

test("the value's writes carry no lasts: it describes the running process's account", async ($, on) => {
  const { world, values } = session(on)

  await $.turn.complete(TURN)
  world.rateLimits = []
  await $.turn.complete({ ...TURN, turnId: 'turn-2' })

  expect(values).toHaveLength(2)
  expect(values.every(write => write.lasts === undefined)).toBe(true)
})

test('every end reason with a reply holds the windows', async ($, on) => {
  const { world, values } = session(on, [])

  const ends = [
    { ...TURN, reason: 'aborted', isAborted: true },
    { ...TURN, reason: 'error' },
    { ...TURN, reason: 'refusal', refusal: { category: null, explanation: 'No.' } },
    { ...TURN, reason: 'answer' },
  ] as const
  const kinds = [['five_hour'], ['seven_day'], ['five_hour', 'seven_day'], []]
  for (const [index, end] of ends.entries()) {
    world.rateLimits = limitsOf(...(kinds[index] ?? []))
    expect(await $.turn.complete({ ...end, turnId: `turn-${index}` })).toEqual({ text: 'engine: Done.' })
  }

  expect(values.map(write => write.value)).toEqual([
    { fiveHour: true, sevenDay: false },
    { fiveHour: false, sevenDay: true },
    { fiveHour: true, sevenDay: true },
    { fiveHour: false, sevenDay: false },
  ])
})

test("a subagent's turn, or one with no reply, leaves the value as it was", async ($, on) => {
  const { world, values } = session(on)

  await $.turn.complete(TURN)
  world.rateLimits = []
  expect(await $.turn.complete({ ...TURN, turnId: 'turn-a1', agentId: 'a1' })).toEqual({ text: 'engine: Done.' })
  expect(await $.turn.complete(INTERRUPTED)).toEqual({ text: 'engine: ' })

  expect(values.map(write => write.value)).toEqual([{ fiveHour: true, sevenDay: true }])
})

test('before any reply nothing is held, whatever the rate limits say', async ($, on) => {
  const { values } = session(on, [])

  expect(await $.turn.complete(INTERRUPTED)).toEqual({ text: 'engine: ' })
  expect(await $.turn.complete({ ...TURN, turnId: 'turn-a1', agentId: 'a1' })).toEqual({ text: 'engine: Done.' })

  expect(values).toEqual([])
})

test('the same windows again make no second write', async ($, on) => {
  const { world, values } = session(on)

  await $.turn.complete(TURN)
  await $.turn.complete({ ...TURN, turnId: 'turn-2' })
  // The same two windows, at other shares and in another order.
  world.rateLimits = [
    { kind: 'seven_day', percentUsed: 40, resetsAt: new Date(86_400_000).toISOString() },
    { kind: 'five_hour', percentUsed: 80, resetsAt: new Date(7_200_000).toISOString() },
  ]
  await $.turn.complete({ ...TURN, turnId: 'turn-3' })

  expect(values.map(write => write.value)).toEqual([{ fiveHour: true, sevenDay: true }])
})

test('a usage read that rejects leaves the value as it was, and the turn resolves as it did', async ($, on) => {
  const { world, values, refused } = session(on)

  await $.turn.complete(TURN)
  world.rateLimits = []
  refused.usage = true
  expect(await $.turn.complete({ ...TURN, turnId: 'turn-2' })).toEqual({ text: 'engine: Done.' })
  refused.usage = false
  expect(await $.turn.complete({ ...TURN, turnId: 'turn-3' })).toEqual({ text: 'engine: Done.' })

  expect(values.map(write => write.value)).toEqual([
    { fiveHour: true, sevenDay: true },
    { fiveHour: false, sevenDay: false },
  ])
})

test('a write that is refused leaves the value as it was, and the turn resolves as it did', async ($, on) => {
  const { values } = session(on)
  on('state.set', { plugin: 'session-state', key: 'windows' }, () => ({ deny: 'not now' }))

  expect(await $.turn.complete(TURN)).toEqual({ text: 'engine: Done.' })
  expect(await $.turn.complete({ ...TURN, turnId: 'turn-2' })).toEqual({ text: 'engine: Done.' })

  // Each reply tried again, since nothing was held.
  expect(values).toHaveLength(2)
})
