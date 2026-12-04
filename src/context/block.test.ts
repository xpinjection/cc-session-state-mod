import { expect, test } from 'claude-code/testing'

import { START, SUMMARY, TURN, engine, reading, restored, shown, type World } from '../testkit'
import { asReading, restoredReading } from './block'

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
