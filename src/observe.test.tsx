// The mod only observes: every Claude Code event it hooks passes on unchanged,
// and resolves to what the engine beneath it resolved, whatever the store does.
// (Its state.set hooks hear only its own kept values; each block's
// block.test.ts covers its writes.)
import type { On, SessionMeasureInput } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import {
  AUTO_COMPACT_OFF,
  BAND,
  INTERRUPTED,
  START,
  SUMMARY,
  TURN,
  agents,
  autoCompactOn,
  cache,
  cacheEngine,
  commands,
  engine,
  fiveHour,
  forks,
  launchRow,
  limitsOf,
  listedAgent,
  measured,
  measuredWeek,
  notificationRow,
  promptCache,
  reading,
  restoredKept,
  resultOf,
  sevenDay,
  skillAnswerRow,
  skillCallRow,
  slash,
  spawnOf,
  store,
  subagent,
  subagents,
  type CacheWorld,
  type World,
} from './testkit'

/** The session's figures beneath the plugin, which its hooks read. */
function figures(on: On) {
  on('session.usage', () => ({
    value: { startedAt: 0, context: { tokens: 98_420, window: 266_000, percent: 37 }, rateLimits: [] },
  }))
  on('session.id', () => ({ value: 'session-1' }))
}

test('session.start passes on unchanged', async ($, on) => {
  figures(on)
  const heard: unknown[] = []
  on('session.start', (_, e) => {
    heard.push(e)
    return { cwd: '/engine' }
  })

  expect(await $.session.start(START)).toEqual({ cwd: '/engine' })
  expect(heard).toEqual([START])
})

test('turn.complete passes on unchanged, on the main thread and a subagent', async ($, on) => {
  figures(on)
  const heard: unknown[] = []
  on('turn.complete', (_, e) => {
    heard.push(e)
    return { text: `engine: ${e.answer}` }
  })

  const subagent = { ...TURN, turnId: 'turn-2', agentId: 'agent-1' }
  expect(await $.turn.complete(TURN)).toEqual({ text: 'engine: Done.' })
  expect(await $.turn.complete(subagent)).toEqual({ text: 'engine: Done.' })
  expect(heard).toEqual([TURN, subagent])
})

test("a main-thread turn.complete passes on unchanged, Claude Code's usage reporting both windows, none, or rejecting", async ($, on) => {
  const usage = { rateLimits: limitsOf('five_hour', 'seven_day'), isRefused: false }
  on('session.usage', () =>
    usage.isRefused
      ? { deny: 'not now' }
      : { value: { startedAt: 0, context: { tokens: 98_420, window: 266_000, percent: 37 }, rateLimits: usage.rateLimits } },
  )
  on('session.id', () => ({ value: 'session-1' }))
  const heard: unknown[] = []
  on('turn.complete', (_, e) => {
    heard.push(e)
    return { text: `engine: ${e.answer}` }
  })

  const both = TURN
  const none = { ...TURN, turnId: 'turn-3' }
  const refused = { ...TURN, turnId: 'turn-4', reason: 'error' } as const
  expect(await $.turn.complete(both)).toEqual({ text: 'engine: Done.' })
  usage.rateLimits = []
  expect(await $.turn.complete(none)).toEqual({ text: 'engine: Done.' })
  expect(await $.turn.complete(INTERRUPTED)).toEqual({ text: 'engine: ' })
  usage.isRefused = true
  expect(await $.turn.complete(refused)).toEqual({ text: 'engine: Done.' })
  expect(heard).toEqual([both, none, INTERRUPTED, refused])
})

test('session.compact passes on unchanged, whatever it compacts', async ($, on) => {
  figures(on)
  on('state.get', () => ({ value: { value: reading(), version: 1 } }))
  const heard: unknown[] = []
  on('session.compact', (_, e) => {
    heard.push(e)
    return e.trigger === 'auto'
      ? { skip: 'blocked by a hook' }
      : { messages: [SUMMARY], tokensBefore: 512_000, tokensAfter: 16_000 }
  })

  const inputs = [
    { trigger: 'manual', messages: [SUMMARY] },
    { trigger: 'manual', messages: [SUMMARY], agentId: 'agent-1' },
    { trigger: 'precompute', messages: [SUMMARY] },
    { trigger: 'auto', messages: [SUMMARY] },
    { trigger: 'plugin', messages: [SUMMARY] },
  ] as const
  const results = []
  for (const input of inputs) results.push(await $.session.compact(input))

  expect(results).toEqual([
    { messages: [SUMMARY], tokensBefore: 512_000, tokensAfter: 16_000 },
    { messages: [SUMMARY], tokensBefore: 512_000, tokensAfter: 16_000 },
    { messages: [SUMMARY], tokensBefore: 512_000, tokensAfter: 16_000 },
    { skip: 'blocked by a hook' },
    { messages: [SUMMARY], tokensBefore: 512_000, tokensAfter: 16_000 },
  ])
  expect(heard).toEqual([...inputs])
})

/** A model request's response from beneath: none for the step at index 2. */
function response(e: { turnId: string; index: number }) {
  return {
    turnId: e.turnId,
    index: e.index,
    answer: `engine ${e.index}`,
    toolUses: [],
    stopReason: e.index === 2 ? null : ('end_turn' as const),
    usage:
      e.index === 2
        ? null
        : { input_tokens: 2, output_tokens: 40, cache_read_input_tokens: 700, cache_creation_input_tokens: 90, model: 'claude-opus-5-5' },
  }
}

test('turn.step passes on unchanged, on the main thread and a subagent, with a response or none', async ($, on) => {
  figures(on)
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  const heard: unknown[] = []
  on('turn.step', async function* (_, e) {
    heard.push(e)
    return response(e)
  })

  // The context block's hook holds the main thread's response's size (2 + 700 + 90), and nothing else.
  const held: unknown[] = []
  on('state.set', { plugin: 'session-state', key: 'liveSize' }, (_, e, next) => {
    held.push(e.value)
    return next(e)
  })

  const inputs = [
    { turnId: 'turn-1', index: 0, model: 'claude-opus-5-5', messageCount: 3 },
    { turnId: 'turn-1', index: 1, model: 'claude-haiku-5-5', messageCount: 2, agentId: 'agent-1' },
    { turnId: 'turn-1', index: 2, model: 'claude-opus-5-5', messageCount: 5 },
  ]
  const results = []
  for (const input of inputs) results.push(await resultOf($.turn.step(input)))

  expect(results).toEqual(inputs.map(response))
  expect(heard).toEqual(inputs)
  expect(held).toEqual([{ tokens: 792, window: 266_000, percent: 0, turnId: 'turn-1', sessionId: 'session-1' }])
})

test('session.measure passes on unchanged, whatever moved', async ($, on) => {
  figures(on)
  on('ui.invalidate', () => ({ value: undefined }))
  const heard: unknown[] = []
  on('session.measure', (_, e) => {
    heard.push(e)
    return { changed: [...e.changed, 'cost'] }
  })

  const inputs: SessionMeasureInput[] = [
    { context: { window: 266_000 }, rateLimits: [], promptCache: promptCache(), changed: ['promptCache'] },
    { context: { window: 266_000, tokens: 9_000 }, rateLimits: [], changed: ['context'] },
  ]
  const results = []
  for (const input of inputs) results.push(await $.session.measure(input))

  expect(results).toEqual([{ changed: ['promptCache', 'cost'] }, { changed: ['context', 'cost'] }])
  expect(heard).toEqual(inputs)
})

test('session.measure with a 5-hour window passes on unchanged, the store answering or rejecting', async ($, on) => {
  figures(on)
  mock.clock(on, { now: 3_600_000 })
  on('ui.invalidate', () => ({ value: undefined }))
  const held = store(on, { fiveHour: fiveHour({ percentUsed: 20, resetsAt: 7_200_000 }) })
  const heard: unknown[] = []
  on('session.measure', (_, e) => {
    heard.push(e)
    return { changed: [...e.changed, 'cost'] }
  })

  const inputs = [measured(40, 7_200_000), measured(41, 7_200_000), measured(42, 7_200_000), measured(43, 7_200_000)]
  const results = []
  results.push(await $.session.measure(inputs[0]!))
  held.isWriteRefused = true
  results.push(await $.session.measure(inputs[1]!))
  held.isReadRefused = true
  results.push(await $.session.measure(inputs[2]!))
  held.isWriteRefused = false
  held.isReadRefused = false
  held.beforeWrite = () => held.put('fiveHour', fiveHour({ percentUsed: 90, resetsAt: 7_200_000 }))
  results.push(await $.session.measure(inputs[3]!))

  expect(results).toEqual(inputs.map(input => ({ changed: [...input.changed, 'cost'] })))
  expect(heard).toEqual(inputs)
})

test('session.measure with a 7-day window passes on unchanged, whichever unit moved, the store answering or rejecting', async ($, on) => {
  figures(on)
  mock.clock(on, { now: 3_600_000 })
  on('ui.invalidate', () => ({ value: undefined }))
  const resetsAt = 3 * 86_400_000
  const held = store(on, { sevenDay: sevenDay({ percentUsed: 20, resetsAt }) })
  const heard: unknown[] = []
  on('session.measure', (_, e) => {
    heard.push(e)
    return { changed: [...e.changed, 'cost'] }
  })

  const inputs = [
    measuredWeek(40, resetsAt, ['context']),
    measuredWeek(41, resetsAt, ['rateLimits']),
    measuredWeek(42, resetsAt, ['cost']),
    measuredWeek(43, resetsAt, ['promptCache']),
    measuredWeek(44, resetsAt, ['context', 'rateLimits', 'cost', 'promptCache']),
    measuredWeek(45, resetsAt),
    measuredWeek(46, resetsAt),
    measuredWeek(47, resetsAt),
  ]
  const results = []
  for (const input of inputs.slice(0, 5)) results.push(await $.session.measure(input))
  held.isWriteRefused = true
  results.push(await $.session.measure(inputs[5]!))
  held.isReadRefused = true
  results.push(await $.session.measure(inputs[6]!))
  held.isWriteRefused = false
  held.isReadRefused = false
  held.beforeWrite = () => held.put('sevenDay', sevenDay({ percentUsed: 90, resetsAt }))
  results.push(await $.session.measure(inputs[7]!))

  expect(results).toEqual(inputs.map(input => ({ changed: [...input.changed, 'cost'] })))
  expect(heard).toEqual(inputs)
  // Each reached the seven-day block, which wrote all but the refused ones; the last write was lost to another session's.
  expect(held.writes.map(write => [(write.value as { percentUsed: number }).percentUsed, write.isSet])).toEqual([
    [40, true],
    [41, true],
    [42, true],
    [43, true],
    [44, true],
    [47, false],
  ])
})

test('turn.start passes on unchanged, on the main thread and a subagent', async ($, on) => {
  figures(on)
  const clock = mock.clock(on)
  on('ui.invalidate', () => ({ value: undefined }))
  agents(on)
  const heard: unknown[] = []
  on('turn.start', (_, e) => {
    heard.push(e)
    return { turnId: e.turnId }
  })

  const inputs = [
    { text: 'Look around.', turnId: 'turn-1' },
    { text: '', turnId: 'turn-a1', agentId: 'a1' },
  ]
  const results = []
  for (const input of inputs) results.push(await $.turn.start(input))
  await clock.advance(1_000)

  expect(results).toEqual([{ turnId: 'turn-1' }, { turnId: 'turn-a1' }])
  expect(heard).toEqual(inputs)
})

test("an event that leads the mod to write its own values waits for those writes, then passes on unchanged", async ($, on) => {
  const world: World = { context: { tokens: 48_000, window: 266_000 }, sessionId: 'session-1' }
  on('session.usage', () => ({ value: { startedAt: 0, context: world.context, rateLimits: [] } }))
  on('session.id', () => ({ value: 'session-1' }))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  mock.clock(on, { now: 3_600_000 })
  on('ui.invalidate', () => ({ value: undefined }))
  const held = store(on)
  agents(on)
  const written: string[] = []
  on('state.set', { plugin: 'session-state' }, (_, e, next) => {
    written.push(e.key)
    return next(e)
  })
  const heard: unknown[] = []
  on('session.start', (_, e) => {
    heard.push(e)
    return { cwd: '/engine' }
  })
  on('turn.step', async function* (_, e) {
    heard.push(e)
    return response(e)
  })
  on('turn.complete', (_, e) => {
    heard.push(e)
    return { text: `engine: ${e.answer}` }
  })
  on('session.measure', (_, e) => {
    heard.push(e)
    return { changed: [...e.changed, 'cost'] }
  })
  on('agent.spawn', (_, e) => {
    heard.push(e)
    return { model: 'engine-model', agentId: 'a1' }
  })
  on('session.compact', (_, e) => {
    heard.push(e)
    return { messages: [SUMMARY], tokensBefore: 512_000, tokensAfter: 16_000 }
  })

  /** Raises one event, which the engine beneath must hear unchanged: its result and what the mod wrote before it resolved. */
  async function raised<R>(input: unknown, raise: () => Promise<R>) {
    const from = written.length
    const stored = held.writes.length
    const result = await raise()
    expect(heard.at(-1)).toEqual(input)
    return {
      result,
      wrote: [...new Set(written.slice(from))].sort(),
      stored: [...new Set(held.writes.slice(stored).map(write => write.key))].sort(),
    }
  }

  const step = { turnId: 'turn-1', index: 0, model: 'claude-opus-5-5', messageCount: 3 }
  const measurement = measured(40, 7_200_000)
  const spawn = spawnOf('a1')
  const agentTurn = { ...TURN, turnId: 'turn-a1', agentId: 'a1' }
  const compaction = { trigger: 'manual', messages: [SUMMARY] } as const

  expect(await raised(START, () => $.session.start(START))).toEqual({ result: { cwd: '/engine' }, wrote: ['reading'], stored: [] })
  expect(await raised(step, () => resultOf($.turn.step(step)))).toEqual({ result: response(step), wrote: ['cache', 'liveSize'], stored: [] })
  world.context = { tokens: 53_300, window: 266_000 }
  expect(await raised(TURN, () => $.turn.complete(TURN))).toEqual({
    result: { text: 'engine: Done.' },
    wrote: ['liveSize', 'reading', 'windows'],
    stored: [],
  })
  expect(await raised(measurement, () => $.session.measure(measurement))).toEqual({
    result: { changed: ['rateLimits', 'cost'] },
    wrote: ['fiveHour', 'sevenDay'],
    stored: ['fiveHour', 'sevenDay'],
  })
  expect(await raised(spawn, () => $.agent.spawn(spawn))).toEqual({
    result: { model: 'engine-model', agentId: 'a1' },
    wrote: ['subagents'],
    stored: [],
  })
  expect(await raised(agentTurn, () => $.turn.complete(agentTurn))).toEqual({
    result: { text: 'engine: Done.' },
    wrote: ['subagents'],
    stored: [],
  })
  expect(await raised(compaction, () => $.session.compact(compaction))).toEqual({
    result: { messages: [SUMMARY], tokensBefore: 512_000, tokensAfter: 16_000 },
    wrote: ['cache', 'reading'],
    stored: [],
  })
})

test('session.end passes on unchanged, whatever the reason', async ($, on) => {
  figures(on)
  const held = store(on)
  const heard: unknown[] = []
  on('session.end', (_, e) => {
    heard.push(e.reason)
    return { sessionId: 'engine' }
  })

  const reasons = ['clear', 'resume', 'logout', 'prompt_input_exit', 'other', 'unload'] as const
  for (const reason of reasons) {
    held.isReadRefused = reason === 'other'
    held.isWriteRefused = reason === 'other'
    expect(await $.session.end({ reason, sessionId: 'session-1', resume: { id: 'session-1' } })).toEqual({ sessionId: 'engine' })
  }
  expect(heard).toEqual([...reasons])
})

test('command.run passes on unchanged, /model and any other', async ($, on) => {
  figures(on)
  on('ui.invalidate', () => ({ value: undefined }))
  const heard: unknown[] = []
  on('command.run', (_, e) => {
    heard.push(e.command)
    return { text: `engine ran ${e.command}`, context: ['note'] }
  })

  expect(await $.command.run(slash('model', 'claude-sonnet-5-5'))).toEqual({ text: 'engine ran model', context: ['note'] })
  expect(await $.command.run(slash('cost'))).toEqual({ text: 'engine ran cost', context: ['note'] })
  expect(heard).toEqual(['model', 'cost'])
})

test('session.end passes on unchanged', async ($, on) => {
  figures(on)
  const heard: unknown[] = []
  on('session.end', (_, e) => {
    heard.push(e)
    return { sessionId: 'engine' }
  })

  const input = { reason: 'other', sessionId: 'session-1', resume: { id: 'session-1' } } as const
  expect(await $.session.end(input)).toEqual({ sessionId: 'engine' })
  expect(heard).toEqual([input])
})

test('the band above the prompt off the desktop app is what the engine drew', async ($, on) => {
  on('state.get', () => ({ value: { value: reading(), version: 1 } }))
  on('ui.render', { component: 'AbovePrompt' }, ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })

  for (const surface of ['terminal', 'vscode', 'mobile'] as const) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect(await ui.drawn()).toMatchObject({ type: 'Text', children: ['engine'] })
    await ui.unmount()
  }
})

test('over a whole session the mod sends nothing, stores only the 5-hour and 7-day readings and adds nothing the model reads', async ($, on) => {
  // Claude Code reports auto-compact on, then off with /compact listed: each reading asks for the breakdown, the second for the command list too.
  const world: World = { context: { window: 266_000 }, sessionId: 'session-1', compaction: autoCompactOn(213_000) }
  engine(on, world)
  const list = commands(on)
  on('session.compact', (_, e) => ({ messages: e.messages, tokensBefore: 60_000, tokensAfter: 9_000 }))
  on('session.end', (_, e) => ({ sessionId: e.sessionId }))
  const outside: string[] = []
  on('http.fetch', () => {
    outside.push('http.fetch')
    return { deny: 'no network in this test' }
  })
  for (const event of ['fs.read', 'fs.write', 'process.run'] as const) {
    on(event, () => {
      outside.push(event)
      return { deny: 'not in this test' }
    })
  }
  // A keep-warm ping, the mod's only model request, is sent only when asked for.
  on('model.fork', () => {
    outside.push('model.fork')
    return { deny: 'no model request in this test' }
  })
  on('ui.invalidate', () => ({ value: undefined }))
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('turn.step', async function* (_, e) {
    world.promptCache = promptCache({ expiresAt: 3_000_000 })
    return response(e)
  })
  const clock = mock.clock(on)
  const held = store(on)
  const rows = mock.session(on)
  const written: { key: string; lasts: unknown }[] = []
  on('state.set', { plugin: 'session-state' }, (_, e, next) => {
    written.push({ key: e.key, lasts: e.lasts })
    return next(e)
  })

  await $.session.start(START)
  await resultOf($.turn.step({ turnId: 'turn-1', index: 0, model: 'claude-opus-5-5', messageCount: 3 }))
  await $.session.measure({ context: world.context, rateLimits: [], promptCache: world.promptCache, changed: ['promptCache'] })
  await $.session.measure(measured(37, 7_200_000))
  world.context = { tokens: 48_000, window: 266_000 }
  await $.turn.complete(TURN)
  world.context = { tokens: 53_300, window: 266_000 }
  world.compaction = AUTO_COMPACT_OFF
  await $.turn.complete(TURN)
  await $.session.compact({ trigger: 'manual', messages: [SUMMARY] })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.unmount()
  await clock.advance(10 * 60_000)
  await $.session.end({ reason: 'prompt_input_exit', sessionId: 'session-1', resume: { id: 'session-1' } })

  expect(outside).toEqual([])
  // The store holds the 5-hour and 7-day readings alone: each the share, the reset time and when it was read.
  expect([...new Set(held.writes.map(write => write.key))].sort()).toEqual(['fiveHour', 'sevenDay'])
  expect(Object.keys(held.value('fiveHour') as object).sort()).toEqual(['at', 'percentUsed', 'resetsAt'])
  expect(Object.keys(held.value('sevenDay') as object).sort()).toEqual(['at', 'percentUsed', 'resetsAt'])
  // The readings are kept as values, never as a row of the conversation: no
  // row from the mod at all, so none the model reads. (The kit does not list
  // the engine's notices of kept values among the rows.)
  expect(rows.appended().filter(row => row.origin.kind === 'plugin')).toEqual([])
  // The size during a turn was held for the running process alone: never kept with the conversation.
  const live = written.filter(write => write.key === 'liveSize')
  expect(live.length).toBeGreaterThan(0)
  expect(live.every(write => write.lasts === undefined)).toBe(true)
  // So were the windows the replies reported: they describe the running process's account.
  const windows = written.filter(write => write.key === 'windows')
  expect(windows.length).toBeGreaterThan(0)
  expect(windows.every(write => write.lasts === undefined)).toBe(true)
  expect([...new Set(written.filter(write => write.lasts === 'transcript').map(write => write.key))].sort()).toEqual(['cache', 'reading'])
  expect(list.calls).toBe(1)
})

test("the context block's hooks resolve to what the engine beneath resolved, with a breakdown and a command list answering or rejecting", async ($, on) => {
  const world: World = { context: { tokens: 120_000, window: 266_000 }, sessionId: 'session-1', compaction: autoCompactOn(213_000) }
  engine(on, world)
  const list = commands(on)
  on('session.compact', (_, e) => ({ messages: e.messages, tokensBefore: 512_000, tokensAfter: 16_000 }))
  mock.clock(on, { now: 0 })
  on('ui.invalidate', () => ({ value: undefined }))
  on('turn.step', async function* (_, e) {
    return response(e)
  })

  const step = { turnId: 'turn-1', index: 0, model: 'claude-opus-5-5', messageCount: 3 }
  expect(await $.session.start(START)).toEqual({ cwd: START.cwd })
  expect(await resultOf($.turn.step(step))).toEqual(response(step))
  expect(await $.turn.complete(TURN)).toEqual({ text: TURN.answer })
  world.compaction = AUTO_COMPACT_OFF
  expect(await $.turn.complete({ ...TURN, turnId: 'turn-2' })).toEqual({ text: TURN.answer })
  list.isRefused = true
  expect(await $.turn.complete({ ...TURN, turnId: 'turn-3' })).toEqual({ text: TURN.answer })
  world.isSummaryRefused = true
  expect(await $.turn.complete({ ...TURN, turnId: 'turn-4' })).toEqual({ text: TURN.answer })
  expect(await $.turn.complete({ ...TURN, turnId: 'turn-a1', agentId: 'a1' })).toEqual({ text: TURN.answer })
  const compaction = { trigger: 'manual', messages: [SUMMARY] } as const
  expect(await $.session.compact(compaction)).toEqual({ messages: [SUMMARY], tokensBefore: 512_000, tokensAfter: 16_000 })
  expect(list.calls).toBe(2)
})

test('agent.spawn passes on unchanged, whoever starts the agent, the list and the transcript answering or rejecting', async ($, on) => {
  figures(on)
  const clock = mock.clock(on)
  on('ui.invalidate', () => ({ value: undefined }))
  const held = agents(on, [launchRow('a1')])
  held.list = [listedAgent({ id: 'a1' })]
  const heard: unknown[] = []
  on('agent.spawn', (_, e) => {
    heard.push(e)
    return e.description === 'refused' ? { deny: 'not now' } : { model: 'engine-model', agentId: `engine-${e.tool_use_id}` }
  })

  const inputs = [
    spawnOf('a1'),
    spawnOf('child', { parentAgentId: 'a1' }),
    spawnOf('mate', { isTeammate: true }),
    spawnOf('wf', { workflow: { runId: 'wf_1', agentIndex: 1 } }),
    spawnOf('no', { description: 'refused' }),
  ]
  const results = []
  for (const input of inputs) results.push(await $.agent.spawn(input))
  held.isReadRefused = true
  held.isListRefused = true
  results.push(await $.agent.spawn(spawnOf('a2')))
  await clock.advance(10_000)

  expect(results).toEqual([
    { model: 'engine-model', agentId: 'engine-toolu_a1' },
    { model: 'engine-model', agentId: 'engine-toolu_child' },
    { model: 'engine-model', agentId: 'engine-toolu_mate' },
    { model: 'engine-model', agentId: 'engine-toolu_wf' },
    { deny: 'not now' },
    { model: 'engine-model', agentId: 'engine-toolu_a2' },
  ])
  expect(heard).toEqual([...inputs, spawnOf('a2')])
})

test("a subagent's turn.complete passes on unchanged, the list and the transcript answering or rejecting", async ($, on) => {
  figures(on)
  const clock = mock.clock(on)
  on('ui.invalidate', () => ({ value: undefined }))
  const held = agents(on, [launchRow('a1')])
  const heard: unknown[] = []
  on('turn.complete', (_, e) => {
    heard.push(e)
    return { text: `engine: ${e.answer}` }
  })

  const first = { ...TURN, turnId: 'turn-a1', agentId: 'a1' }
  const second = { ...TURN, turnId: 'turn-a2', agentId: 'a2' }
  expect(await $.turn.complete(first)).toEqual({ text: 'engine: Done.' })
  await clock.advance(0)
  held.isReadRefused = true
  held.isListRefused = true
  expect(await $.turn.complete(second)).toEqual({ text: 'engine: Done.' })
  await clock.advance(0)
  expect(heard).toEqual([first, second])
})

test("a press on an agent's open button only switches the view and adds nothing to the conversation", async ($, on) => {
  figures(on)
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  mock.clock(on, { now: 60_000 })
  on('ui.invalidate', () => ({ value: undefined }))
  const held = agents(on, [launchRow('a1')])
  held.list = [listedAgent({ id: 'a1' })]
  on('state.get', { plugin: 'session-state', key: 'subagents' }, () => ({
    value: { value: subagents({ agents: [subagent({ id: 'a1' })], hasSpawned: true }), version: 1 },
  }))
  const calls: string[] = []
  on('ui.view', (_, e) => {
    calls.push(`ui.view ${e.agentId}`)
    return { value: {} }
  })
  on('command.run', (_, e) => {
    calls.push(`command.run ${e.command}`)
    return { text: '' }
  })
  const rows = mock.session(on)

  // Drawn again and not pressed: nothing happens beyond the drawing.
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.drawn()
  await ui.drawn()
  expect(calls).toEqual([])

  await ui.press({ key: 'open:a1' })
  await ui.unmount()
  expect(calls).toEqual(['ui.view a1'])
  expect(rows.appended()).toEqual([])
})

test('the transcript the subagents block reads goes nowhere: not to the store, the conversation or the network', async ($, on) => {
  figures(on)
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  const clock = mock.clock(on)
  on('ui.invalidate', () => ({ value: undefined }))
  const outside: string[] = []
  for (const event of ['http.fetch', 'fs.read', 'fs.write', 'process.run'] as const) {
    on(event, () => {
      outside.push(event)
      return { deny: 'not in this test' }
    })
  }
  const held = store(on)
  const rows = mock.session(on)
  const transcript = agents(on, [launchRow('a1'), notificationRow('a1', 'completed', 40_000, 9_000)])
  const kept: unknown[] = []
  on('state.set', { plugin: 'session-state', key: 'subagents' }, (_, e, next) => {
    kept.push(e.lasts)
    return next(e)
  })
  on('agent.spawn', (_, e) => ({ model: 'claude-haiku-5-5', agentId: e.tool_use_id.replace(/^toolu_/, '') }))
  on('turn.complete', (_, e) => ({ text: e.answer }))

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.drawn()
  await clock.advance(0)
  transcript.add(launchRow('a2'))
  transcript.list = [listedAgent({ id: 'a2' })]
  await $.agent.spawn(spawnOf('a2'))
  await clock.advance(1_000)
  await $.turn.complete({ ...TURN, turnId: 'turn-a2', agentId: 'a2' })
  await clock.advance(0)
  await ui.drawn()
  await ui.unmount()

  expect(transcript.reads.length).toBeGreaterThan(1)
  expect(outside).toEqual([])
  expect(held.writes).toEqual([])
  expect(kept.length).toBeGreaterThan(0)
  expect(kept.every(lasts => lasts === undefined)).toBe(true)
  expect(rows.appended()).toEqual([])
})

// ---- The skills block

test("prompt.submit passes on unchanged: the person's message, a command, one over a turn, a notice, a dropped one", async ($, on) => {
  figures(on)
  const clock = mock.clock(on)
  on('ui.invalidate', () => ({ value: undefined }))
  const held = agents(on, [skillCallRow('toolu_a', 'a'), skillAnswerRow('toolu_a', 'a')])
  const heard: unknown[] = []
  on('prompt.submit', (_, e) => {
    heard.push(e)
    return e.text === 'drop me' ? { drop: 'engine says no' } : { text: `engine: ${e.text}`, origin: e.origin }
  })

  const inputs = [
    { text: 'hello', origin: { kind: 'composer' as const }, wait: false },
    { text: '/openspec-explore a pill', origin: { kind: 'composer' as const }, wait: false, command: { name: 'openspec-explore', args: 'a pill' } },
    { text: 'during the turn', origin: { kind: 'composer' as const }, wait: false, turnId: 'turn-1' },
    { text: '<task-notification></task-notification>', origin: { kind: 'task-notification' as const }, wait: false },
    { text: 'from my phone', origin: { kind: 'bridge' as const }, wait: false },
    { text: 'drop me', origin: { kind: 'composer' as const }, wait: false },
  ]
  const results = []
  for (const input of inputs) results.push(await $.prompt.submit(input))
  await clock.advance(1_000)
  held.isReadRefused = true
  results.push(await $.prompt.submit(inputs[0]!))
  await clock.advance(1_000)

  expect(results).toEqual([
    ...inputs.slice(0, 5).map(input => ({ text: `engine: ${input.text}`, origin: input.origin })),
    { drop: 'engine says no' },
    { text: 'engine: hello', origin: { kind: 'composer' } },
  ])
  expect(heard).toEqual([...inputs, inputs[0]])
})

test("skill.prompt passes a skill's text on unchanged and resolves to what the engine resolved", async ($, on) => {
  figures(on)
  const clock = mock.clock(on)
  on('ui.invalidate', () => ({ value: undefined }))
  const held = agents(on)
  const heard: unknown[] = []
  on('skill.prompt', (_, e) => {
    heard.push(e.text)
    return { text: `engine read ${e.text.length} characters` }
  })

  const text = 'Base directory for this skill: /skills/probe-user\n\nReply with one line.'
  expect(await $.skill.prompt({ skill: 'probe-user', text, frontmatter: {}, source: 'userSettings', path: '/skills/probe-user/SKILL.md' })).toEqual({
    text: `engine read ${text.length} characters`,
  })
  held.isReadRefused = true
  expect(await $.skill.prompt({ skill: 'hookify:help', text, frontmatter: {}, source: 'plugin', pluginName: 'hookify' })).toEqual({
    text: `engine read ${text.length} characters`,
  })
  await clock.advance(1_000)
  expect(heard).toEqual([text, text])
})

test("a Skill tool.call passes on unchanged: the main conversation's or an agent's, loaded, forked, failed or refused", async ($, on) => {
  figures(on)
  const clock = mock.clock(on)
  on('ui.invalidate', () => ({ value: undefined }))
  const held = agents(on)
  const heard: unknown[] = []
  on('tool.call', { tool: 'Skill' }, (_, e) => {
    heard.push(e.tool_use_id)
    if (e.skill === 'refused') return { deny: 'engine says no' }
    if (e.skill === 'broken') return { result: { success: false, commandName: e.skill }, text: 'engine: no such skill', isError: true }
    if (e.skill === 'forked') {
      return { result: { success: true, commandName: e.skill, status: 'forked' as const, agentId: 'af1', result: 'done' }, text: 'engine: forked' }
    }
    return { result: { success: true, commandName: e.skill }, text: `engine: ${e.skill}` }
  })

  expect(await $.tool.call({ tool: 'Skill', tool_use_id: 'toolu_1', skill: 'plugin-authoring' })).toEqual({
    result: { success: true, commandName: 'plugin-authoring' },
    text: 'engine: plugin-authoring',
  })
  expect(await $.tool.call({ tool: 'Skill', tool_use_id: 'toolu_2', skill: 'probe-user', agentId: 'a1' })).toEqual({
    result: { success: true, commandName: 'probe-user' },
    text: 'engine: probe-user',
  })
  expect(await $.tool.call({ tool: 'Skill', tool_use_id: 'toolu_3', skill: 'forked' })).toMatchObject({ text: 'engine: forked' })
  expect(await $.tool.call({ tool: 'Skill', tool_use_id: 'toolu_4', skill: 'broken' })).toMatchObject({ isError: true })
  expect(await $.tool.call({ tool: 'Skill', tool_use_id: 'toolu_5', skill: 'refused' })).toEqual({ deny: 'engine says no' })
  held.isReadRefused = true
  expect(await $.tool.call({ tool: 'Skill', tool_use_id: 'toolu_6', skill: 'again' })).toEqual({
    result: { success: true, commandName: 'again' },
    text: 'engine: again',
  })
  await clock.advance(1_000)
  expect(heard).toEqual(['toolu_1', 'toolu_2', 'toolu_3', 'toolu_4', 'toolu_5', 'toolu_6'])
})

test('the transcript the skills block reads goes nowhere: not to the store, the conversation or the network', async ($, on) => {
  figures(on)
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  const clock = mock.clock(on)
  on('ui.invalidate', () => ({ value: undefined }))
  const outside: string[] = []
  for (const event of ['http.fetch', 'fs.read', 'fs.write', 'process.run'] as const) {
    on(event, () => {
      outside.push(event)
      return { deny: 'not in this test' }
    })
  }
  const held = store(on)
  const rows = mock.session(on)
  const transcript = agents(on, [skillCallRow('toolu_a', 'a'), skillAnswerRow('toolu_a', 'a')])
  const kept: unknown[] = []
  on('state.set', { plugin: 'session-state', key: 'skills' }, (_, e, next) => {
    kept.push(e.lasts)
    return next(e)
  })
  on('prompt.submit', (_, e) => ({ text: e.text }))
  on('tool.call', { tool: 'Skill' }, (_, e) => ({ result: { success: true, commandName: e.skill }, text: `Launching skill: ${e.skill}` }))
  on('skill.prompt', (_, e) => ({ text: e.text }))

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.drawn()
  await clock.advance(0)
  await $.prompt.submit({ text: 'Build it.', origin: { kind: 'composer' }, wait: false })
  transcript.add(skillCallRow('toolu_b', 'b'), skillAnswerRow('toolu_b', 'b'))
  await $.tool.call({ tool: 'Skill', tool_use_id: 'toolu_b', skill: 'b' })
  await $.skill.prompt({ skill: 'b', text: 'Do b.', frontmatter: {}, source: 'projectSettings' })
  await clock.advance(1_000)
  await ui.drawn()
  await ui.unmount()

  expect(transcript.reads.length).toBeGreaterThan(1)
  expect(outside).toEqual([])
  expect(held.writes).toEqual([])
  expect(kept.length).toBeGreaterThan(0)
  expect(kept.every(lasts => lasts === undefined)).toBe(true)
  expect(rows.appended()).toEqual([])
})

// ---- Keeping the cache warm

/** A session whose kept conversation has replied, with a 1-hour cache expiring in 50 minutes and the fork stand-in. */
function warmable(on: On) {
  const world: CacheWorld = { promptCache: promptCache({ expiresAt: 3_000_000 }), model: 'claude-opus-5-5', sessionId: 'session-1' }
  cacheEngine(on, world)
  const clock = mock.clock(on)
  on('ui.invalidate', () => ({ value: undefined }))
  restoredKept(on, cache())
  const fork = forks(on, { world, clock })
  const outside: string[] = []
  for (const event of ['http.fetch', 'fs.read', 'fs.write', 'process.run'] as const) {
    on(event, () => {
      outside.push(event)
      return { deny: 'not in this test' }
    })
  }
  return { world, clock, fork, outside, rows: mock.session(on) }
}

test('a press on 8h sends nothing until a ping is due, and neither adds anything the model reads', async ($, on) => {
  const { clock, fork, outside, rows } = warmable(on)

  // Drawn again and not pressed: nothing happens beyond the drawing.
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.drawn()
  await ui.drawn()
  await clock.advance(39 * 60_000)
  expect(fork.calls).toEqual([])

  await ui.press({ key: 'warm-8h' })
  await ui.unmount()
  expect(fork.calls).toEqual([])
  expect(rows.appended()).toEqual([])

  // Due 10 minutes before the expiry: one ping through Claude Code's own fork, and nothing else leaves the mod.
  await clock.set(3_000_000 - 10 * 60_000)
  expect(fork.calls).toHaveLength(1)
  expect(outside).toEqual([])
  expect(rows.appended()).toEqual([])
})

test('work that goes on after the press: a press on 2h sends pings only within the 2 hours, none after its end', async ($, on) => {
  const { clock, fork, outside, rows } = warmable(on)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.drawn()
  await ui.press({ key: 'warm-2h' })
  await ui.unmount()

  // Pings 10 minutes before each expiry, at 40 and 90 minutes; the next would fall at 140, after the 120 the window lasts.
  await clock.set(2 * 3_600_000)
  expect(fork.calls).toHaveLength(2)
  await clock.advance(8 * 3_600_000)
  expect(fork.calls).toHaveLength(2)
  expect(outside).toEqual([])
  expect(rows.appended()).toEqual([])
})

test('pings stop with stop: none goes out after it', async ($, on) => {
  const { clock, fork } = warmable(on)
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.drawn()
  await ui.press({ key: 'warm-8h' })
  await clock.set(3_000_000 - 10 * 60_000)
  expect(fork.calls).toHaveLength(1)
  await ui.drawn()
  await ui.press({ key: 'warm-stop' })
  await ui.unmount()
  await clock.advance(8 * 3_600_000)
  expect(fork.calls).toHaveLength(1)
})

test("while warming, the cache block's hooks still resolve to what the engine beneath resolved", async ($, on) => {
  const { world, clock } = warmable(on)
  on('session.measure', (_, e) => ({ changed: [...e.changed] }))
  on('session.compact', (_, e) => ({ messages: e.messages, tokensBefore: 60_000, tokensAfter: 9_000 }))
  on('command.run', (_, e) => ({ text: `engine ran /${e.command}` }))
  on('turn.step', async function* (_, e) {
    return response(e)
  })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.drawn()
  await ui.press({ key: 'warm-8h' })
  await ui.unmount()

  const measure: SessionMeasureInput = { context: { window: 1_000_000 }, rateLimits: [], promptCache: world.promptCache, changed: ['promptCache'] }
  expect(await $.session.measure(measure)).toEqual({ changed: ['promptCache'] })
  expect(await $.command.run(slash('model', 'claude-sonnet-5-5'))).toEqual({ text: 'engine ran /model' })
  expect(await resultOf($.turn.step({ turnId: 'turn-2', index: 0, model: 'claude-opus-5-5', messageCount: 3 }))).toEqual(
    response({ turnId: 'turn-2', index: 0 }),
  )
  expect(await $.session.compact({ trigger: 'manual', messages: [SUMMARY] })).toEqual({
    messages: [SUMMARY],
    tokensBefore: 60_000,
    tokensAfter: 9_000,
  })
  expect(await $.session.end({ reason: 'prompt_input_exit', sessionId: 'session-1', resume: { id: 'session-1' } })).toEqual({
    sessionId: 'session-1',
  })
  await clock.advance(60_000)
})
