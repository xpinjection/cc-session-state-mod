// This session's reading comes from every measurement: shared through the
// store with a versioned read and a conditional write, and held as a session
// value written without `lasts`. The measurement passes on unchanged whatever
// the store does.
import type { On, SessionMeasureInput } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import type { FiveHourReading } from '../../types'
import { fiveHour, fiveHourOnly, fiveHourShown, measured, quiet, store, type StoreStandIn } from '../testkit'

const HOUR = 3_600_000
const MIN = 60_000

/** Ten o'clock on an arbitrary day; the window resets two hours later. */
const NOW = Date.UTC(2026, 11, 5, 10, 0)
const RESETS = NOW + 2 * HOUR

/** A reading of the window that resets at `RESETS`. */
const ofWindow = (fields: Partial<FiveHourReading> = {}) => fiveHour({ resetsAt: RESETS, at: NOW - 30 * MIN, ...fields })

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
function session($: Parameters<typeof fiveHourShown>[0], on: On, seed: Record<string, unknown> = {}): Session {
  quiet(on)
  mock.clock(on, { now: NOW })
  on('ui.invalidate', () => ({ value: undefined }))
  const held = store(on, seed)
  const values: Session['values'] = []
  on('state.set', { plugin: 'session-state', key: 'fiveHour' }, (_, e, next) => {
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

test('a measurement with a 5-hour window writes the store and the session value', async ($, on) => {
  const { held, values, writesAtEngine, measure } = session($, on)

  expect(await measure(fiveHourOnly(measured(40, RESETS)))).toEqual({ changed: ['rateLimits', 'cost'] })
  const reading = { percentUsed: 40, resetsAt: RESETS, at: NOW }
  expect(held.value('fiveHour')).toEqual(reading)
  expect(held.writes).toEqual([{ key: 'fiveHour', value: reading, ifVersion: 0, isSet: true }])
  expect(values.map(write => write.value)).toEqual([reading])
  // The event reached the engine before anything was written.
  expect(writesAtEngine).toEqual([0])
  expect((await fiveHourShown($))?.texts[1]).toBe('40%')
})

test("the session value's writes carry no lasts: it belongs to the account", async ($, on) => {
  const { values, measure } = session($, on)

  await measure(fiveHourOnly(measured(40, RESETS)))
  await measure(fiveHourOnly(measured(41, RESETS)))
  expect(values).toHaveLength(2)
  expect(values.every(write => write.lasts === undefined)).toBe(true)
})

test('a measurement without a 5-hour window changes nothing', async ($, on) => {
  const { held, values, measure } = session($, on, { fiveHour: ofWindow() })

  const weekly = measured(40, RESETS)
  const inputs: SessionMeasureInput[] = [
    { ...weekly, rateLimits: [] },
    { ...weekly, rateLimits: weekly.rateLimits.filter(limit => limit.kind !== 'five_hour') },
    { ...weekly, rateLimits: [{ kind: 'five_hour', percentUsed: 40 }] },
    { ...weekly, changed: ['context'], rateLimits: [] },
  ]
  for (const input of inputs) expect(await measure(input)).toEqual({ changed: [...input.changed, 'cost'] })
  // The weekly window is the seven-day block's to write.
  expect(held.writes.filter(write => write.key === 'fiveHour')).toEqual([])
  expect(held.version('fiveHour')).toBe(1)
  expect(values).toEqual([])
})

test('a lower share of the same window lowers neither the store nor the session value', async ($, on) => {
  const { held, measure } = session($, on, { fiveHour: ofWindow({ percentUsed: 45 }) })

  expect(await measure(fiveHourOnly(measured(40, RESETS)))).toEqual({ changed: ['rateLimits', 'cost'] })
  expect(held.writes).toEqual([])
  expect(held.value('fiveHour')).toEqual(ofWindow({ percentUsed: 45 }))
  expect((await fiveHourShown($))?.texts[1]).toBe('45%')
})

test("a lost conditional write takes the other session's reading on the retry", async ($, on) => {
  const { held, measure } = session($, on, { fiveHour: ofWindow({ percentUsed: 20 }) })
  const theirs = ofWindow({ percentUsed: 65, at: NOW - MIN })
  held.beforeWrite = () => held.put('fiveHour', theirs)

  expect(await measure(fiveHourOnly(measured(30, RESETS)))).toEqual({ changed: ['rateLimits', 'cost'] })
  // Written once at the version it read, missed; read again, theirs wins: no second write.
  expect(held.writes.map(write => [write.ifVersion, write.isSet])).toEqual([[1, false]])
  expect(held.value('fiveHour')).toEqual(theirs)
  expect((await fiveHourShown($))?.texts[1]).toBe('65%')
})

test('a lost conditional write is tried once more with the merge', async ($, on) => {
  const { held, measure } = session($, on, { fiveHour: ofWindow({ percentUsed: 20 }) })
  held.beforeWrite = () => held.put('fiveHour', ofWindow({ percentUsed: 65, at: NOW - MIN }))

  await measure(fiveHourOnly(measured(70, RESETS)))
  expect(held.writes.map(write => [write.ifVersion, write.isSet])).toEqual([
    [1, false],
    [2, true],
  ])
  expect(held.value('fiveHour')).toEqual({ percentUsed: 70, resetsAt: RESETS, at: NOW })
})

test('after two lost writes the session still holds the merge it knows', async ($, on) => {
  const { held, measure } = session($, on, { fiveHour: ofWindow({ percentUsed: 20 }) })
  held.beforeWrite = () => {
    held.put('fiveHour', ofWindow({ percentUsed: 25 }))
    held.beforeWrite = () => held.put('fiveHour', ofWindow({ percentUsed: 26 }))
  }

  expect(await measure(fiveHourOnly(measured(30, RESETS)))).toEqual({ changed: ['rateLimits', 'cost'] })
  expect(held.writes.map(write => write.isSet)).toEqual([false, false])
  expect((await fiveHourShown($))?.texts[1]).toBe('30%')
})

test('the same share read again writes the newer time', async ($, on) => {
  const { held, measure } = session($, on, { fiveHour: ofWindow({ at: NOW - 28 * MIN }) })

  await measure(fiveHourOnly(measured(45, RESETS)))
  expect(held.value('fiveHour')).toEqual({ percentUsed: 45, resetsAt: RESETS, at: NOW })
  expect(held.version('fiveHour')).toBe(2)
})

test("a refused write leaves the pill on this session's reading, and the event passes on", async ($, on) => {
  const { held, measure } = session($, on)
  held.isWriteRefused = true

  expect(await measure(fiveHourOnly(measured(40, RESETS)))).toEqual({ changed: ['rateLimits', 'cost'] })
  expect(held.value('fiveHour')).toBeUndefined()
  expect((await fiveHourShown($))?.texts[1]).toBe('40%')
})

test("a store that cannot be read leaves the pill on this session's reading, and the event passes on", async ($, on) => {
  const { held, measure } = session($, on, { fiveHour: ofWindow({ percentUsed: 60 }) })
  held.isReadRefused = true

  expect(await measure(fiveHourOnly(measured(40, RESETS)))).toEqual({ changed: ['rateLimits', 'cost'] })
  expect(held.writes).toEqual([])
  expect((await fiveHourShown($))?.texts[1]).toBe('40%')
})

test('a malformed stored value is written over by the next reading', async ($, on) => {
  const { held, measure } = session($, on, { fiveHour: { ...ofWindow(), percentUsed: -5 } })

  await measure(fiveHourOnly(measured(40, RESETS)))
  expect(held.value('fiveHour')).toEqual({ percentUsed: 40, resetsAt: RESETS, at: NOW })
})

test('a newer reading of another window still running wins over an older one, in the store, the session value and the pill', async ($, on) => {
  // Read ten minutes ago: 60% of a window that resets at 16:00.
  const older = fiveHour({ percentUsed: 60, resetsAt: NOW + 6 * HOUR, at: NOW - 10 * MIN })
  const { held, values, measure } = session($, on, { fiveHour: older })

  // Read now: 10% of a window that resets at 15:00.
  await measure(fiveHourOnly(measured(10, NOW + 5 * HOUR)))
  const newer = { percentUsed: 10, resetsAt: NOW + 5 * HOUR, at: NOW }
  expect(held.value('fiveHour')).toEqual(newer)
  expect(held.writes).toEqual([{ key: 'fiveHour', value: newer, ifVersion: 1, isSet: true }])
  expect(values.map(write => write.value)).toEqual([newer])
  expect((await fiveHourShown($))?.texts[1]).toBe('10%')
})

test("a reading of the next window replaces a reset one, in the store and the session's", async ($, on) => {
  const { held, measure } = session($, on, { fiveHour: fiveHour({ percentUsed: 95, resetsAt: NOW - MIN, at: NOW - 2 * MIN }) })

  await measure(fiveHourOnly(measured(3, NOW + 5 * HOUR)))
  expect(held.value('fiveHour')).toEqual({ percentUsed: 3, resetsAt: NOW + 5 * HOUR, at: NOW })
  expect((await fiveHourShown($))?.texts[1]).toBe('3%')
})
