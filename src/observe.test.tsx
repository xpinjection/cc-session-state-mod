// The mod only observes: every Claude Code event it hooks passes on unchanged,
// and resolves to what the engine beneath it resolved, whatever the store does.
// (Its state.set hooks hear only its own kept values; each block's
// block.test.ts covers its writes.)
import type { On, SessionMeasureInput } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import {
  BAND,
  START,
  SUMMARY,
  TURN,
  engine,
  fiveHour,
  measured,
  promptCache,
  reading,
  resultOf,
  slash,
  store,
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

  const inputs = [
    { turnId: 'turn-1', index: 0, model: 'claude-opus-5-5', messageCount: 3 },
    { turnId: 'turn-1', index: 1, model: 'claude-haiku-5-5', messageCount: 2, agentId: 'agent-1' },
    { turnId: 'turn-1', index: 2, model: 'claude-opus-5-5', messageCount: 5 },
  ]
  const results = []
  for (const input of inputs) results.push(await resultOf($.turn.step(input)))

  expect(results).toEqual(inputs.map(response))
  expect(heard).toEqual(inputs)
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

test('over a whole session the mod sends nothing, stores only the 5-hour reading and adds nothing the model reads', async ($, on) => {
  const world: World = { context: { window: 266_000 }, sessionId: 'session-1' }
  engine(on, world)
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
  on('ui.invalidate', () => ({ value: undefined }))
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('turn.step', async function* (_, e) {
    world.promptCache = promptCache({ expiresAt: 3_000_000 })
    return response(e)
  })
  mock.clock(on)
  const held = store(on)
  const rows = mock.session(on)

  await $.session.start(START)
  await resultOf($.turn.step({ turnId: 'turn-1', index: 0, model: 'claude-opus-5-5', messageCount: 3 }))
  await $.session.measure({ context: world.context, rateLimits: [], promptCache: world.promptCache, changed: ['promptCache'] })
  await $.session.measure(measured(37, 7_200_000))
  world.context = { tokens: 48_000, window: 266_000 }
  await $.turn.complete(TURN)
  world.context = { tokens: 53_300, window: 266_000 }
  await $.turn.complete(TURN)
  await $.session.compact({ trigger: 'manual', messages: [SUMMARY] })
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.unmount()
  await $.session.end({ reason: 'prompt_input_exit', sessionId: 'session-1', resume: { id: 'session-1' } })

  expect(outside).toEqual([])
  // The store holds the 5-hour reading alone: the share, the reset time and when it was read.
  expect(held.writes.map(write => write.key)).toEqual(['fiveHour'])
  expect(Object.keys(held.value('fiveHour') as object).sort()).toEqual(['at', 'percentUsed', 'resetsAt'])
  // The reading is kept as a notice with no text, never as a row the model reads.
  const fromMod = rows.appended().filter(row => row.origin.kind === 'plugin')
  expect(fromMod.filter(row => row.message.type === 'user')).toEqual([])
})
