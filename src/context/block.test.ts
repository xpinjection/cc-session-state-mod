import { expect, test } from 'claude-code/testing'

import type { On } from 'claude-code'

import { INTERRUPTED, START, SUMMARY, TURN, engine, reading, restored, shown, type World } from '../testkit'
import { asReading, registerContextBlock, restoredReading } from './block'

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

test('while the first turn runs, its response shows no size; the end of the turn shows it with no change', async ($, on) => {
  const now = world()
  engine(on, now)
  on('session.measure', (_, e) => ({ changed: e.changed }))

  await $.session.start(START)
  // The turn's first response comes back: Claude Code reports a size, and the turn goes on.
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

test('after a compaction during a turn, a response keeps the size dimmed until the turn ends', async ($, on) => {
  const now = world({ context: { tokens: 500_000, window: 1_000_000 } })
  engine(on, now)
  on('session.compact', (_, e) => ({ messages: e.messages, tokensBefore: 512_000, tokensAfter: 16_000 }))
  on('session.measure', (_, e) => ({ changed: e.changed }))

  await $.session.start(START)
  now.context = { tokens: 512_000, window: 1_000_000 }
  await $.turn.complete(TURN)

  // Claude Code compacts on its own during the next turn, whose next response then comes back.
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
