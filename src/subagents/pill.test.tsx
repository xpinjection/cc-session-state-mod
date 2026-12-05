import { expect, mock, test } from 'claude-code/testing'

import type { AgentInfo, On } from 'claude-code'

import type { Subagents } from '../../types'
import {
  BAND,
  agents,
  cacheEngine,
  fiveHour,
  listedAgent,
  pillKeys,
  promptCache,
  quiet,
  reading,
  sevenDay,
  store,
  subagent,
  subagents,
  subagentsShown,
} from '../testkit'
import { ROBOT_ALT, TINT } from './icon'

const SEC = 1_000
const MIN = 60 * SEC
const HOUR = 60 * MIN

/** Noon; the 5-hour window resets at two. */
const NOW = Date.UTC(2026, 11, 5, 12, 0)

/** The engine beneath with `value` as the subagents block's session value and `list` as the agents Claude Code lists. */
function holding(on: On, value: Subagents | null, list: AgentInfo[] = []) {
  on('state.get', { plugin: 'session-state', key: 'subagents' }, () => ({ value: { value, version: 1 } }))
  const held = agents(on)
  held.list = list
  on('ui.invalidate', () => ({ value: undefined }))
  return held
}

/** The other blocks beneath: a context reading, a 5-hour reading, a 7-day reading and the prompt cache, each shown or not. */
function others(on: On, shown: { context: boolean; fiveHour: boolean; sevenDay?: boolean; cache: boolean }) {
  if (shown.context) on('state.get', { plugin: 'session-state', key: 'reading' }, () => ({ value: { value: reading(), version: 1 } }))
  const fiveHourValue = shown.fiveHour ? fiveHour({ percentUsed: 37, resetsAt: NOW + 2 * HOUR, at: NOW - MIN }) : null
  on('state.get', { plugin: 'session-state', key: 'fiveHour' }, () => ({ value: { value: fiveHourValue, version: 1 } }))
  const sevenDayValue = shown.sevenDay === true ? sevenDay({ percentUsed: 12, resetsAt: NOW + 3 * 24 * HOUR, at: NOW - MIN }) : null
  on('state.get', { plugin: 'session-state', key: 'sevenDay' }, () => ({ value: { value: sevenDayValue, version: 1 } }))
  store(on)
  cacheEngine(on, {
    promptCache: shown.cache ? promptCache({ expiresAt: NOW + 40 * MIN }) : undefined,
    model: 'claude-opus-5-5',
    sessionId: 'session-1',
  })
}

/** The engine beneath a band where only the subagents pill can show: the clock at noon and a session with nothing else to show. */
function alone(on: On) {
  mock.clock(on, { now: NOW })
  quiet(on)
  on('session.id', () => ({ value: 'session-1' }))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
}

/** Seven agents: five ended, then two running. */
function seven(): { value: Subagents; list: AgentInfo[] } {
  const ended = ['a1', 'a2', 'a3', 'a4', 'a5'].map(id => subagent({ id, end: 'completed', tookMs: MIN, tokens: 40_000 }))
  return {
    value: subagents({ agents: [...ended, subagent({ id: 'r1' }), subagent({ id: 'r2' })], hasSpawned: true }),
    list: [listedAgent({ id: 'r1', startTime: NOW - 2 * MIN }), listedAgent({ id: 'r2', startTime: NOW - MIN })],
  }
}

test('with every pill shown, the subagents pill is drawn right of the cache pill', async ($, on) => {
  mock.clock(on, { now: NOW })
  others(on, { context: true, fiveHour: true, sevenDay: true, cache: true })
  const { value, list } = seven()
  holding(on, value, list)

  expect(await pillKeys($)).toEqual(['context', 'five-hour', 'seven-day', 'cache', 'subagents'])
})

test('while the cache pill is hidden, the subagents pill is drawn right after the 7-day pill', async ($, on) => {
  mock.clock(on, { now: NOW })
  others(on, { context: true, fiveHour: true, sevenDay: true, cache: false })
  const { value, list } = seven()
  holding(on, value, list)

  expect(await pillKeys($)).toEqual(['context', 'five-hour', 'seven-day', 'subagents'])
})

test('while the cache and 7-day pills are hidden, the subagents pill is drawn right after the 5-hour pill', async ($, on) => {
  mock.clock(on, { now: NOW })
  others(on, { context: true, fiveHour: true, cache: false })
  const { value, list } = seven()
  holding(on, value, list)

  expect(await pillKeys($)).toEqual(['context', 'five-hour', 'subagents'])
})

test('alone in the band, the subagents pill is drawn first', async ($, on) => {
  mock.clock(on, { now: NOW })
  others(on, { context: false, fiveHour: false, cache: false })
  const { value, list } = seven()
  holding(on, value, list)

  expect(await pillKeys($)).toEqual(['subagents'])
})

test('with no agent, the pill is hidden', async ($, on) => {
  alone(on)
  holding(on, subagents())
  expect(await subagentsShown($)).toBeNull()
})

test('seven agents with two active show the robot, 7 and 2 active, in the pill tint', async ($, on) => {
  alone(on)
  const { value, list } = seven()
  holding(on, value, list)
  const shown = await subagentsShown($)

  expect(shown?.texts).toEqual(['7', '· 2 active'])
  expect(shown?.icon.startsWith('<svg')).toBe(true)
  expect(shown?.alt).toBe(ROBOT_ALT)
  expect(shown?.fill).toBe(TINT.fill)
})

test('with none active, the pill shows the count alone', async ($, on) => {
  alone(on)
  holding(on, subagents({ agents: [subagent({ end: 'completed', tookMs: MIN })] }))
  expect((await subagentsShown($))?.texts).toEqual(['1'])
})

test('the card is hidden until the pointer is over the pill', async ($, on) => {
  alone(on)
  const { value, list } = seven()
  holding(on, value, list)
  const shown = await subagentsShown($)

  expect(shown?.isCardOnHover).toBe(true)
  expect(shown?.card[0]).toEqual({ text: '7 subagents · 2 active', isDim: false })
})

test("an active agent's line holds an open button that shows that agent's transcript", async ($, on) => {
  alone(on)
  holding(on, subagents({ agents: [subagent({ id: 'a1' })], hasSpawned: true }), [listedAgent({ id: 'a1', startTime: NOW - 5 * SEC })])
  const views: (string | undefined)[] = []
  on('ui.view', (_, e) => {
    views.push(e.agentId)
    return { value: {} }
  })

  expect((await subagentsShown($))?.card[1]).toEqual({
    text: 'Explore · Haiku 5.5 · 5 s',
    isDim: false,
    button: { key: 'open:a1', label: 'open', isDim: true },
  })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.drawn()
  await ui.press({ key: 'open:a1' })
  await ui.unmount()
  expect(views).toEqual(['a1'])
})

test("an ended agent still listed keeps its open button, which shows its transcript", async ($, on) => {
  alone(on)
  const value = subagents({ agents: [subagent({ id: 'a1', end: 'completed', tookMs: 8 * SEC, tokens: 49_567 })] })
  holding(on, value, [listedAgent({ id: 'a1', status: 'completed', tokenCount: 49_567 })])
  const views: (string | undefined)[] = []
  on('ui.view', (_, e) => {
    views.push(e.agentId)
    return { value: {} }
  })

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.drawn()
  await ui.press({ key: 'open:a1' })
  await ui.unmount()
  expect(views).toEqual(['a1'])
})

test('an ended agent this process started keeps its open button once no longer listed, and a press shows it', async ($, on) => {
  alone(on)
  const value = subagents({ agents: [subagent({ id: 'a1', end: 'completed', tookMs: 8 * SEC })], startedIds: ['a1'] })
  holding(on, value, [])
  const views: (string | undefined)[] = []
  on('ui.view', (_, e) => {
    views.push(e.agentId)
    return { value: {} }
  })

  const line = (await subagentsShown($))?.card[1]
  expect(line?.button).toEqual({ key: 'open:a1', label: 'open', isDim: true })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.drawn()
  await ui.press({ key: 'open:a1' })
  await ui.unmount()
  expect(views).toEqual(['a1'])
})

test('an agent an earlier process started has no button', async ($, on) => {
  alone(on)
  holding(on, subagents({ agents: [subagent({ id: 'a1', end: 'completed', tookMs: 8 * SEC })] }), [])

  const line = (await subagentsShown($))?.card[1]
  expect(line?.text).toBe('Explore · Haiku 5.5 · took 8 s')
  expect(line?.button).toBeUndefined()
})

test('a press the app refuses or that fails changes nothing', async ($, on) => {
  alone(on)
  const value = subagents({ agents: [subagent({ id: 'a1' }), subagent({ id: 'a2' })], hasSpawned: true })
  const list = [listedAgent({ id: 'a1', startTime: NOW - 5 * SEC }), listedAgent({ id: 'a2', startTime: NOW - 4 * SEC })]
  holding(on, value, list)
  const writes: unknown[] = []
  on('state.set', { plugin: 'session-state', key: 'subagents' }, (_, e, next) => {
    writes.push(e.value)
    return next(e)
  })
  on('ui.view', (_, e) => (e.agentId === 'a1' ? { value: { deny: 'no row for it' } } : { deny: 'the app cannot switch' }))

  const before = await subagentsShown($)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.drawn()
  await ui.press({ key: 'open:a1' })
  await ui.press({ key: 'open:a2' })
  await ui.unmount()

  expect(writes).toEqual([])
  expect(await subagentsShown($)).toEqual(before)
})
