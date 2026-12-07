import { expect, mock, test } from 'claude-code/testing'

import type { AgentInfo, On } from 'claude-code'

import type { Subagents } from '../../types'
import {
  BAND,
  agents,
  cacheEngine,
  elementsOf,
  fiveHour,
  launchRow,
  listedAgent,
  listedTeammate,
  notificationRow,
  pillKeys,
  promptCache,
  quiet,
  reading,
  sevenDay,
  store,
  subagent,
  subagents,
  subagentsSession,
  subagentsShown,
  teammateRow,
} from '../testkit'
import { registerSubagentsBlock } from './block'
import { ROBOT_ALT, TINT } from './icon'
import { heldPage, holdPage } from './page'
import { FIRST_PAGE } from './view'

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

test('the subagents card is 64 cells wide at least, and no other card is given a width', async ($, on) => {
  mock.clock(on, { now: NOW })
  others(on, { context: true, fiveHour: true, sevenDay: true, cache: true })
  const { value, list } = seven()
  holding(on, value, list)

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const tree = await ui.drawn()
  await ui.unmount()
  const widths = Object.fromEntries(
    elementsOf(tree, el => typeof el.props?.key === 'string' && el.props?.borderStyle === 'round' && el.props?.position === undefined).map(pill => {
      const [card] = elementsOf(pill, el => el.props?.position === 'absolute')
      return [String(pill.props?.key), card?.props?.minWidth]
    }),
  )

  expect(widths).toEqual({ context: undefined, 'five-hour': undefined, 'seven-day': undefined, cache: undefined, subagents: 64 })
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

test("a teammate's Agent call does not count, while the teammate waits between its turns or runs", async ($, on) => {
  const session = subagentsSession($, on, [teammateRow('t1'), launchRow('a1'), notificationRow('a1', 'completed', 40_000, 9_000)], NOW)
  await session.draw()
  await session.advance(0)
  expect((await subagentsShown($))?.texts).toEqual(['1'])

  session.held.list = [listedTeammate({ id: 't1', startTime: NOW - MIN })]
  const shown = await subagentsShown($)
  expect(shown?.texts).toEqual(['1'])
  expect(shown?.card[0]?.text).toBe('1 subagent')

  session.held.list = [listedTeammate({ id: 't1', status: 'running', startTime: NOW - MIN })]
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
    text: 'Explore · Haiku 5.5 · ● 5 s',
    isDim: false,
    buttons: [{ key: 'open:a1', label: 'open', isDim: true }],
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
  expect(line?.buttons).toEqual([{ key: 'open:a1', label: 'open', isDim: true }])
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
  expect(line?.text).toBe('Explore · Haiku 5.5 · ✓ 8 s')
  expect(line?.buttons).toBeUndefined()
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

// ---- Pages of five

/** Twelve ended agents `a1`…`a12`, in start order, started by this process, each with its task. */
function twelve(): Subagents {
  const read = Array.from({ length: 12 }, (_, i) =>
    subagent({ id: `a${i + 1}`, description: `Task ${i + 1}`, end: 'completed', tookMs: MIN }),
  )
  return subagents({ agents: read, startedIds: read.map(agent => agent.id), hasSpawned: true })
}

/** The engine beneath for paging: `value` held, the agents Claude Code lists in `held.list`, and every redraw asked. */
function paging(on: On, value: Subagents) {
  alone(on)
  on('state.get', { plugin: 'session-state', key: 'subagents' }, () => ({ value: { value, version: 1 } }))
  const held = agents(on)
  const redraws: unknown[] = []
  on('ui.invalidate', (_, e) => {
    redraws.push(e.event)
    return { value: undefined }
  })
  return { held, redraws }
}

/** Draws the band once and presses the card's button `key`. */
async function press($: Parameters<typeof subagentsShown>[0], key: string) {
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.drawn()
  await ui.press({ key })
  await ui.unmount()
}

/** The tasks the card shows: its dim lines that hold no button. */
const tasksOf = (shown: Awaited<ReturnType<typeof subagentsShown>>) =>
  shown?.card.filter(line => line.isDim && line.buttons === undefined).map(line => line.text)

const OLDER = { key: 'page:older', label: 'older', isDim: true }
const NEWER = { key: 'page:newer', label: 'newer', isDim: true }

test('older and newer turn the page, each press asking for a redraw', async ($, on) => {
  const { redraws } = paging(on, twelve())

  const first = await subagentsShown($)
  expect(tasksOf(first)).toEqual(['Task 12', 'Task 11', 'Task 10', 'Task 9', 'Task 8'])
  expect(first?.card.at(-1)).toEqual({ text: '1–5 of 12', isDim: true, buttons: [OLDER] })

  await press($, 'page:older')
  expect(redraws).toEqual(['ui.render'])
  const middle = await subagentsShown($)
  expect(tasksOf(middle)).toEqual(['Task 7', 'Task 6', 'Task 5', 'Task 4', 'Task 3'])
  expect(middle?.card.at(-1)).toEqual({ text: '6–10 of 12', isDim: true, buttons: [NEWER, OLDER] })

  await press($, 'page:older')
  const last = await subagentsShown($)
  expect(tasksOf(last)).toEqual(['Task 2', 'Task 1'])
  expect(last?.card.at(-1)).toEqual({ text: '11–12 of 12', isDim: true, buttons: [NEWER] })

  await press($, 'page:newer')
  expect(redraws).toEqual(['ui.render', 'ui.render', 'ui.render'])
  expect((await subagentsShown($))?.card.at(-1)?.text).toBe('6–10 of 12')
  // The heading stays first on every page.
  expect((await subagentsShown($))?.card[0]?.text).toBe('12 subagents')
})

test('the page turned to stays while the pointer leaves and comes back', async ($, on) => {
  paging(on, twelve())
  await press($, 'page:older')

  for (let drawing = 0; drawing < 3; drawing += 1) {
    expect((await subagentsShown($))?.card.at(-1)?.text).toBe('6–10 of 12')
  }
})

test('a new agent returns the card to its first page, with that agent listed first', async ($, on) => {
  const { held } = paging(on, twelve())
  await press($, 'page:older')
  await press($, 'page:older')
  expect((await subagentsShown($))?.card.at(-1)?.text).toBe('11–12 of 12')

  held.list = [listedAgent({ id: 'n1', description: 'New task', startTime: NOW - SEC })]
  const shown = await subagentsShown($)

  expect(shown?.card[0]?.text).toBe('13 subagents · 1 active')
  expect(tasksOf(shown)?.[0]).toBe('New task')
  expect(shown?.card.at(-1)?.text).toBe('1–5 of 13')
})

/** Ten ended agents read, `a1`…`a10`, and two ended plugin agents only Claude Code lists, `p1` and `p2`. */
function tenAndTwoListed(on: On) {
  const read = Array.from({ length: 10 }, (_, i) =>
    subagent({ id: `a${i + 1}`, description: `Task ${i + 1}`, end: 'completed', tookMs: MIN }),
  )
  const { held } = paging(on, subagents({ agents: read, startedIds: read.map(agent => agent.id), hasSpawned: true }))
  const plugin = (id: string, minutesAgo: number) =>
    listedAgent({ id, description: `Plugin ${id}`, status: 'completed', startTime: NOW - minutesAgo * MIN })
  held.list = [plugin('p1', 30), plugin('p2', 20)]
  return { held, plugin }
}

test('a list that cannot be read once does not send the card back to its first page', async ($, on) => {
  const { held } = tenAndTwoListed(on)
  await press($, 'page:older')
  expect((await subagentsShown($))?.card.at(-1)?.text).toBe('6–10 of 12')

  held.isListRefused = true
  expect((await subagentsShown($))?.card.at(-1)?.text).toBe('6–10 of 10')
  held.isListRefused = false

  expect((await subagentsShown($))?.card.at(-1)?.text).toBe('6–10 of 12')
})

test('a new agent starting as another leaves the list still brings the first page', async ($, on) => {
  const { held, plugin } = tenAndTwoListed(on)
  await press($, 'page:older')
  await press($, 'page:older')
  expect((await subagentsShown($))?.card.at(-1)?.text).toBe('11–12 of 12')

  held.list = [plugin('p1', 30), listedAgent({ id: 'n1', description: 'New task', startTime: NOW - SEC })]
  const shown = await subagentsShown($)

  expect(shown?.card[0]?.text).toBe('12 subagents · 1 active')
  expect(tasksOf(shown)?.[0]).toBe('New task')
  expect(shown?.card.at(-1)?.text).toBe('1–5 of 12')
})

test('the first page every reset returns to cannot be changed', () => {
  expect(Object.isFrozen(FIRST_PAGE)).toBe(true)
  expect(Object.isFrozen(FIRST_PAGE.seen)).toBe(true)
})

test('a page turned while the redraw is refused is still the page the next drawing shows', async ($, on) => {
  // The test kit does not make a refused redraw throw, so this holds the page, not the catch around the call.
  alone(on)
  on('state.get', { plugin: 'session-state', key: 'subagents' }, () => ({ value: { value: twelve(), version: 1 } }))
  agents(on)
  const asked: unknown[] = []
  on('ui.invalidate', (_, e) => {
    asked.push(e.event)
    return { deny: 'the band cannot redraw' }
  })

  await press($, 'page:older')

  expect(asked).toEqual(['ui.render'])
  expect((await subagentsShown($))?.card.at(-1)?.text).toBe('6–10 of 12')
})

test('a new process starts on the first page', async ($, on) => {
  // Each test loads the plugin anew, as a new process does.
  paging(on, twelve())
  expect((await subagentsShown($))?.card.at(-1)?.text).toBe('1–5 of 12')
})

test('registering the block again, as a reload does, goes back to the first page', () => {
  // The test kit cannot reload the plugin under test, so this holds a page in
  // the test file's own copy of the modules and registers the block there.
  holdPage({ page: 1, seen: ['a1', 'a2'] })
  registerSubagentsBlock((() => undefined) as unknown as On)
  expect(heldPage()).toEqual(FIRST_PAGE)
})

test('an open button on a later page opens its agent', async ($, on) => {
  paging(on, twelve())
  const views: (string | undefined)[] = []
  on('ui.view', (_, e) => {
    views.push(e.agentId)
    return { value: {} }
  })

  await press($, 'page:older')
  const line = (await subagentsShown($))?.card[1]
  expect(line?.buttons).toEqual([{ key: 'open:a7', label: 'open', isDim: true }])
  await press($, 'open:a7')

  expect(views).toEqual(['a7'])
})
