// Keeping the cache warm, driven as the person and Claude Code drive it: a
// press on one of the cache card's lengths, the one ping timer and its pings
// through `$.model.fork`, the hooks that stop or move warming, and `stop`.
import { expect, mock, test } from 'claude-code/testing'

import type { On } from 'claude-code'

import type { Cache, Warming } from '../../types'
import {
  BAND,
  SUMMARY,
  cache,
  cacheEngine,
  cacheShown,
  elementsOf,
  forks,
  promptCache,
  requests,
  restoredKept,
  slash,
  type CacheWorld,
  type ForkAnswer,
  onDay,
} from '../testkit'
import { PING_PROMPT } from './warm'

const MIN = 60_000
const SEC = 1_000
const OPUS = 'claude-opus-5-5'
const SONNET = 'claude-sonnet-5-5'

/** A time today in the local time zone. */
const at = onDay(6)

/**
 * A session at 14:40 whose 1-hour cache expires at 15:30, with a kept value
 * of a conversation that has replied. Claude Code moves the expiry after each
 * fork that read the cache, as it does, unless `renews` is false.
 */
function session(on: On, kept: Cache | null = cache({ model: OPUS }), renews = true) {
  const world: CacheWorld = { promptCache: promptCache({ expiresAt: at(15, 30) }), model: OPUS, sessionId: 'session-1' }
  cacheEngine(on, world)
  const clock = mock.clock(on, { now: at(14, 40) })
  const redraws: string[] = []
  on('ui.invalidate', (_, e) => {
    redraws.push(e.event)
    return { value: undefined }
  })
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('command.run', (_, e) => ({ text: `ran /${e.command} ${e.args}` }))
  on('session.compact', (_, e) => ({ messages: e.messages, tokensBefore: 512_000, tokensAfter: 16_000 }))
  if (kept !== null) restoredKept(on, kept)
  const fork = forks(on, renews ? { world, clock } : undefined)
  return { world, clock, fork, redraws }
}

/** Draws the band once and presses the card's button `key`. */
async function press($: Parameters<typeof cacheShown>[0], key: string) {
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.drawn()
  await ui.press({ key })
  await ui.unmount()
}

/** Draws the band once, as the app does when it shows it. */
async function draw($: Parameters<typeof cacheShown>[0]) {
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.drawn()
  await ui.unmount()
}

/** The keys of the cache card's buttons, in order. */
async function buttonKeys($: Parameters<typeof cacheShown>[0]) {
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const [pill] = elementsOf(await ui.drawn(), el => el.props?.key === 'cache')
  await ui.unmount()
  return elementsOf(pill, el => el.type === 'Button').map(el => el.props?.key)
}

const LENGTH_KEYS = ['warm-2h', 'warm-4h', 'warm-8h']

/** The card's lines after its state lines. */
async function warmLines($: Parameters<typeof cacheShown>[0]) {
  return (await cacheShown($))?.card.slice(2)
}

/** Stands for a warming value held from before (a reload of the mod), read until the plugin writes its own. */
function heldWarming(on: On, value: unknown) {
  on('state.get', { plugin: 'session-state', key: 'warming' }, async (_, e, next) => {
    const held = await next(e)
    if (held.value?.version !== 0) return held
    return { value: { value: value as Warming | null, version: 1 } }
  })
}

/** Records the `lasts` of every write of the warming value, and its values. */
function warmingWrites(on: On) {
  const writes: { lasts: unknown; value: unknown }[] = []
  on('state.set', { plugin: 'session-state', key: 'warming' }, (_, e, next) => {
    writes.push({ lasts: e.lasts, value: e.value })
    return next(e)
  })
  return writes
}

/** Records every write of the kept cache value: its value and `lasts`. */
function cacheWrites(on: On) {
  const writes: { lasts: unknown; value: unknown }[] = []
  on('state.set', { plugin: 'session-state', key: 'cache' }, (_, e, next) => {
    writes.push({ lasts: e.lasts, value: e.value })
    return next(e)
  })
  return writes
}

const MEASURE = { context: { window: 1_000_000 }, rateLimits: [] }

/** The line after the warming lines while the cache can be kept warm. */
const RESTART = 'Restart from now'

// ---- 3.2 The press, the timer and the pings

test('a press at 14:40 keeps the cache warm until 22:40 and pings at 15:20, with the design\'s prompt and no effort', async ($, on) => {
  const { clock, fork } = session(on)

  expect(await warmLines($)).toEqual(["Keep it warm while you're away"])
  await press($, 'warm-8h')
  expect(await cacheShown($)).toMatchObject({ text: '50 min', warming: true })
  expect(await warmLines($)).toEqual(['Warming until 22:40 · next ping at 15:20', 'No ping yet', RESTART])

  await clock.set(at(15, 19, 59))
  expect(fork.calls).toEqual([])
  await clock.advance(SEC)
  expect(fork.calls).toEqual([{ prompt: PING_PROMPT }])
  expect(clock.now()).toBe(at(15, 20))
})

test('each answered ping counts what it read, and the next follows the renewed expiry', async ($, on) => {
  const { clock, fork } = session(on)
  await press($, 'warm-8h')

  await clock.set(at(15, 20))
  expect(await cacheShown($)).toMatchObject({ text: '60 min', warming: true })
  expect(await warmLines($)).toEqual(['Warming until 22:40 · next ping at 16:10', '1 ping read 741k', RESTART])

  await clock.set(at(16, 10))
  expect(fork.calls).toHaveLength(2)
  expect(await warmLines($)).toEqual(['Warming until 22:40 · next ping at 17:00', '2 pings read 1.5M', RESTART])
})

test('a response that renews the cache moves the next ping', async ($, on) => {
  const { world, clock, fork } = session(on)
  await press($, 'warm-8h')

  await clock.set(at(15, 5))
  world.promptCache = promptCache({ expiresAt: at(16, 5) })
  await $.session.measure({ ...MEASURE, promptCache: world.promptCache, changed: ['promptCache'] })
  await clock.set(at(15, 54, 59))
  expect(fork.calls).toEqual([])
  await clock.advance(SEC)
  expect(fork.calls).toHaveLength(1)
})

test('a request that renewed the cache with no measurement moves the ping when the timer fires', async ($, on) => {
  const { world, clock, fork } = session(on)
  await press($, 'warm-8h')

  await clock.set(at(15, 19))
  world.promptCache = promptCache({ expiresAt: at(16, 19) })
  await clock.set(at(15, 20))
  expect(fork.calls).toEqual([])
  await clock.set(at(16, 9))
  expect(fork.calls).toHaveLength(1)
})

test('pressed near expiry: a ping goes out at once', async ($, on) => {
  const { clock, fork } = session(on)
  await clock.set(at(15, 26))
  await press($, 'warm-8h')
  await clock.settle()
  expect(fork.calls).toHaveLength(1)
  expect(await warmLines($)).toEqual(['Warming until 23:26 · next ping at 16:16', '1 ping read 741k', RESTART])
})

test('a busy API is retried at 15:21, 15:23 and 15:27, then warming stops', async ($, on) => {
  const { clock, fork } = session(on)
  fork.answer = { kind: 'api-error', status: 529 }
  await press($, 'warm-8h')

  await clock.set(at(15, 20))
  expect(fork.calls).toHaveLength(1)
  expect(await warmLines($)).toEqual(['Warming until 22:40 · next ping at 15:21', 'No ping yet', RESTART])
  await clock.set(at(15, 21))
  expect(fork.calls).toHaveLength(2)
  await clock.set(at(15, 23))
  expect(fork.calls).toHaveLength(3)
  await clock.set(at(15, 27))
  expect(fork.calls).toHaveLength(4)
  expect(await cacheShown($)).toMatchObject({ warming: false })
  expect(await warmLines($)).toEqual(["Keep it warm while you're away", 'Warming stopped: the ping failed (529) after 3 retries'])
  await clock.set(at(16, 0))
  expect(fork.calls).toHaveLength(4)
})

test('stops: the cache already gone, nothing to fork, and a failure', async ($, on) => {
  const { clock, fork } = session(on)
  const answers: [ForkAnswer, string][] = [
    [{ kind: 'answered', read: 0, write: 741_000 }, 'Warming stopped: the cache was already gone'],
    [{ kind: 'nothing-to-fork' }, 'Warming stopped: nothing to fork until the turn ends'],
    [{ kind: 'api-error', status: 403 }, 'Warming stopped: the ping failed (403)'],
    [{ kind: 'reject' }, 'Warming stopped: the ping failed'],
  ]
  await clock.set(at(15, 25))
  for (const [answer, reason] of answers) {
    fork.answer = answer
    await press($, 'warm-8h')
    await clock.settle()
    expect(await warmLines($)).toEqual(["Keep it warm while you're away", reason])
  }
  expect(fork.calls).toHaveLength(4)
})

test('stop cancels the timer: no ping goes out, and the lengths come back', async ($, on) => {
  const { clock, fork } = session(on)
  await press($, 'warm-8h')
  await press($, 'warm-stop')
  expect(await cacheShown($)).toMatchObject({ warming: false })
  expect(await warmLines($)).toEqual(["Keep it warm while you're away"])
  await clock.set(at(16, 0))
  expect(fork.calls).toEqual([])
})

test('one ping is out at a time, however often the timer is armed', async ($, on) => {
  const { world, clock, fork } = session(on)
  fork.isHeld = true
  await press($, 'warm-8h')
  await clock.set(at(15, 20))
  expect(fork.calls).toHaveLength(1)
  await draw($)
  await $.session.measure({ ...MEASURE, promptCache: world.promptCache, changed: ['promptCache'] })
  await draw($)
  await clock.advance(30 * SEC)
  expect(fork.calls).toHaveLength(1)
  fork.release()
  await clock.settle()
  expect(await warmLines($)).toEqual(['Warming until 22:40 · next ping at 16:10', '1 ping read 741k', RESTART])
})

test('a ping\'s result is dropped after a stop or a new press', async ($, on) => {
  const { clock, fork } = session(on)
  fork.isHeld = true
  await press($, 'warm-8h')
  await clock.set(at(15, 20))
  await press($, 'warm-stop')
  fork.release()
  await clock.settle()
  expect(await warmLines($)).toEqual(["Keep it warm while you're away"])

  // A new press while the next ping is out: the old window's result counts for nothing.
  await press($, 'warm-8h')
  await clock.settle()
  expect(fork.calls).toHaveLength(1)
  await clock.set(at(16, 10))
  expect(fork.calls).toHaveLength(2)
  await press($, 'warm-stop')
  await press($, 'warm-8h')
  fork.release()
  await clock.settle()
  expect((await warmLines($))?.slice(-2)).toEqual(['No ping yet', RESTART])
})

test('warming ends after the last ping before 22:40: at most 10 pings', async ($, on) => {
  const { clock, fork } = session(on)
  await press($, 'warm-8h')
  await clock.set(at(22, 39))
  expect(fork.calls.length).toBeLessThanOrEqual(10)
  expect(fork.calls).toHaveLength(9)
  expect(await cacheShown($)).toMatchObject({ warming: false })
  expect(await warmLines($)).toEqual(["Keep it warm while you're away"])
  await clock.set(at(23, 59))
  expect(fork.calls).toHaveLength(9)
})

test('a window held from before a reload arms the timer again and pings on time', async ($, on) => {
  const { clock, fork } = session(on)
  heldWarming(on, { state: 'on', armedAt: at(14, 0), until: at(22, 0), pings: 0, read: 0, retries: 0, retryAt: null, sessionId: 'session-1' })
  await draw($)
  await clock.set(at(15, 19))
  expect(fork.calls).toEqual([])
  await clock.set(at(15, 20))
  expect(fork.calls).toHaveLength(1)
})

test('a window held across a sleep past the expiry sends nothing and stops', async ($, on) => {
  const { clock, fork } = session(on)
  heldWarming(on, { state: 'on', armedAt: at(14, 0), until: at(22, 0), pings: 0, read: 0, retries: 0, retryAt: null, sessionId: 'session-1' })
  await clock.set(at(15, 35))
  await draw($)
  await clock.settle()
  expect(fork.calls).toEqual([])
  expect((await cacheShown($))?.card.at(-1)).toBe('Warming stopped: the cache expired before the next ping')
})

// ---- 2.1 The warming value's one write and its check

test('the warming value is written without lasts', async ($, on) => {
  const { clock } = session(on)
  const writes = warmingWrites(on)
  await press($, 'warm-8h')
  await clock.set(at(15, 20))
  await press($, 'warm-stop')
  expect(writes.length).toBeGreaterThanOrEqual(3)
  expect(writes.every(write => write.lasts === undefined)).toBe(true)
  expect(writes[0]?.value).toMatchObject({ state: 'on', armedAt: at(14, 40), until: at(22, 40) })
  expect(writes.at(-1)?.value).toBeNull()
})

test('a malformed warming value, or another session\'s, reads as none', async ($, on) => {
  const { clock, fork } = session(on)
  heldWarming(on, { state: 'on', armedAt: at(14, 0), until: at(22, 0), pings: 0, read: 0, retries: 0, retryAt: null, sessionId: 'session-0' })
  expect(await cacheShown($)).toMatchObject({ warming: false })
  expect(await warmLines($)).toEqual(["Keep it warm while you're away"])
  await clock.set(at(16, 0))
  expect(fork.calls).toEqual([])
})

test('a malformed held value reads as none', async ($, on) => {
  session(on)
  heldWarming(on, { state: 'on', armedAt: at(14, 0), until: at(13, 0), pings: -1, read: 0, retries: 0, retryAt: null, sessionId: 'session-1' })
  expect(await cacheShown($)).toMatchObject({ warming: false })
})

test('a press whose write is refused changes nothing', async ($, on) => {
  const { clock, fork } = session(on)
  on('state.set', { plugin: 'session-state', key: 'warming' }, () => ({ deny: 'not now' }))
  await press($, 'warm-8h')
  expect(await cacheShown($)).toMatchObject({ warming: false })
  expect(await warmLines($)).toEqual(["Keep it warm while you're away"])
  await clock.set(at(16, 0))
  expect(fork.calls).toEqual([])
})

// ---- 3.3 The hooks

test('a compaction stops warming, and the card reads its three lines', async ($, on) => {
  const { world, clock, fork } = session(on)
  await press($, 'warm-8h')
  await $.session.compact({ trigger: 'manual', messages: [SUMMARY] })
  world.promptCache = promptCache({ expiresAt: at(15, 30), recacheTokens: undefined })
  expect((await cacheShown($))?.card).toEqual(['Compacted', 'The next message writes a new, smaller cache', 'Warming stopped: compacted'])
  await clock.set(at(16, 0))
  expect(fork.calls).toEqual([])
})

test('a model switch stops warming; a /model that leaves the model unchanged does not', async ($, on) => {
  const { world, fork, clock } = session(on)
  await press($, 'warm-8h')
  await $.command.run(slash('model', OPUS))
  expect(await cacheShown($)).toMatchObject({ warming: true })

  world.model = SONNET
  await $.command.run(slash('model', SONNET))
  expect(await cacheShown($)).toMatchObject({ warming: false })
  expect((await cacheShown($))?.card.at(-1)).toBe('Warming stopped: model changed')
  await clock.set(at(16, 0))
  expect(fork.calls).toEqual([])
})

test('a model switch that did not come through /model stops warming before the ping', async ($, on) => {
  const { world, fork, clock } = session(on)
  await press($, 'warm-8h')
  world.model = SONNET
  await clock.set(at(15, 20))
  expect(fork.calls).toEqual([])
  expect((await cacheShown($))?.card.at(-1)).toBe('Warming stopped: model changed')
})

test('a response that leaves a 5-minute cache stops warming', async ($, on) => {
  const { world, fork, clock } = session(on)
  await press($, 'warm-8h')
  await clock.set(at(15, 0))
  world.promptCache = promptCache({ expiresAt: at(15, 5), ttl: '5m' })
  await $.session.measure({ ...MEASURE, promptCache: world.promptCache, changed: ['promptCache'] })
  expect((await cacheShown($))?.card.at(-1)).toBe('Warming stopped: the cache lasts 5 minutes now')
  await clock.set(at(16, 0))
  expect(fork.calls).toEqual([])
})

test('the next main-thread response clears the reason warming stopped', async ($, on) => {
  const { world, clock, fork } = session(on)
  const send = requests($, on, world)
  fork.answer = { kind: 'nothing-to-fork' }
  await clock.set(at(15, 25))
  await press($, 'warm-8h')
  await clock.settle()
  expect((await cacheShown($))?.card.at(-1)).toBe('Warming stopped: nothing to fork until the turn ends')

  await send({ turnId: 'turn-2' }, { read: 741_000, write: 900, after: promptCache({ expiresAt: at(16, 25) }) })
  expect(await warmLines($)).toEqual(["Keep it warm while you're away"])
})

test('a ping is not one of the conversation\'s requests: no miss after it, and the miss mark stays through it', async ($, on) => {
  const miss = { turnId: 'turn-1', causes: ['tools_changed' as const], written: 741_000 }
  const { world, clock } = session(on, cache({ model: OPUS, miss }))
  const send = requests($, on, world)
  await press($, 'warm-8h')
  await clock.set(at(15, 20))
  expect(await cacheShown($)).toMatchObject({ text: '60 min', warming: true, missed: true })

  // The next turn's first request reads all the last main request cached: no miss.
  await send({ turnId: 'turn-2' }, { read: 741_000, write: 600, after: promptCache({ expiresAt: at(16, 25) }) })
  expect(await cacheShown($)).toMatchObject({ missed: false })
})

test('the end of the session cancels the ping timer', async ($, on) => {
  const { clock, fork } = session(on)
  await press($, 'warm-8h')
  await $.session.end({ reason: 'prompt_input_exit', sessionId: 'session-1', resume: { id: 'session-1' } })
  await clock.set(at(16, 0))
  expect(fork.calls).toEqual([])
})

// ---- 4.2 The pill and the lengths

test('the lengths are offered during a turn as between turns, and not before a reply', async ($, on) => {
  const { world } = session(on, null)
  const send = requests($, on, world)
  await send({ turnId: 'turn-1' }, { read: 0, write: 76_000, stopReason: 'tool_use', after: promptCache({ expiresAt: at(15, 40) }) })
  expect(await warmLines($)).toEqual([])
  await send({ turnId: 'turn-1', index: 1 }, { read: 76_000, write: 900, after: promptCache({ expiresAt: at(15, 41) }) })
  expect(await warmLines($)).toEqual(["Keep it warm while you're away"])
  // The next turn's requests that call tools keep it.
  await send({ turnId: 'turn-2' }, { read: 76_900, write: 300, stopReason: 'tool_use', after: promptCache({ expiresAt: at(15, 42) }) })
  expect(await warmLines($)).toEqual(["Keep it warm while you're away"])
})

// ---- Fixes from the review

test('two checks that overlap at the threshold send one ping', async ($, on) => {
  const { clock, fork } = session(on)
  // The ping timer's first read of the window answers late, so a drawing's check runs meanwhile.
  let isSlow = false
  on('state.get', { plugin: 'session-state', key: 'warming' }, async (_, e, next) => {
    if (isSlow) {
      isSlow = false
      await clock.sleep(SEC)
    }
    return next(e)
  })
  await press($, 'warm-8h')
  fork.isHeld = true
  isSlow = true
  await clock.set(at(15, 20))
  await draw($)
  await clock.settle()
  expect(fork.calls).toHaveLength(1)
  await clock.advance(SEC)
  expect(fork.calls).toHaveLength(1)
  fork.release()
  await clock.settle()
  expect(await warmLines($)).toEqual(['Warming until 22:40 · next ping at 16:10', '1 ping read 741k', RESTART])
})

test('a response that renews the cache while a retry is pending gives the next ping its own retries', async ($, on) => {
  const { world, clock, fork } = session(on)
  const send = requests($, on, world)
  fork.answer = { kind: 'api-error', status: 529 }
  await press($, 'warm-8h')
  await clock.set(at(15, 20))
  expect(await warmLines($)).toEqual(['Warming until 22:40 · next ping at 15:21', 'No ping yet', RESTART])

  await clock.set(at(15, 20, 30))
  await send({ turnId: 'turn-2' }, { read: 741_000, write: 600, after: promptCache({ expiresAt: at(16, 20, 30) }) })
  expect(await warmLines($)).toEqual(['Warming until 22:40 · next ping at 16:10', 'No ping yet', RESTART])

  // The next ping, refused too, is retried after 1, 2 and 4 minutes, then stops after 3 retries.
  await clock.set(at(16, 10, 30))
  expect(fork.calls).toHaveLength(2)
  expect(await warmLines($)).toEqual(['Warming until 22:40 · next ping at 16:11', 'No ping yet', RESTART])
  await clock.set(at(16, 17, 30))
  expect(fork.calls).toHaveLength(5)
  expect((await cacheShown($))?.card.at(-1)).toBe('Warming stopped: the ping failed (529) after 3 retries')
})

test('the measurement passes on before warming reads anything, and its own stale lifetime stops nothing', async ($, on) => {
  const order: string[] = []
  on('session.measure', { changed: 'promptCache' }, (_, e, next) => {
    order.push('engine')
    return next(e)
  })
  on('state.get', { plugin: 'session-state', key: 'warming' }, (_, e, next) => {
    order.push('warming read')
    return next(e)
  })
  const { world, clock, fork } = session(on)
  await press($, 'warm-8h')
  order.length = 0
  // Raised as a response arrives: it carries a 5-minute lifetime from before, while Claude Code's live figures say 1 hour.
  const stale = promptCache({ expiresAt: at(15, 30), ttl: '5m' })
  expect(await $.session.measure({ ...MEASURE, promptCache: stale, changed: ['promptCache'] })).toEqual({ changed: ['promptCache'] })
  expect(order[0]).toBe('engine')
  expect(order).toContain('warming read')
  expect(await cacheShown($)).toMatchObject({ warming: true })
  await clock.set(at(15, 20))
  expect(fork.calls).toHaveLength(1)
  expect(world.promptCache?.ttl).toBe('1h')
})

test('a /model run redraws the band even when the warming read fails', async ($, on) => {
  on('state.get', { plugin: 'session-state', key: 'warming' }, () => ({ deny: 'not now' }))
  const { redraws } = session(on)
  expect(await $.command.run(slash('model', SONNET))).toEqual({ text: `ran /model ${SONNET}` })
  expect(redraws).toContain('ui.render')
})

test('a ping whose result cannot be written leaves warming on, and the next goes out on time', async ($, on) => {
  let isWriteRefused = false
  on('state.set', { plugin: 'session-state', key: 'warming' }, (_, e, next) => (isWriteRefused ? { deny: 'not now' } : next(e)))
  const { clock, fork } = session(on)
  await press($, 'warm-8h')
  isWriteRefused = true
  await clock.set(at(15, 20))
  expect(fork.calls).toHaveLength(1)
  expect(await cacheShown($)).toMatchObject({ warming: true })
  expect(await warmLines($)).toEqual(['Warming until 22:40 · next ping at 16:10', 'No ping yet', RESTART])
  await clock.set(at(16, 10))
  expect(fork.calls).toHaveLength(2)
})

// ---- A ping result that cannot be recorded

test('a busy ping whose retry cannot be recorded sends no further ping of the window before the expiry', async ($, on) => {
  let isWriteRefused = false
  let refusals = 0
  on('state.set', { plugin: 'session-state', key: 'warming' }, (_, e, next) => {
    if (!isWriteRefused) return next(e)
    refusals += 1
    // Should pings go on regardless, the fourth is held, so the test ends.
    if (refusals >= 3) fork.isHeld = true
    return { deny: 'not now' }
  })
  const { clock, fork } = session(on)
  fork.answer = { kind: 'api-error', status: 529 }
  await press($, 'warm-8h')
  isWriteRefused = true
  await clock.set(at(15, 20))
  expect(fork.calls).toHaveLength(1)
  await clock.set(at(15, 21))
  expect(fork.calls).toHaveLength(1)
  await clock.set(at(15, 30))
  expect(fork.calls).toHaveLength(1)
})

// ---- A ping renews the kept expiry

test('a warm ping moves the kept expiry and lifetime to Claude Code\'s, and leaves the rest of the kept value as it was', async ($, on) => {
  const miss = { turnId: 'turn-1', causes: ['tools_changed' as const], written: 741_000 }
  const kept = cache({ model: OPUS, miss, expiresAt: at(15, 30), ttl: '1h' })
  const writes = cacheWrites(on)
  const { clock } = session(on, kept)
  await press($, 'warm-8h')
  await clock.set(at(15, 20))
  expect(writes).toEqual([{ lasts: 'transcript', value: { ...kept, expiresAt: at(16, 20), ttl: '1h' } }])
})

test('after a restart, the pill shows the time left the last warm ping gave', async ($, on) => {
  // A restart: the warming value is work of the process and does not come back.
  let isRestarted = false
  on('state.get', { plugin: 'session-state', key: 'warming' }, (_, e, next) =>
    isRestarted ? { value: { value: null, version: 0 } } : next(e),
  )
  const { world, clock } = session(on, cache({ model: OPUS, expiresAt: at(15, 30), ttl: '1h' }))
  await press($, 'warm-8h')
  await clock.set(at(15, 20))

  // The restarted process: Claude Code reports no cache until the next response.
  isRestarted = true
  world.promptCache = undefined
  await clock.set(at(15, 50))
  const shown = await cacheShown($)
  expect(shown).toMatchObject({ text: '30 min', warming: false })
  expect(shown?.card).toEqual([
    'Cache warm until 16:20 · 1-hour lifetime',
    'If it lapses, the next message writes 741k again',
    'As the last response left it',
  ])
})

test('a warm ping that did not move Claude Code\'s expiry past the kept one writes no kept value', async ($, on) => {
  const writes = cacheWrites(on)
  const { clock, fork } = session(on, cache({ model: OPUS, expiresAt: at(15, 30), ttl: '1h' }), false)
  await press($, 'warm-8h')
  await clock.set(at(15, 20))
  expect(fork.calls).toHaveLength(1)
  expect(writes).toEqual([])
})

test('a check whose stop cannot be written leaves the band drawn, and the next drawing stops warming', async ($, on) => {
  let isWriteRefused = false
  on('state.set', { plugin: 'session-state', key: 'warming' }, (_, e, next) => (isWriteRefused ? { deny: 'not now' } : next(e)))
  const { world, clock, fork } = session(on)
  await press($, 'warm-8h')
  isWriteRefused = true
  // The lifetime changes with no measurement: the timer's check would stop warming, and its write is refused.
  await clock.set(at(15, 0))
  world.promptCache = promptCache({ expiresAt: at(15, 5), ttl: '5m' })
  await clock.set(at(15, 2))
  expect(await cacheShown($)).toMatchObject({ warming: true })
  isWriteRefused = false
  await draw($)
  await clock.settle()
  expect((await cacheShown($))?.card.at(-1)).toBe('Warming stopped: the cache lasts 5 minutes now')
  expect(fork.calls).toEqual([])
})

// ---- Stop and the session's end hold against further pings

const END = { reason: 'prompt_input_exit', sessionId: 'session-1', resume: { id: 'session-1' } } as const

test('a ping in flight at the session\'s end sets no timer after it, and a drawing sets none', async ($, on) => {
  const { clock, fork } = session(on)
  await press($, 'warm-8h')
  fork.isHeld = true
  await clock.set(at(15, 20))
  expect(fork.calls).toHaveLength(1)
  await $.session.end(END)
  fork.release()
  await clock.settle()
  await draw($)
  await clock.set(at(17, 0))
  expect(fork.calls).toHaveLength(1)
})

test('a stop whose write is refused still stops the window\'s pings', async ($, on) => {
  let isWriteRefused = false
  on('state.set', { plugin: 'session-state', key: 'warming' }, (_, e, next) => (isWriteRefused ? { deny: 'not now' } : next(e)))
  const { world, clock, fork } = session(on)
  await press($, 'warm-8h')
  isWriteRefused = true
  await press($, 'warm-stop')
  // The card shows what the value says, so stop can be pressed again; no ping goes out meanwhile.
  expect(await cacheShown($)).toMatchObject({ warming: true })
  await draw($)
  await clock.set(at(17, 0))
  expect(fork.calls).toEqual([])
  // A new press after a stop that landed warms again, once a reply renewed the cache.
  isWriteRefused = false
  await press($, 'warm-stop')
  world.promptCache = promptCache({ expiresAt: at(17, 55) })
  await press($, 'warm-8h')
  await clock.set(at(17, 45))
  expect(fork.calls).toHaveLength(1)
})

test('a ping already checked when stop lands sends nothing', async ($, on) => {
  // The timer's check reads the kept value late, so the person's stop lands while it runs.
  let isSlow = false
  on('state.get', { plugin: 'session-state', key: 'cache' }, async (_, e, next) => {
    const held = await next(e)
    if (isSlow) {
      isSlow = false
      await clock.sleep(SEC)
    }
    if (held.value?.version !== 0) return held
    return { value: { value: cache({ model: OPUS }), version: 1 } }
  })
  const { clock, fork } = session(on, null)
  await press($, 'warm-8h')
  isSlow = true
  await clock.set(at(15, 20))
  await press($, 'warm-stop')
  await clock.advance(SEC)
  expect(fork.calls).toEqual([])
  expect(await warmLines($)).toEqual(["Keep it warm while you're away"])
})

test('a ping already checked when a compaction stops warming sends nothing', async ($, on) => {
  let isSlow = false
  on('state.get', { plugin: 'session-state', key: 'cache' }, async (_, e, next) => {
    const held = await next(e)
    if (isSlow) {
      isSlow = false
      await clock.sleep(SEC)
    }
    if (held.value?.version !== 0) return held
    return { value: { value: cache({ model: OPUS }), version: 1 } }
  })
  const { clock, fork } = session(on, null)
  await press($, 'warm-8h')
  isSlow = true
  await clock.set(at(15, 20))
  await $.session.compact({ trigger: 'manual', messages: [SUMMARY] })
  await clock.advance(SEC)
  expect(fork.calls).toEqual([])
})

// ---- The lengths and Restart from now

test('each length, pressed, redraws the card with its end and Restart from now; stop brings the three back', async ($, on) => {
  const { clock } = session(on)
  expect(await buttonKeys($)).toEqual(LENGTH_KEYS)
  for (const [key, end] of [['warm-2h', '16:40'], ['warm-4h', '18:40'], ['warm-8h', '22:40']] as const) {
    await press($, key)
    expect(await cacheShown($)).toMatchObject({ warming: true })
    expect(await warmLines($)).toEqual([`Warming until ${end} · next ping at 15:20`, 'No ping yet', RESTART])
    expect(await buttonKeys($)).toEqual(['warm-stop', ...LENGTH_KEYS])
    await press($, 'warm-stop')
    expect(await warmLines($)).toEqual(["Keep it warm while you're away"])
    expect(await buttonKeys($)).toEqual(LENGTH_KEYS)
    await clock.advance(SEC)
  }
})

test('restart, longer break: 8h at 15:30 over a window ending at 16:40 keeps the cache warm until 23:30, its pings counted anew', async ($, on) => {
  const { clock, fork } = session(on)
  await press($, 'warm-2h')
  await clock.set(at(15, 20))
  expect(await warmLines($)).toEqual(['Warming until 16:40 · next ping at 16:10', '1 ping read 741k', RESTART])
  await clock.set(at(15, 30))
  await press($, 'warm-8h')
  expect(await warmLines($)).toEqual(['Warming until 23:30 · next ping at 16:10', 'No ping yet', RESTART])
  // The new window pings past the old one's end.
  await clock.set(at(17, 0))
  expect(fork.calls).toHaveLength(3)
  expect(await warmLines($)).toEqual(['Warming until 23:30 · next ping at 17:50', '2 pings read 1.5M', RESTART])
})

test('restart, shorter break: 2h at 16:00 over a window ending at 22:40 keeps the cache warm until 18:00, then ends', async ($, on) => {
  const { clock, fork } = session(on)
  await press($, 'warm-8h')
  await clock.set(at(16, 0))
  expect(fork.calls).toHaveLength(1)
  await press($, 'warm-2h')
  expect(await warmLines($)).toEqual(['Warming until 18:00 · next ping at 16:10', 'No ping yet', RESTART])
  // Pings at 16:10, 17:00 and 17:50; the next would fall at 18:40, after 18:00.
  await clock.set(at(18, 0))
  expect(fork.calls).toHaveLength(4)
  expect(await cacheShown($)).toMatchObject({ warming: false })
  expect(await warmLines($)).toEqual(["Keep it warm while you're away"])
  await clock.set(at(22, 40))
  expect(fork.calls).toHaveLength(4)
})

test('restart: three pings read 2.2M, then 4h counts the pings anew', async ($, on) => {
  const { clock } = session(on)
  await press($, 'warm-8h')
  await clock.set(at(17, 0))
  expect((await warmLines($))?.at(1)).toBe('3 pings read 2.2M')
  await clock.advance(MIN)
  await press($, 'warm-4h')
  expect(await warmLines($)).toEqual(['Warming until 21:01 · next ping at 17:50', 'No ping yet', RESTART])
})

test('restart while a ping is out: no second ping, its result left out of the new count, the timer set from the renewed expiry', async ($, on) => {
  const { clock, fork } = session(on)
  fork.isHeld = true
  await press($, 'warm-8h')
  await clock.set(at(15, 20))
  expect(fork.calls).toHaveLength(1)
  await clock.advance(MIN)
  await press($, 'warm-2h')
  await clock.advance(30 * SEC)
  expect(fork.calls).toHaveLength(1)
  fork.isHeld = false
  fork.release()
  await clock.settle()
  expect(fork.calls).toHaveLength(1)
  // The ping renewed the cache until 16:20, so the new window's first ping is due at 16:10.
  expect(await warmLines($)).toEqual(['Warming until 17:21 · next ping at 16:10', 'No ping yet', RESTART])
  await clock.set(at(16, 10))
  expect(fork.calls).toHaveLength(2)
  expect((await warmLines($))?.at(1)).toBe('1 ping read 741k')
})

test('restart while a ping is out that comes back busy: the new window still pings at its own time', async ($, on) => {
  const { clock, fork } = session(on)
  fork.isHeld = true
  fork.queue = [{ kind: 'api-error', status: 529 }]
  await press($, 'warm-8h')
  await clock.set(at(15, 20))
  await clock.advance(MIN)
  await press($, 'warm-2h')
  fork.isHeld = false
  fork.release()
  await clock.settle()
  // Only the old window stopped: the new one, 9 minutes from the expiry, pings at once.
  expect(fork.calls).toHaveLength(2)
  expect(await warmLines($)).toEqual(['Warming until 17:21 · next ping at 16:11', '1 ping read 741k', RESTART])
})

test('restart after a busy ping whose retry could not be recorded: the new window pings again', async ($, on) => {
  let isWriteRefused = false
  on('state.set', { plugin: 'session-state', key: 'warming' }, (_, e, next) => (isWriteRefused ? { deny: 'not now' } : next(e)))
  const { clock, fork } = session(on)
  fork.queue = [{ kind: 'api-error', status: 529 }]
  await press($, 'warm-8h')
  isWriteRefused = true
  await clock.set(at(15, 21))
  expect(fork.calls).toHaveLength(1)
  // The old window, stopped in memory alone, still shows as on, with Restart from now.
  expect(await warmLines($)).toEqual(['Warming until 22:40 · next ping at 15:20', 'No ping yet', RESTART])
  isWriteRefused = false
  await clock.advance(MIN)
  await press($, 'warm-2h')
  await clock.settle()
  expect(fork.calls).toHaveLength(2)
  expect(await warmLines($)).toEqual(['Warming until 17:22 · next ping at 16:12', '1 ping read 741k', RESTART])
})

test('restart near expiry: with no ping out and 4 minutes left, 2h sends a ping at once', async ($, on) => {
  const { clock, fork } = session(on)
  fork.queue = [
    { kind: 'api-error', status: 529 },
    { kind: 'api-error', status: 529 },
    { kind: 'api-error', status: 529 },
  ]
  await press($, 'warm-8h')
  // Refused at 15:20, 15:21 and 15:23: the next retry waits until 15:27.
  await clock.set(at(15, 26))
  expect(fork.calls).toHaveLength(3)
  expect((await warmLines($))?.at(0)).toBe('Warming until 22:40 · next ping at 15:27')
  await press($, 'warm-2h')
  await clock.settle()
  expect(fork.calls).toHaveLength(4)
  expect(await warmLines($)).toEqual(['Warming until 17:26 · next ping at 16:16', '1 ping read 741k', RESTART])
})

test('a stop that cannot be written holds after a restart, though the old window\'s ping comes back busy', async ($, on) => {
  let isWriteRefused = false
  on('state.set', { plugin: 'session-state', key: 'warming' }, (_, e, next) => (isWriteRefused ? { deny: 'not now' } : next(e)))
  const { clock, fork } = session(on)
  fork.isHeld = true
  fork.queue = [{ kind: 'api-error', status: 529 }]
  await press($, 'warm-8h')
  await clock.set(at(15, 20))
  await clock.advance(MIN)
  await press($, 'warm-2h')
  isWriteRefused = true
  await press($, 'warm-stop')
  fork.isHeld = false
  fork.release()
  await clock.settle()
  // The old window's result, recorded nowhere, leaves the new window stopped.
  await clock.set(at(15, 29))
  expect(fork.calls).toHaveLength(1)
})
