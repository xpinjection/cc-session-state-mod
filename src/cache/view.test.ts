import { expect, test } from 'claude-code/testing'

import type { PromptCacheMissCause, SessionPromptCache } from 'claude-code'

import type { Cache, Warming } from '../../types'
import { cache, onDay, promptCache } from '../testkit'
import { cacheView, nextChange, type CacheInput } from './view'
import { armed, stoppedBy, type WarmingOn } from './warm'

const MIN = 60_000
const SEC = 1_000
const HOUR = 60 * MIN
/** A time today in the local time zone. */
const at = onDay(5)
/** 14:52 today in the local time zone, the expiry most scenarios use. */
const AT_1452 = at(14, 52)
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
  // Nothing cached yet, with nothing kept that says caching is off: no expiry to show.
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

test('a 5-minute cache that expired shows the same text dimmed, not in red', () => {
  expect(view(-2 * MIN, { isWarm: false, ttl: '5m', recacheTokens: 52_000 })).toMatchObject({
    state: 'expired',
    tone: 'dim',
    text: 'expired · 52k to rewrite',
  })
  expect(view(0, { ttl: '5m' })?.tone).toBe('dim')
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

test('one state at a time: caching off, compacted, expired, model changed, near expiry, time left', () => {
  expect(view(-MIN, {}, cache({ model: OPUS }), SONNET)?.text).toBe('expired · 741k to rewrite')
  expect(view(4 * MIN, {}, cache({ model: OPUS }), SONNET)?.text).toBe('model changed · 741k to rewrite')
  expect(view(-MIN, {}, cache({ model: OPUS, compacted: true }), SONNET)?.text).toBe('compacted')
  expect(view(-MIN, { recacheTokens: undefined })?.text).toBe('compacted')
  // A compaction while caching is off: the next message writes no cache either.
  expect(view(12 * MIN, {}, cache({ cached: 0, compacted: true }))?.text).toBe('cache off')
  expect(view(12 * MIN, { recacheTokens: undefined }, cache({ cached: 0 }))?.text).toBe('cache off')
  expect(view(-MIN, {}, cache({ cached: 0, model: OPUS }), SONNET)?.text).toBe('cache off')
})

const HAIKU = 'claude-haiku-5-5'

/** The view while the last main-thread request read and wrote nothing, on `model`. */
function cachingOff(figures: SessionPromptCache | undefined, model = OPUS, fields: Partial<Cache> = {}) {
  return cacheView({ figures, now: AT_1452, model, kept: cache({ cached: 0, model, ...fields }) })
}

test('caching off: the last request cached nothing, so the pill shows cache off, dimmed, with no time and no mark', () => {
  const off = { state: 'caching-off', tone: 'dim', text: 'cache off', isMissed: false, isWarming: false }
  // After the response, Claude Code's figures carry no expiry.
  expect(cachingOff(promptCache({ isWarm: false, expiresAt: undefined, recacheTokens: 87_764 }))).toMatchObject(off)
  // After a restart or a resume, before any response: from the kept value alone.
  expect(cachingOff(undefined)).toMatchObject(off)
  // Figures that still describe an earlier model's warm cache do not matter.
  expect(cachingOff(promptCache({ expiresAt: AT_1452 + 30 * MIN }), HAIKU)).toMatchObject(off)
})

test('caching off: the card names the model and says each message goes uncached, with no keep-warm button', () => {
  const lines = ['Prompt caching is off for Haiku 5.5', '  Each message sends the whole conversation uncached']
  expect(cardOf(cachingOff(undefined, HAIKU))).toEqual(lines)
  // Not even with a 1-hour cache reported warm and a reply in.
  const warm = cachingOff(promptCache({ expiresAt: AT_1452 + 30 * MIN }), HAIKU, { replied: true, expiresAt: AT_1452 + 30 * MIN, ttl: '1h' })
  expect(cardOf(warm)).toEqual(lines)
  expect(warm?.card.every(line => line.buttons === undefined)).toBe(true)
  // A provider's id reads as the model too; with no model kept, none is named.
  expect(cardOf(cachingOff(undefined, 'us.anthropic.claude-haiku-4-5-20251001-v1:0'))?.[0]).toBe('Prompt caching is off for Haiku 4.5')
  expect(cardOf(cacheView({ figures: undefined, now: 0, model: OPUS, kept: cache({ cached: 0, model: '' }) }))?.[0]).toBe(
    'Prompt caching is off',
  )
})

test('caching off: back on a model that caches, the pill shows the time left of the cache it wrote', () => {
  expect(view(59 * MIN + 59 * SEC, { recacheTokens: 77_000 }, cache({ cached: 77_000 }))).toMatchObject({
    state: 'warm',
    text: '59 min',
  })
})

test('caching off: nothing counts down, so no redraw is due', () => {
  expect(nextChange({ figures: undefined, now: 0, model: OPUS, kept: cache({ cached: 0 }) })).toBeNull()
  expect(nextChange({ figures: promptCache({ expiresAt: AT_1452 }), now: AT_1452 - 30 * MIN, model: OPUS, kept: cache({ cached: 0 }) })).toBeNull()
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

/** The card's lines, a dim one indented, a button's label after its line in brackets. */
const cardOf = (v: ReturnType<typeof view>) =>
  v?.card.map(line => `${line.isDim ? '  ' : ''}${line.text}${(line.buttons ?? []).map(button => (button === null ? '' : ` [${button.label}]`)).join('')}`)

const KEEP_WARM = "Keep it warm while you're away [2h] [4h] [8h]"
const RESTART = 'Restart from now [2h] [4h] [8h]'

/** The three length buttons, in order, on the idle line and the restart line alike. */
const LENGTH_BUTTONS = [
  { key: 'warm-2h', label: '2h' },
  { key: 'warm-4h', label: '4h' },
  { key: 'warm-8h', label: '8h' },
]
const LENGTH_KEYS = LENGTH_BUTTONS.map(button => button.key)

test('a warm cache gives its expiry time and lifetime', () => {
  expect(cardOf(view(47 * MIN))).toEqual([
    'Cache warm until 14:52 · 1-hour lifetime',
    '  If it lapses, the next message writes 741k again',
    KEEP_WARM,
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
    KEEP_WARM,
  ])
  expect(cardOf(view(-3 * MIN, { isWarm: false }))).toEqual([
    'Cache expired at 14:52',
    '  The next message writes 741k again',
  ])
  // A 5-minute cache's expired card is the same.
  expect(cardOf(view(-3 * MIN, { isWarm: false, ttl: '5m', recacheTokens: 52_000 }))).toEqual([
    'Cache expired at 14:52',
    '  The next message writes 52k again',
  ])
  expect(cardOf(view(12 * MIN, { recacheTokens: undefined }))).toEqual([
    'Compacted',
    '  The next message writes a new, smaller cache',
  ])
})

test('after a model switch the card names both models and until when switching back serves', () => {
  expect(cardOf(view(30 * MIN, {}, cache({ model: OPUS }), SONNET))).toEqual([
    'Model changed: Opus 5.5 → Sonnet 5.5',
    '  The cache stays with Opus 5.5: the next message writes 741k again',
    '  Switch back before 14:52 and the cache still serves',
  ])
})

test("after a switch between a provider's model ids the card names the models", () => {
  const sonnet = 'us.anthropic.claude-sonnet-4-5-20250929-v1:0'
  const haiku = 'us.anthropic.claude-haiku-4-5-20251001-v1:0'
  expect(cardOf(view(30 * MIN, {}, cache({ model: sonnet }), haiku))?.slice(0, 2)).toEqual([
    'Model changed: Sonnet 4.5 → Haiku 4.5',
    '  The cache stays with Sonnet 4.5: the next message writes 741k again',
  ])
})

test('after a switch between two ids of one model the card shows the ids as given', () => {
  expect(cardOf(view(30 * MIN, {}, cache({ model: OPUS }), `${OPUS}[1m]`))?.slice(0, 2)).toEqual([
    'Model changed: claude-opus-5-5 → claude-opus-5-5[1m]',
    '  The cache stays with claude-opus-5-5: the next message writes 741k again',
  ])
  // Long ids are shortened as other ids are, and still differ.
  const us = 'us.anthropic.claude-sonnet-4-5-20250929-v1:0'
  const global = 'global.anthropic.claude-sonnet-4-5-20250929-v1:0'
  expect(cardOf(view(30 * MIN, {}, cache({ model: us }), global))?.[0]).toBe(
    'Model changed: us.anthropic.cl…-5-20250929-v1:0 → global.anthropi…-5-20250929-v1:0',
  )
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
  expect(cardOf(v)).toEqual([
    'Cache warm until 14:52 · 1-hour lifetime',
    '  If it lapses, the next message writes 741k again',
    KEEP_WARM,
  ])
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

// ---- 4.1 Keeping the cache warm

/** A window armed by a press on `8h` at 14:40, until 22:40. */
const pressed = (fields: Partial<WarmingOn> = {}): WarmingOn => ({ ...armed(at(14, 40), 'session-1', 8 * HOUR), ...fields })

/** The view at `now` of a 1-hour cache expiring at 15:30, with `warming`. */
function warmView(now: number, warming: Warming | null, fields: Partial<SessionPromptCache> = {}, kept: Cache | null = cache()) {
  return cacheView({ figures: promptCache({ expiresAt: at(15, 30), ...fields }), now, model: OPUS, kept, warming })
}

test('keep-warm button: a warm or near-expiry 1-hour cache offers the three lengths after its state lines', () => {
  expect(cardOf(warmView(at(14, 40), null))).toEqual([
    'Cache warm until 15:30 · 1-hour lifetime',
    '  If it lapses, the next message writes 741k again',
    KEEP_WARM,
  ])
  expect(cardOf(warmView(at(15, 26), null))?.at(-1)).toBe(KEEP_WARM)
  const line = warmView(at(14, 40), null)?.card.at(-1)
  expect(line?.buttons).toMatchObject(LENGTH_BUTTONS)
  expect(line?.isDim).toBeUndefined()
})

test('keep-warm button: none for a 5-minute cache', () => {
  expect(cardOf(view(3 * MIN, { ttl: '5m' }))).toEqual([
    'Cache warm until 14:52 · 5-minute lifetime',
    '  If it lapses, the next message writes 741k again',
  ])
})

test('keep-warm button: none when the cache cannot be kept warm', () => {
  const offers = (v: ReturnType<typeof view>) => v?.card.some(line => line.buttons?.some(button => LENGTH_KEYS.includes(button?.key ?? '')))
  expect(offers(view(12 * MIN, { recacheTokens: undefined }))).toBe(false)
  expect(offers(view(12 * MIN, {}, cache({ compacted: true })))).toBe(false)
  expect(offers(view(-MIN, { isWarm: false }))).toBe(false)
  expect(offers(view(30 * MIN, {}, cache({ model: OPUS }), SONNET))).toBe(false)
  const miss = { turnId: 'turn-9', causes: ['tools_changed' as const], written: 741_000 }
  expect(offers(cacheView({ figures: undefined, now: 0, model: OPUS, kept: cache({ miss }) }))).toBe(false)
  // Nothing kept: no reply known.
  expect(offers(view(30 * MIN, {}, null))).toBe(false)
})

test('keep-warm button: none while the pill draws the cache as the last response left it', () => {
  const kept = cache({ expiresAt: AT_1452, ttl: '1h' })
  const v = cacheView({ figures: undefined, now: AT_1452 - 30 * MIN, model: OPUS, kept })
  expect(cardOf(v)).toEqual([
    'Cache warm until 14:52 · 1-hour lifetime',
    '  If it lapses, the next message writes 741k again',
    '  As the last response left it',
  ])
})

test('keep-warm button after the first reply: none until a turn ended with a reply', () => {
  expect(cardOf(warmView(at(14, 40), null, {}, cache({ replied: false })))).toEqual([
    'Cache warm until 15:30 · 1-hour lifetime',
    '  If it lapses, the next message writes 741k again',
  ])
  // A resumed conversation's kept value says it replied: the lengths show during its first turn too.
  expect(cardOf(warmView(at(14, 40), null, {}, cache({ replied: true })))?.at(-1)).toBe(KEEP_WARM)
})

test('warming in the pill and card: before the first ping', () => {
  const v = warmView(at(14, 40), pressed())
  expect(v).toMatchObject({ state: 'warm', text: '50 min', isWarming: true, isMissed: false })
  expect(cardOf(v)).toEqual([
    'Cache warm until 15:30 · 1-hour lifetime',
    '  If it lapses, the next message writes 741k again',
    'Warming until 22:40 · next ping at 15:20 [stop]',
    '  No ping yet',
    RESTART,
  ])
  expect(v?.card[2]?.buttons).toMatchObject([{ key: 'warm-stop', label: 'stop' }])
  expect(v?.card[4]?.buttons).toMatchObject(LENGTH_BUTTONS)
  expect(v?.card[4]?.isDim).toBeUndefined()
})

test('warming in the pill and card: the pings answered and what they read', () => {
  expect(cardOf(warmView(at(15, 21), pressed({ pings: 3, read: 3 * 741_000 }), { expiresAt: at(16, 20) }))?.slice(-3)).toEqual([
    'Warming until 22:40 · next ping at 16:10 [stop]',
    '  3 pings read 2.2M',
    RESTART,
  ])
  expect(cardOf(warmView(at(15, 21), pressed({ pings: 1, read: 741_000 }), { expiresAt: at(16, 20) }))?.at(-2)).toBe(
    '  1 ping read 741k',
  )
})

test('warming in the pill and card: a retry pending', () => {
  const v = warmView(at(15, 20), pressed({ retries: 1, retryAt: at(15, 21) }))
  expect(cardOf(v)?.at(-3)).toBe('Warming until 22:40 · next ping at 15:21 [stop]')
})

test('warming in the pill and card: the mark beside the miss mark', () => {
  const miss = { turnId: 'turn-1', causes: ['tools_changed' as const], written: 741_000 }
  expect(warmView(at(14, 40), pressed(), {}, cache({ miss }))).toMatchObject({ text: '50 min', isWarming: true, isMissed: true })
  expect(warmView(at(14, 40), null)?.isWarming).toBe(false)
  expect(warmView(at(14, 40), stoppedBy(pressed(), 'gone'))?.isWarming).toBe(false)
})

test('restart from now: offered while warming, warm or near expiry, after the pings line', () => {
  expect(cardOf(warmView(at(14, 40), pressed()))?.slice(-3)).toEqual([
    'Warming until 22:40 · next ping at 15:20 [stop]',
    '  No ping yet',
    RESTART,
  ])
  expect(cardOf(warmView(at(15, 26), pressed()))?.at(-1)).toBe(RESTART)
})

test('restart from now: not once warming ended or stopped, where the idle line shows instead', () => {
  expect(cardOf(warmView(at(14, 40), null))).not.toContain(RESTART)
  expect(cardOf(warmView(at(15, 20), stoppedBy(pressed(), 'gone')))?.slice(-2)).toEqual([
    KEEP_WARM,
    '  Warming stopped: the cache was already gone',
  ])
})

test('restart from now: not offered while warming where a fresh window would stop at its first check', () => {
  const restarts = (v: ReturnType<typeof view>) => v?.card.some(line => line.text === 'Restart from now') ?? false
  // A 5-minute cache, a compaction (as Claude Code reports it and as kept), another model, and the expiry passed.
  expect(restarts(warmView(at(15, 27), pressed(), { ttl: '5m' }))).toBe(false)
  expect(restarts(warmView(at(15, 0), pressed(), { recacheTokens: undefined }))).toBe(false)
  expect(restarts(warmView(at(15, 0), pressed(), {}, cache({ compacted: true })))).toBe(false)
  expect(restarts(cacheView({ figures: promptCache({ expiresAt: at(15, 30) }), now: at(15, 0), model: SONNET, kept: cache({ model: OPUS }), warming: pressed() }))).toBe(false)
  expect(restarts(warmView(at(15, 31), pressed(), { isWarm: false }))).toBe(false)
  // No reply yet, or the cache drawn as the last response left it.
  expect(restarts(warmView(at(15, 0), pressed(), {}, cache({ replied: false })))).toBe(false)
  const kept = cache({ expiresAt: at(15, 30), ttl: '1h' })
  expect(restarts(cacheView({ figures: undefined, now: at(15, 0), model: OPUS, kept, warming: pressed() }))).toBe(false)
  // The warming lines stay all the same.
  expect(cardOf(warmView(at(15, 0), pressed(), { recacheTokens: undefined }))?.at(-1)).toBe('  No ping yet')
})

test('warming stopped: the reason, dimmed, after the button line when it shows', () => {
  expect(cardOf(warmView(at(15, 20), stoppedBy(pressed(), 'gone')))?.slice(-2)).toEqual([
    KEEP_WARM,
    '  Warming stopped: the cache was already gone',
  ])
  const reason = (stop: Warming) => cardOf(warmView(at(15, 20), stop))?.at(-1)
  expect(reason(stoppedBy(pressed({ retries: 3 }), 'failed', 529))).toBe('  Warming stopped: the ping failed (529) after 3 retries')
  expect(reason(stoppedBy(pressed({ retries: 1 }), 'failed', 503))).toBe('  Warming stopped: the ping failed (503) after 1 retry')
  expect(reason(stoppedBy(pressed(), 'failed', 403))).toBe('  Warming stopped: the ping failed (403)')
  expect(reason(stoppedBy(pressed(), 'failed'))).toBe('  Warming stopped: the ping failed')
  expect(reason(stoppedBy(pressed(), 'expired'))).toBe('  Warming stopped: the cache expired before the next ping')
  expect(reason(stoppedBy(pressed(), 'nothing-to-fork'))).toBe('  Warming stopped: nothing to fork until the turn ends')
  expect(reason(stoppedBy(pressed(), 'model'))).toBe('  Warming stopped: model changed')
  // A 5-minute cache offers no button: the reason follows the state lines.
  expect(cardOf(warmView(at(15, 27), stoppedBy(pressed(), 'lifetime'), { ttl: '5m', expiresAt: at(15, 30) }))).toEqual([
    'Cache warm until 15:30 · 5-minute lifetime',
    '  If it lapses, the next message writes 741k again',
    '  Warming stopped: the cache lasts 5 minutes now',
  ])
})

test('warming stopped by a compaction: the compacted card\'s three lines', () => {
  expect(cardOf(warmView(at(15, 0), stoppedBy(pressed(), 'compacted'), { recacheTokens: undefined }))).toEqual([
    'Compacted',
    '  The next message writes a new, smaller cache',
    '  Warming stopped: compacted',
  ])
})

test('the card\'s buttons call what the pill hands in, each length with its own', async () => {
  const pressed_: (number | 'stop')[] = []
  const actions = { keepWarm: (length: number) => void pressed_.push(length), stop: () => void pressed_.push('stop') }
  const input = { figures: promptCache({ expiresAt: at(15, 30) }), now: at(14, 40), model: OPUS, kept: cache() }
  const pressAll = async (warming: Warming | null) => {
    for (const line of cacheView({ ...input, warming }, actions)?.card ?? []) {
      for (const button of line.buttons ?? []) await button?.onPress()
    }
  }
  // The idle line's three lengths.
  await pressAll(null)
  expect(pressed_).toEqual([2 * HOUR, 4 * HOUR, 8 * HOUR])
  // While warming: stop, then the restart line's three lengths.
  pressed_.length = 0
  await pressAll(pressed())
  expect(pressed_).toEqual(['stop', 2 * HOUR, 4 * HOUR, 8 * HOUR])
})
