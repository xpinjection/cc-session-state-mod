import { expect, mock, test } from 'claude-code/testing'

import type { On } from 'claude-code'

import type { FiveHourReading } from '../../types'
import { cacheEngine, fiveHour, fiveHourShown, pillKeys, promptCache, quiet, reading, store } from '../testkit'
import { LOOKS } from './bar'

const HOUR = 3_600_000

/** A local time on 5 December 2026, as the card's clock times read it. */
const at = (hours: number, minutes: number, seconds = 0) => new Date(2026, 11, 5, hours, minutes, seconds).getTime()

/** The engine beneath at `now`, with `held` as the session's 5-hour reading. */
function holding(on: On, held: FiveHourReading | null, now: number) {
  mock.clock(on, { now })
  on('ui.invalidate', () => ({ value: undefined }))
  store(on)
  on('state.get', { plugin: 'session-state', key: 'fiveHour' }, () => ({ value: { value: held, version: 1 } }))
}

/** A window from 09:00 to 14:00. */
const window = (percentUsed: number, fields: Partial<FiveHourReading> = {}) =>
  fiveHour({ percentUsed, resetsAt: at(14, 0), at: at(11, 30), ...fields })

test('the 5-hour pill is drawn right of the context pill, ahead of the cache pill', async ($, on) => {
  on('state.get', { plugin: 'session-state', key: 'reading' }, () => ({ value: { value: reading(), version: 1 } }))
  cacheEngine(on, { promptCache: promptCache({ expiresAt: at(12, 47) }), model: 'claude-opus-5-5', sessionId: 'session-1' })
  holding(on, window(37), at(12, 0))

  expect(await pillKeys($)).toEqual(['context', 'five-hour', 'cache'])
})

test('while the context pill is hidden, the 5-hour pill is drawn first', async ($, on) => {
  // A new session before its first response: no context size, no cache yet.
  cacheEngine(on, { promptCache: undefined, model: 'claude-opus-5-5', sessionId: 'session-1' })
  holding(on, window(37), at(12, 0))

  expect(await pillKeys($)).toEqual(['five-hour'])
})

test('while the context pill is hidden, the 5-hour pill is drawn ahead of the cache pill', async ($, on) => {
  cacheEngine(on, { promptCache: promptCache({ expiresAt: at(12, 47) }), model: 'claude-opus-5-5', sessionId: 'session-1' })
  holding(on, window(37), at(12, 0))

  expect(await pillKeys($)).toEqual(['five-hour', 'cache'])
})

test('with no reading the pill is hidden', async ($, on) => {
  quiet(on)
  holding(on, null, at(12, 0))

  expect(await fiveHourShown($)).toBeNull()
})

test('a malformed session value counts as no reading', async ($, on) => {
  quiet(on)
  holding(on, { ...window(37), percentUsed: 140 }, at(12, 0))

  expect(await fiveHourShown($)).toBeNull()
})

test('once the window has reset the pill is hidden', async ($, on) => {
  quiet(on)
  holding(on, window(97), at(14, 0))

  expect(await fiveHourShown($)).toBeNull()
})

test('behind the clock the pill shows 5h, the bar, the share and the time left, green', async ($, on) => {
  quiet(on)
  holding(on, window(37.8), at(11, 37, 20))

  const shown = await fiveHourShown($)
  expect(shown).toMatchObject({ texts: ['5h', '37%', '· 2h 22m'], color: undefined, fill: LOOKS.green.tint.fill })
  expect(shown?.alt).toBe('5-hour limit: 37% used')
  expect(shown?.bar).toContain(`fill="${LOOKS.green.color}"`)
})

test('ahead of the clock the share and the bar are amber', async ($, on) => {
  quiet(on)
  holding(on, window(68), at(12, 0))

  const shown = await fiveHourShown($)
  expect(shown).toMatchObject({ texts: ['5h', '68%', '· 2h 0m'], color: 'warning', fill: LOOKS.amber.tint.fill })
  expect(shown?.bar).toContain(`fill="${LOOKS.amber.color}"`)
})

test('far ahead of the clock, or nearly used up, the share and the bar are red', async ($, on) => {
  quiet(on)
  const now = { value: window(80) }
  mock.clock(on, { now: at(12, 0) })
  on('ui.invalidate', () => ({ value: undefined }))
  store(on)
  on('state.get', { plugin: 'session-state', key: 'fiveHour' }, () => ({ value: { value: now.value, version: 1 } }))

  const far = await fiveHourShown($)
  expect(far).toMatchObject({ color: 'error', fill: LOOKS.red.tint.fill })
  expect(far?.bar).toContain(`fill="${LOOKS.red.color}"`)

  now.value = window(100)
  expect(await fiveHourShown($)).toMatchObject({ texts: ['5h', '100%', '· 2h 0m'], color: 'error' })
})

test('the card shows the reset, the pace and when the reading was taken, only on hover', async ($, on) => {
  quiet(on)
  holding(on, fiveHour({ percentUsed: 65, resetsAt: at(14, 52), at: at(12, 2) }), at(12, 30))

  const shown = await fiveHourShown($)
  expect(shown?.card).toEqual(['Resets at 14:52, in 2h 22m', '12 points ahead of the clock', 'Read at 12:02'])
  expect(shown?.isCardOnHover).toBe(true)
})

test('in the first 15 minutes the pill stays green and the card says when the pace counts', async ($, on) => {
  quiet(on)
  holding(on, window(12, { resetsAt: at(14, 0) }), at(9, 10))

  const shown = await fiveHourShown($)
  expect(shown?.color).toBeUndefined()
  expect(shown?.card[1]).toBe('Pace counts from 09:15')
})

test('the whole share used at the window\'s start is hatched across the whole bar, red', async ($, on) => {
  quiet(on)
  holding(on, window(100, { resetsAt: at(9, 1) + 5 * HOUR }), at(9, 1))

  const shown = await fiveHourShown($)
  expect(shown).toMatchObject({ texts: ['5h', '100%', '· 5h 0m'], color: 'error' })
  expect(shown?.bar).toContain('<rect id="fiveh-hatch" x="0.00" width="68.00"')
  expect(shown?.card[0]).toBe(`Limit reached · resets at 14:01, in 5h 0m`)
})
