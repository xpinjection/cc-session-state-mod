import { expect, mock, test, type Engine } from 'claude-code/testing'

import type { On, SessionRateLimit } from 'claude-code'

import type { FiveHourReading } from '../../types'
import {
  INTERRUPTED,
  TURN,
  agents,
  cacheEngine,
  engine,
  fiveHour,
  fiveHourShown,
  measured,
  measuredWeek,
  onDay,
  pillKeys,
  promptCache,
  quiet,
  reading,
  store,
  type World,
} from '../testkit'
import { LOOKS } from './bar'

const HOUR = 3_600_000

/** A local time on 5 December 2026, as the card's clock times read it. */
const at = onDay(5)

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

// Hidden when the account has no 5-hour window: once a main-thread reply in
// this process reported none, whatever the store holds.

/** Another session's reading of the window from 09:00 to 14:00, taken at 11:50. */
const OTHERS = fiveHour({ percentUsed: 40, resetsAt: at(14, 0), at: at(11, 50) })

/**
 * A session at noon whose store holds `seed`: the engine stand-in, the clock,
 * the store, each redraw the plugin asks for, and each write of the windows
 * value with its `lasts`. `reply` raises a main-thread reply whose response
 * reported `rateLimits`: its measurement as it arrives, then the turn's end.
 */
function account($: Engine, on: On, seed: Record<string, unknown> = {}) {
  const world: World = { context: { window: 266_000 }, sessionId: 'session-1' }
  engine(on, world)
  agents(on)
  const clock = mock.clock(on, { now: at(12, 0) })
  const held = store(on, seed)
  const redraws: number[] = []
  on('ui.invalidate', (_, e) => {
    if (e.event === 'ui.render') redraws.push(clock.now())
    return { value: undefined }
  })
  on('session.measure', (_, e) => ({ changed: e.changed }))
  const windows: { value: unknown; lasts: unknown }[] = []
  on('state.set', { plugin: 'session-state', key: 'windows' }, (_, e, next) => {
    windows.push({ value: e.value, lasts: e.lasts })
    return next(e)
  })
  let turns = 0
  const reply = async (rateLimits: SessionRateLimit[]) => {
    world.rateLimits = rateLimits
    await $.session.measure({ context: world.context, rateLimits, changed: ['rateLimits'] })
    turns += 1
    await $.turn.complete({ ...TURN, turnId: `turn-${turns}` })
  }
  /** Draws the band, as the app does when it shows it, and lets the look it sets at once run. */
  const start = async () => {
    await fiveHourShown($)
    await clock.settle()
  }
  return { world, clock, held, redraws, windows, reply, start }
}

test('on an API key the pill hides after the first reply, writing nothing to the store, which keeps the other session\'s reading', async ($, on) => {
  const session = account($, on, { fiveHour: OTHERS })
  await session.start()
  expect((await fiveHourShown($))?.texts[1]).toBe('40%')

  await session.reply([])

  expect(await fiveHourShown($)).toBeNull()
  expect(session.held.writes.filter(write => write.key === 'fiveHour')).toEqual([])
  // What the other session reads, and shows, stays as it stored it.
  expect(session.held.value('fiveHour')).toEqual(OTHERS)
})

test('before the first response the pill shows the stored reading at once', async ($, on) => {
  const session = account($, on, { fiveHour: OTHERS })
  await session.start()

  expect((await fiveHourShown($))?.texts[1]).toBe('40%')
  expect(session.windows).toEqual([])
})

test('a malformed windows value counts as none: the pill shows the stored reading', async ($, on) => {
  const session = account($, on, { fiveHour: OTHERS })
  const values: unknown[] = [{ fiveHour: 'no', sevenDay: true }, { sevenDay: true }, false]
  let index = 0
  on('state.get', { plugin: 'session-state', key: 'windows' }, () => ({ value: { value: values[index] as never, version: 1 } }))
  await session.start()

  for (index = 0; index < values.length; index += 1) expect((await fiveHourShown($))?.texts[1]).toBe('40%')
})

test('with the weekly limit alone the 5-hour pill hides and the 7-day pill shows', async ($, on) => {
  const session = account($, on, { fiveHour: OTHERS })
  await session.start()

  // A week ending on 9 December at 10:00.
  await session.reply(measuredWeek(12, at(10, 0) + 4 * 24 * HOUR).rateLimits)

  expect(await fiveHourShown($)).toBeNull()
  expect(await pillKeys($)).toEqual(['seven-day'])
})

test('once a later reply reports the window again, the pill shows its reading', async ($, on) => {
  const session = account($, on, { fiveHour: OTHERS })
  await session.start()
  await session.reply([])
  expect(await fiveHourShown($)).toBeNull()

  // Signed in to a subscription: its own window, from 11:30 to 16:30.
  await session.reply(measured(12, at(16, 30)).rateLimits)

  expect((await fiveHourShown($))?.texts[1]).toBe('12%')
})

test('a new process starts with nothing held: the pill shows the stored reading until its first reply', async ($, on) => {
  // Each test is a process of its own. The engine brings back only values
  // kept with `lasts`, and the windows value never is: a resume, a rewind, a
  // branch or a restart starts as this process does.
  const session = account($, on, { fiveHour: OTHERS })
  await session.start()
  expect((await fiveHourShown($))?.texts[1]).toBe('40%')

  await session.reply([])
  expect(await fiveHourShown($)).toBeNull()
  expect(session.windows).toEqual([{ value: { fiveHour: false, sevenDay: false }, lasts: undefined }])
})

test('a turn with no reply, or a subagent\'s, changes nothing about whether the pill hides', async ($, on) => {
  const session = account($, on, { fiveHour: OTHERS })
  await session.start()

  await session.reply([])
  session.world.rateLimits = measured(12, at(16, 30)).rateLimits
  await $.turn.complete(INTERRUPTED)
  await $.turn.complete({ ...TURN, turnId: 'turn-a1', agentId: 'a1' })
  expect(await fiveHourShown($)).toBeNull()

  await session.reply(measured(12, at(16, 30)).rateLimits)
  session.world.rateLimits = []
  await $.turn.complete(INTERRUPTED)
  await $.turn.complete({ ...TURN, turnId: 'turn-a2', agentId: 'a2' })
  expect((await fiveHourShown($))?.texts[1]).toBe('12%')
})

test('a session without the window stays hidden when another session reads the window, and looks at the store no more', async ($, on) => {
  const session = account($, on, { fiveHour: OTHERS })
  await session.start()
  await session.reply([])
  expect(await fiveHourShown($)).toBeNull()
  const reads = session.held.reads.length
  const redraws = session.redraws.length

  // Another session reads 65% of the same window.
  session.held.put('fiveHour', fiveHour({ percentUsed: 65, resetsAt: at(14, 0), at: at(12, 1) }))
  await session.clock.advance(10 * 60_000)

  expect(await fiveHourShown($)).toBeNull()
  expect(session.held.reads.slice(reads).filter(read => read === 'fiveHour')).toEqual([])
  expect(session.redraws.slice(redraws)).toEqual([])
})

test('a pill hidden with no reading stops looking at the store once a reply reports no window', async ($, on) => {
  const session = account($, on)
  await session.start()
  // With nothing stored, the pill looks once a minute.
  await session.clock.advance(60_000)
  expect(session.held.reads.filter(key => key === 'fiveHour').length).toBe(2)

  await session.reply([])
  expect(await fiveHourShown($)).toBeNull()
  const reads = session.held.reads.length
  await session.clock.advance(10 * 60_000)

  expect(session.held.reads.slice(reads).filter(read => read === 'fiveHour')).toEqual([])
})
