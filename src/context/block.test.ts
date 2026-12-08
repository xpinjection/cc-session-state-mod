import { expect, mock, test, type Engine } from 'claude-code/testing'

import type { On } from 'claude-code'

import {
  AUTO_COMPACT_OFF,
  INTERRUPTED,
  START,
  SUMMARY,
  TURN,
  autoCompactOn,
  commands,
  engine,
  reading,
  requests,
  restored,
  shown,
  type RequestAt,
  type World,
} from '../testkit'
import { asLiveSize, asReading, compactionOf, liveSizeOf, registerContextBlock, restoredReading } from './block'

const world = (fields: Partial<World> = {}): World => ({
  context: { window: 266_000 },
  sessionId: 'session-1',
  ...fields,
})

// ---- 4.1 The kept value and its one write

test('a malformed kept value counts as nothing kept', () => {
  const malformed = [
    { ...reading(), tokens: -1 },
    { ...reading(), tokens: 1.5 },
    { ...reading(), window: 0 },
    { ...reading(), percent: -3 },
    { ...reading(), percent: 101 },
    { ...reading(), change: 2.5 },
    { ...reading(), change: '+5k' },
    { ...reading(), stale: 'no' },
    { ...reading(), sessionId: '' },
    { ...reading(), sessionId: 'x'.repeat(201) },
    { tokens: 1, window: 2, percent: 50, change: null, stale: false },
    null,
    [reading()],
    'reading',
  ]
  for (const value of malformed) {
    expect(asReading(value)).toBeNull()
    expect(restoredReading(value, 'session-1')).toBeNull()
  }
  expect(asReading(reading())).toEqual(reading())
  expect(asReading({ ...reading(), extra: 'dropped' })).toEqual(reading())
})

test('a malformed restored value shows what no kept value would', async ($, on) => {
  const now = world({ context: { tokens: 240_000, window: 266_000 } })
  engine(on, now)
  restored(on, restoredReading({ ...reading(), tokens: -240_000 }, now.sessionId))

  await $.session.start(START)

  expect(await shown($)).toMatchObject({ size: '240k', change: null })
})

test('every write of the reading keeps it with the conversation', async ($, on) => {
  const now = world()
  engine(on, now)
  on('session.compact', (_, e) => ({ messages: e.messages, tokensBefore: 60_000, tokensAfter: 9_000 }))
  const writes: unknown[] = []
  on('state.set', { plugin: 'session-state', key: 'reading' }, (_, e, next) => {
    writes.push(e.lasts)
    return next(e)
  })

  now.context = { tokens: 48_000, window: 266_000 }
  await $.session.start(START)
  await $.turn.complete(TURN)
  now.context = { tokens: 53_300, window: 266_000 }
  await $.turn.complete(TURN)
  await $.session.compact({ trigger: 'manual', messages: [SUMMARY] })

  expect(writes).toHaveLength(4)
  expect(writes.every(lasts => lasts === 'transcript')).toBe(true)
})

// ---- 4.2 Readings at session.start and each main-thread turn

test('the pill is hidden while no size is reported', async ($, on) => {
  engine(on, world())

  await $.session.start(START)

  expect(await shown($)).toBeNull()
})

test('the first reading shows the size and no change', async ($, on) => {
  const now = world()
  engine(on, now)

  await $.session.start(START)
  now.context = { tokens: 98_420, window: 266_000 }
  await $.turn.complete(TURN)

  expect(await shown($)).toMatchObject({ size: '98.4k', change: null, isDim: false })
})

test('while the first turn runs, a measurement alone shows no size; the end of the turn shows it with no change', async ($, on) => {
  const now = world()
  engine(on, now)
  on('session.measure', (_, e) => ({ changed: e.changed }))

  await $.session.start(START)
  // Claude Code reports a size with no response of the turn's (turn.step) to hold.
  now.context = { tokens: 98_420, window: 266_000 }
  await $.session.measure({ context: now.context, rateLimits: [], changed: ['context'] })
  expect(await shown($)).toBeNull()

  await $.turn.complete(TURN)
  expect(await shown($)).toMatchObject({ size: '98.4k', change: null, isDim: false })
})

test('a turn shows what it added, and a same-size turn shows no change', async ($, on) => {
  const now = world({ context: { tokens: 48_000, window: 266_000 } })
  engine(on, now)

  await $.session.start(START)
  now.context = { tokens: 53_300, window: 266_000 }
  await $.turn.complete(TURN)
  expect(await shown($)).toMatchObject({ size: '53.3k', change: '+5.3k' })

  await $.turn.complete(TURN)
  expect(await shown($)).toMatchObject({ size: '53.3k', change: null })
})

test("a subagent's turn changes nothing", async ($, on) => {
  const now = world({ context: { tokens: 48_000, window: 266_000 } })
  engine(on, now)

  await $.session.start(START)
  now.context = { tokens: 53_300, window: 266_000 }
  await $.turn.complete(TURN)
  now.context = { tokens: 90_000, window: 266_000 }
  await $.turn.complete({ ...TURN, agentId: 'agent-1' })

  expect(await shown($)).toMatchObject({ size: '53.3k', change: '+5.3k' })
})

test('a new window shows from the next reading', async ($, on) => {
  const now = world({ context: { tokens: 180_000, window: 1_000_000 } })
  engine(on, now)

  await $.session.start(START)
  now.context = { tokens: 180_000, window: 200_000 }
  await $.turn.complete(TURN)

  expect((await shown($))?.card[0]).toBe('Compact soon · 90% of 200k')
})

// ---- 5.1 Compactions

function compactions(on: Parameters<typeof engine>[0]) {
  on('session.compact', (_, e) =>
    e.trigger === 'auto'
      ? { skip: 'A hook blocked it.' }
      : { messages: e.messages, tokensBefore: 512_000, tokensAfter: 16_000 },
  )
}

test('a compaction dims the size until the next response', async ($, on) => {
  const now = world({ context: { tokens: 500_000, window: 1_000_000 } })
  engine(on, now)
  compactions(on)

  await $.session.start(START)
  now.context = { tokens: 512_000, window: 1_000_000 }
  await $.turn.complete(TURN)
  await $.session.compact({ trigger: 'manual', messages: [SUMMARY] })

  expect(await shown($)).toEqual({
    size: '512k',
    isDim: true,
    change: null,
    card: ['Showers · 51% of 1M', 'Size updates after the next response'],
  })

  now.context = { tokens: 100_000, window: 1_000_000 }
  await $.turn.complete(TURN)

  expect(await shown($)).toMatchObject({ size: '100k', isDim: false, change: null })
})

test('after a compaction during a turn, a measurement alone keeps the size dimmed until the turn ends', async ($, on) => {
  const now = world({ context: { tokens: 500_000, window: 1_000_000 } })
  engine(on, now)
  on('session.compact', (_, e) => ({ messages: e.messages, tokensBefore: 512_000, tokensAfter: 16_000 }))
  on('session.measure', (_, e) => ({ changed: e.changed }))

  await $.session.start(START)
  now.context = { tokens: 512_000, window: 1_000_000 }
  await $.turn.complete(TURN)

  // Claude Code compacts on its own during the next turn and reports a size, with no response of the turn's to hold.
  await $.session.compact({ trigger: 'auto', messages: [SUMMARY] })
  now.context = { tokens: 100_000, window: 1_000_000 }
  await $.session.measure({ context: now.context, rateLimits: [], changed: ['context'] })
  expect(await shown($)).toMatchObject({ size: '512k', isDim: true, change: null })

  await $.turn.complete(TURN)
  expect(await shown($)).toMatchObject({ size: '100k', isDim: false, change: null })
})

test("a subagent's, a precomputed or a skipped compaction changes nothing", async ($, on) => {
  const now = world({ context: { tokens: 500_000, window: 1_000_000 } })
  engine(on, now)
  compactions(on)

  await $.session.start(START)
  now.context = { tokens: 512_000, window: 1_000_000 }
  await $.turn.complete(TURN)
  await $.session.compact({ trigger: 'manual', messages: [SUMMARY], agentId: 'agent-1' })
  await $.session.compact({ trigger: 'precompute', messages: [SUMMARY] })
  await $.session.compact({ trigger: 'auto', messages: [SUMMARY] })

  expect(await shown($)).toMatchObject({ size: '512k', isDim: false, change: '+12k' })
})

// ---- The size during a turn (show-context-during-turn)

/**
 * Stands for the engine sending the turn's requests: each answers with a
 * response over `tokens` (uncached, cache-written and cache-read together),
 * or none for null. The clock and redraws are there for the cache pill, which
 * draws once the cache block keeps a request.
 */
function responses($: Engine, on: On, now: World) {
  mock.clock(on, { now: 0 })
  on('ui.invalidate', () => ({ value: undefined }))
  const send = requests($, on, { promptCache: undefined, model: 'claude-opus-5-5', sessionId: now.sessionId })
  return (tokens: number | null, at: Partial<RequestAt> = {}) =>
    send({ turnId: 'turn-1', ...at }, tokens === null ? null : { read: tokens - 302, write: 300, stopReason: 'tool_use' })
}

/** The response `responses` sends over `tokens`, as the engine beneath resolves it. */
function answered(tokens: number, index = 0) {
  return {
    turnId: 'turn-1',
    index,
    answer: '',
    toolUses: [],
    stopReason: 'tool_use',
    usage: { input_tokens: 2, output_tokens: 40, cache_read_input_tokens: tokens - 302, cache_creation_input_tokens: 300, model: 'claude-opus-5-5' },
  }
}

/** Records each write of the live size: its value and its `lasts`. */
function liveWrites(on: On) {
  const writes: { value: unknown; lasts: unknown }[] = []
  on('state.set', { plugin: 'session-state', key: 'liveSize' }, (_, e, next) => {
    writes.push({ value: e.value, lasts: e.lasts })
    return next(e)
  })
  return writes
}

/** A main-thread turn interrupted after a response: Claude Code still reports its usage. */
const STOPPED = { ...TURN, answer: '', isAborted: true, reason: 'aborted' } as const

const usageOf = (tokens: number) => ({ input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: tokens })

test("a live size is the sum of a response's three input counts, with its share of the window", () => {
  const usage = { input_tokens: 2, output_tokens: 40, cache_creation_input_tokens: 300, cache_read_input_tokens: 53_000 }

  expect(liveSizeOf(usage, 266_000, 'turn-1', 'session-1')).toEqual({
    tokens: 53_302,
    window: 266_000,
    percent: 20,
    turnId: 'turn-1',
    sessionId: 'session-1',
  })
})

test("the share is rounded and clamped as a reading's is, and no window gives no live size", () => {
  const share = (tokens: number) => liveSizeOf(usageOf(tokens), 266_000, 'turn-1', 'session-1')?.percent

  expect(share(65_000)).toBe(24)
  expect(share(66_100)).toBe(25)
  expect(share(66_499)).toBe(25)
  expect(share(0)).toBe(0)
  expect(share(300_000)).toBe(100)
  expect(liveSizeOf(usageOf(48_000), 0, 'turn-1', 'session-1')).toBeNull()
  expect(liveSizeOf(usageOf(48_000), 266_000, '', 'session-1')).toBeNull()
})

test('a malformed live size, or a kept reading, counts as none', () => {
  const live = { tokens: 53_300, window: 266_000, percent: 20, turnId: 'turn-1', sessionId: 'session-1' }
  const malformed = [
    { ...live, tokens: -1 },
    { ...live, tokens: 1.5 },
    { ...live, window: 0 },
    { ...live, window: 2.5 },
    { ...live, percent: -1 },
    { ...live, percent: 101 },
    { ...live, turnId: '' },
    { ...live, turnId: 7 },
    { ...live, sessionId: '' },
    { ...live, sessionId: 'x'.repeat(201) },
    reading(),
    null,
    [live],
    'live',
  ]
  for (const value of malformed) expect(asLiveSize(value)).toBeNull()
  expect(asLiveSize(live)).toEqual(live)
  expect(asLiveSize({ ...live, extra: 'dropped' })).toEqual(live)
})

test('each main-thread response holds its size for the running process alone, and the next replaces it', async ($, on) => {
  const now = world()
  engine(on, now)
  const respond = responses($, on, now)
  const writes = liveWrites(on)

  expect(await respond(48_000)).toEqual(answered(48_000))
  expect(await respond(53_300, { index: 1 })).toEqual(answered(53_300, 1))

  expect(writes).toEqual([
    { value: { tokens: 48_000, window: 266_000, percent: 18, turnId: 'turn-1', sessionId: 'session-1' }, lasts: undefined },
    { value: { tokens: 53_300, window: 266_000, percent: 20, turnId: 'turn-1', sessionId: 'session-1' }, lasts: undefined },
  ])
})

test("a subagent's response and a request with no response hold nothing", async ($, on) => {
  const now = world()
  engine(on, now)
  const respond = responses($, on, now)
  const writes = liveWrites(on)

  await respond(90_000, { agentId: 'agent-1' })
  await respond(null)

  expect(writes).toEqual([])
})

test('a write that fails leaves the response as it came', async ($, on) => {
  const now = world()
  engine(on, now)
  const respond = responses($, on, now)
  on('state.set', { plugin: 'session-state', key: 'liveSize' }, () => ({ deny: 'not now' }))

  expect(await respond(53_300)).toEqual(answered(53_300))
})

test("the step hook has a matcher of its own, beside the cache block's bare one", () => {
  const steps = registeredHooks().filter(entry => entry.event === 'turn.step')

  expect(steps.map(entry => entry.matcher)).toEqual([{ model: /./ }])
})

test("a turn ends on its last response's size, with the change since the turn before", async ($, on) => {
  const now = world({ context: { tokens: 48_000, window: 266_000 } })
  engine(on, now)
  const respond = responses($, on, now)
  const writes = liveWrites(on)

  await $.session.start(START)
  await respond(50_100)
  await respond(53_300, { index: 1 })
  now.context = { tokens: 53_300, window: 266_000 }
  await $.turn.complete(TURN)

  expect(await shown($)).toMatchObject({ size: '53.3k', change: '+5.3k', isDim: false })
  expect(writes.at(-1)).toEqual({ value: null, lasts: undefined })
})

test('a turn interrupted after its responses keeps the last size and its change', async ($, on) => {
  const now = world({ context: { tokens: 53_300, window: 266_000 } })
  engine(on, now)
  const respond = responses($, on, now)
  const writes = liveWrites(on)

  await $.session.start(START)
  await respond(60_000)
  expect(await shown($)).toMatchObject({ size: '60k', change: '+6.7k' })

  // The request in flight is cut off; the turn ends with the usage of what came.
  await respond(null, { index: 1 })
  now.context = { tokens: 60_000, window: 266_000 }
  await $.turn.complete(STOPPED)

  expect(await shown($)).toMatchObject({ size: '60k', change: '+6.7k', isDim: false })
  expect(writes.at(-1)).toEqual({ value: null, lasts: undefined })
})

test('a turn interrupted before any reply leaves the pill as it was, with a request cut off or none', async ($, on) => {
  const now = world({ context: { tokens: 48_000, window: 266_000 } })
  engine(on, now)
  const respond = responses($, on, now)

  await $.session.start(START)
  now.context = { tokens: 53_300, window: 266_000 }
  await $.turn.complete(TURN)
  await respond(null, { turnId: 'turn-2' })
  expect(await shown($)).toMatchObject({ size: '53.3k', change: '+5.3k' })

  await $.turn.complete(INTERRUPTED)
  expect(await shown($)).toMatchObject({ size: '53.3k', change: '+5.3k' })
})

test('a turn of twelve responses keeps one reading with the conversation, the one taken when it ended', async ($, on) => {
  const now = world({ context: { tokens: 48_000, window: 266_000 } })
  engine(on, now)
  const respond = responses($, on, now)
  const live = liveWrites(on)
  const kept: unknown[] = []
  on('state.set', { plugin: 'session-state', key: 'reading' }, (_, e, next) => {
    kept.push({ value: e.value, lasts: e.lasts })
    return next(e)
  })

  await $.session.start(START)
  const before = kept.length
  for (let index = 0; index < 12; index++) await respond(49_000 + index * 1_000, { index })
  now.context = { tokens: 60_000, window: 266_000 }
  await $.turn.complete(TURN)

  expect(kept.slice(before)).toEqual([
    {
      value: { tokens: 60_000, window: 266_000, percent: 23, change: 12_000, stale: false, sessionId: 'session-1' },
      lasts: 'transcript',
    },
  ])
  expect(live).toHaveLength(13)
  expect(live.every(write => write.lasts === undefined)).toBe(true)
})

test("a compaction during a turn dims the turn's last size, not the turn before's, until the next response", async ($, on) => {
  const now = world({ context: { tokens: 480_000, window: 1_000_000 } })
  engine(on, now)
  const respond = responses($, on, now)
  on('session.compact', (_, e) => ({ messages: e.messages, tokensBefore: 512_000, tokensAfter: 16_000 }))

  await $.session.start(START)
  await respond(512_000)
  expect(await shown($)).toMatchObject({ size: '512k', change: '+32k', isDim: false })

  await $.session.compact({ trigger: 'auto', messages: [SUMMARY] })
  expect(await shown($)).toEqual({
    size: '512k',
    isDim: true,
    change: null,
    card: ['Showers · 51% of 1M', 'Size updates after the next response'],
  })

  await respond(100_000, { index: 1 })
  expect(await shown($)).toEqual({ size: '100k', isDim: false, change: null, card: ['Clear · 10% of 1M'] })

  now.context = { tokens: 104_000, window: 1_000_000 }
  await $.turn.complete(TURN)
  expect(await shown($)).toEqual({ size: '104k', isDim: false, change: null, card: ['Clear · 10% of 1M'] })
})

test("another conversation's live size is not shown, nor dimmed by a compaction", async ($, on) => {
  const now = world()
  engine(on, now)
  const respond = responses($, on, now)
  on('session.compact', (_, e) => ({ messages: e.messages, tokensBefore: 60_000, tokensAfter: 9_000 }))

  await $.session.start(START)
  await respond(48_000)
  expect(await shown($)).toMatchObject({ size: '48k', change: null })

  // A /clear in the same process: the conversation goes on under a new session id.
  now.sessionId = 'session-2'
  expect(await shown($)).toBeNull()
  await $.session.compact({ trigger: 'manual', messages: [SUMMARY] })
  expect(await shown($)).toBeNull()
})

// ---- 5.2 Rewinds: a fork in a new process, its reading restored by the engine

test('a rewind shows the size at that point at once, with no change', async ($, on) => {
  // The rewound conversation runs under a new session id. No size is reported
  // here, so only the restored reading can show.
  const now = world({ sessionId: 'session-2' })
  engine(on, now)
  restored(on, restoredReading(reading({ tokens: 150_000, percent: 56, change: 1_200 }), now.sessionId))

  await $.session.start(START)
  expect(await shown($)).toMatchObject({ size: '150k', change: null })

  now.context = { tokens: 152_000, window: 266_000 }
  await $.turn.complete(TURN)
  expect(await shown($)).toMatchObject({ size: '152k', change: '+2k' })
})

test('a rewind to a point with no reading shows the size reported there', async ($, on) => {
  engine(on, world({ sessionId: 'session-2', context: { tokens: 95_000, window: 266_000 } }))

  await $.session.start(START)

  expect(await shown($)).toMatchObject({ size: '95k', change: null })
})

test('a rewind to before the first prompt hides the pill until the next response', async ($, on) => {
  const now = world({ sessionId: 'session-2' })
  engine(on, now)

  await $.session.start(START)
  expect(await shown($)).toBeNull()

  now.context = { tokens: 73_000, window: 266_000 }
  await $.turn.complete(TURN)
  expect(await shown($)).toMatchObject({ size: '73k', change: null })
})

// ---- 5.3 Clear, resume, branch and reload

test('after a clear the pill is hidden until the next response', async ($, on) => {
  // The desktop app clears by starting a new process with nothing kept.
  const now = world({ sessionId: 'session-3' })
  engine(on, now)

  await $.session.start(START)
  expect(await shown($)).toBeNull()

  now.context = { tokens: 73_227, window: 266_000 }
  await $.turn.complete(TURN)
  expect(await shown($)).toMatchObject({ size: '73.2k', change: null })
})

test('a resumed conversation shows its size and change as kept', async ($, on) => {
  const now = world()
  engine(on, now)
  restored(on, restoredReading(reading({ tokens: 240_000, window: 1_000_000, percent: 24, change: 2_100 }), now.sessionId))

  await $.session.start(START)

  expect(await shown($)).toMatchObject({ size: '240k', change: '+2.1k' })
})

test('a branch shows the size at its point with no change', async ($, on) => {
  const now = world({ sessionId: 'session-4' })
  engine(on, now)
  restored(on, restoredReading(reading({ tokens: 120_000, percent: 45, change: 900 }), now.sessionId))

  await $.session.start(START)

  expect(await shown($)).toMatchObject({ size: '120k', change: null })
})

test('after an app restart the pill shows what it showed before', async ($, on) => {
  // The conversation reopens under its own session id; no size is reported
  // yet, so only the restored reading can show.
  const now = world()
  engine(on, now)
  restored(on, restoredReading(reading({ tokens: 80_000, percent: 30, change: 2_100 }), now.sessionId))

  await $.session.start(START)

  expect(await shown($)).toMatchObject({ size: '80k', change: '+2.1k', isDim: false })
})

test('a reload keeps what the pill showed', async ($, on) => {
  const now = world({ context: { tokens: 77_900, window: 266_000 } })
  engine(on, now)

  await $.session.start(START)
  now.context = { tokens: 80_000, window: 266_000 }
  await $.turn.complete(TURN)
  // A reload runs session.start again; $.state stays.
  await $.session.start(START)

  expect(await shown($)).toMatchObject({ size: '80k', change: '+2.1k' })
})

// ---- Turns with no reply, and conversations swapped in the same process

test('a turn interrupted before any reply leaves the pill as it was', async ($, on) => {
  const now = world({ context: { tokens: 48_000, window: 266_000 } })
  engine(on, now)
  on('session.compact', (_, e) => ({ messages: e.messages, tokensBefore: 53_300, tokensAfter: 9_000 }))

  await $.session.start(START)
  now.context = { tokens: 53_300, window: 266_000 }
  await $.turn.complete(TURN)
  // Claude Code's figures still describe the turn before.
  await $.turn.complete(INTERRUPTED)
  expect(await shown($)).toMatchObject({ size: '53.3k', change: '+5.3k' })

  // After a compaction they still give the size from before it.
  await $.session.compact({ trigger: 'manual', messages: [SUMMARY] })
  await $.turn.complete(INTERRUPTED)
  expect(await shown($)).toMatchObject({ size: '53.3k', isDim: true, change: null })
})

test('a /clear in the same process hides the pill and measures no change across it', async ($, on) => {
  const now = world({ context: { tokens: 48_000, window: 266_000 } })
  engine(on, now)

  await $.session.start(START)
  now.context = { tokens: 240_000, window: 266_000 }
  await $.turn.complete(TURN)
  // The conversation goes on under a new session id; no session.start fires.
  now.sessionId = 'session-2'
  expect(await shown($)).toBeNull()

  now.context = { tokens: 30_000, window: 266_000 }
  await $.turn.complete(TURN)
  expect(await shown($)).toMatchObject({ size: '30k', change: null })
})

test('a fork restore becomes the fork\'s reading', () => {
  expect(restoredReading(reading({ change: 1_200 }), 'session-2')).toEqual(
    reading({ change: null, sessionId: 'session-2' }),
  )
  expect(restoredReading(reading({ change: 1_200 }), 'session-1')).toEqual(reading({ change: 1_200 }))
})

// ---- The restore hook as registered, driven directly: the test's `$` has no
// `state` noun to raise the engine's restore through the chain.

type Hook = (...args: unknown[]) => unknown
type Registered = { event: string; matcher: unknown; hook: Hook; fallback?: Hook }

function registeredHooks(): Registered[] {
  const hooks: Registered[] = []
  const on = ((event: string, matcher: unknown, hook?: Hook) => {
    const entry: Registered = hook === undefined
      ? { event, matcher: undefined, hook: matcher as Hook }
      : { event, matcher, hook }
    hooks.push(entry)
    return { catch: (fallback: Hook) => { entry.fallback = fallback } }
  }) as unknown as On
  registerContextBlock(on)
  return hooks
}

function restoreHook() {
  const found = registeredHooks().find(entry => entry.event === 'state.set')
  if (found === undefined) throw new Error('no state.set hook registered')
  return found
}

/** A `next` standing for the engine's chain beneath, recording what reaches it. */
function chain(origin: string, called = false) {
  const passed: unknown[] = []
  const next = Object.assign(
    async (e: unknown) => {
      passed.push(e)
      return { isSet: true, version: 2 }
    },
    { origin: { plugin: origin, tier: origin === 'engine' ? 'core' : 'user' }, called },
  )
  return { next, passed }
}

const RESTORE = { plugin: 'session-state', key: 'reading', lasts: 'transcript' } as const
const inSession = (id: string) => ({ session: { id: async () => id } })

test('the restore hook hears only the kept reading and has a fallback', () => {
  const { matcher, fallback } = restoreHook()
  expect(matcher).toEqual({ plugin: 'session-state', key: 'reading' })
  expect(typeof fallback).toBe('function')
})

test("the restore hook drops a fork's change and makes the reading the fork's", async () => {
  const { hook } = restoreHook()
  const { next, passed } = chain('engine')

  const result = await hook(inSession('session-2'), { ...RESTORE, value: reading({ change: 1_200 }) }, next)

  expect(result).toEqual({ isSet: true, version: 2 })
  expect(passed).toEqual([{ ...RESTORE, value: reading({ change: null, sessionId: 'session-2' }) }])
})

test('the restore hook keeps a reopened conversation\'s reading and refuses a malformed one', async () => {
  const { hook } = restoreHook()
  const same = chain('engine')
  await hook(inSession('session-1'), { ...RESTORE, value: reading() }, same.next)
  expect(same.passed).toEqual([{ ...RESTORE, value: reading() }])

  const malformed = chain('engine')
  await hook(inSession('session-1'), { ...RESTORE, value: { ...reading(), tokens: -1 } }, malformed.next)
  expect(malformed.passed).toEqual([{ ...RESTORE, value: null }])
})

test("the restore hook passes the mod's own writes on untouched", async () => {
  const { hook } = restoreHook()
  const { next, passed } = chain('session-state')
  const write = { ...RESTORE, value: reading({ change: 1_200, sessionId: 'session-9' }) }

  await hook(inSession('session-1'), write, next)

  expect(passed).toEqual([write])
  expect(passed[0]).toBe(write)
})

test('when the restore check fails, the restored value counts as nothing kept', async () => {
  const { fallback } = restoreHook()
  const failedEarly = chain('engine', false)
  await fallback?.(inSession('session-1'), { ...RESTORE, value: reading() }, failedEarly.next)
  expect(failedEarly.passed).toEqual([{ ...RESTORE, value: null }])

  // Once next was called, the fallback only replays it; a write of the mod's own is never touched.
  const failedLate = chain('engine', true)
  const own = chain('session-state', false)
  await fallback?.(inSession('session-1'), { ...RESTORE, value: reading() }, failedLate.next)
  await fallback?.(inSession('session-1'), { ...RESTORE, value: reading() }, own.next)
  expect(failedLate.passed).toEqual([{ ...RESTORE, value: reading() }])
  expect(own.passed).toEqual([{ ...RESTORE, value: reading() }])
})

// ---- adapt-context-to-compaction 2.1: the compaction state in the kept reading

const AUTO = { mode: 'auto', at: 213_000 } as const

test('a kept reading of each compaction state is used as kept; a missing or null state is not known', () => {
  for (const compaction of [AUTO, { mode: 'manual' }, { mode: 'off' }] as const) {
    const kept = reading({ percent: 46, compaction })
    expect(asReading(kept)).toEqual(kept)
    expect(restoredReading(kept, 'session-1')).toEqual(kept)
  }
  const missing = asReading(reading())
  expect(missing).toEqual(reading())
  expect(compactionOf(missing)).toBeNull()
  const unknown = asReading({ ...reading(), compaction: null })
  expect(unknown).toEqual(reading())
  expect(compactionOf(unknown)).toBeNull()
  expect(asReading(reading({ compaction: { mode: 'manual', at: 5 } as never }))).toEqual(reading({ compaction: { mode: 'manual' } }))
})

test('a malformed compaction state refuses the whole reading', () => {
  const malformed = [
    { mode: 'sometimes' },
    { mode: 'auto', at: 0 },
    { mode: 'auto', at: -1 },
    { mode: 'auto', at: 1.5 },
    { mode: 'auto', at: '213000' },
    { mode: 'auto' },
    'auto',
    [AUTO],
  ]
  for (const compaction of malformed) {
    expect(asReading({ ...reading(), compaction })).toBeNull()
    expect(restoredReading({ ...reading(), compaction }, 'session-1')).toBeNull()
  }
})

test('a resumed reading kept as auto-compact on at 0 tokens is ignored: the pill shows what no kept reading would', async ($, on) => {
  const now = world({ context: { tokens: 240_000, window: 266_000 } })
  engine(on, now)
  restored(on, restoredReading({ ...reading(), compaction: { mode: 'auto', at: 0 } }, now.sessionId))

  await $.session.start(START)

  expect(await shown($)).toEqual({ size: '240k', isDim: false, change: null, card: ['Compact soon · 90% of 266k'] })
})

test("a fork's restore keeps the compaction state and drops the change, as before", () => {
  expect(restoredReading(reading({ change: 1_200, compaction: AUTO }), 'session-2')).toEqual(
    reading({ change: null, sessionId: 'session-2', compaction: AUTO }),
  )
})

// ---- adapt-context-to-compaction 3.2: the state read with each turn's reading

/** Records each kept reading's value. */
function keptReadings(on: On) {
  const values: unknown[] = []
  on('state.set', { plugin: 'session-state', key: 'reading' }, (_, e, next) => {
    values.push(e.value)
    return next(e)
  })
  return values
}

test('a turn with auto-compact on at 213,000 keeps the point and the share of it', async ($, on) => {
  const now = world({ context: { tokens: 130_000, window: 266_000 }, compaction: autoCompactOn(213_000) })
  engine(on, now)
  const list = commands(on)
  const kept = keptReadings(on)

  const result = await $.turn.complete(TURN)

  expect(result).toEqual({ text: 'Done.' })
  expect(kept).toEqual([reading({ tokens: 130_000, percent: 61, change: null, compaction: AUTO })])
  expect(list.calls).toBe(0)
  expect(await shown($)).toEqual({ size: '130k', isDim: false, change: null, card: ['Showers · 61%', 'Auto-compact is on at 213k'] })
})

test('auto-compact off keeps manual with /compact listed and off without; the share is the window\'s', async ($, on) => {
  const now = world({ context: { tokens: 218_000, window: 266_000, percent: 82 }, compaction: AUTO_COMPACT_OFF })
  engine(on, now)
  const list = commands(on)
  const kept = keptReadings(on)

  await $.turn.complete(TURN)
  list.hasCompact = false
  await $.turn.complete(TURN)

  expect(kept).toEqual([
    reading({ tokens: 218_000, percent: 82, change: null, compaction: { mode: 'manual' } }),
    reading({ tokens: 218_000, percent: 82, change: 0, compaction: { mode: 'off' } }),
  ])
  expect(list.calls).toBe(2)
})

test('no breakdown keeps no compaction state and the same reading as before', async ($, on) => {
  const now = world({ context: { tokens: 98_300, window: 266_000 } })
  engine(on, now)
  const list = commands(on)
  const kept = keptReadings(on)

  await $.turn.complete(TURN)

  expect(kept).toEqual([{ tokens: 98_300, window: 266_000, percent: 37, change: null, stale: false, sessionId: 'session-1' }])
  expect(list.calls).toBe(0)
  expect(await shown($)).toMatchObject({ card: ['Cloudy · 37% of 266k'] })
})

test('a summary call that rejects falls back to the plain call, with no compaction state', async ($, on) => {
  const now = world({
    context: { tokens: 98_300, window: 266_000 },
    compaction: autoCompactOn(213_000),
    isSummaryRefused: true,
    usageCalls: [],
  })
  engine(on, now)
  commands(on)
  const kept = keptReadings(on)

  expect(await $.turn.complete(TURN)).toEqual({ text: 'Done.' })

  // The summary call rejected; the reading came from the plain call after it.
  const summary = now.usageCalls?.indexOf('summary') ?? -1
  expect(summary).toBeGreaterThanOrEqual(0)
  expect(now.usageCalls?.slice(summary + 1)).toContain(null)
  expect(kept).toEqual([reading({ tokens: 98_300, percent: 37, change: null })])
})

test('a command list that rejects gives auto-compact off, the state that claims least', async ($, on) => {
  const now = world({ context: { tokens: 248_000, window: 266_000 }, compaction: AUTO_COMPACT_OFF })
  engine(on, now)
  const list = commands(on, false)
  list.isRefused = true

  expect(await $.turn.complete(TURN)).toEqual({ text: 'Done.' })

  expect(await shown($)).toMatchObject({ card: ['Compact soon · 93% of 266k', 'Auto-compact is off'] })
})

test('the reading when a session starts makes the plain call alone and keeps no state; the next turn keeps it', async ($, on) => {
  // A conversation with no kept reading is resumed: before the process's first
  // request Claude Code reports the model's default point, which can change.
  const now = world({ context: { tokens: 300_000, window: 1_000_000 }, compaction: autoCompactOn(967_000), usageCalls: [] })
  engine(on, now)
  const list = commands(on)

  expect(await $.session.start(START)).toEqual({ cwd: '/project' })
  expect(now.usageCalls).not.toContain('summary')
  expect(list.calls).toBe(0)
  expect(await shown($)).toEqual({ size: '300k', isDim: false, change: null, card: ['Cloudy · 30% of 1M'] })

  now.compaction = autoCompactOn(367_000)
  now.context = { tokens: 302_000, window: 1_000_000 }
  await $.turn.complete(TURN)
  expect(await shown($)).toEqual({
    size: '302k',
    isDim: false,
    change: '+2k',
    card: ['Storm · 82%', 'Auto-compact is on at 367k', '+2k since the last turn'],
  })
})

test('a compaction keeps the compaction state while the size is stale', async ($, on) => {
  const now = world({ context: { tokens: 150_000, window: 266_000 }, compaction: autoCompactOn(213_000) })
  engine(on, now)
  commands(on)
  on('session.compact', (_, e) => ({ messages: e.messages, tokensBefore: 150_000, tokensAfter: 16_000 }))

  await $.turn.complete(TURN)
  expect(await $.session.compact({ trigger: 'manual', messages: [SUMMARY] })).toEqual({
    messages: [SUMMARY],
    tokensBefore: 150_000,
    tokensAfter: 16_000,
  })

  expect(await shown($)).toEqual({
    size: '150k',
    isDim: true,
    change: null,
    card: ['Showers · 70%', 'Auto-compact is on at 213k', 'Size updates after the next response'],
  })
})

test("a compaction during a turn keeps the kept reading's state in the stale reading it builds from the live size", async ($, on) => {
  const now = world({ context: { tokens: 120_000, window: 266_000 }, compaction: autoCompactOn(213_000) })
  engine(on, now)
  commands(on)
  const respond = responses($, on, now)
  on('session.compact', (_, e) => ({ messages: e.messages, tokensBefore: 200_000, tokensAfter: 16_000 }))
  const kept = keptReadings(on)

  await $.turn.complete(TURN)
  await respond(200_000, { turnId: 'turn-2' })
  await $.session.compact({ trigger: 'auto', messages: [SUMMARY] })

  expect(kept.at(-1)).toEqual(reading({ tokens: 200_000, percent: 94, change: null, stale: true, compaction: AUTO }))
  expect(await shown($)).toEqual({
    size: '200k',
    isDim: true,
    change: null,
    card: ['Compact soon · 94%', 'Auto-compact is on at 213k', 'Size updates after the next response'],
  })
})

test('auto-compact turned off shows from the next reading, not before', async ($, on) => {
  const now = world({ context: { tokens: 149_100, window: 266_000 }, compaction: autoCompactOn(213_000) })
  engine(on, now)
  commands(on)

  await $.turn.complete(TURN)
  expect((await shown($))?.card.slice(0, 2)).toEqual(['Showers · 70%', 'Auto-compact is on at 213k'])

  // The person turns auto-compact off: nothing is read until the next turn ends.
  now.compaction = AUTO_COMPACT_OFF
  expect((await shown($))?.card.slice(0, 2)).toEqual(['Showers · 70%', 'Auto-compact is on at 213k'])

  now.context = { tokens: 152_000, window: 266_000 }
  await $.turn.complete(TURN)
  expect((await shown($))?.card.slice(0, 2)).toEqual(['Showers · 57% of 266k', 'Auto-compact is off'])
})

test('a resumed conversation shows the state it was measured against until the next reading', async ($, on) => {
  const now = world()
  engine(on, now)
  restored(on, restoredReading(reading({ tokens: 98_300, percent: 46, change: null, compaction: AUTO }), now.sessionId))

  await $.session.start(START)

  expect(await shown($)).toMatchObject({ card: ['Cloudy · 46%', 'Auto-compact is on at 213k'] })
})

test('a switch to a smaller window moves the point and the share from the next reading', async ($, on) => {
  const now = world({ context: { tokens: 150_000, window: 1_000_000 }, compaction: autoCompactOn(900_000) })
  engine(on, now)
  commands(on)

  await $.turn.complete(TURN)
  expect((await shown($))?.card.slice(0, 2)).toEqual(['Clear · 17%', 'Auto-compact is on at 900k'])

  now.context = { tokens: 150_000, window: 200_000 }
  now.compaction = autoCompactOn(160_000)
  await $.turn.complete(TURN)
  expect((await shown($))?.card).toEqual(['Compact soon · 94%', 'Auto-compact is on at 160k'])
})

test('a switch to a smaller window with auto-compact off gives the share of the new window', async ($, on) => {
  const now = world({ context: { tokens: 180_000, window: 1_000_000 }, compaction: AUTO_COMPACT_OFF })
  engine(on, now)
  commands(on)

  await $.turn.complete(TURN)
  now.context = { tokens: 180_000, window: 200_000 }
  await $.turn.complete(TURN)

  expect((await shown($))?.card).toEqual(['Compact soon · 90% of 200k', 'Auto-compact is off'])
})
