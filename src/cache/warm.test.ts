// The keep-warm window's pure parts: the warming value's check, the checks
// before a ping, when the next one is due, the readback and the retries.
import { expect, test } from 'claude-code/testing'

import type { ModelForkResult, SessionPromptCache } from 'claude-code'

import type { Cache } from '../../types'
import { cache, onDay, promptCache } from '../testkit'
import {
  afterPing,
  armed,
  asWarming,
  LENGTHS,
  nextPingAt,
  readback,
  retryAt,
  stoppedBy,
  warmStep,
  type WarmCheck,
  type WarmingOn,
} from './warm'

const MIN = 60_000
const SEC = 1_000
const HOUR = 60 * MIN
const OPUS = 'claude-opus-5-5'
const SONNET = 'claude-sonnet-5-5'

/** A time today in the local time zone. */
const at = onDay(6)

/** A window armed by a press on `8h` at 14:40, until 22:40. */
const pressed = (fields: Partial<WarmingOn> = {}): WarmingOn => ({ ...armed(at(14, 40), 'session-1', 8 * HOUR), ...fields })

/** The check at `now` of a 1-hour cache expiring at 15:30 unless the figures say otherwise. */
function check(now: number, figures: Partial<SessionPromptCache> = {}, fields: Partial<WarmCheck> = {}): WarmCheck {
  return {
    warming: pressed(),
    figures: promptCache({ expiresAt: at(15, 30), ...figures }),
    kept: cache({ model: OPUS }),
    model: OPUS,
    now,
    pingedFor: null,
    ...fields,
  }
}

/** A fork's answered result, as Claude Code reports it. */
function answered(read: number, written: number): ModelForkResult {
  return {
    isAnswered: true,
    text: 'warm',
    usage: { input_tokens: 34, output_tokens: 4, cache_read_input_tokens: read, cache_creation_input_tokens: written },
  }
}

const NONE = { input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 }

function apiError(status: number | null): ModelForkResult {
  return { isAnswered: false, reason: 'api-error', status, error: 'overloaded', usage: NONE }
}

// ---- 2.1 The warming value

test('a well-formed warming value reads as written', () => {
  const on = pressed({ pings: 3, read: 2_223_000, retries: 1, retryAt: at(15, 21) })
  expect(asWarming(on)).toEqual(on)
  const stopped = stoppedBy(pressed({ retries: 3 }), 'failed', 529)
  expect(asWarming(stopped)).toEqual({ state: 'stopped', reason: 'failed', status: 529, retries: 3, sessionId: 'session-1' })
  expect(asWarming(stoppedBy(pressed(), 'nothing-to-fork'))).toMatchObject({ reason: 'nothing-to-fork', status: null })
})

test('the lengths are 2, 4 and 8 hours, in that order', () => {
  expect(LENGTHS).toEqual([2 * HOUR, 4 * HOUR, 8 * HOUR])
})

test('a press arms the window for its length from the press, with nothing sent yet', () => {
  expect(armed(at(14, 40), 'session-1', 8 * HOUR)).toEqual({
    state: 'on',
    armedAt: at(14, 40),
    until: at(22, 40),
    pings: 0,
    read: 0,
    retries: 0,
    retryAt: null,
    sessionId: 'session-1',
  })
  expect(armed(at(14, 40), 'session-1', 4 * HOUR)).toMatchObject({ armedAt: at(14, 40), until: at(18, 40) })
  expect(armed(at(14, 40), 'session-1', 2 * HOUR)).toMatchObject({ armedAt: at(14, 40), until: at(16, 40) })
  for (const length of LENGTHS) expect(asWarming(armed(at(14, 40), 'session-1', length))).not.toBeNull()
})

test('a malformed warming value reads as nothing', () => {
  expect(asWarming(null)).toBeNull()
  expect(asWarming('on')).toBeNull()
  expect(asWarming([pressed()])).toBeNull()
  expect(asWarming({ ...pressed(), state: 'paused' })).toBeNull()
  // A negative count, a fraction, or retries past the three there are.
  expect(asWarming(pressed({ pings: -1 }))).toBeNull()
  expect(asWarming(pressed({ read: 1.5 }))).toBeNull()
  expect(asWarming(pressed({ retries: 4 }))).toBeNull()
  expect(asWarming(pressed({ retryAt: -5 }))).toBeNull()
  // The window ends before, or as, it was armed.
  expect(asWarming(pressed({ until: at(14, 39) }))).toBeNull()
  expect(asWarming(pressed({ until: at(14, 40) }))).toBeNull()
  // No session, or one longer than any Claude Code gives.
  expect(asWarming(pressed({ sessionId: '' }))).toBeNull()
  expect(asWarming(pressed({ sessionId: 'x'.repeat(201) }))).toBeNull()
  // An unknown reason, or a status that is no HTTP status.
  const stopped = stoppedBy(pressed(), 'gone')
  expect(asWarming({ ...stopped, reason: 'bored' })).toBeNull()
  expect(asWarming({ ...stopped, status: 42 })).toBeNull()
  expect(asWarming({ ...stopped, status: '529' })).toBeNull()
  expect(asWarming({ ...stopped, retries: -1 })).toBeNull()
})

// ---- 2.2 When a ping goes out

test('ping at the threshold: due at 15:20 for a cache expiring at 15:30', () => {
  expect(warmStep(check(at(14, 40)))).toEqual({ kind: 'wait', at: at(15, 20) })
  expect(warmStep(check(at(15, 19, 59)))).toEqual({ kind: 'wait', at: at(15, 20) })
  expect(warmStep(check(at(15, 20)))).toEqual({ kind: 'ping' })
  expect(nextPingAt(pressed(), at(15, 30))).toBe(at(15, 20))
})

test('pressed near expiry: a ping goes out at once', () => {
  expect(warmStep(check(at(15, 26)))).toEqual({ kind: 'ping' })
})

test('a message renews the cache: the next ping follows the new expiry', () => {
  // A response at 15:05 renewed the cache until 16:05.
  expect(warmStep(check(at(15, 5), { expiresAt: at(16, 5) }))).toEqual({ kind: 'wait', at: at(15, 55) })
})

test('renewed just before the ping: the check when it falls due reads the expiry again', () => {
  // The timer was set for 15:20; a request at 15:19 renewed the cache until 16:19.
  expect(warmStep(check(at(15, 20), { expiresAt: at(16, 19) }))).toEqual({ kind: 'wait', at: at(16, 9) })
})

test('last ping: warming ends when the next one would fall after the window', () => {
  // A ping answered at 22:30 renewed the cache until 23:30: the next would be at 23:20.
  expect(warmStep(check(at(22, 30), { expiresAt: at(23, 30) }))).toEqual({ kind: 'end' })
  // One due exactly at the end does not go out either.
  expect(warmStep(check(at(21, 50), { expiresAt: at(22, 50) }))).toEqual({ kind: 'end' })
  // One due just before it does.
  expect(warmStep(check(at(21, 49), { expiresAt: at(22, 49) }))).toEqual({ kind: 'wait', at: at(22, 39) })
  // The window is over.
  expect(warmStep(check(at(22, 40), { expiresAt: at(23, 30) }))).toEqual({ kind: 'end' })
})

test('the cache outlasts the window: a 2h press at 14:40 pings at 15:30 and 16:20, then ends, the cache warm until 17:20', () => {
  const short = armed(at(14, 40), 'session-1', 2 * HOUR)
  const step = (now: number, expiresAt: number) => warmStep(check(now, { expiresAt }, { warming: short }))
  expect(step(at(14, 40), at(15, 40))).toEqual({ kind: 'wait', at: at(15, 30) })
  expect(step(at(15, 30), at(15, 40))).toEqual({ kind: 'ping' })
  // Answered at 15:30, the cache warm until 16:30.
  expect(step(at(15, 30), at(16, 30))).toEqual({ kind: 'wait', at: at(16, 20) })
  expect(step(at(16, 20), at(16, 30))).toEqual({ kind: 'ping' })
  // Answered at 16:20, the cache warm until 17:20: the next would fall at 17:10, after 16:40.
  expect(step(at(16, 20), at(17, 20))).toEqual({ kind: 'end' })
})

test('pressed near expiry, the three lengths send at most 3, 5 and 10 pings', () => {
  const pingsOf = (length: number) => {
    const warming = armed(at(14, 40), 'session-1', length)
    let now = at(14, 40)
    let expiresAt = now + 4 * MIN
    let pings = 0
    for (;;) {
      const next = warmStep(check(now, { expiresAt }, { warming }))
      if (next.kind === 'end') return pings
      if (next.kind === 'wait') now = next.at
      else if (next.kind === 'ping') {
        pings += 1
        expiresAt = now + HOUR
      } else throw new Error(`stopped: ${next.reason}`)
    }
  }
  expect(LENGTHS.map(pingsOf)).toEqual([3, 5, 10])
})

test('a held window of another length checks and ends as written', () => {
  // Armed by an earlier copy at 14:40 for 75 minutes, until 15:55.
  const other = pressed({ until: at(15, 55) })
  expect(asWarming(other)).toEqual(other)
  expect(warmStep(check(at(15, 0), {}, { warming: other }))).toEqual({ kind: 'wait', at: at(15, 20) })
  expect(warmStep(check(at(15, 20), {}, { warming: other }))).toEqual({ kind: 'ping' })
  // Answered at 15:20, the cache warm until 16:20: the next would fall at 16:10, after 15:55.
  expect(warmStep(check(at(15, 20), { expiresAt: at(16, 20) }, { warming: other }))).toEqual({ kind: 'end' })
})

test('lifetime changed: a 5-minute cache stops warming', () => {
  expect(warmStep(check(at(15, 20), { ttl: '5m' }))).toEqual({ kind: 'stop', reason: 'lifetime' })
})

test('compaction: a compacted conversation stops warming', () => {
  expect(warmStep(check(at(15, 0), {}, { kept: cache({ model: OPUS, compacted: true }) }))).toEqual({
    kind: 'stop',
    reason: 'compacted',
  })
  // Claude Code's sign of it, after a swap that lost the kept flag.
  expect(warmStep(check(at(15, 0), { recacheTokens: undefined }))).toEqual({ kind: 'stop', reason: 'compacted' })
})

test('model switch: another model than the last request stops warming', () => {
  expect(warmStep(check(at(15, 0), {}, { model: SONNET }))).toEqual({ kind: 'stop', reason: 'model' })
  // Switched back, or no model kept: warming goes on.
  expect(warmStep(check(at(15, 0), {}, { kept: cache({ model: SONNET }), model: SONNET }))).toEqual({
    kind: 'wait',
    at: at(15, 20),
  })
  const noModel: Cache = cache({ model: '' })
  expect(warmStep(check(at(15, 0), {}, { kept: noModel, model: SONNET }))).toEqual({ kind: 'wait', at: at(15, 20) })
})

test('computer asleep: a check after the expiry sends nothing and stops warming', () => {
  expect(warmStep(check(at(15, 31)))).toEqual({ kind: 'stop', reason: 'expired' })
  expect(warmStep(check(at(15, 30)))).toEqual({ kind: 'stop', reason: 'expired' })
  // Claude Code reports nothing cached.
  expect(warmStep({ ...check(at(15, 0)), figures: undefined })).toEqual({ kind: 'stop', reason: 'expired' })
})

test('no second ping goes out for an expiry a ping of the same window already found', () => {
  const pinged = { armedAt: at(14, 40), expiresAt: at(15, 30) }
  // Should Claude Code not move its expiry after an answered ping, warming waits for it to pass.
  expect(warmStep(check(at(15, 21), {}, { pingedFor: pinged }))).toEqual({ kind: 'wait', at: at(15, 30) })
  expect(warmStep(check(at(15, 30), {}, { pingedFor: pinged }))).toEqual({ kind: 'stop', reason: 'expired' })
  // A pending retry still goes out.
  const retrying = pressed({ retries: 1, retryAt: at(15, 21) })
  expect(warmStep(check(at(15, 21), {}, { warming: retrying, pingedFor: pinged }))).toEqual({ kind: 'ping' })
  // Another window's ping, such as one held from before a reload, holds nothing back.
  const earlier = { armedAt: at(14, 0), expiresAt: at(15, 30) }
  expect(warmStep(check(at(15, 21), {}, { pingedFor: earlier }))).toEqual({ kind: 'ping' })
})

// ---- 2.2 The readback

test('a warm readback: read 741,000, wrote 300', () => {
  expect(readback(answered(741_000, 300))).toEqual({ kind: 'warm', read: 741_000 })
  // An empty reply or an abort that read the cache counts too.
  const usage = { input_tokens: 34, output_tokens: 0, cache_read_input_tokens: 741_000, cache_creation_input_tokens: 0 }
  expect(readback({ isAnswered: false, reason: 'empty-reply', usage })).toEqual({ kind: 'warm', read: 741_000 })
  expect(readback({ isAnswered: false, reason: 'aborted', usage })).toEqual({ kind: 'warm', read: 741_000 })
})

test('cache already gone: a read of nothing, or a write of a tenth of the read', () => {
  expect(readback(answered(0, 741_000))).toEqual({ kind: 'gone' })
  expect(readback(answered(0, 0))).toEqual({ kind: 'gone' })
  expect(readback(answered(741_000, 74_100))).toEqual({ kind: 'gone' })
  // Just under a tenth goes on.
  expect(readback(answered(741_000, 74_099))).toEqual({ kind: 'warm', read: 741_000 })
  // An answer that read and wrote nothing.
  expect(readback({ isAnswered: true, text: 'warm', usage: NONE })).toEqual({ kind: 'gone' })
})

test('a fork cut off before any response came is a failure, not a cache gone', () => {
  expect(readback({ isAnswered: false, reason: 'aborted', usage: NONE })).toEqual({ kind: 'failed', status: null })
  expect(readback({ isAnswered: false, reason: 'empty-reply', usage: NONE })).toEqual({ kind: 'failed', status: null })
  // One that got as far as reading the cache is judged by what it read.
  const wrote = { ...NONE, cache_creation_input_tokens: 741_000 }
  expect(readback({ isAnswered: false, reason: 'aborted', usage: wrote })).toEqual({ kind: 'gone' })
})

test('a busy or failing API is worth a retry; any other error is a failure', () => {
  expect(readback(apiError(529))).toEqual({ kind: 'busy', status: 529 })
  expect(readback(apiError(503))).toEqual({ kind: 'busy', status: 503 })
  expect(readback(apiError(429))).toEqual({ kind: 'busy', status: 429 })
  expect(readback(apiError(null))).toEqual({ kind: 'busy', status: null })
  expect(readback(apiError(403))).toEqual({ kind: 'failed', status: 403 })
  expect(readback(apiError(400))).toEqual({ kind: 'failed', status: 400 })
  // The call rejected.
  expect(readback(null)).toEqual({ kind: 'failed', status: null })
})

test('nothing to fork is its own stop', () => {
  expect(readback({ isAnswered: false, reason: 'nothing-to-fork' })).toEqual({ kind: 'nothing-to-fork' })
})

// ---- 2.2 After a ping

test('each warm ping counts and adds what it read', () => {
  const one = afterPing(pressed(), { kind: 'warm', read: 741_000 }, at(15, 20), at(16, 20))
  expect(one).toMatchObject({ state: 'on', pings: 1, read: 741_000, retries: 0, retryAt: null, until: at(22, 40) })
  const two = afterPing(one as WarmingOn, { kind: 'warm', read: 741_000 }, at(16, 10), at(17, 10))
  expect(two).toMatchObject({ pings: 2, read: 1_482_000 })
})

test('busy API retried after 1, 2, then 4 minutes, then the warming stops', () => {
  const expiry = at(15, 30)
  const busy = { kind: 'busy', status: 529 } as const
  const first = afterPing(pressed(), busy, at(15, 20), expiry) as WarmingOn
  expect(first).toMatchObject({ state: 'on', retries: 1, retryAt: at(15, 21) })
  expect(nextPingAt(first, expiry)).toBe(at(15, 21))
  expect(warmStep(check(at(15, 20, 30), {}, { warming: first }))).toEqual({ kind: 'wait', at: at(15, 21) })
  const second = afterPing(first, busy, at(15, 21), expiry) as WarmingOn
  expect(second).toMatchObject({ retries: 2, retryAt: at(15, 23) })
  const third = afterPing(second, busy, at(15, 23), expiry) as WarmingOn
  expect(third).toMatchObject({ retries: 3, retryAt: at(15, 27) })
  expect(afterPing(third, busy, at(15, 27), expiry)).toEqual({
    state: 'stopped',
    reason: 'failed',
    status: 529,
    retries: 3,
    sessionId: 'session-1',
  })
})

test('no retry inside the expiry\'s last minute', () => {
  expect(retryAt(0, at(15, 28), at(15, 30))).toBe(at(15, 29))
  expect(retryAt(0, at(15, 28, 30), at(15, 30))).toBeNull()
  expect(retryAt(3, at(15, 0), at(15, 30))).toBeNull()
  expect(afterPing(pressed(), { kind: 'busy', status: 529 }, at(15, 28, 30), at(15, 30))).toMatchObject({
    state: 'stopped',
    reason: 'failed',
    status: 529,
    retries: 0,
  })
})

test('a retry pending when a request renews the cache gives way to the new expiry', () => {
  const retrying = pressed({ retries: 1, retryAt: at(15, 21) })
  expect(nextPingAt(retrying, at(16, 5))).toBe(at(15, 55))
})

test('gone, failed and nothing to fork stop the warming with their reason', () => {
  expect(afterPing(pressed(), { kind: 'gone' }, at(15, 20), at(15, 30))).toMatchObject({ state: 'stopped', reason: 'gone' })
  expect(afterPing(pressed(), { kind: 'failed', status: 403 }, at(15, 20), at(15, 30))).toMatchObject({
    reason: 'failed',
    status: 403,
    retries: 0,
  })
  expect(afterPing(pressed(), { kind: 'nothing-to-fork' }, at(15, 20), at(15, 30))).toMatchObject({
    reason: 'nothing-to-fork',
  })
})
