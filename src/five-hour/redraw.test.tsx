// The 5-hour pill changes on its own as time passes: each drawing sets one
// timer, which looks at the store for other sessions' readings and redraws.
// Each measurement holds the 5-hour window alone, so the 7-day pill's own
// timer redraws nothing here (src/seven-day/redraw.test.tsx).
import { expect, mock, test } from 'claude-code/testing'

import type { On } from 'claude-code'

import type { FiveHourReading } from '../../types'
import { BAND, fiveHour, fiveHourOnly, fiveHourShown, measured, quiet, store } from '../testkit'

const MIN = 60_000
const SEC = 1_000

/** A local time on 5 December 2026, as the card's clock times read it. */
const at = (hours: number, minutes: number, seconds = 0) => new Date(2026, 11, 5, hours, minutes, seconds).getTime()

/** The window from 09:00 to 14:00. */
const RESETS = at(14, 0)

/**
 * The engine beneath at `now`, with the store seeded with `stored`: the clock,
 * the store and each redraw the plugin asks for, by the time it asked.
 */
function engine(on: On, now: number, stored?: unknown) {
  quiet(on)
  const clock = mock.clock(on, { now })
  const held = store(on, stored === undefined ? {} : { fiveHour: stored })
  const redraws: number[] = []
  on('ui.invalidate', (_, e) => {
    if (e.event === 'ui.render') redraws.push(clock.now())
    return { value: undefined }
  })
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  return { clock, held, redraws }
}

/** Draws the band once, as the app does when it shows it. */
async function draw($: Parameters<typeof fiveHourShown>[0]) {
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.drawn()
  await ui.unmount()
}

test('when a minute passes, the pill shows a minute less', async ($, on) => {
  const { clock, redraws } = engine(on, at(11, 37, 20))
  await $.session.measure(fiveHourOnly(measured(37, RESETS)))

  expect((await fiveHourShown($))?.texts[2]).toBe('· 2h 22m')
  await clock.advance(40 * SEC)
  expect(redraws).toEqual([])
  await clock.advance(1)
  expect(redraws).toEqual([at(11, 38) + 1])
  expect((await fiveHourShown($))?.texts[2]).toBe('· 2h 21m')

  // That drawing set the next one, a minute on.
  await clock.advance(MIN)
  expect(redraws).toEqual([at(11, 38) + 1, at(11, 39) + 1])
})

test('as the clock catches up, an amber pill turns green with nothing used', async ($, on) => {
  const { clock, redraws } = engine(on, at(12, 0))
  await $.session.measure(fiveHourOnly(measured(65, RESETS)))

  expect((await fiveHourShown($))?.color).toBe('warning')
  for (let minute = 0; minute < 15; minute += 1) {
    const before = redraws.length
    await clock.advance(MIN)
    expect(redraws.length).toBe(before + 1)
    await draw($)
  }
  const shown = await fiveHourShown($)
  expect(shown?.color).toBeUndefined()
  expect(shown?.card[1]).toBe('On pace with the clock')
})

test('when the first 15 minutes end, the pill turns amber on its own', async ($, on) => {
  const { clock, redraws } = engine(on, at(9, 14, 30))
  await $.session.measure(fiveHourOnly(measured(12, RESETS)))

  expect((await fiveHourShown($))?.color).toBeUndefined()
  await clock.advance(30 * SEC)
  expect(redraws).toEqual([at(9, 15)])
  expect((await fiveHourShown($))?.color).toBe('warning')
})

test('at the reset the pill hides on its own, then looks every minute', async ($, on) => {
  const { clock, redraws } = engine(on, at(13, 59, 20))
  await $.session.measure(fiveHourOnly(measured(97, RESETS)))

  expect((await fiveHourShown($))?.texts[2]).toBe('· < 1 min')
  await clock.advance(40 * SEC)
  expect(redraws).toEqual([RESETS])
  expect(await fiveHourShown($)).toBeNull()
  await clock.advance(MIN)
  expect(redraws).toEqual([RESETS, RESETS + MIN])
})

test("another session's reading shows within a minute in a session left idle", async ($, on) => {
  const { clock, held } = engine(on, at(12, 0))
  await $.session.measure(fiveHourOnly(measured(20, RESETS)))
  expect((await fiveHourShown($))?.texts[1]).toBe('20%')

  // Session B reads 65% of the same window and writes it.
  held.put('fiveHour', fiveHour({ percentUsed: 65, resetsAt: RESETS, at: at(12, 0, 10) }))
  await clock.advance(MIN)
  const shown = await fiveHourShown($)
  expect(shown?.texts[1]).toBe('65%')
  expect(shown?.card[2]).toBe('Read at 12:00')
})

test("another session's newer reading of another window shows within a minute in a session left idle", async ($, on) => {
  const { clock, held, redraws } = engine(on, at(12, 0, 20))
  // This session read 60% of a window that resets at 16:00.
  await $.session.measure(fiveHourOnly(measured(60, at(16, 0))))
  expect((await fiveHourShown($))?.texts[1]).toBe('60%')

  // Session B reads 10% of a window that resets at 15:00 and writes it.
  held.put('fiveHour', fiveHour({ percentUsed: 10, resetsAt: at(15, 0), at: at(12, 0, 30) }))
  await clock.advance(40 * SEC)
  expect(redraws).toEqual([])
  await clock.advance(1)
  expect(redraws).toEqual([at(12, 1) + 1])
  const shown = await fiveHourShown($)
  expect(shown?.texts[1]).toBe('10%')
  expect(shown?.texts[2]).toBe('· 2h 58m')
})

test('a new process shows the stored reading at once, before any response', async ($, on) => {
  const stored: FiveHourReading = fiveHour({ percentUsed: 37, resetsAt: RESETS, at: at(11, 50) })
  const { clock, redraws } = engine(on, at(12, 0), stored)

  expect(await fiveHourShown($)).toBeNull()
  await clock.settle()
  expect(redraws).toEqual([at(12, 0)])
  expect((await fiveHourShown($))?.texts).toEqual(['5h', '37%', '· 2h 0m'])
})

test('a malformed stored reading is ignored: the pill stays hidden', async ($, on) => {
  const { clock, redraws } = engine(on, at(12, 0), { percentUsed: -5, resetsAt: RESETS, at: at(11, 50) })

  expect(await fiveHourShown($)).toBeNull()
  await clock.settle()
  expect(redraws).toEqual([])
  expect(await fiveHourShown($)).toBeNull()
})

test('with nothing stored, the pill stays hidden and looks again a minute later, with no drawing', async ($, on) => {
  const { clock, held, redraws } = engine(on, at(12, 0))

  // The first drawing looks at once and finds nothing: no redraw.
  await draw($)
  await clock.settle()
  expect(redraws).toEqual([])

  // Session B reads the account's first 5-hour window and writes it.
  held.put('fiveHour', fiveHour({ percentUsed: 37, resetsAt: RESETS, at: at(12, 0, 10) }))
  await clock.advance(MIN - 1)
  expect(redraws).toEqual([])
  await clock.advance(1)
  expect(redraws).toEqual([at(12, 1)])
  expect((await fiveHourShown($))?.texts[1]).toBe('37%')
})

test('a store read that rejects while the session holds nothing looks again a minute later', async ($, on) => {
  const { clock, held, redraws } = engine(on, at(12, 0), fiveHour({ percentUsed: 37, resetsAt: RESETS, at: at(11, 50) }))
  held.isReadRefused = true

  await draw($)
  await clock.settle()
  expect(redraws).toEqual([])

  held.isReadRefused = false
  await clock.advance(MIN - 1)
  expect(redraws).toEqual([])
  await clock.advance(1)
  expect(redraws).toEqual([at(12, 1)])
  expect((await fiveHourShown($))?.texts[1]).toBe('37%')
})

test('a look that finds nothing as the session ends sets no other', async ($, on) => {
  quiet(on)
  const clock = mock.clock(on, { now: at(12, 0) })
  const redraws: number[] = []
  on('ui.invalidate', (_, e) => {
    if (e.event === 'ui.render') redraws.push(clock.now())
    return { value: undefined }
  })
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  // A store with nothing in it that answers each read 30 seconds late.
  const looks: number[] = []
  on('store.get', async (_, e) => {
    if (e.key === 'fiveHour') looks.push(clock.now())
    await clock.sleep(30 * SEC)
    return { value: undefined }
  })

  // The first drawing looks at once; the session ends while the store is read.
  await draw($)
  await clock.settle()
  expect(looks).toEqual([at(12, 0)])
  await $.session.end({ reason: 'prompt_input_exit', sessionId: 'session-1', resume: { id: 'session-1' } })

  await clock.advance(10 * MIN)
  expect(looks).toEqual([at(12, 0)])
  expect(redraws).toEqual([])
})

test('a store read that rejects leaves the pill as it was', async ($, on) => {
  const { clock, held, redraws } = engine(on, at(12, 0))
  await $.session.measure(fiveHourOnly(measured(40, RESETS)))
  expect((await fiveHourShown($))?.texts[1]).toBe('40%')

  held.put('fiveHour', fiveHour({ percentUsed: 65, resetsAt: RESETS, at: at(12, 0, 10) }))
  held.isReadRefused = true
  await clock.advance(MIN)
  expect(redraws).toHaveLength(1)
  expect((await fiveHourShown($))?.texts[1]).toBe('40%')
})

test('the end of the session stops the timer', async ($, on) => {
  const { clock, redraws } = engine(on, at(12, 0))
  await $.session.measure(fiveHourOnly(measured(40, RESETS)))
  await draw($)

  await $.session.end({ reason: 'prompt_input_exit', sessionId: 'session-1', resume: { id: 'session-1' } })
  await clock.advance(10 * MIN)
  expect(redraws).toEqual([])
})
