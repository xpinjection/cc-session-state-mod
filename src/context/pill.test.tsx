import { expect, mock, test, type Engine } from 'claude-code/testing'

import type { On } from 'claude-code'

import { BAND, START, SUMMARY, TURN, elementsOf, engine, kept, reading, requests, restored, shown, type RequestAt, type World } from '../testkit'
import { restoredReading } from './block'

test('the card gives the weather, the share of the window and the turn change', async ($, on) => {
  kept(on, reading({ tokens: 98_420, window: 266_000, percent: 37, change: 5_300 }))

  expect(await shown($)).toEqual({
    size: '98.4k',
    isDim: false,
    change: '+5.3k',
    card: ['Cloudy · 37% of 266k', '+5.3k since the last turn'],
  })
})

test('a drop shows with its sign', async ($, on) => {
  kept(on, reading({ change: -1_200 }))

  expect(await shown($)).toMatchObject({
    change: '-1.2k',
    card: ['Cloudy · 37% of 266k', '-1.2k since the last turn'],
  })
})

test('with no change, the card has the first line alone', async ($, on) => {
  kept(on, reading({ change: null }))

  expect(await shown($)).toMatchObject({ change: null, card: ['Cloudy · 37% of 266k'] })
})

test('a stale pill dims its size and says when it updates', async ($, on) => {
  kept(on, reading({ change: null, stale: true }))

  expect(await shown($)).toEqual({
    size: '98.4k',
    isDim: true,
    change: null,
    card: ['Cloudy · 37% of 266k', 'Size updates after the next response'],
  })
})

test('the weather icon names what it shows', async ($, on) => {
  kept(on, reading({ percent: 93, tokens: 930_000, window: 1_000_000 }))

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const [icon] = elementsOf(await ui.drawn(), el => el.type === 'Svg')
  await ui.unmount()

  expect(icon?.props?.alt).toBe('Compact soon · 93% of 1M')
  expect(String(icon?.props?.source)).toContain('#d64545')
})

// ---- The size during a turn (show-context-during-turn), driven through the
// block's hooks: a kept reading and a response held during the turn.

/**
 * Stands for the engine sending the turn's requests: each answers with a
 * response over `tokens`, or none for null. The clock and redraws are there
 * for the cache pill, which draws once the cache block keeps a request.
 */
function responses($: Engine, on: On, now: World) {
  mock.clock(on, { now: 0 })
  on('ui.invalidate', () => ({ value: undefined }))
  const send = requests($, on, { promptCache: undefined, model: 'claude-opus-5-5', sessionId: now.sessionId })
  return (tokens: number | null, at: Partial<RequestAt> = {}) =>
    send({ turnId: 'turn-1', ...at }, tokens === null ? null : { read: tokens - 302, write: 300, stopReason: 'tool_use' })
}

const world = (tokens?: number, window = 266_000): World => ({
  context: tokens === undefined ? { window } : { tokens, window },
  sessionId: 'session-1',
})

async function iconAlt($: Engine) {
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const [icon] = elementsOf(await ui.drawn(), el => el.type === 'Svg')
  await ui.unmount()
  return icon?.props?.alt
}

test('a response during a turn shows its size at once', async ($, on) => {
  const now = world(48_000)
  engine(on, now)
  const respond = responses($, on, now)

  await $.session.start(START)
  expect(await shown($)).toMatchObject({ size: '48k' })

  await respond(53_300)
  expect(await shown($)).toMatchObject({ size: '53.3k', isDim: false })
})

test('a response that crosses a band shows the new weather and share from then on', async ($, on) => {
  const now = world(63_840)
  engine(on, now)
  const respond = responses($, on, now)

  await $.session.start(START)
  expect(await iconAlt($)).toBe('Clear · 24% of 266k')

  await respond(69_160)
  expect(await iconAlt($)).toBe('Cloudy · 26% of 266k')
  expect((await shown($))?.card[0]).toBe('Cloudy · 26% of 266k')
})

test("the change during a turn runs from the last turn's reading", async ($, on) => {
  const now = world(48_000)
  engine(on, now)
  const respond = responses($, on, now)

  await $.session.start(START)
  await respond(62_000)

  expect(await shown($)).toEqual({
    size: '62k',
    isDim: false,
    change: '+14k',
    card: ['Clear · 23% of 266k', '+14k since the last turn'],
  })
})

test("the first turn's pill appears with its first response, with no change while the turn runs", async ($, on) => {
  const now = world()
  engine(on, now)
  const respond = responses($, on, now)

  await $.session.start(START)
  expect(await shown($)).toBeNull()

  await respond(61_000)
  expect(await shown($)).toEqual({ size: '61k', isDim: false, change: null, card: ['Clear · 23% of 266k'] })

  await respond(74_500, { index: 1 })
  expect(await shown($)).toMatchObject({ size: '74.5k', change: null })

  now.context = { tokens: 74_500, window: 266_000 }
  await $.turn.complete(TURN)
  expect(await shown($)).toMatchObject({ size: '74.5k', change: null })
})

test('after a compaction between turns, the first response is fresh, with no change and no stale line', async ($, on) => {
  const now = world(512_000, 1_000_000)
  engine(on, now)
  const respond = responses($, on, now)
  on('session.compact', (_, e) => ({ messages: e.messages, tokensBefore: 512_000, tokensAfter: 16_000 }))

  await $.session.start(START)
  await $.session.compact({ trigger: 'manual', messages: [SUMMARY] })
  expect(await shown($)).toMatchObject({ size: '512k', isDim: true, change: null })

  await respond(100_000, { turnId: 'turn-2' })
  expect(await shown($)).toEqual({ size: '100k', isDim: false, change: null, card: ['Clear · 10% of 1M'] })
})

test('a resumed stale size gives way to the next response, fresh and with no change, and the turn ends with none', async ($, on) => {
  const now = world(undefined, 1_000_000)
  engine(on, now)
  const respond = responses($, on, now)
  restored(on, restoredReading(reading({ tokens: 512_000, window: 1_000_000, percent: 51, change: null, stale: true }), now.sessionId))

  await $.session.start(START)
  expect(await shown($)).toMatchObject({ size: '512k', isDim: true, change: null })

  await respond(150_000)
  expect(await shown($)).toEqual({ size: '150k', isDim: false, change: null, card: ['Clear · 15% of 1M'] })

  now.context = { tokens: 150_000, window: 1_000_000 }
  await $.turn.complete(TURN)
  expect(await shown($)).toEqual({ size: '150k', isDim: false, change: null, card: ['Clear · 15% of 1M'] })
})

test("a subagent's response during a turn leaves the pill as it was", async ($, on) => {
  const now = world(48_000)
  engine(on, now)
  const respond = responses($, on, now)

  await $.session.start(START)
  await respond(53_300)
  await respond(120_000, { agentId: 'agent-1', turnId: 'turn-a1' })

  expect(await shown($)).toMatchObject({ size: '53.3k', change: '+5.3k', isDim: false })
})
