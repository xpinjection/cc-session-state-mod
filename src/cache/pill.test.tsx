import { expect, mock, test } from 'claude-code/testing'

import type { On } from 'claude-code'

import {
  BAND,
  cache,
  cacheEngine,
  cacheShown,
  cachingOffFigures,
  elementsOf,
  fiveHour,
  pillKeys,
  promptCache,
  reading,
  restoredKept,
  sevenDay,
  type CacheWorld,
} from '../testkit'
import { LOOKS } from './hourglass'

const world = (fields: Partial<CacheWorld> = {}): CacheWorld => ({
  promptCache: undefined,
  model: 'claude-opus-5-5',
  sessionId: 'session-1',
  ...fields,
})

/** The engine beneath with these figures, a clock at 0, and `kept` as the kept cache value. */
function figures(on: On, fields: Partial<CacheWorld> = {}, kept: unknown = null) {
  cacheEngine(on, world(fields))
  mock.clock(on)
  if (kept !== null) restoredKept(on, kept)
}

test('the cache pill is drawn right of the context pill', async ($, on) => {
  on('state.get', { plugin: 'session-state', key: 'reading' }, () => ({ value: { value: reading(), version: 1 } }))
  figures(on, { promptCache: promptCache() })

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const tree = await ui.drawn()
  await ui.unmount()

  const keys = elementsOf(tree, el => el.props?.key === 'context' || el.props?.key === 'cache').map(el => el.props?.key)
  expect(keys).toEqual(['context', 'cache'])
})

test('with the 5-hour pill shown and the 7-day pill hidden, the cache pill is drawn right after the 5-hour pill', async ($, on) => {
  on('state.get', { plugin: 'session-state', key: 'reading' }, () => ({ value: { value: reading(), version: 1 } }))
  on('state.get', { plugin: 'session-state', key: 'fiveHour' }, () => ({ value: { value: fiveHour(), version: 1 } }))
  figures(on, { promptCache: promptCache() })

  expect(await pillKeys($)).toEqual(['context', 'five-hour', 'cache'])
})

test('while both limit pills are hidden, the cache pill is drawn right after the context pill', async ($, on) => {
  on('state.get', { plugin: 'session-state', key: 'reading' }, () => ({ value: { value: reading(), version: 1 } }))
  figures(on, { promptCache: promptCache() })

  expect(await pillKeys($)).toEqual(['context', 'cache'])
})

test('with the 5-hour pill hidden and the 7-day pill shown, the cache pill is drawn right after the 7-day pill', async ($, on) => {
  on('state.get', { plugin: 'session-state', key: 'reading' }, () => ({ value: { value: reading(), version: 1 } }))
  on('state.get', { plugin: 'session-state', key: 'sevenDay' }, () => ({ value: { value: sevenDay(), version: 1 } }))
  figures(on, { promptCache: promptCache() })

  expect(await pillKeys($)).toEqual(['context', 'seven-day', 'cache'])
})

test('with every limit pill shown, the cache pill is drawn right after the 7-day pill', async ($, on) => {
  on('state.get', { plugin: 'session-state', key: 'reading' }, () => ({ value: { value: reading(), version: 1 } }))
  on('state.get', { plugin: 'session-state', key: 'fiveHour' }, () => ({ value: { value: fiveHour(), version: 1 } }))
  on('state.get', { plugin: 'session-state', key: 'sevenDay' }, () => ({ value: { value: sevenDay(), version: 1 } }))
  figures(on, { promptCache: promptCache() })

  expect(await pillKeys($)).toEqual(['context', 'five-hour', 'seven-day', 'cache'])
})

test('the pill is hidden before the first response', async ($, on) => {
  figures(on)

  expect(await cacheShown($)).toBeNull()
})

test('a warm cache shows the time left, calm', async ($, on) => {
  figures(on, { promptCache: promptCache({ expiresAt: 47 * 60_000 + 40_000 }) })

  const shown = await cacheShown($)
  expect(shown).toMatchObject({ text: '47 min', color: undefined, isDim: false, missed: false, fill: LOOKS.calm.tint.fill })
  expect(shown?.icon).toContain(LOOKS.calm.color)
})

test('near expiry the pill is amber, expired red, compacted dim', async ($, on) => {
  const now = world({ promptCache: promptCache({ expiresAt: 4 * 60_000 }) })
  cacheEngine(on, now)
  mock.clock(on)

  expect(await cacheShown($)).toMatchObject({ text: '4 min · 741k at stake', color: 'warning', fill: LOOKS.amber.tint.fill })
  expect((await cacheShown($))?.icon).toContain(LOOKS.amber.color)

  now.promptCache = promptCache({ expiresAt: -60_000, isWarm: false })
  expect(await cacheShown($)).toMatchObject({ text: 'expired · 741k to rewrite', color: 'error', fill: LOOKS.red.tint.fill })
  expect((await cacheShown($))?.icon).toContain(LOOKS.red.color)

  now.promptCache = promptCache({ recacheTokens: undefined })
  expect(await cacheShown($)).toMatchObject({ text: 'compacted', isDim: true, fill: LOOKS.dim.tint.fill })
  expect((await cacheShown($))?.icon).toContain(LOOKS.dim.color)
})

test('a turn that missed shows the amber missed mark beside the time', async ($, on) => {
  const miss = { turnId: 'turn-1', causes: ['tools_changed' as const], written: 741_000 }
  figures(on, { promptCache: promptCache() }, cache({ miss }))

  expect(await cacheShown($)).toMatchObject({ text: '60 min', missed: true })
})

test('before the figures come, a kept miss shows alone, dim', async ($, on) => {
  const miss = { turnId: 'turn-1', causes: [], written: 52_000 }
  figures(on, {}, cache({ miss }))

  const shown = await cacheShown($)
  expect(shown).toMatchObject({ text: null, missed: true, fill: LOOKS.dim.tint.fill })
  expect(shown?.icon).toContain(LOOKS.dim.color)
  expect(shown?.card).toEqual([
    'Cache figures come with the next response',
    'This turn missed the cache: unknown cause',
    'It wrote 52k again',
  ])
})

test("the pill's card is hidden until the pointer is over it, and its icon names the state", async ($, on) => {
  figures(on, { promptCache: promptCache() })

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const [pill] = elementsOf(await ui.drawn(), el => el.props?.key === 'cache')
  await ui.unmount()
  const cards = elementsOf(pill, el => el.props?.position === 'absolute')
  const [icon] = elementsOf(pill, el => el.type === 'Svg')

  expect(cards).toHaveLength(1)
  expect(cards[0]?.props).toMatchObject({ display: 'none', position: 'absolute', bottom: 1 })
  expect(cards[0]?.hover).toEqual({ display: 'flex' })
  expect(String(icon?.props?.alt)).toMatch(/^Cache warm until \d\d:\d\d · 1-hour lifetime$/)
})

test('cache off draws with the dim hourglass and tint and dim text, its card hidden until the pointer is over it', async ($, on) => {
  figures(on, { promptCache: cachingOffFigures(87_764) }, cache({ cached: 0 }))

  const shown = await cacheShown($)
  expect(shown).toMatchObject({ text: 'cache off', color: undefined, isDim: true, missed: false, fill: LOOKS.dim.tint.fill })
  expect(shown?.icon).toContain(LOOKS.dim.color)
  expect(shown?.card).toEqual(['Prompt caching is off for Opus 5.5', 'Each message sends the whole conversation uncached'])

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const [pill] = elementsOf(await ui.drawn(), el => el.props?.key === 'cache')
  await ui.unmount()
  const cards = elementsOf(pill, el => el.props?.position === 'absolute')
  const [icon] = elementsOf(pill, el => el.type === 'Svg')
  expect(cards).toHaveLength(1)
  expect(cards[0]?.props).toMatchObject({ display: 'none', position: 'absolute', bottom: 1 })
  expect(cards[0]?.hover).toEqual({ display: 'flex' })
  expect(icon?.props?.alt).toBe('Prompt caching is off for Opus 5.5')
})

test('an expired 5-minute cache draws dim, not red', async ($, on) => {
  figures(on, { promptCache: promptCache({ expiresAt: -60_000, isWarm: false, ttl: '5m', recacheTokens: 52_000 }) })

  const shown = await cacheShown($)
  expect(shown).toMatchObject({ text: 'expired · 52k to rewrite', color: undefined, isDim: true, fill: LOOKS.dim.tint.fill })
  expect(shown?.icon).toContain(LOOKS.dim.color)
})
