// The 7-day pill changes on its own as time passes: each drawing sets one
// timer, which looks at the store for other sessions' readings and redraws.
// Each measurement holds the 7-day window alone, so the 5-hour pill's timer
// redraws nothing here.
import { expect, mock, test, type Engine } from 'claude-code/testing'

import type { On, SessionMeasureInput } from 'claude-code'

import type { SevenDayReading } from '../../types'
import { BAND, fiveHour, fiveHourOnly, fiveHourShown, measured, measuredWeek, quiet, sevenDay, sevenDayShown, store } from '../testkit'

const DAY = 86_400_000
const HOUR = 3_600_000
const MIN = 60_000
const SEC = 1_000

/** A local time in December 2026, as the card's days and clock times read it. */
const at = (day: number, hours: number, minutes: number, seconds = 0) => new Date(2026, 11, day, hours, minutes, seconds).getTime()

/** The week from Friday 4 December 10:00 to Friday 11 December 10:00. */
const START = at(4, 10, 0)
const RESETS = at(11, 10, 0)

/** Three days and twelve hours of the week passed: 50%. */
const MIDWEEK = START + 3 * DAY + 12 * HOUR

/**
 * The engine beneath at `now`, with the store seeded with `stored`: the clock,
 * the store and each redraw the plugin asks for, by the time it asked.
 */
function engine(on: On, now: number, stored?: unknown) {
  quiet(on)
  const clock = mock.clock(on, { now })
  const held = store(on, stored === undefined ? {} : { sevenDay: stored })
  const redraws: number[] = []
  on('ui.invalidate', (_, e) => {
    if (e.event === 'ui.render') redraws.push(clock.now())
    return { value: undefined }
  })
  on('session.measure', (_, e) => ({ changed: e.changed }))
  return { clock, held, redraws }
}

/** Draws the band once, as the app does when it shows it. */
async function draw($: Engine) {
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.drawn()
  await ui.unmount()
}

test('as the clock catches up, an amber pill turns green with nothing used', async ($, on) => {
  const { clock, redraws } = engine(on, MIDWEEK)
  await $.session.measure(measuredWeek(51, RESETS))

  expect((await sevenDayShown($))?.color).toBe('warning')
  // A redraw each minute, until the pace rounds to 0: 50.4 minutes on.
  let minutes = 0
  while (minutes < 180 && (await sevenDayShown($))?.color === 'warning') {
    const before = redraws.length
    await clock.advance(MIN)
    expect(redraws.length).toBe(before + 1)
    minutes += 1
  }
  expect(minutes).toBe(51)
  // The rest of the 3 hours at once.
  await clock.advance((180 - minutes) * MIN)
  const shown = await sevenDayShown($)
  expect(shown?.color).toBeUndefined()
  expect(shown?.card[1]?.text).toBe('1 point behind the clock')
})

test('when the first 4 hours end, the pill turns amber on its own', async ($, on) => {
  const { clock, redraws } = engine(on, at(4, 13, 59, 30))
  await $.session.measure(measuredWeek(6, RESETS))

  expect((await sevenDayShown($))?.color).toBeUndefined()
  await clock.advance(30 * SEC)
  expect(redraws).toEqual([at(4, 14, 0)])
  const shown = await sevenDayShown($)
  expect(shown?.color).toBe('warning')
  expect(shown?.card[1]?.text).toBe('4 points ahead of the clock')
})

test("when a minute passes, the card's time left shows a minute less", async ($, on) => {
  const { clock, redraws } = engine(on, at(10, 19, 54, 20))
  await $.session.measure(measuredWeek(80, RESETS))

  expect((await sevenDayShown($))?.card[0]?.text).toBe('Resets Fri 11 Dec at 10:00, in 14h 5m')
  await clock.advance(40 * SEC)
  expect(redraws).toEqual([])
  await clock.advance(1)
  expect(redraws).toEqual([at(10, 19, 55) + 1])
  expect((await sevenDayShown($))?.card[0]?.text).toBe('Resets Fri 11 Dec at 10:00, in 14h 4m')

  // That drawing set the next one, a minute on.
  await clock.advance(MIN)
  expect(redraws).toEqual([at(10, 19, 55) + 1, at(10, 19, 56) + 1])
})

test('at the reset the pill hides on its own, then looks every minute, and shows the next week once read', async ($, on) => {
  const { clock, redraws } = engine(on, at(11, 9, 59, 20))
  await $.session.measure(measuredWeek(97, RESETS))

  expect((await sevenDayShown($))?.card[0]?.text).toBe('Resets Fri 11 Dec at 10:00, in < 1 min')
  await clock.advance(40 * SEC)
  expect(redraws).toEqual([RESETS])
  expect(await sevenDayShown($)).toBeNull()
  await clock.advance(MIN)
  expect(redraws).toEqual([RESETS, RESETS + MIN])

  await $.session.measure(measuredWeek(2, RESETS + 7 * DAY))
  expect((await sevenDayShown($))?.texts).toEqual(['7d', '2%'])
})

test("another session's reading shows within a minute in a session left idle", async ($, on) => {
  const { clock, held } = engine(on, MIDWEEK + 20 * SEC)
  await $.session.measure(measuredWeek(20, RESETS))
  expect((await sevenDayShown($))?.texts).toEqual(['7d', '20%'])

  // Session B reads 65% of the same week and writes it.
  held.put('sevenDay', sevenDay({ percentUsed: 65, resetsAt: RESETS, at: MIDWEEK + 30 * SEC }))
  await clock.advance(MIN)
  const shown = await sevenDayShown($)
  expect(shown?.texts).toEqual(['7d', '65%'])
  expect(shown?.card.at(-1)).toEqual({ text: 'Read at 22:00', isDim: true })
})

test("another session's newer reading of another week shows within a minute in a session left idle", async ($, on) => {
  const { clock, held, redraws } = engine(on, MIDWEEK + 20 * SEC)
  // This session read 60% of the week that resets on Friday at 10:00.
  await $.session.measure(measuredWeek(60, RESETS))
  expect((await sevenDayShown($))?.texts).toEqual(['7d', '60%'])

  // Session B reads 10% of a week that resets on Thursday at 09:00 and writes it.
  const thursday = at(10, 9, 0)
  held.put('sevenDay', sevenDay({ percentUsed: 10, resetsAt: thursday, at: MIDWEEK + 30 * SEC }))
  await clock.advance(MIN)
  expect(redraws).toHaveLength(1)
  const shown = await sevenDayShown($)
  expect(shown?.texts).toEqual(['7d', '10%'])
  expect(shown?.card[0]?.text.startsWith('Resets Thu 10 Dec at 09:00, in ')).toBe(true)
})

test('a new process shows the stored reading at once, before any response', async ($, on) => {
  const stored: SevenDayReading = sevenDay({ percentUsed: 37, resetsAt: RESETS, at: at(7, 21, 50) })
  const { clock, redraws } = engine(on, MIDWEEK, stored)

  expect(await sevenDayShown($)).toBeNull()
  await clock.settle()
  expect(redraws).toEqual([MIDWEEK])
  expect((await sevenDayShown($))?.texts).toEqual(['7d', '37%'])
})

test('a malformed stored reading is ignored, and the next reading replaces it', async ($, on) => {
  const { clock, held, redraws } = engine(on, MIDWEEK, { percentUsed: 101, resetsAt: RESETS, at: at(7, 21, 50) })

  expect(await sevenDayShown($)).toBeNull()
  await clock.settle()
  expect(redraws).toEqual([])
  expect(await sevenDayShown($)).toBeNull()

  await $.session.measure(measuredWeek(40, RESETS))
  expect(held.value('sevenDay')).toEqual({ percentUsed: 40, resetsAt: RESETS, at: MIDWEEK })
  expect((await sevenDayShown($))?.texts).toEqual(['7d', '40%'])
})

test('with nothing stored, the pill stays hidden and looks again a minute later, with no drawing', async ($, on) => {
  const { clock, held, redraws } = engine(on, MIDWEEK)

  // The first drawing looks at once and finds nothing: no redraw.
  await draw($)
  await clock.settle()
  expect(redraws).toEqual([])

  // Session B reads the account's first 7-day week and writes it.
  held.put('sevenDay', sevenDay({ percentUsed: 37, resetsAt: RESETS, at: MIDWEEK + 10 * SEC }))
  await clock.advance(MIN - 1)
  expect(redraws).toEqual([])
  await clock.advance(1)
  expect(redraws).toEqual([MIDWEEK + MIN])
  expect((await sevenDayShown($))?.texts).toEqual(['7d', '37%'])
})

test('a store read that rejects while the session holds nothing looks again a minute later', async ($, on) => {
  const { clock, held, redraws } = engine(on, MIDWEEK, sevenDay({ percentUsed: 37, resetsAt: RESETS, at: MIDWEEK - 10 * MIN }))
  held.isReadRefused = true

  await draw($)
  await clock.settle()
  expect(redraws).toEqual([])

  held.isReadRefused = false
  await clock.advance(MIN - 1)
  expect(redraws).toEqual([])
  await clock.advance(1)
  expect(redraws).toEqual([MIDWEEK + MIN])
  expect((await sevenDayShown($))?.texts).toEqual(['7d', '37%'])
})

test('a store read that rejects leaves the pill as it was', async ($, on) => {
  const { clock, held, redraws } = engine(on, MIDWEEK + 20 * SEC)
  await $.session.measure(measuredWeek(40, RESETS))
  expect((await sevenDayShown($))?.texts).toEqual(['7d', '40%'])

  held.put('sevenDay', sevenDay({ percentUsed: 65, resetsAt: RESETS, at: MIDWEEK + 30 * SEC }))
  held.isReadRefused = true
  await clock.advance(MIN)
  expect(redraws).toHaveLength(1)
  expect((await sevenDayShown($))?.texts).toEqual(['7d', '40%'])
})

// With both limit pills shown, one pill's minute redraws, and any other
// redraw of the band, must not put off the other pill's look while it is
// hidden after its window reset.

/** A measurement holding a 5-hour window and a 7-day window, each of the share and reset given. */
function bothWindows(fiveHourUsed: number, fiveHourResets: number, weekUsed: number, weekResets: number): SessionMeasureInput {
  const week = measuredWeek(weekUsed, weekResets)
  return { ...week, rateLimits: [...fiveHourOnly(measured(fiveHourUsed, fiveHourResets)).rateLimits, ...week.rateLimits] }
}

/** Draws the band every 20 seconds, `times` times, as the app does while other pills redraw it. */
async function redrawEvery20s($: Engine, clock: { advance: (ms: number) => Promise<void> }, times: number) {
  for (let round = 0; round < times; round += 1) {
    await clock.advance(20 * SEC)
    await draw($)
  }
}

test('after its window resets, the 5-hour pill shows the next window another session read within a minute, while the band keeps redrawing', async ($, on) => {
  // The 5-hour window resets at 14:00 on Tuesday; the week, five days later.
  const resets = at(8, 14, 0)
  const { clock, held } = engine(on, resets - 30 * SEC)
  await $.session.measure(measured(97, resets))
  await draw($)
  expect((await fiveHourShown($))?.texts[1]).toBe('97%')

  // Both pills look at the reset; the app redraws: the 5-hour pill is hidden.
  await clock.advance(30 * SEC + 1)
  await draw($)
  expect(await fiveHourShown($)).toBeNull()
  expect((await sevenDayShown($))?.texts).toEqual(['7d', '6%'])

  // Session B reads 3% of the next window.
  held.put('fiveHour', fiveHour({ percentUsed: 3, resetsAt: resets + 5 * HOUR, at: resets + 5 * SEC }))
  await redrawEvery20s($, clock, 3)
  expect((await fiveHourShown($))?.texts[1]).toBe('3%')
})

test('after the week resets, the 7-day pill shows the next week another session read within a minute, while the band keeps redrawing', async ($, on) => {
  const { clock, held } = engine(on, RESETS - 30 * SEC)
  await $.session.measure(bothWindows(37, RESETS + 2 * HOUR, 97, RESETS))
  await draw($)
  expect((await sevenDayShown($))?.texts).toEqual(['7d', '97%'])

  // Both pills look at the reset; the app redraws: the 7-day pill is hidden.
  await clock.advance(30 * SEC + 1)
  await draw($)
  expect(await sevenDayShown($)).toBeNull()
  expect((await fiveHourShown($))?.texts[1]).toBe('37%')

  // Session B reads 2% of the next week.
  held.put('sevenDay', sevenDay({ percentUsed: 2, resetsAt: RESETS + 7 * DAY, at: RESETS + 5 * SEC }))
  await redrawEvery20s($, clock, 3)
  expect((await sevenDayShown($))?.texts).toEqual(['7d', '2%'])
})

test('a look after the session ended, when the redraw is refused, fails nothing and keeps the reading', async ($, on) => {
  quiet(on)
  const clock = mock.clock(on, { now: MIDWEEK + 20 * SEC })
  const held = store(on)
  let isEnded = false
  const redraws: number[] = []
  on('ui.invalidate', () => {
    if (isEnded) return { deny: 'the session has ended' }
    redraws.push(clock.now())
    return { value: undefined }
  })
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  await $.session.measure(measuredWeek(40, RESETS))
  await draw($)

  // No session.end hook stops the 7-day timer: it may look once more.
  await $.session.end({ reason: 'prompt_input_exit', sessionId: 'session-1', resume: { id: 'session-1' } })
  isEnded = true
  held.put('sevenDay', sevenDay({ percentUsed: 65, resetsAt: RESETS, at: MIDWEEK + 30 * SEC }))
  await clock.advance(MIN)
  expect(redraws).toEqual([])
  expect((await sevenDayShown($))?.texts).toEqual(['7d', '65%'])
})
