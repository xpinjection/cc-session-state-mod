import { expect, mock, test } from 'claude-code/testing'

import type { On, PromptCacheMissCause } from 'claude-code'

import type { Cache, CacheMiss } from '../../types'
import {
  START,
  SUMMARY,
  cache,
  cacheEngine,
  cacheShown,
  cachingOffFigures,
  promptCache,
  requests,
  restoredKept,
  type CacheWorld,
} from '../testkit'
import { afterRequest, asCache, freshCauses, registerCacheBlock, restoredCache, type Request } from './block'

const OPUS = 'claude-opus-5-5'
const SONNET = 'claude-sonnet-5-5'
const HAIKU = 'claude-haiku-5-5'

const world = (fields: Partial<CacheWorld> = {}): CacheWorld => ({
  promptCache: undefined,
  model: OPUS,
  sessionId: 'session-1',
  ...fields,
})

/** The engine beneath, a clock at 0 and a sender of requests: the figures' default expiry is 60 min away. */
function setup($: Parameters<typeof requests>[0], on: On, now: CacheWorld) {
  cacheEngine(on, now)
  mock.clock(on)
  return requests($, on, now)
}

/** Records the `lasts` of every write of the cache value. */
function writesOf(on: On): unknown[] {
  const writes: unknown[] = []
  on('state.set', { plugin: 'session-state', key: 'cache' }, (_, e, next) => {
    writes.push(e.lasts)
    return next(e)
  })
  return writes
}

/** Answers compactions: an `auto` one is skipped by a hook. */
function compactions(on: On) {
  on('session.compact', (_, e) =>
    e.trigger === 'auto'
      ? { skip: 'A hook blocked it.' }
      : { messages: e.messages, tokensBefore: 512_000, tokensAfter: 16_000 },
  )
}

/** A main-thread request that got a response, as the block judges it. */
const request = (fields: Partial<Request> = {}): Request => ({
  turnId: 'turn-1',
  usage: { input_tokens: 2, output_tokens: 40, cache_read_input_tokens: 0, cache_creation_input_tokens: 76_000 },
  model: OPUS,
  isRewritten: false,
  causesBefore: undefined,
  after: undefined,
  stopReason: 'end_turn',
  sessionId: 'session-1',
  ...fields,
})

/** A cause a later build of Claude Code may add. */
const LATER_CAUSE = 'cosmic_rays' as PromptCacheMissCause

const MISS: CacheMiss = { turnId: 'turn-1', causes: ['tools_changed'], written: 741_000 }

// ---- 4.1 The kept value, its one write and its check

test('a malformed kept value counts as nothing kept', () => {
  const malformed = [
    { ...cache(), cached: -1 },
    { ...cache(), cached: 1.5 },
    { ...cache(), cached: '741k' },
    { ...cache(), model: 42 },
    { ...cache(), model: 'x'.repeat(201) },
    { ...cache(), miss: { ...MISS, causes: ['cosmic_rays'] } },
    { ...cache(), miss: { ...MISS, causes: ['tools_changed', 'tools_changed'] } },
    { ...cache(), miss: { ...MISS, causes: 'tools_changed' } },
    { ...cache(), miss: { ...MISS, turnId: '' } },
    { ...cache(), miss: { ...MISS, turnId: 'x'.repeat(201) } },
    { ...cache(), miss: { ...MISS, written: -5 } },
    { ...cache(), miss: 'none' },
    { ...cache(), miss: undefined },
    { ...cache(), compacted: 'no' },
    { ...cache(), expiresAt: -1 },
    { ...cache(), expiresAt: 1.5 },
    { ...cache(), expiresAt: '14:52' },
    { ...cache(), ttl: '2h' },
    { ...cache(), ttl: 5 },
    { ...cache(), replied: 'yes' },
    { ...cache(), replied: null },
    { cached: 1, model: OPUS, miss: null, sessionId: 'session-1' },
    { ...cache(), sessionId: '' },
    { ...cache(), sessionId: 'x'.repeat(201) },
    { cached: 1, model: OPUS, miss: null, compacted: false },
    null,
    [cache()],
    'cache',
  ]
  for (const value of malformed) {
    expect(asCache(value)).toBeNull()
    expect(restoredCache(value, 'session-1')).toBeNull()
  }
  expect(asCache(cache())).toEqual(cache())
  expect(asCache(cache({ miss: MISS, model: '' }))).toEqual(cache({ miss: MISS, model: '' }))
  expect(asCache({ ...cache(), extra: 'dropped' })).toEqual(cache())
  expect(asCache(cache({ expiresAt: 3_600_000, ttl: '5m' }))).toEqual(cache({ expiresAt: 3_600_000, ttl: '5m' }))
  // A value kept before the expiry and lifetime were added reads them as none.
  const { expiresAt: _e, ttl: _t, ...older } = cache({ miss: MISS })
  expect(asCache(older)).toEqual(cache({ miss: MISS }))
  // One kept before `replied` was added reads it as true: its conversation had replies.
  const { replied: _r, ...beforeReplied } = cache({ miss: MISS })
  expect(asCache(beforeReplied)).toEqual(cache({ miss: MISS, replied: true }))
  expect(asCache(cache({ replied: false }))).toEqual(cache({ replied: false }))
})

test('the kept value marks once a main-thread response ended its turn with a reply', async ($, on) => {
  const now: CacheWorld = { promptCache: undefined, model: OPUS, sessionId: 'session-1' }
  const send = setup($, on, now)
  const values: unknown[] = []
  on('state.set', { plugin: 'session-state', key: 'cache' }, (_, e, next) => {
    values.push(e.value)
    return next(e)
  })
  const replied = async () => (values.at(-1) as Cache | undefined)?.replied
  await send({ turnId: 'turn-1' }, { read: 0, write: 76_000, stopReason: 'tool_use' })
  expect(await replied()).toBe(false)
  await send({ turnId: 'turn-1', index: 1 }, { read: 76_000, write: 900, stopReason: 'pause_turn' })
  expect(await replied()).toBe(false)
  await send({ turnId: 'turn-1', index: 2 }, { read: 76_900, write: 300 })
  expect(await replied()).toBe(true)
  // Later requests that call tools keep it.
  await send({ turnId: 'turn-2' }, { read: 77_200, write: 300, stopReason: 'tool_use' })
  expect(await replied()).toBe(true)
  // Each reply's stop reason counts.
  for (const stopReason of ['stop_sequence', 'max_tokens', 'refusal'] as const) {
    expect(afterRequest(null, request({ stopReason })).replied).toBe(true)
  }
  expect(afterRequest(null, request({ stopReason: 'tool_use' })).replied).toBe(false)
  expect(afterRequest(null, request({ stopReason: null })).replied).toBe(false)
  expect(afterRequest(cache({ replied: true }), request({ stopReason: 'tool_use' })).replied).toBe(true)
})

test("a restored value from this session is kept; one from another becomes this session's, without its expiry", () => {
  const value = cache({ cached: 300_000, miss: MISS, compacted: true, expiresAt: 3_600_000, ttl: '1h' })
  expect(restoredCache(value, 'session-1')).toEqual(value)
  expect(restoredCache(value, 'session-2')).toEqual({ ...value, expiresAt: null, ttl: null, sessionId: 'session-2' })
})

test('every write of the cache value keeps it with the conversation', async ($, on) => {
  const now = world()
  const send = setup($, on, now)
  compactions(on)
  const writes = writesOf(on)

  await $.session.start(START)
  await send({ turnId: 'turn-1' }, { read: 0, write: 75_000, after: promptCache({ recacheTokens: 75_000 }) })
  await send({ turnId: 'turn-1', index: 1 }, { read: 75_000, write: 1_500, after: promptCache({ recacheTokens: 76_500 }) })
  await $.session.compact({ trigger: 'manual', messages: [SUMMARY] })

  expect(writes).toEqual(['transcript', 'transcript', 'transcript'])
})

test('a malformed restored value shows no mark and no warning, and the next request is not judged', async ($, on) => {
  const now = world({ promptCache: promptCache(), model: SONNET })
  const send = setup($, on, now)
  restoredKept(on, restoredCache({ ...cache({ miss: MISS, model: OPUS }), cached: -741_000 }, now.sessionId))

  await $.session.start(START)
  expect(await cacheShown($)).toMatchObject({ text: '60 min', missed: false })

  await send({ turnId: 'turn-2' }, { read: 0, write: 741_000, after: promptCache() })
  expect((await cacheShown($))?.missed).toBe(false)
})

// ---- 4.2 Requests judged at turn.step

test('a request that reads under three quarters of what was cached is a miss', async ($, on) => {
  const now = world()
  const send = setup($, on, now)

  await $.session.start(START)
  await send({ turnId: 'turn-1' }, { read: 700_000, write: 40_000, after: promptCache({ recacheTokens: 740_000 }) })
  expect((await cacheShown($))?.missed).toBe(false)

  await send(
    { turnId: 'turn-2' },
    { read: 20_000, write: 725_000, after: promptCache({ recacheTokens: 745_000, lastMissCauses: ['tools_changed'] }) },
  )
  const shown = await cacheShown($)
  expect(shown).toMatchObject({ text: '60 min', missed: true })
  expect(shown?.card.slice(-2)).toEqual(['This turn missed the cache: tools changed', 'It wrote 725k again'])
})

test('a model switch in a short conversation is a miss; switching back to the earlier cache is not', async ($, on) => {
  const now = world({ model: 'claude-haiku-5-5' })
  const send = setup($, on, now)

  await send({ turnId: 'turn-1' }, { read: 49_638, write: 26_469, after: promptCache({ recacheTokens: 76_109 }) })
  now.model = SONNET
  await send({ turnId: 'turn-2' }, { read: 49_638, write: 27_803, after: promptCache({ recacheTokens: 77_443 }) })
  expect(await cacheShown($)).toMatchObject({ missed: true })
  expect((await cacheShown($))?.card.slice(-2)).toEqual(['This turn missed the cache: model changed', 'It wrote 27.8k again'])

  // Back on the model before: its cache, minus what the Sonnet turn added.
  now.model = 'claude-haiku-5-5'
  await send({ turnId: 'turn-3' }, { read: 75_292, write: 2_090, after: promptCache({ recacheTokens: 77_384 }) })
  expect((await cacheShown($))?.missed).toBe(false)
})

test('exactly three quarters read is not a miss, a token under it is', async ($, on) => {
  const now = world()
  const send = setup($, on, now)

  await send({ turnId: 'turn-1' }, { read: 0, write: 100_000, after: promptCache() })
  await send({ turnId: 'turn-2' }, { read: 75_000, write: 25_000, after: promptCache() })
  expect((await cacheShown($))?.missed).toBe(false)

  await send({ turnId: 'turn-3' }, { read: 74_999, write: 25_001, after: promptCache() })
  expect((await cacheShown($))?.missed).toBe(true)
})

test('a large tool result in a small conversation is not a miss', async ($, on) => {
  const now = world()
  const send = setup($, on, now)

  await send({ turnId: 'turn-1' }, { read: 30_000, write: 10_000, after: promptCache({ recacheTokens: 40_000 }) })
  await send({ turnId: 'turn-1', index: 1 }, { read: 40_000, write: 60_000, after: promptCache({ recacheTokens: 100_000 }) })

  expect((await cacheShown($))?.missed).toBe(false)
})

test('the first request of a conversation, and the first after a rewrite, are not misses', async ($, on) => {
  const now = world()
  const send = setup($, on, now)

  await $.session.start(START)
  await send({ turnId: 'turn-1' }, { read: 0, write: 79_000, after: promptCache({ recacheTokens: 79_000 }) })
  expect((await cacheShown($))?.missed).toBe(false)

  // Cleared tool results: Claude Code's figures lose recacheTokens, with no compaction raised.
  now.promptCache = promptCache({ recacheTokens: undefined })
  await send({ turnId: 'turn-2' }, { read: 0, write: 52_000, after: promptCache({ recacheTokens: 52_000 }) })
  expect(await cacheShown($)).toMatchObject({ text: '60 min', missed: false })
})

test("a subagent's request changes nothing, and the next main request is judged against the last main one", async ($, on) => {
  const now = world()
  const send = setup($, on, now)
  const writes = writesOf(on)

  await send({ turnId: 'turn-1' }, { read: 30_000, write: 10_000, after: promptCache({ recacheTokens: 40_000 }) })
  await send({ turnId: 'turn-1', index: 1, agentId: 'agent-1' }, { read: 1_000_000, write: 0 })
  await send({ turnId: 'turn-1', index: 2, agentId: 'agent-1' }, { read: 0, write: 90_000 })
  expect(writes).toHaveLength(1)
  expect((await cacheShown($))?.missed).toBe(false)

  await send({ turnId: 'turn-2' }, { read: 40_000, write: 500, after: promptCache({ recacheTokens: 40_500 }) })
  expect((await cacheShown($))?.missed).toBe(false)
})

test('a request with no response changes nothing', async ($, on) => {
  const now = world()
  const send = setup($, on, now)
  const writes = writesOf(on)

  await send({ turnId: 'turn-1' }, { read: 700_000, write: 40_000, after: promptCache() })
  const result = await send({ turnId: 'turn-2' }, null)

  expect(result.usage).toBeNull()
  expect(writes).toHaveLength(1)
  expect((await cacheShown($))?.missed).toBe(false)
})

test("a miss stays through the turn's later requests and goes at the next turn's first response", async ($, on) => {
  const now = world()
  const send = setup($, on, now)

  await send({ turnId: 'turn-1' }, { read: 700_000, write: 40_000, after: promptCache({ recacheTokens: 740_000 }) })
  await send({ turnId: 'turn-2' }, { read: 0, write: 741_000, after: promptCache({ lastMissCauses: ['ttl_expired_1h'] }) })
  await send({ turnId: 'turn-2', index: 1 }, { read: 741_000, write: 2_000, after: promptCache({ lastMissCauses: ['ttl_expired_1h'] }) })
  expect(await cacheShown($)).toMatchObject({ missed: true })
  expect((await cacheShown($))?.card.at(-2)).toBe('This turn missed the cache: expired after 1 hour')

  await send({ turnId: 'turn-3' }, { read: 743_000, write: 900, after: promptCache({ lastMissCauses: ['ttl_expired_1h'] }) })
  expect(await cacheShown($)).toMatchObject({ missed: false })
})

test('two misses in one turn give each cause once and the tokens summed', async ($, on) => {
  const now = world()
  const send = setup($, on, now)

  await send({ turnId: 'turn-1' }, { read: 75_000, write: 300, after: promptCache({ recacheTokens: 75_300 }) })
  await send(
    { turnId: 'turn-2' },
    { read: 0, write: 76_842, after: promptCache({ lastMissCauses: ['model_changed', 'effort_changed'] }) },
  )
  await send(
    { turnId: 'turn-2', index: 1 },
    { read: 1_000, write: 50_000, after: promptCache({ lastMissCauses: ['effort_changed', 'tools_changed'] }) },
  )

  expect((await cacheShown($))?.card.slice(-2)).toEqual([
    'This turn missed the cache: model changed, effort changed, tools changed',
    'It wrote 127k again',
  ])
})

test("a miss's causes are read after its response, not before", async ($, on) => {
  const now = world()
  const send = setup($, on, now)

  await send({ turnId: 'turn-1' }, { read: 700_000, write: 40_000, after: promptCache({ lastMissCauses: ['ttl_expired_1h'] }) })
  await send({ turnId: 'turn-2' }, { read: 10_000, write: 731_000, after: promptCache({ lastMissCauses: ['tools_changed', LATER_CAUSE] }) })

  expect((await cacheShown($))?.card.at(-2)).toBe('This turn missed the cache: tools changed, unknown cause')
})

test("an earlier miss's causes, still reported, are not given to a later miss", async ($, on) => {
  const now = world()
  const send = setup($, on, now)
  const expired = promptCache({ lastMissCauses: ['ttl_expired_1h'] })

  await send({ turnId: 'turn-1' }, { read: 700_000, write: 40_000, after: promptCache() })
  await send({ turnId: 'turn-2' }, { read: 0, write: 741_000, after: expired })
  // The next turn hits: Claude Code still reports the expiry.
  await send({ turnId: 'turn-3' }, { read: 741_000, write: 900, after: expired })
  expect((await cacheShown($))?.missed).toBe(false)

  // A switch then misses; Claude Code gives no new causes for it.
  now.model = SONNET
  await send({ turnId: 'turn-4' }, { read: 480_000, write: 262_000, after: expired })
  expect((await cacheShown($))?.card.at(-2)).toBe('This turn missed the cache: model changed')

  // On the same model, with nothing new from Claude Code: unknown.
  await send({ turnId: 'turn-5' }, { read: 10_000, write: 732_000, after: expired })
  expect((await cacheShown($))?.card.at(-2)).toBe('This turn missed the cache: unknown cause')
})

test('the causes Claude Code gave for a request are those that changed during it', () => {
  expect(freshCauses(undefined, undefined)).toEqual([])
  expect(freshCauses(undefined, ['tools_changed'])).toEqual(['tools_changed'])
  expect(freshCauses(['ttl_expired_1h'], ['ttl_expired_1h'])).toEqual([])
  expect(freshCauses(['ttl_expired_1h'], ['tools_changed'])).toEqual(['tools_changed'])
  expect(freshCauses(['model_changed'], ['model_changed', 'effort_changed'])).toEqual(['model_changed', 'effort_changed'])
  expect(freshCauses(['model_changed', 'effort_changed'], ['effort_changed', 'model_changed'])).toEqual([
    'effort_changed',
    'model_changed',
  ])
  expect(freshCauses(['tools_changed'], undefined)).toEqual([])
})

test('the response passes on unchanged, on the main thread and a subagent', async ($, on) => {
  const now = world()
  const send = setup($, on, now)

  const main = await send({ turnId: 'turn-1', index: 2 }, { read: 10, write: 20, after: promptCache() })
  const sub = await send({ turnId: 'turn-1', index: 3, agentId: 'agent-1' }, { read: 30, write: 40 })

  const response = (index: number, read: number, write: number) => ({
    turnId: 'turn-1',
    index,
    answer: '',
    toolUses: [],
    stopReason: 'end_turn',
    usage: { input_tokens: 2, output_tokens: 40, cache_read_input_tokens: read, cache_creation_input_tokens: write, model: OPUS },
  })
  expect(main).toEqual(response(2, 10, 20))
  expect(sub).toEqual(response(3, 30, 40))
})

test("the model kept is the session's, not the API's id, and a switch warns until a message is sent on it", async ($, on) => {
  const now = world()
  const send = setup($, on, now)

  await send({ turnId: 'turn-1' }, { read: 75_000, write: 300, apiModel: 'claude-opus-5-5-20261101', after: promptCache() })
  expect((await cacheShown($))?.text).toBe('60 min')

  now.model = SONNET
  expect(await cacheShown($)).toMatchObject({ text: 'model changed · 741k to rewrite', color: 'warning' })

  await send(
    { turnId: 'turn-2' },
    { read: 0, write: 76_842, after: promptCache({ recacheTokens: 76_842, lastMissCauses: ['model_changed'] }) },
  )
  expect(await cacheShown($)).toMatchObject({ text: '60 min', missed: true })
})

test('a miss on another model than the last request names the model change, with or without Claude Code', async ($, on) => {
  const now = world()
  const send = setup($, on, now)

  await send({ turnId: 'turn-1' }, { read: 75_000, write: 300, after: promptCache({ recacheTokens: 75_300 }) })
  now.model = SONNET
  await send({ turnId: 'turn-2' }, { read: 0, write: 76_842, after: promptCache({ recacheTokens: 76_844 }) })
  expect((await cacheShown($))?.card.slice(-2)).toEqual(['This turn missed the cache: model changed', 'It wrote 76.8k again'])

  now.model = OPUS
  await send({ turnId: 'turn-3' }, { read: 1_000, write: 76_000, after: promptCache({ lastMissCauses: ['model_changed', 'effort_changed'] }) })
  expect((await cacheShown($))?.card.at(-2)).toBe('This turn missed the cache: model changed, effort changed')
})

test('a request that reads and writes nothing, sent on a model whose caching is off, is not a miss', async ($, on) => {
  const now = world()
  const send = setup($, on, now)

  await send({ turnId: 'turn-1' }, { read: 76_338, write: 210, after: promptCache({ recacheTokens: 76_548 }) })
  now.model = HAIKU
  await send({ turnId: 'turn-2' }, { read: 0, write: 0, after: cachingOffFigures(77_100) })

  expect(await cacheShown($)).toMatchObject({ text: 'cache off', isDim: true, missed: false })
  expect((await cacheShown($))?.card).toEqual([
    'Prompt caching is off for Haiku 5.5',
    'Each message sends the whole conversation uncached',
  ])
})

test('a request that cached nothing is put on the model that answered it, a fallback too', async ($, on) => {
  const now = world()
  const send = setup($, on, now)

  await send({ turnId: 'turn-1' }, { read: 76_338, write: 210, after: promptCache({ recacheTokens: 76_548 }) })
  // Sonnet answered in Opus's place, with its caching off.
  await send({ turnId: 'turn-2' }, { read: 0, write: 0, apiModel: SONNET, after: cachingOffFigures(77_100) })
  expect(await cacheShown($)).toMatchObject({ text: 'cache off', missed: false })
  expect((await cacheShown($))?.card[0]).toBe('Prompt caching is off for Sonnet 5.5')

  // Opus answers again and caches: no miss, and its time left.
  await send({ turnId: 'turn-3' }, { read: 0, write: 77_300, after: promptCache({ recacheTokens: 77_300 }) })
  expect(await cacheShown($)).toMatchObject({ text: '60 min', missed: false })
})

test("a switch to a model whose caching is off drops another turn's kept miss at its first response, and a model that caches ends the state", async ($, on) => {
  const now = world()
  const send = setup($, on, now)

  await send({ turnId: 'turn-1' }, { read: 700_000, write: 40_000, after: promptCache({ recacheTokens: 740_000 }) })
  await send({ turnId: 'turn-2' }, { read: 0, write: 741_000, after: promptCache({ lastMissCauses: ['tools_changed'] }) })
  expect(await cacheShown($)).toMatchObject({ missed: true })

  now.model = HAIKU
  await send({ turnId: 'turn-3' }, { read: 0, write: 0, after: cachingOffFigures(741_400) })
  expect(await cacheShown($)).toMatchObject({ text: 'cache off', missed: false })

  // Back on the model before: its cache still serves, and nothing counts as a miss.
  now.model = OPUS
  await send({ turnId: 'turn-4' }, { read: 740_900, write: 883, after: promptCache({ recacheTokens: 741_783 }) })
  expect(await cacheShown($)).toMatchObject({ text: '60 min', isDim: false, missed: false })
})

test('with caching off for the session, the pill shows cache off from the first response, and a model that caches ends it', async ($, on) => {
  const now = world()
  const send = setup($, on, now)

  await $.session.start(START)
  expect(await cacheShown($)).toBeNull()

  await send({ turnId: 'turn-1' }, { read: 0, write: 0, after: cachingOffFigures(87_764) })
  expect(await cacheShown($)).toMatchObject({ text: 'cache off', isDim: true, missed: false })
  expect((await cacheShown($))?.card[0]).toBe('Prompt caching is off for Opus 5.5')
  await send({ turnId: 'turn-2' }, { read: 0, write: 0, after: cachingOffFigures(117_389) })
  expect(await cacheShown($)).toMatchObject({ text: 'cache off', missed: false })

  // The first request that caches anything ends the state, and is not judged a miss.
  await send({ turnId: 'turn-3' }, { read: 0, write: 77_000, after: promptCache({ recacheTokens: 77_000 }) })
  expect(await cacheShown($)).toMatchObject({ text: '60 min', missed: false })
})

// ---- 4.3 Compactions

test('a compaction shows compacted at once, and the next request is not judged', async ($, on) => {
  const now = world()
  const send = setup($, on, now)
  compactions(on)

  await send({ turnId: 'turn-1' }, { read: 700_000, write: 40_000, after: promptCache({ recacheTokens: 740_000 }) })
  // Claude Code's figures still carry recacheTokens right after the compaction.
  await $.session.compact({ trigger: 'manual', messages: [SUMMARY] })
  expect(await cacheShown($)).toMatchObject({ text: 'compacted', isDim: true })

  await send({ turnId: 'turn-2' }, { read: 0, write: 78_000, after: promptCache({ recacheTokens: 78_000 }) })
  expect(await cacheShown($)).toMatchObject({ text: '60 min', missed: false })
})

test('a compaction another mod starts counts too', async ($, on) => {
  const now = world()
  const send = setup($, on, now)
  compactions(on)

  await send({ turnId: 'turn-1' }, { read: 700_000, write: 40_000, after: promptCache() })
  await $.session.compact({ trigger: 'plugin', messages: [SUMMARY] })

  expect((await cacheShown($))?.text).toBe('compacted')
})

test('a compaction while caching is off leaves cache off: the next message writes no cache either', async ($, on) => {
  const now = world()
  const send = setup($, on, now)
  compactions(on)

  await send({ turnId: 'turn-1' }, { read: 0, write: 0, after: cachingOffFigures(120_000) })
  await $.session.compact({ trigger: 'manual', messages: [SUMMARY] })
  // Claude Code's figures lose recacheTokens with the rewrite.
  now.promptCache = { isWarm: false, ttl: '1h' }

  expect(await cacheShown($)).toMatchObject({ text: 'cache off', missed: false })
})

test('a compaction with nothing kept writes nothing, and shows compacted at the next minute once the figures say so', async ($, on) => {
  // 60 min 30 s left: the pill's next minute is 30 s away.
  const now = world({ promptCache: promptCache({ expiresAt: 3_630_000 }) })
  cacheEngine(on, now)
  const clock = mock.clock(on)
  requests($, on, now)
  compactions(on)
  const writes = writesOf(on)
  const redraws: number[] = []
  on('ui.invalidate', (_, e) => {
    if (e.event === 'ui.render') redraws.push(clock.now())
    return { value: undefined }
  })

  await $.session.start(START)
  await $.session.compact({ trigger: 'manual', messages: [SUMMARY] })

  expect(writes).toEqual([])
  expect((await cacheShown($))?.text).toBe('60 min')

  // About ten seconds on, Claude Code drops the tokens to write again, and
  // raises no measurement for it.
  await clock.advance(10_000)
  now.promptCache = { isWarm: true, expiresAt: 3_630_000, ttl: '1h' }
  expect(redraws).toEqual([])

  await clock.advance(20_001)
  expect(redraws).toEqual([30_001])
  const shown = await cacheShown($)
  expect(shown?.text).toBe('compacted')
  expect(shown?.isDim).toBe(true)
})

test("a subagent's, a precomputed or a skipped compaction changes nothing", async ($, on) => {
  const now = world()
  const send = setup($, on, now)
  compactions(on)
  const writes = writesOf(on)

  await send({ turnId: 'turn-1' }, { read: 700_000, write: 40_000, after: promptCache() })
  await $.session.compact({ trigger: 'manual', messages: [SUMMARY], agentId: 'agent-1' })
  await $.session.compact({ trigger: 'precompute', messages: [SUMMARY] })
  await $.session.compact({ trigger: 'auto', messages: [SUMMARY] })

  expect(writes).toHaveLength(1)
  expect((await cacheShown($))?.text).toBe('60 min')
})

test('after a rewind to just after a compaction, a first request that reads nothing is not a miss', async ($, on) => {
  const now = world({ sessionId: 'session-2' })
  const send = setup($, on, now)
  restoredKept(on, restoredCache(cache({ cached: 77_800, compacted: true }), now.sessionId))

  await $.session.start(START)
  await send({ turnId: 'turn-5' }, { read: 0, write: 78_717, after: promptCache({ recacheTokens: 78_719 }) })

  expect(await cacheShown($)).toMatchObject({ text: '60 min', missed: false })
})

// ---- 4.4 Kept with the conversation

test('a reload keeps the missed mark', async ($, on) => {
  const now = world()
  const send = setup($, on, now)

  await $.session.start(START)
  await send({ turnId: 'turn-1' }, { read: 700_000, write: 40_000, after: promptCache() })
  await send({ turnId: 'turn-2' }, { read: 0, write: 741_000, after: promptCache({ lastMissCauses: ['tools_changed'] }) })
  // A reload runs session.start again; $.state stays.
  await $.session.start(START)

  expect(await cacheShown($)).toMatchObject({ text: '60 min', missed: true })
})

test('with no expiry kept, a resumed conversation brings back its missed mark alone until the figures come', async ($, on) => {
  const now = world()
  const send = setup($, on, now)
  restoredKept(on, restoredCache(cache({ miss: MISS }), now.sessionId))

  await $.session.start(START)
  expect(await cacheShown($)).toEqual({
    text: null,
    color: undefined,
    isDim: false,
    missed: true,
    warming: false,
    icon: expect.stringContaining('<svg'),
    fill: 'rgba(138,143,152,0.10)',
    card: ['Cache figures come with the next response', 'This turn missed the cache: tools changed', 'It wrote 741k again'],
  })

  await send({ turnId: 'turn-2' }, { read: 741_000, write: 600, after: promptCache({ recacheTokens: 741_600 }) })
  expect(await cacheShown($)).toMatchObject({ text: '60 min', missed: false })
})

test('after a restart the pill shows the cache as the last response left it, and counts it down', async ($, on) => {
  const now = world()
  cacheEngine(on, now)
  const clock = mock.clock(on)
  const send = requests($, on, now)

  await send({ turnId: 'turn-1' }, { read: 700_000, write: 41_000, after: promptCache({ expiresAt: 3_600_000 }) })
  // The app restarts: Claude Code reports no figures until the next response.
  now.promptCache = undefined
  await $.session.start(START)
  expect(await cacheShown($)).toEqual({
    text: '60 min',
    color: undefined,
    isDim: false,
    missed: false,
    warming: false,
    icon: expect.stringContaining('<svg'),
    fill: 'rgba(46,154,131,0.10)',
    card: [
      expect.stringMatching(/^Cache warm until \d\d:\d\d · 1-hour lifetime$/),
      'If it lapses, the next message writes 741k again',
      'As the last response left it',
    ],
  })

  await clock.advance(30 * 60_000)
  expect((await cacheShown($))?.text).toBe('30 min')
  await clock.advance(25 * 60_000)
  expect((await cacheShown($))?.text).toBe('5 min · 741k at stake')
  await clock.advance(5 * 60_000)
  expect(await cacheShown($)).toMatchObject({ text: 'expired · 741k to rewrite', color: 'error' })
})

test('a restart more than an hour after the last response shows the cache expired', async ($, on) => {
  cacheEngine(on, world())
  mock.clock(on, { now: 2 * 3_600_000 })
  restoredKept(on, cache({ cached: 741_000, expiresAt: 3_600_000, ttl: '1h' }))

  await $.session.start(START)

  const shown = await cacheShown($)
  expect(shown).toMatchObject({ text: 'expired · 741k to rewrite', color: 'error' })
  expect(shown?.card.at(-1)).toBe('As the last response left it')
})

test('a rewind or a branch shows no time before the figures come', async ($, on) => {
  cacheEngine(on, world({ sessionId: 'session-2' }))
  mock.clock(on)
  restoredKept(on, restoredCache(cache({ expiresAt: 3_600_000, ttl: '1h' }), 'session-2'))

  await $.session.start(START)

  expect(await cacheShown($)).toBeNull()
})

test('a branch from a turn that missed shows the mark alone before the figures come', async ($, on) => {
  cacheEngine(on, world({ sessionId: 'session-2' }))
  mock.clock(on)
  restoredKept(on, restoredCache(cache({ miss: MISS, expiresAt: 3_600_000, ttl: '1h' }), 'session-2'))

  await $.session.start(START)

  expect(await cacheShown($)).toMatchObject({ text: null, missed: true })
})

test('after a restart, a rewind or a branch where the last request cached nothing, the pill shows cache off at once', async ($, on) => {
  cacheEngine(on, world({ sessionId: 'session-2' }))
  mock.clock(on)
  restoredKept(on, restoredCache(cache({ cached: 0, model: HAIKU, sessionId: 'session-1' }), 'session-2'))

  await $.session.start(START)

  expect(await cacheShown($)).toMatchObject({ text: 'cache off', isDim: true, missed: false })
  expect((await cacheShown($))?.card).toEqual([
    'Prompt caching is off for Haiku 5.5',
    'Each message sends the whole conversation uncached',
  ])
})

test("a rewind's next request is judged against the cache at that point", async ($, on) => {
  const now = world({ sessionId: 'session-2' })
  const send = setup($, on, now)
  restoredKept(on, restoredCache(cache({ cached: 300_000 }), now.sessionId))

  await $.session.start(START)
  expect(await cacheShown($)).toBeNull()
  await send({ turnId: 'turn-7' }, { read: 290_000, write: 4_000, after: promptCache({ recacheTokens: 294_000 }) })

  expect(await cacheShown($)).toMatchObject({ text: '60 min', missed: false })
})

test('a rewind whose next request reads nothing is a miss with the cause unknown', async ($, on) => {
  const now = world({ sessionId: 'session-2' })
  const send = setup($, on, now)
  restoredKept(on, restoredCache(cache({ cached: 79_000 }), now.sessionId))

  await $.session.start(START)
  await send({ turnId: 'turn-7' }, { read: 0, write: 79_000, after: promptCache({ recacheTokens: 79_000 }) })

  const shown = await cacheShown($)
  expect(shown).toMatchObject({ text: '60 min', missed: true })
  expect(shown?.card.slice(-2)).toEqual(['This turn missed the cache: unknown cause', 'It wrote 79k again'])
})

test("after a clear the first request is not judged and the pill shows no mark", async ($, on) => {
  const now = world()
  const send = setup($, on, now)

  await send({ turnId: 'turn-1' }, { read: 700_000, write: 40_000, after: promptCache() })
  // The conversation goes on under a new session id; the old value is not its own.
  now.sessionId = 'session-2'
  await send({ turnId: 'turn-2' }, { read: 0, write: 79_000, after: promptCache({ recacheTokens: 79_000 }) })

  expect(await cacheShown($)).toMatchObject({ text: '60 min', missed: false })
})

// ---- The restore hook as registered, driven directly: the test's `$` has no
// `state` noun to raise the engine's restore through the chain.

type Hook = (...args: unknown[]) => unknown
type Registered = { event: string; matcher: unknown; hook: Hook; fallback?: Hook }

function restoreHook(): Registered {
  const hooks: Registered[] = []
  const register = ((event: string, matcher: unknown, hook?: Hook) => {
    const entry: Registered =
      hook === undefined ? { event, matcher: undefined, hook: matcher as Hook } : { event, matcher, hook }
    hooks.push(entry)
    return { catch: (fallback: Hook) => (entry.fallback = fallback) }
  }) as unknown as On
  registerCacheBlock(register)
  const found = hooks.find(entry => entry.event === 'state.set')
  if (found === undefined) throw new Error('no state.set hook registered')
  return found
}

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

const RESTORE = { plugin: 'session-state', key: 'cache', lasts: 'transcript' } as const
const inSession = (id: string) => ({ session: { id: async () => id } })

test('the restore hook hears only the kept cache value and has a fallback', () => {
  const { matcher, fallback } = restoreHook()
  expect(matcher).toEqual({ plugin: 'session-state', key: 'cache' })
  expect(typeof fallback).toBe('function')
})

test("the restore hook makes a fork's value the fork's, keeps a reopened one and refuses a malformed one", async () => {
  const { hook } = restoreHook()
  const fork = chain('engine')
  await hook(inSession('session-2'), { ...RESTORE, value: cache({ miss: MISS }) }, fork.next)
  expect(fork.passed).toEqual([{ ...RESTORE, value: cache({ miss: MISS, sessionId: 'session-2' }) }])

  const same = chain('engine')
  await hook(inSession('session-1'), { ...RESTORE, value: cache({ miss: MISS }) }, same.next)
  expect(same.passed).toEqual([{ ...RESTORE, value: cache({ miss: MISS }) }])

  const malformed = chain('engine')
  await hook(inSession('session-1'), { ...RESTORE, value: { ...cache(), compacted: 'yes' } }, malformed.next)
  expect(malformed.passed).toEqual([{ ...RESTORE, value: null }])
})

test("the restore hook passes the mod's own writes on untouched, and its fallback refuses only a failed restore", async () => {
  const { hook, fallback } = restoreHook()
  const own = chain('session-state')
  const write = { ...RESTORE, value: cache({ sessionId: 'session-9' }) }
  await hook(inSession('session-1'), write, own.next)
  expect(own.passed[0]).toBe(write)

  const failedEarly = chain('engine', false)
  await fallback?.(inSession('session-1'), { ...RESTORE, value: cache() }, failedEarly.next)
  expect(failedEarly.passed).toEqual([{ ...RESTORE, value: null }])

  const failedLate = chain('engine', true)
  await fallback?.(inSession('session-1'), { ...RESTORE, value: cache() }, failedLate.next)
  expect(failedLate.passed).toEqual([{ ...RESTORE, value: cache() }])
})
