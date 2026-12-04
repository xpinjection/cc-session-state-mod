// The mod only observes: every Claude Code event it hooks passes on unchanged,
// and resolves to what the engine beneath it resolved. (Its state.set hook
// hears only its own kept value; block.test.ts covers its writes.)
import type { On } from 'claude-code'
import { expect, test } from 'claude-code/testing'

import { BAND, START, SUMMARY, TURN, reading } from './testkit'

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
  ] as const
  const results = []
  for (const input of inputs) results.push(await $.session.compact(input))

  expect(results).toEqual([
    { messages: [SUMMARY], tokensBefore: 512_000, tokensAfter: 16_000 },
    { messages: [SUMMARY], tokensBefore: 512_000, tokensAfter: 16_000 },
    { messages: [SUMMARY], tokensBefore: 512_000, tokensAfter: 16_000 },
    { skip: 'blocked by a hook' },
  ])
  expect(heard).toEqual([...inputs])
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
