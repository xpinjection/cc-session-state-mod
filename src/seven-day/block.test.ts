// This session's 7-day reading comes from every measurement, whichever unit
// moved: shared through the store under its own key with the five-hour block's
// versioned read and conditional write, and held as a session value written
// without `lasts`. The measurement passes on unchanged whatever the store does.
import type { On, SessionMeasureInput, UsageUnit } from 'claude-code'
import { expect, mock, test, type Engine } from 'claude-code/testing'

import type { SevenDayReading } from '../../types'
import { measured, measuredWeek, quiet, sevenDay, sevenDayShown, store, type StoreStandIn } from '../testkit'

const DAY = 86_400_000
const HOUR = 3_600_000
const MIN = 60_000

/** 18:00 on Tuesday 8 December; the week resets at 10:00 on Friday 11 December. */
const NOW = new Date(2026, 11, 8, 18, 0).getTime()
const RESETS = new Date(2026, 11, 11, 10, 0).getTime()

/** A reading of the week that resets at `RESETS`. */
const ofWeek = (fields: Partial<SevenDayReading> = {}) => sevenDay({ resetsAt: RESETS, at: NOW - 30 * MIN, ...fields })

type Session = {
  held: StoreStandIn
  /** Each write of the session value: its value and `lasts`. */
  values: { value: unknown; lasts: unknown }[]
  /** The writes the store had seen when the measurement reached the engine, per measurement. */
  writesAtEngine: number[]
  /** Raises a measurement and resolves to its result. */
  measure: (input: SessionMeasureInput) => Promise<unknown>
}

/**
 * The engine beneath a session: the clock at `NOW`, the store seeded with
 * `seed`, and measurements the engine answers by echoing `changed` with
 * `cost` added, so a test sees the result came from beneath.
 */
function session($: Engine, on: On, seed: Record<string, unknown> = {}): Session {
  quiet(on)
  mock.clock(on, { now: NOW })
  on('ui.invalidate', () => ({ value: undefined }))
  const held = store(on, seed)
  const values: Session['values'] = []
  on('state.set', { plugin: 'session-state', key: 'sevenDay' }, (_, e, next) => {
    values.push({ value: e.value, lasts: e.lasts })
    return next(e)
  })
  const writesAtEngine: number[] = []
  on('session.measure', (_, e) => {
    writesAtEngine.push(held.writes.length)
    return { changed: [...e.changed, 'cost'] }
  })
  return { held, values, writesAtEngine, measure: input => $.session.measure(input) }
}

/** What a measurement resolves to from beneath: its `changed` with `cost` added. */
const echoed = (input: SessionMeasureInput) => ({ changed: [...input.changed, 'cost'] })

test('a measurement with a 7-day window writes the store and the session value under the 7-day key', async ($, on) => {
  const { held, values, writesAtEngine, measure } = session($, on)

  const input = measuredWeek(40, RESETS)
  expect(await measure(input)).toEqual(echoed(input))
  const reading = { percentUsed: 40, resetsAt: RESETS, at: NOW }
  expect(held.value('sevenDay')).toEqual(reading)
  expect(held.writes).toEqual([{ key: 'sevenDay', value: reading, ifVersion: 0, isSet: true }])
  expect(values.map(write => write.value)).toEqual([reading])
  // The event reached the engine before anything was written.
  expect(writesAtEngine).toEqual([0])
})

test("the session value's writes carry no lasts: it belongs to the account", async ($, on) => {
  const { values, measure } = session($, on)

  await measure(measuredWeek(40, RESETS))
  await measure(measuredWeek(41, RESETS))
  expect(values).toHaveLength(2)
  expect(values.every(write => write.lasts === undefined)).toBe(true)
})

test('a measurement without a 7-day window changes nothing', async ($, on) => {
  const { held, values, measure } = session($, on, { sevenDay: ofWeek() })

  const week = measuredWeek(40, RESETS)
  const inputs: SessionMeasureInput[] = [
    { ...week, rateLimits: [] },
    { ...week, rateLimits: [{ kind: 'five_hour', percentUsed: 40 }] },
    { ...week, rateLimits: [{ kind: 'seven_day', percentUsed: 40 }] },
    { ...week, rateLimits: [{ kind: 'seven_day', percentUsed: 40, resetsAt: 'next Friday' }] },
    { ...week, changed: ['context'], rateLimits: [] },
  ]
  for (const input of inputs) expect(await measure(input)).toEqual(echoed(input))
  expect(held.writes).toEqual([])
  expect(held.version('sevenDay')).toBe(1)
  expect(values).toEqual([])
})

test('a measurement naming any single unit reaches the hook', async ($, on) => {
  const { held, values, measure } = session($, on)

  const units: UsageUnit[] = ['context', 'rateLimits', 'cost', 'promptCache']
  for (const [index, unit] of units.entries()) {
    // A share one point higher each time, so each measurement that reaches the hook writes.
    const input = measuredWeek(40 + index, RESETS, [unit])
    expect(await measure(input)).toEqual(echoed(input))
  }
  expect(held.writes.map(write => (write.value as SevenDayReading).percentUsed)).toEqual([40, 41, 42, 43])
  expect(values.map(write => (write.value as SevenDayReading).percentUsed)).toEqual([40, 41, 42, 43])
})

test('a measurement naming every unit reaches the hook once', async ($, on) => {
  const { held, measure } = session($, on)

  const input = measuredWeek(40, RESETS, ['context', 'rateLimits', 'cost', 'promptCache'])
  expect(await measure(input)).toEqual(echoed(input))
  expect(held.writes).toHaveLength(1)
})

test('a lower share of the same week lowers neither the store nor the session value', async ($, on) => {
  const { held, values, measure } = session($, on, { sevenDay: ofWeek({ percentUsed: 45 }) })

  const input = measuredWeek(40, RESETS)
  expect(await measure(input)).toEqual(echoed(input))
  expect(held.writes).toEqual([])
  expect(held.value('sevenDay')).toEqual(ofWeek({ percentUsed: 45 }))
  expect(values.map(write => write.value)).toEqual([ofWeek({ percentUsed: 45 })])
})

test("a lost conditional write takes the other session's reading on the retry", async ($, on) => {
  const { held, values, measure } = session($, on, { sevenDay: ofWeek({ percentUsed: 20 }) })
  const theirs = ofWeek({ percentUsed: 65, at: NOW - MIN })
  held.beforeWrite = () => held.put('sevenDay', theirs)

  const input = measuredWeek(30, RESETS)
  expect(await measure(input)).toEqual(echoed(input))
  // Written once at the version it read, missed; read again, theirs wins: no second write.
  expect(held.writes.map(write => [write.key, write.ifVersion, write.isSet])).toEqual([['sevenDay', 1, false]])
  expect(held.value('sevenDay')).toEqual(theirs)
  expect(values.map(write => write.value)).toEqual([theirs])
})

test('a lost conditional write is tried once more with the merge', async ($, on) => {
  const { held, measure } = session($, on, { sevenDay: ofWeek({ percentUsed: 20 }) })
  held.beforeWrite = () => held.put('sevenDay', ofWeek({ percentUsed: 65, at: NOW - MIN }))

  await measure(measuredWeek(70, RESETS))
  expect(held.writes.map(write => [write.ifVersion, write.isSet])).toEqual([
    [1, false],
    [2, true],
  ])
  expect(held.value('sevenDay')).toEqual({ percentUsed: 70, resetsAt: RESETS, at: NOW })
})

test('the same share read again writes the newer time', async ($, on) => {
  const { held, measure } = session($, on, { sevenDay: ofWeek({ at: NOW - 28 * MIN }) })

  await measure(measuredWeek(45, RESETS))
  expect(held.value('sevenDay')).toEqual({ percentUsed: 45, resetsAt: RESETS, at: NOW })
  expect(held.version('sevenDay')).toBe(2)
})

test("a refused write leaves the session value on this session's reading, and the event passes on", async ($, on) => {
  const { held, values, measure } = session($, on)
  held.isWriteRefused = true

  const input = measuredWeek(40, RESETS)
  expect(await measure(input)).toEqual(echoed(input))
  expect(held.value('sevenDay')).toBeUndefined()
  expect(values.map(write => write.value)).toEqual([{ percentUsed: 40, resetsAt: RESETS, at: NOW }])
})

test("a store that cannot be read leaves the session value on this session's reading, and the event passes on", async ($, on) => {
  const { held, values, measure } = session($, on, { sevenDay: ofWeek({ percentUsed: 60 }) })
  held.isReadRefused = true

  const input = measuredWeek(40, RESETS)
  expect(await measure(input)).toEqual(echoed(input))
  expect(held.writes).toEqual([])
  expect(values.map(write => write.value)).toEqual([{ percentUsed: 40, resetsAt: RESETS, at: NOW }])
})

test('a malformed stored value is written over by the next reading', async ($, on) => {
  const { held, measure } = session($, on, { sevenDay: { ...ofWeek(), percentUsed: 101 } })

  await measure(measuredWeek(40, RESETS))
  expect(held.value('sevenDay')).toEqual({ percentUsed: 40, resetsAt: RESETS, at: NOW })
})

test('a newer reading of another week still running wins over an older one, in the store, the session value and the pill', async ($, on) => {
  // Read ten minutes ago: 60% of a week that resets on Friday at 10:00.
  const older = ofWeek({ percentUsed: 60, at: NOW - 10 * MIN })
  const { held, values, measure } = session($, on, { sevenDay: older })

  // Read now: 10% of a week that resets on Thursday at 09:00.
  const thursday = new Date(2026, 11, 10, 9, 0).getTime()
  await measure(measuredWeek(10, thursday))
  const newer = { percentUsed: 10, resetsAt: thursday, at: NOW }
  expect(held.value('sevenDay')).toEqual(newer)
  expect(held.writes).toEqual([{ key: 'sevenDay', value: newer, ifVersion: 1, isSet: true }])
  expect(values.map(write => write.value)).toEqual([newer])
  expect((await sevenDayShown($))?.texts).toEqual(['7d', '10%'])
})

test("a reading of the next week replaces a reset one, in the store and the session's", async ($, on) => {
  const { held, values, measure } = session($, on, { sevenDay: sevenDay({ percentUsed: 95, resetsAt: NOW - MIN, at: NOW - 2 * MIN }) })

  await measure(measuredWeek(3, NOW + 7 * DAY - HOUR))
  const next = { percentUsed: 3, resetsAt: NOW + 7 * DAY - HOUR, at: NOW }
  expect(held.value('sevenDay')).toEqual(next)
  expect(values.map(write => write.value)).toEqual([next])
})

test('with both windows in a measurement, each block writes its own key', async ($, on) => {
  const { held, measure } = session($, on)

  // A 5-hour window resetting at 20:00, beside a weekly one at 6% resetting 5 days later.
  const input = measured(37, NOW + 2 * HOUR)
  expect(await measure(input)).toEqual(echoed(input))
  expect(held.value('fiveHour')).toEqual({ percentUsed: 37, resetsAt: NOW + 2 * HOUR, at: NOW })
  expect(held.value('sevenDay')).toEqual({ percentUsed: 6, resetsAt: NOW + 2 * HOUR + 5 * DAY, at: NOW })
  expect(held.writes.map(write => write.key).sort()).toEqual(['fiveHour', 'sevenDay'])
})
