import type { SessionMessage } from 'claude-code'
import { expect, test } from 'claude-code/testing'

import { launchRow, listedAgent, notificationRow, subagent, teammateRow, textRow } from '../testkit'
import { applyRows, foldListed, notificationsOf } from './transcript'

/** A foreground Agent call that ran to completion, shaped as in transcript `82ad51ab…`. */
const FOREGROUND: SessionMessage = {
  role: 'assistant',
  text: '',
  toolUses: [
    {
      tool_use_id: 'toolu_01GyAiRSLtxExwnhFtdwPaP9',
      tool: 'Agent',
      input: { description: 'Fetch reference gauge SVG code', subagent_type: 'web-fetch', prompt: 'Fetch it.' },
      agentId: 'af41e61fea8932b3d',
      durationMs: 61_385,
      result: {
        status: 'completed',
        agentId: 'af41e61fea8932b3d',
        agentType: 'web-fetch',
        handback: 'send',
        resolvedModel: 'claude-haiku-5-5',
        totalDurationMs: 61_385,
        totalTokens: 64_655,
        totalToolUseCount: 3,
        canContinueAgent: true,
      },
      text: 'Source: the page.',
    },
  ],
}

test('a completed foreground record gives the type, model, time and tokens', () => {
  expect(applyRows([], [textRow('user', 'Fetch the gauge.'), FOREGROUND])).toEqual([
    {
      id: 'af41e61fea8932b3d',
      type: 'web-fetch',
      description: 'Fetch reference gauge SVG code',
      model: 'claude-haiku-5-5',
      end: 'completed',
      tookMs: 61_385,
      tokens: 64_655,
    },
  ])
})

test('a background launch has no end until its notification', () => {
  const launched = applyRows([], [launchRow('a1', { description: 'List files under src/context' })])
  expect(launched).toEqual([
    subagent({ id: 'a1', description: 'List files under src/context', end: null, tookMs: null, tokens: null }),
  ])

  const ended = applyRows(launched, [notificationRow('a1', 'completed', 38_166, 5_282)])
  expect(ended).toEqual([
    subagent({ id: 'a1', description: 'List files under src/context', end: 'completed', tookMs: 5_282, tokens: 38_166 }),
  ])
})

test('a failed notification reads as failed, a killed one as stopped', () => {
  const rows = [launchRow('a1'), launchRow('a2'), notificationRow('a1', 'failed', 900, 2_000), notificationRow('a2', 'killed', 1_200, 150_000)]
  expect(applyRows([], rows).map(agent => [agent.id, agent.end, agent.tookMs])).toEqual([
    ['a1', 'failed', 2_000],
    ['a2', 'stopped', 150_000],
  ])
})

test('a notification that does not parse changes nothing', () => {
  const rows = [
    launchRow('a1'),
    textRow('user', '<task-notification><task-id>a1</task-id><status>wandering</status></task-notification>'),
    textRow('user', '<task-notification><status>completed</status></task-notification>'),
    textRow('user', '<task-notification><task-id>a1</task-id>'),
  ]
  expect(applyRows([], rows)).toEqual([subagent({ id: 'a1', description: 'Task of a1' })])
})

test('a notification whose figures do not read keeps its end and leaves the figures out', () => {
  const row = textRow(
    'user',
    '<task-notification><task-id>a1</task-id><status>completed</status><usage><subagent_tokens>many</subagent_tokens><duration_ms>-4</duration_ms></usage></task-notification>',
  )
  expect(notificationsOf(row.text)).toEqual([{ id: 'a1', end: { end: 'completed', tookMs: null, tokens: null } }])
})

test('a notification for an id no Agent call names is ignored', () => {
  expect(applyRows([], [launchRow('a1'), notificationRow('elsewhere', 'completed', 500, 900)])).toEqual([
    subagent({ id: 'a1', description: 'Task of a1' }),
  ])
})

test('when an agent notifies again, the last notification wins', () => {
  const rows = [launchRow('a1'), notificationRow('a1', 'completed', 40_000, 8_000), notificationRow('a1', 'completed', 58_315, 11_309)]
  expect(applyRows([], rows)).toEqual([subagent({ id: 'a1', description: 'Task of a1', end: 'completed', tookMs: 11_309, tokens: 58_315 })])
})

test('two notifications in one row each end their agent', () => {
  const both = textRow('user', `${notificationRow('a1', 'completed', 1, 2).text}\n${notificationRow('a2', 'failed', 3, 4).text}`)
  expect(applyRows([], [launchRow('a1'), launchRow('a2'), both]).map(agent => agent.end)).toEqual(['completed', 'failed'])
})

test('a refused call and a remote launch start no agent and are not counted', () => {
  const refused: SessionMessage = {
    role: 'assistant',
    text: '',
    toolUses: [{ tool_use_id: 'toolu_r', tool: 'Agent', input: { description: 'Refused', subagent_type: 'Explore' }, isError: true, text: 'Denied.' }],
  }
  const remote: SessionMessage = {
    role: 'assistant',
    text: '',
    toolUses: [
      {
        tool_use_id: 'toolu_m',
        tool: 'Agent',
        input: { description: 'Remote', subagent_type: 'general-purpose' },
        result: { status: 'remote_launched', taskId: 'task-9' },
      },
    ],
  }
  expect(applyRows([], [refused, remote])).toEqual([])
})

test('an Agent call that started a teammate starts no subagent', () => {
  expect(applyRows([], [teammateRow('t1')])).toEqual([])
  expect(applyRows([], [teammateRow('t1'), launchRow('a1')]).map(record => record.id)).toEqual(['a1'])
})

test('an Agent call that errored after starting reads as failed', () => {
  const failed: SessionMessage = {
    role: 'assistant',
    text: '',
    toolUses: [
      {
        tool_use_id: 'toolu_f',
        tool: 'Agent',
        input: { description: 'Crash', subagent_type: 'Explore' },
        agentId: 'a1',
        isError: true,
        result: 'Agent failed: the API refused the request.',
        text: 'Agent failed.',
      },
    ],
  }
  expect(applyRows([], [failed])).toEqual([subagent({ id: 'a1', description: 'Crash', model: null, end: 'failed' })])
})

test('a call with no type given reads as general-purpose', () => {
  const plain: SessionMessage = {
    role: 'assistant',
    text: '',
    toolUses: [{ tool_use_id: 'toolu_p', tool: 'Agent', input: { description: 'Plain' }, agentId: 'a1', result: { status: 'async_launched', agentId: 'a1' } }],
  }
  expect(applyRows([], [plain])[0]?.type).toBe('general-purpose')
})

test('other tools are not agents', () => {
  const read: SessionMessage = {
    role: 'assistant',
    text: '',
    toolUses: [{ tool_use_id: 'toolu_x', tool: 'Read', input: { file_path: 'a.ts' }, result: { type: 'text' } }],
  }
  expect(applyRows([], [read])).toEqual([])
})

test('agents keep the order they started in, two from one response included', () => {
  const two: SessionMessage = { role: 'assistant', text: '', toolUses: [...launchRow('a2').toolUses, ...launchRow('a3').toolUses] }
  const rows = [launchRow('a1'), notificationRow('a1', 'completed', 1, 1), two, launchRow('a4')]
  expect(applyRows([], rows).map(agent => agent.id)).toEqual(['a1', 'a2', 'a3', 'a4'])
})

test('a merge after a full read keeps the agents only the session value still holds', () => {
  // Five agents ran before a compaction; the full read after it holds the
  // summary, then a sixth agent's call.
  const held = ['a1', 'a2', 'a3', 'a4', 'a5'].map(id => subagent({ id, end: 'completed', tookMs: 1_000, tokens: 40_000 }))
  const afterCompaction = [textRow('user', 'This session is being continued from a previous conversation.'), launchRow('a6')]

  expect(applyRows(held, afterCompaction).map(agent => agent.id)).toEqual(['a1', 'a2', 'a3', 'a4', 'a5', 'a6'])
})

test('a merge keeps an end the rows do not give', () => {
  // The end came from the list's fold; the call read again gives none.
  const held = [subagent({ id: 'a1', description: 'Task of a1', end: 'completed', tookMs: 9_000, tokens: 41_000 })]
  expect(applyRows(held, [launchRow('a1')])).toEqual(held)
})

test('ended agents the list shows are folded in: end, time from endedAt, last tokens', () => {
  const held = [subagent({ id: 'a1' }), subagent({ id: 'a2' }), subagent({ id: 'a3' })]
  const list = [
    listedAgent({ id: 'a1', status: 'completed', startTime: 1_000, tokenCount: 49_567 }),
    listedAgent({ id: 'a2', status: 'failed', startTime: 2_000, tokenCount: 3_000 }),
    listedAgent({ id: 'a3', status: 'killed', startTime: 3_000, tokenCount: 7_000 }),
  ]
  const endedAt = { a1: 9_409, a2: 4_500, a3: 153_000 }

  expect(foldListed(held, list, endedAt)).toEqual([
    subagent({ id: 'a1', end: 'completed', tookMs: 8_409, tokens: 49_567 }),
    subagent({ id: 'a2', end: 'failed', tookMs: 2_500, tokens: 3_000 }),
    subagent({ id: 'a3', end: 'stopped', tookMs: 150_000, tokens: 7_000 }),
  ])
})

test('a fold keeps what it cannot read: no endedAt keeps the time, a 0 token count the tokens', () => {
  const held = [subagent({ id: 'a1', tookMs: 5_282, tokens: 38_166 })]
  const list = [listedAgent({ id: 'a1', status: 'completed', tokenCount: 0 })]
  expect(foldListed(held, list, {})).toEqual([subagent({ id: 'a1', end: 'completed', tookMs: 5_282, tokens: 38_166 })])
})

test('a fold leaves active and unlisted agents alone', () => {
  const held = [subagent({ id: 'a1' }), subagent({ id: 'a2' }), subagent({ id: 'a3', end: 'completed', tookMs: 1, tokens: 2 })]
  const list = [
    listedAgent({ id: 'a1', status: 'running', tokenCount: 30_000 }),
    listedAgent({ id: 'a2', status: 'waiting', tokenCount: 40_000 }),
  ]
  expect(foldListed(held, list, { a1: 5, a2: 6 })).toEqual(held)
})
