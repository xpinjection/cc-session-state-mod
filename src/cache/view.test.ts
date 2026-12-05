import { expect, test } from 'claude-code/testing'

import type { PromptCacheMissCause, SessionPromptCache } from 'claude-code'

import type { Cache } from '../../types'
import { cache, promptCache } from '../testkit'
import { cacheView, nextChange, type CacheInput } from './view'

const MIN = 60_000
const SEC = 1_000
/** 14:52 today in the local time zone, the expiry most scenarios use. */
const AT_1452 = new Date(2026, 11, 5, 14, 52).getTime()
const OPUS = 'claude-opus-5-5'
const SONNET = 'claude-sonnet-5-5'

/** The view of a cache expiring at 14:52, `left` from now. */
function view(left: number, fields: Partial<SessionPromptCache> = {}, kept: Cache | null = cache(), model = OPUS) {
  const input: CacheInput = { figures: promptCache({ expiresAt: AT_1452, ...fields }), now: AT_1452 - left, model, kept }
  return cacheView(input)
}

// ---- 3.1 States

test('hidden while Claude Code reports nothing cached and no miss is kept', () => {
  expect(cacheView({ figures: undefined, now: 0, model: OPUS, kept: null })).toBeNull()
  expect(cacheView({ figures: undefined, now: 0, model: OPUS, kept: cache() })).toBeNull()
  // Caching off, or nothing cached yet: no expiry to show.
  const noExpiry = promptCache({ expiresAt: undefined, isWarm: false })
  expect(cacheView({ figures: noExpiry, now: 0, model: OPUS, kept: null })).toBeNull()
  expect(cacheView({ figures: noExpiry, now: 0, model: OPUS, kept: cache({ compacted: true }) })).toBeNull()
})

test('the first response shows the time left', () => {
  expect(view(59 * MIN + 58 * SEC, {}, null)).toMatchObject({ state: 'warm', tone: 'calm', text: '59 min', isMissed: false })
})

test('the time left is in whole minutes, rounded down', () => {
  expect(view(47 * MIN + 40 * SEC)?.text).toBe('47 min')
  expect(view(3 * MIN + 20 * SEC, { ttl: '5m' })).toMatchObject({ state: 'warm', text: '3 min' })
})

test('near expiry the pill turns amber and adds the tokens at stake', () => {
  expect(view(9 * MIN + 59 * SEC)).toMatchObject({ state: 'near-expiry', tone: 'amber', text: '9 min · 741k at stake' })
  expect(view(10 * MIN)).toMatchObject({ state: 'warm', tone: 'calm', text: '10 min' })
  expect(view(40 * SEC, { ttl: '5m', recacheTokens: 52_000 })).toMatchObject({
    state: 'near-expiry',
    tone: 'amber',
    text: '< 1 min · 52k at stake',
  })
  expect(view(MIN, { ttl: '5m' })).toMatchObject({ state: 'warm', text: '1 min' })
})

test('once expired the pill shows in red the tokens to rewrite', () => {
  expect(view(-5 * MIN, { isWarm: false })).toMatchObject({ state: 'expired', tone: 'red', text: 'expired · 741k to rewrite' })
  // Judged on the expiry against the clock, not on a reading that said warm.
  expect(view(0, { isWarm: true })).toMatchObject({ state: 'expired' })
})

test('after a compaction the pill shows compacted, dimmed, until the next response', () => {
  const compacted = { state: 'compacted', tone: 'dim', text: 'compacted' }
  expect(view(12 * MIN, {}, cache({ compacted: true }))).toMatchObject(compacted)
  expect(view(12 * MIN, { recacheTokens: undefined })).toMatchObject(compacted)
  expect(view(12 * MIN, { recacheTokens: undefined }, null)).toMatchObject(compacted)
  // The next response writes the flag false and reports the new cache.
  expect(view(59 * MIN + 59 * SEC, { recacheTokens: 76_000 })).toMatchObject({ state: 'warm', text: '59 min' })
})

test('a model switch while warm warns in amber with the tokens to rewrite', () => {
  expect(view(30 * MIN, {}, cache({ model: OPUS }), SONNET)).toMatchObject({
    state: 'model-changed',
    tone: 'amber',
    text: 'model changed · 741k to rewrite',
  })
  // Switched back to the model of the last request.
  expect(view(30 * MIN, {}, cache({ model: OPUS }), OPUS)).toMatchObject({ state: 'warm', text: '30 min' })
  // A message sent on the new model keeps it.
  expect(view(59 * MIN, {}, cache({ model: SONNET }), SONNET)).toMatchObject({ state: 'warm', text: '59 min' })
  // Nothing kept, or no model kept: no warning.
  expect(view(30 * MIN, {}, null, SONNET)?.state).toBe('warm')
  expect(view(30 * MIN, {}, cache({ model: '' }), SONNET)?.state).toBe('warm')
})

test('one state at a time: compacted, expired, model changed, near expiry, time left', () => {
  expect(view(-MIN, {}, cache({ model: OPUS }), SONNET)?.text).toBe('expired · 741k to rewrite')
  expect(view(4 * MIN, {}, cache({ model: OPUS }), SONNET)?.text).toBe('model changed · 741k to rewrite')
  expect(view(-MIN, {}, cache({ model: OPUS, compacted: true }), SONNET)?.text).toBe('compacted')
  expect(view(-MIN, { recacheTokens: undefined })?.text).toBe('compacted')
})

test('a turn that missed adds the missed mark beside any state', () => {
  const miss = { turnId: 'turn-1', causes: ['tools_changed' as const], written: 741_000 }
  expect(view(52 * MIN, {}, cache({ miss }))).toMatchObject({ state: 'warm', text: '52 min', isMissed: true })
  expect(view(-MIN, {}, cache({ miss }))).toMatchObject({ text: 'expired · 741k to rewrite', isMissed: true })
  expect(view(5 * MIN, {}, cache({ miss }))).toMatchObject({ state: 'near-expiry', isMissed: true })
  expect(view(5 * MIN, {}, cache({ miss, compacted: true }))).toMatchObject({ text: 'compacted', isMissed: true })
  expect(view(52 * MIN, {}, cache({ miss: null }))?.isMissed).toBe(false)
})

test('before the figures come, a kept miss shows alone', () => {
  const miss = { turnId: 'turn-9', causes: ['tools_changed' as const], written: 741_000 }
  for (const figures of [undefined, promptCache({ expiresAt: undefined })]) {
    expect(cacheView({ figures, now: 0, model: OPUS, kept: cache({ miss }) })).toMatchObject({
      state: 'missed-only',
      tone: 'dim',
      text: null,
      isMissed: true,
    })
  }
  // The next turn's first response reports the cache and, with no miss, ends the mark.
  expect(view(59 * MIN, {}, cache({ miss: null }))).toMatchObject({ state: 'warm', isMissed: false })
})

// ---- 3.2 The hover card

const cardOf = (v: ReturnType<typeof view>) => v?.card.map(line => (line.isDim ? `  ${line.text}` : line.text))

test('a warm cache gives its expiry time and lifetime', () => {
  expect(cardOf(view(47 * MIN))).toEqual([
    'Cache warm until 14:52 · 1-hour lifetime',
    '  If it lapses, the next message writes 741k again',
  ])
  expect(cardOf(view(3 * MIN, { ttl: '5m', recacheTokens: 52_000 }))).toEqual([
    'Cache warm until 14:52 · 5-minute lifetime',
    '  If it lapses, the next message writes 52k again',
  ])
})

test('near expiry, expired and compacted cards', () => {
  expect(cardOf(view(4 * MIN))).toEqual([
    'Cache expires at 14:52',
    '  Send before then, or the next message writes 741k again',
  ])
  expect(cardOf(view(-3 * MIN, { isWarm: false }))).toEqual([
    'Cache expired at 14:52',
    '  The next message writes 741k again',
  ])
  expect(cardOf(view(12 * MIN, { recacheTokens: undefined }))).toEqual([
    'Compacted',
    '  The next message writes a new, smaller cache',
  ])
})

test('after a model switch the card names both models and until when switching back serves', () => {
  expect(cardOf(view(30 * MIN, {}, cache({ model: OPUS }), SONNET))).toEqual([
    'Model changed: claude-opus-5-5 → claude-sonnet-5-5',
    '  The cache stays with claude-opus-5-5: the next message writes 741k again',
    '  Switch back before 14:52 and the cache still serves',
  ])
})

test("a miss ends the card with Claude Code's causes and the tokens written again", () => {
  const missed = (causes: PromptCacheMissCause[], written = 741_000) =>
    cardOf(view(40 * MIN, {}, cache({ miss: { turnId: 'turn-1', causes, written } })))

  expect(missed(['tools_changed'])?.slice(-2)).toEqual(['This turn missed the cache: tools changed', '  It wrote 741k again'])
  expect(missed(['ttl_expired_1h'])?.at(-2)).toBe('This turn missed the cache: expired after 1 hour')
  expect(missed([])?.at(-2)).toBe('This turn missed the cache: unknown cause')
  // Two misses in one turn, as the block keeps them: each cause once, the tokens summed.
  expect(missed(['model_changed', 'effort_changed'], 741_000 + 76_842)?.slice(-2)).toEqual([
    'This turn missed the cache: model changed, effort changed',
    '  It wrote 818k again',
  ])
})

test('the mark alone says the figures come with the next response', () => {
  const kept = cache({ miss: { turnId: 'turn-9', causes: ['tools_changed'], written: 741_000 } })
  expect(cardOf(cacheView({ figures: undefined, now: 0, model: OPUS, kept }))).toEqual([
    'Cache figures come with the next response',
    'This turn missed the cache: tools changed',
    '  It wrote 741k again',
  ])
})

// ---- 7.3 The cache as the last response left it, before the figures come

test('with no figures, a kept expiry draws the states, with a line saying so', () => {
  const kept = (left: number, fields: Partial<Cache> = {}) =>
    cacheView({ figures: undefined, now: AT_1452 - left, model: OPUS, kept: cache({ expiresAt: AT_1452, ttl: '1h', ...fields }) })

  expect(cardOf(kept(30 * MIN))).toEqual([
    'Cache warm until 14:52 · 1-hour lifetime',
    '  If it lapses, the next message writes 741k again',
    '  As the last response left it',
  ])
  expect(kept(30 * MIN)).toMatchObject({ state: 'warm', text: '30 min' })
  expect(kept(4 * MIN)).toMatchObject({ state: 'near-expiry', text: '4 min · 741k at stake' })
  expect(kept(-MIN)).toMatchObject({ state: 'expired', tone: 'red', text: 'expired · 741k to rewrite' })
  expect(cacheView({ figures: undefined, now: 0, model: SONNET, kept: cache({ expiresAt: AT_1452, ttl: '1h' }) })?.state).toBe('model-changed')
  // Compacted says what it says, with nothing to qualify.
  expect(cardOf(kept(30 * MIN, { compacted: true }))).toEqual(['Compacted', '  The next message writes a new, smaller cache'])
  // With the miss, its lines come last.
  expect(cardOf(kept(30 * MIN, { miss: { turnId: 't', causes: ['tools_changed'], written: 741_000 } }))?.slice(-3)).toEqual([
    '  As the last response left it',
    'This turn missed the cache: tools changed',
    '  It wrote 741k again',
  ])
  // An expiry without its lifetime is not enough to draw from.
  expect(cacheView({ figures: undefined, now: 0, model: OPUS, kept: cache({ expiresAt: AT_1452, ttl: null }) })).toBeNull()
})

test("Claude Code's figures, once reported, win over the kept ones", () => {
  const kept = cache({ expiresAt: AT_1452 - 50 * MIN, ttl: '1h' })
  const v = cacheView({ figures: promptCache({ expiresAt: AT_1452 }), now: AT_1452 - 40 * MIN, model: OPUS, kept })
  expect(v).toMatchObject({ state: 'warm', text: '40 min' })
  expect(v?.card).toHaveLength(2)
})

// ---- 5.2 When the text next changes

test('the next change is when the minutes shown drop, or the expiry under a minute', () => {
  const next = (left: number, fields: Partial<SessionPromptCache> = {}, kept: Cache | null = cache(), model = OPUS) =>
    nextChange({ figures: promptCache({ expiresAt: AT_1452, ...fields }), now: AT_1452 - left, model, kept })

  expect(next(47 * MIN + 40 * SEC)).toBe(40 * SEC + 1)
  expect(next(47 * MIN)).toBe(1)
  expect(next(10 * MIN + 1)).toBe(2)
  expect(next(40 * SEC)).toBe(40 * SEC)
  expect(next(4 * MIN, {}, cache({ model: OPUS }), SONNET)).toBe(1)
  // Nothing counts down: no timer.
  expect(next(-1)).toBeNull()
  expect(next(0)).toBeNull()
  expect(next(5 * MIN, { recacheTokens: undefined })).toBeNull()
  expect(next(5 * MIN, {}, cache({ compacted: true }))).toBeNull()
  expect(nextChange({ figures: undefined, now: 0, model: OPUS, kept: cache({ miss: { turnId: 't', causes: [], written: 1 } }) })).toBeNull()
  // From a kept expiry, after a restart.
  expect(nextChange({ figures: undefined, now: AT_1452 - (5 * MIN + 30 * SEC), model: OPUS, kept: cache({ expiresAt: AT_1452, ttl: '1h' }) })).toBe(30 * SEC + 1)
})
