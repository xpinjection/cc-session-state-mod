import { expect, mock, test, type Engine } from 'claude-code/testing'

import type { On, SessionRateLimit } from 'claude-code'

import type { SevenDayReading } from '../../types'
import { LOOKS } from '../five-hour/bar'
import {
  BAND,
  INTERRUPTED,
  TURN,
  agents,
  cacheEngine,
  elementsOf,
  engine,
  fiveHour,
  localTime,
  measuredWeek,
  pillKeys,
  promptCache,
  quiet,
  reading,
  sevenDay,
  sevenDayShown,
  store,
  type World,
} from '../testkit'

const DAY = 86_400_000
const HOUR = 3_600_000
const MIN = 60_000

/** A local time in December 2026, as the card's days and clock times read it. */
const at = localTime

/** The week from Friday 4 December 10:00 to Friday 11 December 10:00. */
const START = at(4, 10, 0)
const RESETS = at(11, 10, 0)

/** Three days and twelve hours of the week passed: 50%. */
const MIDWEEK = START + 3 * DAY + 12 * HOUR

/** A reading of that week, taken at 21:30 on Monday 7 December. */
const week = (percentUsed: number, fields: Partial<SevenDayReading> = {}) =>
  sevenDay({ percentUsed, resetsAt: RESETS, at: at(7, 21, 30), ...fields })

/** The engine beneath at `now`, with `held` as the session's 7-day reading. */
function holding(on: On, held: unknown, now: number) {
  mock.clock(on, { now })
  on('ui.invalidate', () => ({ value: undefined }))
  store(on)
  on('state.get', { plugin: 'session-state', key: 'sevenDay' }, () => ({ value: { value: held as SevenDayReading | null, version: 1 } }))
}

/** The other limit and cache blocks beneath at `MIDWEEK`: a context reading, a 5-hour reading and the prompt cache, each shown or not. */
function others(on: On, shown: { context: boolean; fiveHour: boolean; cache: boolean }) {
  if (shown.context) on('state.get', { plugin: 'session-state', key: 'reading' }, () => ({ value: { value: reading(), version: 1 } }))
  const fiveHourValue = shown.fiveHour ? fiveHour({ percentUsed: 37, resetsAt: MIDWEEK + 2 * HOUR, at: MIDWEEK - MIN }) : null
  on('state.get', { plugin: 'session-state', key: 'fiveHour' }, () => ({ value: { value: fiveHourValue, version: 1 } }))
  cacheEngine(on, {
    promptCache: shown.cache ? promptCache({ expiresAt: MIDWEEK + 40 * MIN }) : undefined,
    model: 'claude-opus-5-5',
    sessionId: 'session-1',
  })
}

// Place in the band.

test('with every limit pill shown, the 7-day pill is drawn right of the 5-hour pill, ahead of the cache pill', async ($, on) => {
  others(on, { context: true, fiveHour: true, cache: true })
  holding(on, week(37), MIDWEEK)

  expect(await pillKeys($)).toEqual(['context', 'five-hour', 'seven-day', 'cache'])
})

test('while the 5-hour pill is hidden, the 7-day pill is drawn right after the context pill', async ($, on) => {
  others(on, { context: true, fiveHour: false, cache: false })
  holding(on, week(37), MIDWEEK)

  expect(await pillKeys($)).toEqual(['context', 'seven-day'])
})

test("in a new session with the 5-hour window reset, the stored 7-day reading's pill is drawn first", async ($, on) => {
  quiet(on)
  const clock = mock.clock(on, { now: MIDWEEK })
  on('ui.invalidate', () => ({ value: undefined }))
  store(on, {
    fiveHour: fiveHour({ percentUsed: 80, resetsAt: MIDWEEK - HOUR, at: MIDWEEK - 2 * HOUR }),
    sevenDay: week(37),
  })

  expect(await pillKeys($)).toEqual([])
  await clock.settle()
  expect(await pillKeys($)).toEqual(['seven-day'])
})

// What the pill shows.

test('with no reading the pill is hidden', async ($, on) => {
  quiet(on)
  holding(on, null, MIDWEEK)

  expect(await sevenDayShown($)).toBeNull()
})

test('a malformed session value counts as no reading', async ($, on) => {
  quiet(on)
  holding(on, { ...week(37), percentUsed: 101 }, MIDWEEK)

  expect(await sevenDayShown($)).toBeNull()
})

test('once the week has reset the pill is hidden', async ($, on) => {
  quiet(on)
  holding(on, week(97), RESETS)

  expect(await sevenDayShown($)).toBeNull()
})

test('behind the clock the pill shows 7d and the share, green, with no bar, time left or icon', async ($, on) => {
  quiet(on)
  holding(on, week(37.8), MIDWEEK)

  expect(await sevenDayShown($)).toMatchObject({
    texts: ['7d', '37%'],
    types: ['Text', 'Text'],
    color: undefined,
    fill: LOOKS.green.tint.fill,
    outline: LOOKS.green.tint.outline,
  })
})

test('7d is medium and the share bold', async ($, on) => {
  quiet(on)
  holding(on, week(37), MIDWEEK)

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const [pill] = elementsOf(await ui.drawn(), el => el.props?.key === 'seven-day')
  await ui.unmount()
  const [label, share] = (pill?.children ?? []) as { props?: Record<string, unknown> }[]
  expect(label?.props?.weight).toBe('medium')
  expect(share?.props?.weight).toBe('bold')
})

test('ahead of the clock the pill and its share are amber', async ($, on) => {
  quiet(on)
  holding(on, week(58), MIDWEEK)

  expect(await sevenDayShown($)).toMatchObject({
    texts: ['7d', '58%'],
    color: 'warning',
    fill: LOOKS.amber.tint.fill,
    outline: LOOKS.amber.tint.outline,
  })
})

test('far ahead of the clock, or at the limit, the pill and its share are red', async ($, on) => {
  quiet(on)
  const held = { value: week(66) }
  mock.clock(on, { now: MIDWEEK })
  on('ui.invalidate', () => ({ value: undefined }))
  store(on)
  on('state.get', { plugin: 'session-state', key: 'sevenDay' }, () => ({ value: { value: held.value, version: 1 } }))

  expect(await sevenDayShown($)).toMatchObject({ color: 'error', fill: LOOKS.red.tint.fill, outline: LOOKS.red.tint.outline })

  held.value = week(100)
  expect(await sevenDayShown($)).toMatchObject({ texts: ['7d', '100%'], color: 'error', fill: LOOKS.red.tint.fill })
})

test('the card gives the reset, the pace, the run-out time and, dimmed, when the reading was taken, only on hover', async ($, on) => {
  quiet(on)
  holding(on, week(70, { at: at(8, 17, 58) }), at(8, 18, 0))

  const shown = await sevenDayShown($)
  expect(shown?.card).toEqual([
    { text: 'Resets Fri 11 Dec at 10:00, in 2d 16h', isDim: false },
    { text: '8 points ahead of the clock', isDim: false },
    { text: 'Runs out Thu 10 Dec around 14:34 at this pace', isDim: false },
    { text: 'Read at 17:58', isDim: true },
  ])
  expect(shown?.isCardOnHover).toBe(true)
})

test("in the week's first 4 hours the pill stays green and the card says when the pace counts", async ($, on) => {
  quiet(on)
  holding(on, week(6, { at: at(4, 12, 5) }), at(4, 12, 10))

  const shown = await sevenDayShown($)
  expect(shown?.color).toBeUndefined()
  expect(shown?.card[1]?.text).toBe('Pace counts from 14:00')
})

test("a refused store write leaves the pill on this session's reading", async ($, on) => {
  quiet(on)
  mock.clock(on, { now: MIDWEEK })
  on('ui.invalidate', () => ({ value: undefined }))
  on('session.measure', (_, e) => ({ changed: e.changed }))
  const held = store(on)
  held.isWriteRefused = true

  await $.session.measure(measuredWeek(40, RESETS))
  expect(held.value('sevenDay')).toBeUndefined()
  expect((await sevenDayShown($))?.texts).toEqual(['7d', '40%'])
})

// Hidden when the account has no 7-day window: once a main-thread reply in
// this process reported none, whatever the store holds.

/** Another session's reading of the week, taken ten minutes before `MIDWEEK`. */
const OTHERS = week(40, { at: MIDWEEK - 10 * MIN })

/** Another week, from Tuesday 8 December 09:00 to Tuesday 15 December 09:00: another account's. */
const OWN_RESETS = at(15, 9, 0)

/**
 * A session at `MIDWEEK` whose store holds `seed`: the engine stand-in, the
 * clock, the store, each redraw the plugin asks for, and each write of the
 * windows value with its `lasts`. `reply` raises a main-thread reply whose
 * response reported `rateLimits`: its measurement as it arrives, then the
 * turn's end.
 */
function account($: Engine, on: On, seed: Record<string, unknown> = {}) {
  const world: World = { context: { window: 266_000 }, sessionId: 'session-1' }
  engine(on, world)
  agents(on)
  const clock = mock.clock(on, { now: MIDWEEK })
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
    await sevenDayShown($)
    await clock.settle()
  }
  return { world, clock, held, redraws, windows, reply, start }
}

test("on an API key the pill hides after the first reply, writing nothing to the store, which keeps the other session's reading", async ($, on) => {
  const session = account($, on, { sevenDay: OTHERS })
  await session.start()
  expect((await sevenDayShown($))?.texts).toEqual(['7d', '40%'])

  await session.reply([])

  expect(await sevenDayShown($)).toBeNull()
  expect(session.held.writes.filter(write => write.key === 'sevenDay')).toEqual([])
  // What the other session reads, and shows, stays as it stored it.
  expect(session.held.value('sevenDay')).toEqual(OTHERS)
})

test('before the first response the pill shows the stored reading at once', async ($, on) => {
  const session = account($, on, { sevenDay: OTHERS })
  await session.start()

  expect((await sevenDayShown($))?.texts).toEqual(['7d', '40%'])
  expect(session.windows).toEqual([])
})

test('a malformed windows value counts as none: the pill shows the stored reading', async ($, on) => {
  const session = account($, on, { sevenDay: OTHERS })
  const values: unknown[] = [{ fiveHour: true, sevenDay: 0 }, { fiveHour: false }, 'none']
  let index = 0
  on('state.get', { plugin: 'session-state', key: 'windows' }, () => ({ value: { value: values[index] as never, version: 1 } }))
  await session.start()

  for (index = 0; index < values.length; index += 1) expect((await sevenDayShown($))?.texts).toEqual(['7d', '40%'])
})

test('with the weekly limit alone the 7-day pill shows its reading, and the 5-hour pill hides', async ($, on) => {
  const session = account($, on, { fiveHour: fiveHour({ percentUsed: 37, resetsAt: MIDWEEK + 2 * HOUR, at: MIDWEEK - MIN }) })
  await session.start()

  await session.reply(measuredWeek(12, RESETS).rateLimits)

  expect((await sevenDayShown($))?.texts).toEqual(['7d', '12%'])
  expect(await pillKeys($)).toEqual(['seven-day'])
})

test('once a later reply reports the window again, the pill shows its reading', async ($, on) => {
  const session = account($, on, { sevenDay: OTHERS })
  await session.start()
  await session.reply([])
  expect(await sevenDayShown($)).toBeNull()

  // Signed in to a subscription: its own week.
  await session.reply(measuredWeek(12, OWN_RESETS).rateLimits)

  expect((await sevenDayShown($))?.texts).toEqual(['7d', '12%'])
})

test('a new process starts with nothing held: the pill shows the stored reading until its first reply', async ($, on) => {
  // Each test is a process of its own. The engine brings back only values
  // kept with `lasts`, and the windows value never is: a resume, a rewind, a
  // branch or a restart starts as this process does.
  const session = account($, on, { sevenDay: OTHERS })
  await session.start()
  expect((await sevenDayShown($))?.texts).toEqual(['7d', '40%'])

  await session.reply([])
  expect(await sevenDayShown($)).toBeNull()
  expect(session.windows).toEqual([{ value: { fiveHour: false, sevenDay: false }, lasts: undefined }])
})

test("a turn with no reply, or a subagent's, changes nothing about whether the pill hides", async ($, on) => {
  const session = account($, on, { sevenDay: OTHERS })
  await session.start()

  await session.reply([])
  session.world.rateLimits = measuredWeek(12, OWN_RESETS).rateLimits
  await $.turn.complete(INTERRUPTED)
  await $.turn.complete({ ...TURN, turnId: 'turn-a1', agentId: 'a1' })
  expect(await sevenDayShown($)).toBeNull()

  await session.reply(measuredWeek(12, OWN_RESETS).rateLimits)
  session.world.rateLimits = []
  await $.turn.complete(INTERRUPTED)
  await $.turn.complete({ ...TURN, turnId: 'turn-a2', agentId: 'a2' })
  expect((await sevenDayShown($))?.texts).toEqual(['7d', '12%'])
})

test('a session without the window stays hidden when another session reads the window, and looks at the store no more', async ($, on) => {
  const session = account($, on, { sevenDay: OTHERS })
  await session.start()
  await session.reply([])
  expect(await sevenDayShown($)).toBeNull()
  const reads = session.held.reads.length
  const redraws = session.redraws.length

  // Another session reads 65% of the same week.
  session.held.put('sevenDay', week(65, { at: MIDWEEK + MIN }))
  await session.clock.advance(10 * MIN)

  expect(await sevenDayShown($)).toBeNull()
  expect(session.held.reads.slice(reads).filter(read => read === 'sevenDay')).toEqual([])
  expect(session.redraws.slice(redraws)).toEqual([])
})

test('a pill hidden with no reading stops looking at the store once a reply reports no window', async ($, on) => {
  const session = account($, on)
  await session.start()
  // With nothing stored, the pill looks once a minute.
  await session.clock.advance(MIN)
  expect(session.held.reads.filter(key => key === 'sevenDay').length).toBe(2)

  await session.reply([])
  expect(await sevenDayShown($)).toBeNull()
  const reads = session.held.reads.length
  await session.clock.advance(10 * MIN)

  expect(session.held.reads.slice(reads).filter(read => read === 'sevenDay')).toEqual([])
})
