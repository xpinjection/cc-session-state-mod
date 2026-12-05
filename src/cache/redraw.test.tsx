// The cache pill changes on its own as time passes: each drawing sets one
// timer for the next change of its text, and Claude Code's figures moving
// redraw it at once.
import { expect, mock, test } from 'claude-code/testing'

import type { On } from 'claude-code'

import { BAND, cache, cacheEngine, cacheShown, promptCache, restoredKept, slash, type CacheWorld } from '../testkit'

const MIN = 60_000
const SEC = 1_000

const world = (fields: Partial<CacheWorld> = {}): CacheWorld => ({
  promptCache: undefined,
  model: 'claude-opus-5-5',
  sessionId: 'session-1',
  ...fields,
})

/** Records the time of every redraw the plugin asks for. */
function redraws(on: On, clock: { now: () => number }): number[] {
  const at: number[] = []
  on('ui.invalidate', (_, e) => {
    if (e.event === 'ui.render') at.push(clock.now())
    return { value: undefined }
  })
  return at
}

/** Draws the band once, as the app does when it shows it. */
async function draw($: Parameters<typeof cacheShown>[0]) {
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.drawn()
  await ui.unmount()
}

test('when a minute passes, the pill shows a minute less', async ($, on) => {
  cacheEngine(on, world({ promptCache: promptCache({ expiresAt: 47 * MIN + 40 * SEC }) }))
  const clock = mock.clock(on)
  const at = redraws(on, clock)

  expect((await cacheShown($))?.text).toBe('47 min')
  await clock.advance(40 * SEC)
  expect(at).toEqual([])
  await clock.advance(1)
  expect(at).toEqual([40 * SEC + 1])
  expect((await cacheShown($))?.text).toBe('46 min')

  // That drawing set the next one, a minute on.
  await clock.advance(MIN)
  expect(at).toEqual([40 * SEC + 1, MIN + 40 * SEC + 1])
})

test('the warning threshold and the expiry pass on their own', async ($, on) => {
  cacheEngine(on, world({ promptCache: promptCache({ expiresAt: 10 * MIN + 30 * SEC }) }))
  const clock = mock.clock(on)
  const at = redraws(on, clock)

  expect((await cacheShown($))?.text).toBe('10 min')
  await clock.advance(30 * SEC + 1)
  expect(at).toHaveLength(1)
  expect((await cacheShown($))?.text).toBe('9 min · 741k at stake')

  await clock.set(10 * MIN)
  await draw($)
  expect((await cacheShown($))?.text).toBe('< 1 min · 741k at stake')
  await clock.advance(30 * SEC)
  expect(at.at(-1)).toBe(10 * MIN + 30 * SEC)
  expect((await cacheShown($))?.text).toBe('expired · 741k to rewrite')
})

test('once expired, no timer runs', async ($, on) => {
  cacheEngine(on, world({ promptCache: promptCache({ expiresAt: -MIN, isWarm: false }) }))
  const clock = mock.clock(on)
  const at = redraws(on, clock)

  expect((await cacheShown($))?.text).toBe('expired · 741k to rewrite')
  await clock.advance(30 * MIN)
  expect(at).toEqual([])
})

test('no timer runs while the pill is hidden', async ($, on) => {
  cacheEngine(on, world())
  const clock = mock.clock(on)
  const at = redraws(on, clock)

  expect(await cacheShown($)).toBeNull()
  await clock.advance(70 * MIN)

  expect(at).toEqual([])
})

test('no timer runs while the pill shows the mark alone or compacted', async ($, on) => {
  const now = world()
  cacheEngine(on, now)
  restoredKept(on, cache({ miss: { turnId: 'turn-1', causes: [], written: 52_000 } }))
  const clock = mock.clock(on)
  const at = redraws(on, clock)

  expect(await cacheShown($)).toMatchObject({ text: null, missed: true })
  now.promptCache = promptCache({ recacheTokens: undefined })
  expect(await cacheShown($)).toMatchObject({ text: 'compacted', missed: true })
  await clock.advance(70 * MIN)

  expect(at).toEqual([])
})

test('a response that renews the cache shows at once', async ($, on) => {
  const now = world({ promptCache: promptCache({ expiresAt: 12 * MIN + 30 * SEC }) })
  cacheEngine(on, now)
  on('session.measure', (_, e) => ({ changed: e.changed }))
  const clock = mock.clock(on)
  const at = redraws(on, clock)

  expect((await cacheShown($))?.text).toBe('12 min')
  await clock.advance(5 * SEC)
  now.promptCache = promptCache({ expiresAt: 5 * SEC + 60 * MIN })
  await $.session.measure({ context: { window: 1_000_000 }, rateLimits: [], promptCache: now.promptCache, changed: ['promptCache'] })
  expect(at).toEqual([5 * SEC])
  expect((await cacheShown($))?.text).toBe('60 min')

  // A measurement that moved other figures alone redraws nothing of the block's.
  await $.session.measure({ context: { window: 1_000_000, tokens: 90_000 }, rateLimits: [], changed: ['context'] })
  expect(at).toEqual([5 * SEC])
})

test('the end of the session stops the timer', async ($, on) => {
  cacheEngine(on, world({ promptCache: promptCache({ expiresAt: 30 * MIN }) }))
  const clock = mock.clock(on)
  const at = redraws(on, clock)

  await draw($)
  await $.session.end({ reason: 'prompt_input_exit', sessionId: 'session-1', resume: { id: 'session-1' } })
  await clock.advance(5 * MIN)

  expect(at).toEqual([])
})

test('switching the model with /model redraws the band at once', async ($, on) => {
  cacheEngine(on, world({ promptCache: promptCache({ expiresAt: 30 * MIN + 30 * SEC }) }))
  const clock = mock.clock(on)
  const at = redraws(on, clock)
  on('command.run', (_, e) => ({ text: `ran /${e.command} ${e.args}` }))

  await clock.advance(5 * SEC)
  expect(await $.command.run(slash('model', 'claude-sonnet-5-5'))).toEqual({ text: 'ran /model claude-sonnet-5-5' })
  expect(at).toEqual([5 * SEC])

  // Another command redraws nothing of the block's.
  expect(await $.command.run(slash('cost'))).toEqual({ text: 'ran /cost ' })
  expect(at).toEqual([5 * SEC])
})

test('after a restart the kept expiry counts down by itself', async ($, on) => {
  cacheEngine(on, world())
  restoredKept(on, cache({ expiresAt: 47 * MIN + 40 * SEC, ttl: '1h' }))
  const clock = mock.clock(on)
  const at = redraws(on, clock)

  expect((await cacheShown($))?.text).toBe('47 min')
  await clock.advance(40 * SEC + 1)
  expect(at).toEqual([40 * SEC + 1])
  expect((await cacheShown($))?.text).toBe('46 min')
})
