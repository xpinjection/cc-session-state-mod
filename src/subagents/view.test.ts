import type { SessionMessage } from 'claude-code'
import { expect, test } from 'claude-code/testing'

import { launchRow, listedAgent, subagent, subagents, textRow } from '../testkit'
import { applyRows } from './transcript'
import { FIRST_PAGE, PAGE_SIZE, TICK, nextRead, pageShown, subagentsView } from './view'

const SEC = 1_000
const MIN = 60 * SEC
const HOUR = 60 * MIN

/** Now, an hour into the session. */
const NOW = HOUR

/** `n` ended agents `a1`…`an`, in start order, each having taken a minute. */
const endedAgents = (n: number) =>
  Array.from({ length: n }, (_, i) => subagent({ id: `a${i + 1}`, description: `Task ${i + 1}`, end: 'completed', tookMs: MIN, tokens: 40_000 }))

const texts = (view: ReturnType<typeof subagentsView>) => view?.card.map(line => line.text)

/** The ids of `endedAgents(n)`: `a1`…`an`. */
const idsOf = (n: number) => endedAgents(n).map(agent => agent.id)

test('a session with no agent shows no pill', () => {
  expect(subagentsView(subagents(), [], NOW)).toBeNull()
})

test('the first subagent shows 1, active', () => {
  const value = subagents({ agents: [subagent()], hasSpawned: true })
  const view = subagentsView(value, [listedAgent({ startTime: NOW - 5 * SEC })], NOW)
  expect(view).toMatchObject({ count: 1, active: 1 })
  expect(view?.card[0]?.text).toBe('1 subagent · 1 active')
})

test('two agents from one response both count', () => {
  const two: SessionMessage = { role: 'assistant', text: '', toolUses: [...launchRow('a1').toolUses, ...launchRow('a2').toolUses] }
  const value = subagents({ agents: applyRows([], [textRow('user', 'Look twice.'), two]) })
  expect(subagentsView(value, [], NOW)?.count).toBe(2)
})

test("an agent's own subagent does not count", () => {
  const value = subagents({ agents: [subagent({ id: 'a1' })] })
  const list = [listedAgent({ id: 'a1', status: 'waiting' }), listedAgent({ id: 'a1-child', parentId: 'a1' })]
  expect(subagentsView(value, list, NOW)).toMatchObject({ count: 1, active: 1 })
})

test('an Agent call refused before any agent started does not count', () => {
  const refused: SessionMessage = {
    role: 'assistant',
    text: '',
    toolUses: [{ tool_use_id: 'toolu_r', tool: 'Agent', input: { description: 'No', subagent_type: 'Explore' }, isError: true }],
  }
  expect(subagentsView(subagents({ agents: applyRows([], [refused]) }), [], NOW)).toBeNull()
})

test("a plugin's spawn from the main conversation counts while Claude Code lists it", () => {
  const value = subagents({ agents: [subagent({ id: 'a1', end: 'completed', tookMs: MIN })], hasSpawned: true })
  const spawned = listedAgent({ id: 'p1', type: 'reviewer', description: 'Review the diff', spawnedBy: 'other-mod', startTime: NOW - 10 * SEC })

  expect(subagentsView(value, [spawned], NOW)).toMatchObject({ count: 2, active: 1 })
  expect(subagentsView(value, [], NOW)).toMatchObject({ count: 1, active: 0 })
})

test('a teammate does not count', () => {
  const teammate = listedAgent({ id: 'mate', kind: 'in_process_teammate', type: 'teammate', status: 'idle' })
  expect(subagentsView(subagents({ hasSpawned: true }), [teammate], NOW)).toBeNull()
})

test('seven agents with two running show 7 · 2 active', () => {
  const value = subagents({ agents: [...endedAgents(5), subagent({ id: 'r1' }), subagent({ id: 'r2' })] })
  const list = [listedAgent({ id: 'r1', startTime: NOW - MIN }), listedAgent({ id: 'r2', startTime: NOW - 2 * MIN })]
  expect(subagentsView(value, list, NOW)).toMatchObject({ count: 7, active: 2 })
})

test('seven ended agents show 7 with none active', () => {
  const view = subagentsView(subagents({ agents: endedAgents(7) }), [], NOW)
  expect(view).toMatchObject({ count: 7, active: 0 })
  expect(view?.card[0]?.text).toBe('7 subagents')
})

test('an agent held waiting on work of its own counts as active', () => {
  const value = subagents({ agents: [subagent()] })
  expect(subagentsView(value, [listedAgent({ status: 'waiting' })], NOW)?.active).toBe(1)
  expect(subagentsView(value, [listedAgent({ status: 'pending' })], NOW)?.active).toBe(1)
})

/** The card's task lines: the dim descriptions, which name each agent shown. */
const tasks = (view: ReturnType<typeof subagentsView>) =>
  view?.card.filter(line => line.isDim === true && line.turns === undefined).map(line => line.text)

/** The card's page line, if any: its text and its buttons. */
const pageLineOf = (view: ReturnType<typeof subagentsView>) => view?.card.find(line => line.turns !== undefined)

test('with room for every agent, the card lists the active ones newest first, then the ended ones, newest first, and no page line', () => {
  const value = subagents({ agents: [...endedAgents(3), subagent({ id: 'r1', description: 'Older run' }), subagent({ id: 'r2', description: 'Newer run' })] })
  const list = [
    listedAgent({ id: 'r1', description: 'Older run', startTime: NOW - 2 * MIN }),
    listedAgent({ id: 'r2', description: 'Newer run', startTime: NOW - MIN }),
  ]
  const view = subagentsView(value, list, NOW)

  expect(view?.card[0]?.text).toBe('5 subagents · 2 active')
  expect(tasks(view)).toEqual(['Newer run', 'Older run', 'Task 3', 'Task 2', 'Task 1'])
  expect(pageLineOf(view)).toBeUndefined()
  expect(texts(view)?.some(line => line.includes(' of '))).toBe(false)
})

test('an ended agent with no Agent call that started before the ended records comes after them', () => {
  // Both records ended in this process: one started its length before its end, the other's length is not known.
  const value = subagents({
    agents: [...endedAgents(1), subagent({ id: 'a2', description: 'Task 2', end: 'completed', tookMs: null })],
    endedAt: { a1: NOW - 10 * MIN, a2: NOW - 5 * MIN },
  })
  const plugin = listedAgent({ id: 'p1', description: 'Plugin task', status: 'completed', startTime: NOW - 20 * MIN })
  expect(tasks(subagentsView(value, [plugin], NOW))).toEqual(['Task 2', 'Task 1', 'Plugin task'])
})

test('an ended agent with no Agent call comes before the records of an earlier process, whose start is not known, and after one that started later', () => {
  // a1 and a2 are from an earlier process; a3 ended in this one, started after the plugin's agent.
  const value = subagents({ agents: endedAgents(3), endedAt: { a3: NOW - 5 * MIN } })
  const plugin = listedAgent({ id: 'p1', description: 'Plugin task', status: 'completed', startTime: NOW - 20 * MIN })
  expect(tasks(subagentsView(value, [plugin], NOW))).toEqual(['Task 3', 'Plugin task', 'Task 2', 'Task 1'])
})

test('ended records with no start known keep their reverse transcript order, after the agents with one', () => {
  // a1 to a3 are from an earlier process; a4 and a5 ended in this one.
  const value = subagents({ agents: endedAgents(5), endedAt: { a4: NOW - 30 * MIN, a5: NOW - 10 * MIN } })
  expect(tasks(subagentsView(value, [], NOW))).toEqual(['Task 5', 'Task 4', 'Task 3', 'Task 2', 'Task 1'])
})

test('a record that ran long sorts by when it started, not when it ended', () => {
  // a1 ran half an hour and ended after the plugin's agent started; a2 started last.
  const value = subagents({
    agents: [
      subagent({ id: 'a1', description: 'Task 1', end: 'completed', tookMs: 30 * MIN }),
      subagent({ id: 'a2', description: 'Task 2', end: 'completed', tookMs: MIN }),
    ],
    endedAt: { a1: NOW - 5 * MIN, a2: NOW - 2 * MIN },
  })
  const plugin = listedAgent({ id: 'p1', description: 'Plugin task', status: 'completed', startTime: NOW - 20 * MIN })
  expect(tasks(subagentsView(value, [plugin], NOW))).toEqual(['Task 2', 'Plugin task', 'Task 1'])
})

test('with more agents than a page, the first page shows the active one and the four ended agents that started last, then 1–5 of 9', () => {
  const value = subagents({ agents: [...endedAgents(8), subagent({ id: 'r1', description: 'Running' })] })
  const view = subagentsView(value, [listedAgent({ id: 'r1', description: 'Running' })], NOW)

  expect(view?.card[0]?.text).toBe('9 subagents · 1 active')
  expect(tasks(view)).toEqual(['Running', 'Task 8', 'Task 7', 'Task 6', 'Task 5'])
  expect(view?.card.at(-1)).toEqual({ text: '1–5 of 9', isDim: true, turns: [{ label: 'older', page: 1 }] })
  expect(texts(view)?.some(line => line.includes('earlier'))).toBe(false)
})

test('twelve agents: the first page offers older, a middle page newer then older, the last page newer alone', () => {
  const value = subagents({ agents: endedAgents(12) })
  const first = subagentsView(value, [], NOW)
  const middle = subagentsView(value, [], NOW, { page: 1, seen: idsOf(12) })
  const last = subagentsView(value, [], NOW, { page: 2, seen: idsOf(12) })

  expect(PAGE_SIZE).toBe(5)
  expect(first?.page).toBe(0)
  expect(tasks(first)).toEqual(['Task 12', 'Task 11', 'Task 10', 'Task 9', 'Task 8'])
  expect(pageLineOf(first)).toEqual({ text: '1–5 of 12', isDim: true, turns: [{ label: 'older', page: 1 }] })

  expect(middle?.page).toBe(1)
  expect(tasks(middle)).toEqual(['Task 7', 'Task 6', 'Task 5', 'Task 4', 'Task 3'])
  expect(pageLineOf(middle)).toEqual({
    text: '6–10 of 12',
    isDim: true,
    turns: [
      { label: 'newer', page: 0 },
      { label: 'older', page: 2 },
    ],
  })

  expect(last?.page).toBe(2)
  expect(tasks(last)).toEqual(['Task 2', 'Task 1'])
  expect(pageLineOf(last)).toEqual({ text: '11–12 of 12', isDim: true, turns: [{ label: 'newer', page: 1 }] })
  // Every page keeps the heading first and the page line last.
  for (const view of [first, middle, last]) {
    expect(view?.card[0]?.text).toBe('12 subagents')
    expect(view?.card.at(-1)?.turns).toBeDefined()
  }
})

test('with more than five active agents, the oldest active ones open the second page, ahead of the ended ones', () => {
  const running = Array.from({ length: 7 }, (_, i) => subagent({ id: `r${i + 1}`, description: `Run ${i + 1}` }))
  const list = running.map((agent, i) => listedAgent({ id: agent.id, description: `Run ${i + 1}`, startTime: NOW - (8 - i) * MIN }))
  const value = subagents({ agents: [...endedAgents(3), ...running] })
  const seen = value.agents.map(agent => agent.id)

  const first = subagentsView(value, list, NOW)
  const second = subagentsView(value, list, NOW, { page: 1, seen })

  expect(first?.card[0]?.text).toBe('10 subagents · 7 active')
  expect(tasks(first)).toEqual(['Run 7', 'Run 6', 'Run 5', 'Run 4', 'Run 3'])
  expect(second?.card[0]?.text).toBe('10 subagents · 7 active')
  expect(tasks(second)).toEqual(['Run 2', 'Run 1', 'Task 3', 'Task 2', 'Task 1'])
  expect(pageLineOf(second)?.text).toBe('6–10 of 10')
})

test('a last page of one agent reads 11 of 11, with newer alone', () => {
  const view = subagentsView(subagents({ agents: endedAgents(11) }), [], NOW, { page: 2, seen: idsOf(11) })
  expect(tasks(view)).toEqual(['Task 1'])
  expect(pageLineOf(view)).toEqual({ text: '11 of 11', isDim: true, turns: [{ label: 'newer', page: 1 }] })
})

test('five agents or fewer: all of them and no page line', () => {
  const view = subagentsView(subagents({ agents: endedAgents(5) }), [], NOW, { page: 3, seen: idsOf(5) })
  expect(view?.page).toBe(0)
  expect(tasks(view)).toEqual(['Task 5', 'Task 4', 'Task 3', 'Task 2', 'Task 1'])
  expect(pageLineOf(view)).toBeUndefined()
})

test('the page shown: the one held, the first once an agent not counted before counts, the last once fewer count than it needs', () => {
  const twelve = idsOf(12)
  expect(pageShown({ page: 1, seen: twelve }, twelve)).toBe(1)
  expect(pageShown({ page: 2, seen: twelve }, [...twelve, 'new'])).toBe(0)
  expect(pageShown({ page: 2, seen: twelve }, twelve.slice(0, 8))).toBe(1)
  expect(pageShown({ page: 2, seen: twelve }, twelve.slice(0, 3))).toBe(0)
  expect(pageShown(FIRST_PAGE, twelve)).toBe(0)
  // One agent leaves as a new one starts: the count holds, and the new agent still brings the first page.
  expect(pageShown({ page: 2, seen: twelve }, [...twelve.slice(1), 'new'])).toBe(0)

  // Ten agents read and two that only Claude Code lists, which then leave its list.
  const read = endedAgents(10)
  const listedOnly = [
    listedAgent({ id: 'p1', description: 'Plugin task 1', status: 'completed', startTime: NOW - 2 * MIN }),
    listedAgent({ id: 'p2', description: 'Plugin task 2', status: 'completed', startTime: NOW - MIN }),
  ]
  const before = subagentsView(subagents({ agents: read }), listedOnly, NOW, { page: 2, seen: [...idsOf(10), 'p1', 'p2'] })
  expect(pageLineOf(before)?.text).toBe('11–12 of 12')
  const fewer = subagentsView(subagents({ agents: read }), [], NOW, { page: 2, seen: before?.seen ?? [] })
  expect(fewer?.page).toBe(1)
  expect(pageLineOf(fewer)?.text).toBe('6–10 of 10')
  expect(tasks(fewer)).toEqual(['Task 5', 'Task 4', 'Task 3', 'Task 2', 'Task 1'])
  // What was seen stays seen while they are out of the list.
  expect(fewer?.seen).toEqual(expect.arrayContaining(['p1', 'p2']))

  // They come back, as when one read of the list failed: not new, so the page holds.
  const back = subagentsView(subagents({ agents: read }), listedOnly, NOW, { page: fewer?.page ?? 0, seen: fewer?.seen ?? [] })
  expect(back?.page).toBe(1)
  expect(pageLineOf(back)?.text).toBe('6–10 of 12')
})

test("the card is wide enough for the widest agent's line beside its button, the same on every page, up to 100 cells", () => {
  // Short lines keep the least width.
  expect(subagentsView(subagents({ agents: endedAgents(3) }), [], NOW)?.cardWidth).toBe(64)

  // An active plugin agent with a long type: `feature-dev:code-architect · Sonnet 5.5 · ● 12 min · 138k (69%)`, 63 characters.
  const long = subagent({ id: 'arch', type: 'feature-dev:code-architect', model: 'claude-sonnet-5-5' })
  const listed = listedAgent({
    id: 'arch',
    type: 'feature-dev:code-architect',
    model: 'claude-sonnet-5-5',
    startTime: NOW - 12 * MIN,
    tokenCount: 138_000,
    contextWindowSize: 200_000,
  })
  const value = subagents({ agents: [...endedAgents(7), long] })
  const first = subagentsView(value, [listed], NOW)
  expect(first?.card[1]?.text).toBe('feature-dev:code-architect · Sonnet 5.5 · ● 12 min · 138k (69%)')
  expect(first?.cardWidth).toBe(76)
  // The second page does not show that agent, and keeps its width.
  expect(subagentsView(value, [listed], NOW, { page: 1, seen: value.agents.map(agent => agent.id) })?.cardWidth).toBe(76)

  // A line past the most wraps rather than widening the card further.
  const huge = subagent({ id: 'huge', type: 'x'.repeat(120), end: 'completed', tookMs: MIN })
  expect(subagentsView(subagents({ agents: [huge] }), [], NOW)?.cardWidth).toBe(100)
})

test('one agent reads as 1 subagent', () => {
  expect(texts(subagentsView(subagents({ agents: endedAgents(1) }), [], NOW))?.[0]).toBe('1 subagent')
})

test("an active agent's line gives type, model, time and context size, then its task and its progress", () => {
  const value = subagents({ agents: [subagent({ description: 'Find the agent API' })] })
  const agent = listedAgent({
    startTime: NOW - (2 * MIN + 10 * SEC),
    tokenCount: 38_000,
    contextWindowSize: 200_000,
    label: 'Reading the types',
  })
  const view = subagentsView(value, [agent], NOW)

  expect(view?.card.slice(1)).toEqual([
    { text: 'Explore · Haiku 5.5 · ● 2 min · 38k (19%)', openId: 'agent-1' },
    { text: 'Find the agent API', isDim: true },
    { text: 'Reading the types', isDim: true },
  ])
})

test('a progress label that repeats the description is shown once', () => {
  const value = subagents({ agents: [subagent({ description: 'Find the agent API' })] })
  const view = subagentsView(value, [listedAgent({ label: 'Find the agent API ', tokenCount: 1_000 })], NOW)
  expect(texts(view)?.filter(line => line.includes('Find the agent API'))).toHaveLength(1)
})

test('a progress label that repeats a description too long for a label line, or one of several lines, is shown once', () => {
  // Claude Code labels an agent with its description until it reports progress.
  const long = 'Review every changed file in the band, the blocks and the test kit for stale comments and dead code'
  const twoLines = 'Find the agent API\nthen the types it exports'
  for (const description of [long, twoLines]) {
    const value = subagents({ agents: [subagent({ description })] })
    const view = subagentsView(value, [listedAgent({ description, label: description, tokenCount: 1_000 })], NOW)
    expect(tasks(view)).toEqual([description])
  }
})

test('a progress label of several lines whose first repeats the description shows no progress line', () => {
  const value = subagents({ agents: [subagent({ description: 'Find the agent API' })] })
  const agent = listedAgent({ label: 'Find the agent API\nReading the types', tokenCount: 1_000 })
  expect(subagentsView(value, [agent], NOW)?.card.slice(1)).toEqual([
    { text: 'Explore · Haiku 5.5 · ● 1h 0m · 1k (1%)', openId: 'agent-1' },
    { text: 'Find the agent API', isDim: true },
  ])
})

test("an ended agent's line gives how long it took, with no word before a completed run's time, and its last context size", () => {
  const value = subagents({
    agents: [subagent({ type: 'web-fetch', description: 'Fetch reference gauge SVG code', end: 'completed', tookMs: 61_000, tokens: 64_655 })],
  })
  expect(subagentsView(value, [], NOW)?.card.slice(1)).toEqual([
    { text: 'web-fetch · Haiku 5.5 · ✓ 1 min · 64.7k' },
    { text: 'Fetch reference gauge SVG code', isDim: true },
  ])
})

test('a model id of another form is shown as given', () => {
  const value = subagents({ agents: [subagent({ model: 'gpt-5', end: 'completed', tookMs: 5 * SEC })] })
  expect(texts(subagentsView(value, [], NOW))?.[1]).toBe('Explore · gpt-5 · ✓ 5 s')
})

test("an agent on a cloud provider's model id names the model", () => {
  const bedrock = 'us.anthropic.claude-haiku-4-5-20251001-v1:0'
  const ended = subagents({ agents: [subagent({ model: bedrock, end: 'completed', tookMs: 5 * SEC })] })
  expect(texts(subagentsView(ended, [], NOW))?.[1]).toBe('Explore · Haiku 4.5 · ✓ 5 s')

  // The model Claude Code lists for an active agent reads the same way.
  const listed = listedAgent({ model: bedrock, startTime: NOW - 5 * SEC })
  expect(texts(subagentsView(subagents({ agents: [subagent()] }), [listed], NOW))?.[1]).toMatch(/^Explore · Haiku 4\.5 · ● 5 s/)
})

test('a model id holding no Claude model is shown as given, shortened past 32 characters', () => {
  const deployment = subagents({ agents: [subagent({ model: 'my-deployment', end: 'completed', tookMs: 5 * SEC })] })
  expect(texts(subagentsView(deployment, [], NOW))?.[1]).toBe('Explore · my-deployment · ✓ 5 s')

  const profile = 'arn:aws:bedrock:us-east-1:123456789012:application-inference-profile/a1b2c3d4e5f6'
  const long = subagents({ agents: [subagent({ model: profile, end: 'completed', tookMs: 5 * SEC })] })
  expect(texts(subagentsView(long, [], NOW))?.[1]).toBe('Explore · arn:aws:bedrock…ile/a1b2c3d4e5f6 · ✓ 5 s')
})

test('an active agent started 45 seconds ago has run 45 s', () => {
  const view = subagentsView(subagents({ agents: [subagent()] }), [listedAgent({ startTime: NOW - 45 * SEC })], NOW)
  expect(texts(view)?.[1]).toBe('Explore · Haiku 5.5 · ● 45 s')
})

test('an agent that took over an hour reads in hours and minutes', () => {
  const value = subagents({ agents: [subagent({ end: 'completed', tookMs: HOUR + 5 * MIN + 50 * SEC })] })
  expect(texts(subagentsView(value, [], NOW))?.[1]).toBe('Explore · Haiku 5.5 · ✓ 1h 5m')
})

test('a stopped agent reads ■ before its time, a failed one ✗', () => {
  const value = subagents({
    agents: [subagent({ id: 'a1', end: 'stopped', tookMs: 2 * MIN + 30 * SEC }), subagent({ id: 'a2', end: 'failed', tookMs: 45 * SEC })],
  })
  const card = texts(subagentsView(value, [], NOW)) ?? []
  expect(card).toContain('Explore · Haiku 5.5 · ■ 2 min')
  expect(card).toContain('Explore · Haiku 5.5 · ✗ 45 s')
})

test('an agent with no end known and no longer listed counts as ended, with no time', () => {
  const view = subagentsView(subagents({ agents: [subagent()] }), [], NOW)
  expect(view).toMatchObject({ count: 1, active: 0 })
  expect(view?.card[1]).toEqual({ text: 'Explore · Haiku 5.5' })
})

test('an ended agent still listed with no end held takes its time from when its turn ended', () => {
  const value = subagents({ agents: [subagent()], endedAt: { 'agent-1': NOW - 30 * SEC } })
  const agent = listedAgent({ status: 'completed', startTime: NOW - 38 * SEC, tokenCount: 49_567 })
  expect(subagentsView(value, [agent], NOW)?.card[1]).toEqual({ text: 'Explore · Haiku 5.5 · ✓ 8 s · 49.6k', openId: 'agent-1' })
})

test('before the first token reading, an active line shows no context size', () => {
  const view = subagentsView(subagents({ agents: [subagent()] }), [listedAgent({ startTime: NOW - SEC, tokenCount: 0 })], NOW)
  expect(texts(view)?.[1]).toBe('Explore · Haiku 5.5 · ● 1 s')
})

test("with the model's window not known, the context size shows the tokens alone", () => {
  const agent = listedAgent({ startTime: NOW - SEC, tokenCount: 38_000, contextWindowSize: undefined })
  expect(texts(subagentsView(subagents({ agents: [subagent()] }), [agent], NOW))?.[1]).toBe('Explore · Haiku 5.5 · ● 1 s · 38k')
})

test("a progress label of several lines shows its first, cut to 80 characters", () => {
  const long = `${'Reading every type the engine exports, one file at a time, '.repeat(3)}\nThen the tests.`
  const view = subagentsView(subagents({ agents: [subagent()] }), [listedAgent({ label: long, tokenCount: 1 })], NOW)
  const label = view?.card.at(-1)
  expect(label?.isDim).toBe(true)
  expect(label?.text.length).toBeLessThanOrEqual(80)
  expect(label?.text.endsWith('…')).toBe(true)
  expect(label?.text.startsWith('Reading every type the engine exports')).toBe(true)
})

test('lines of agents this process started, or Claude Code lists with a row, name an agent to open', () => {
  const value = subagents({
    agents: [
      subagent({ id: 'earlier', end: 'completed', tookMs: MIN }),
      subagent({ id: 'ended-here', end: 'completed', tookMs: MIN }),
      subagent({ id: 'here' }),
      subagent({ id: 'rowless' }),
    ],
    startedIds: ['ended-here'],
  })
  const list = [listedAgent({ id: 'here', startTime: NOW - 2 * SEC }), listedAgent({ id: 'rowless', hasRow: false, startTime: NOW - SEC })]
  const opened = subagentsView(value, list, NOW)?.card.flatMap(line => (line.openId === undefined ? [] : [line.openId]))
  expect(opened).toEqual(['here', 'ended-here'])
})

test('the pill is drawn again every 5 seconds while an agent is active', () => {
  const value = subagents({ agents: [subagent()] })
  expect(nextRead(value, [listedAgent()], NOW)).toBe(TICK)
  expect(TICK).toBe(5 * SEC)
})

test('the pill is drawn again while an ended agent awaits its end, and not after', () => {
  const value = subagents({ agents: [subagent()], endedAt: { 'agent-1': NOW - 10 * SEC } })
  expect(nextRead(value, [listedAgent({ status: 'completed' })], NOW)).toBe(TICK)
  expect(nextRead(value, [], NOW)).toBe(TICK)
  expect(nextRead(value, [], NOW + 50 * SEC)).toBeNull()
})

test('nothing active and every end held: no redraw', () => {
  const value = subagents({ agents: endedAgents(3), endedAt: { a1: NOW - SEC } })
  expect(nextRead(value, [listedAgent({ id: 'a1', status: 'completed' })], NOW)).toBeNull()
  expect(nextRead(subagents(), [], NOW)).toBeNull()
})
