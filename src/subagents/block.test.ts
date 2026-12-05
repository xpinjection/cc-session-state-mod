// The subagents block reads the main conversation's agents from its transcript
// through Claude Code, again in each new process, and holds what it read as a
// session value written without `lasts`. Its hooks note agents starting and
// ending, and pass every event on as it resolved.
import { expect, test } from 'claude-code/testing'

import {
  INTERRUPTED,
  TURN,
  launchRow,
  listedAgent,
  notificationRow,
  spawnOf,
  subagentsSession,
  subagentsShown,
  textRow,
} from '../testkit'

const SEC = 1_000

/** The rows of a conversation that started agents `ids` and saw each end. */
function ranAndEnded(...ids: string[]) {
  return ids.flatMap(id => [launchRow(id), notificationRow(id, 'completed', 40_000, 9_000)])
}

test("the session value's writes carry no lasts: it is read again in each new process", async ($, on) => {
  const session = subagentsSession($, on, [textRow('user', 'Look around.'), launchRow('a1')])
  await session.draw()
  await session.advance(0)
  await session.spawn(spawnOf('a2'))
  await session.agentTurn('a2')

  expect(session.values.length).toBeGreaterThan(0)
  expect(session.values.map(write => write.lasts)).toEqual(session.values.map(() => undefined))
})

test('the first read in a process reads the newest 4096 rows, and later reads only what follows', async ($, on) => {
  const session = subagentsSession($, on, ranAndEnded('a1', 'a2'))
  await session.draw()
  expect(session.held.reads).toEqual([])
  await session.advance(0)
  session.held.add(launchRow('a3'))
  await session.spawn(spawnOf('a3'))
  await session.advance(SEC)

  expect(session.held.reads).toEqual([{ last: 4096 }, { after: 'row-4' }])
  expect(session.value()?.agents.map(agent => agent.id)).toEqual(['a1', 'a2', 'a3'])
})

test('a rewind is a new process that counts the agents of the conversation it restored', async ($, on) => {
  // Rewound to a point before the third agent started.
  const session = subagentsSession($, on, [textRow('user', 'Look around.'), ...ranAndEnded('a1', 'a2'), textRow('user', 'hi')])
  await session.draw()
  await session.advance(0)

  expect((await subagentsShown($))?.texts).toEqual(['2'])
})

test('a branch from after two agents started counts those two', async ($, on) => {
  const session = subagentsSession($, on, [textRow('user', 'Look around.'), launchRow('a1'), launchRow('a2')])
  await session.draw()
  await session.advance(0)

  expect((await subagentsShown($))?.texts).toEqual(['2'])
})

test('a resumed conversation that ran five agents shows 5, each as the transcript holds it', async ($, on) => {
  const session = subagentsSession($, on, ranAndEnded('a1', 'a2', 'a3', 'a4', 'a5'))
  await session.draw()
  await session.advance(0)
  const shown = await subagentsShown($)

  expect(shown?.texts).toEqual(['5'])
  expect(shown?.card[0]?.text).toBe('5 subagents')
  expect(shown?.card.filter(line => line.text === 'Explore · Haiku 5.5 · took 9 s · 40k')).toHaveLength(5)
})

test('a compaction in a running process still counts the five agents read before it', async ($, on) => {
  const session = subagentsSession($, on, ranAndEnded('a1', 'a2', 'a3', 'a4', 'a5'))
  await session.draw()
  await session.advance(0)

  // The compaction leaves the earlier rows behind: an after read from them is
  // denied, and the full read holds the summary and what follows.
  for (const row of session.held.rows) session.held.gone.add(row.uuid ?? '')
  session.held.rows.splice(0, session.held.rows.length)
  session.held.add(textRow('user', 'This session is being continued from a previous conversation.'), launchRow('a6'))
  await session.spawn(spawnOf('a6'))
  await session.advance(SEC)

  expect(session.held.reads).toEqual([{ last: 4096 }, { after: 'row-10' }, { last: 4096 }])
  expect((await subagentsShown($))?.texts).toEqual(['6'])
})

test('after a compaction and a restart, only the agents started since the compaction count', async ($, on) => {
  const session = subagentsSession($, on, [
    textRow('user', 'This session is being continued from a previous conversation.'),
    ...ranAndEnded('a6', 'a7'),
  ])
  await session.draw()
  await session.advance(0)

  expect((await subagentsShown($))?.texts).toEqual(['2'])
})

test('a new process that cannot read the transcript counts the running agent Claude Code lists', async ($, on) => {
  const session = subagentsSession($, on, ranAndEnded('a1', 'a2', 'a3', 'a4'))
  session.held.isReadRefused = true
  await session.draw()
  await session.advance(0)
  expect(session.value()).toMatchObject({ agents: [], isRead: false })

  session.held.add(launchRow('a5'))
  session.held.list = [listedAgent({ id: 'a5' })]
  await session.spawn(spawnOf('a5'))
  await session.advance(SEC)

  expect((await subagentsShown($))?.texts).toEqual(['1', '· 1 active'])
})

test('once that agent ends and the transcript can be read, the pill counts all five', async ($, on) => {
  const session = subagentsSession($, on, ranAndEnded('a1', 'a2', 'a3', 'a4'))
  session.held.isReadRefused = true
  await session.draw()
  await session.advance(0)
  session.held.add(launchRow('a5'))
  session.held.list = [listedAgent({ id: 'a5' })]
  await session.spawn(spawnOf('a5'))
  await session.advance(SEC)

  session.held.isReadRefused = false
  session.held.list = [listedAgent({ id: 'a5', status: 'completed', tokenCount: 41_000 })]
  session.held.add(notificationRow('a5', 'completed', 41_000, 6_000))
  await session.agentTurn('a5')
  await session.advance(0)

  expect(session.value()?.isRead).toBe(true)
  expect((await subagentsShown($))?.texts).toEqual(['5'])
})

test('a spawn by the main conversation marks the session, notes its agent and reads on a second later', async ($, on) => {
  const session = subagentsSession($, on, [textRow('user', 'Look around.')])
  await session.draw()
  await session.advance(0)
  session.held.add(launchRow('a1'))

  await session.spawn(spawnOf('a1'))
  expect(session.value()).toMatchObject({ hasSpawned: true, startedIds: ['a1'] })
  await session.advance(SEC - 1)
  expect(session.held.reads).toHaveLength(1)
  await session.advance(1)
  expect(session.held.reads).toEqual([{ last: 4096 }, { after: 'row-1' }])
})

test("a spawn under an agent, a teammate's and a workflow's do not mark the session", async ($, on) => {
  const session = subagentsSession($, on, [textRow('user', 'Look around.')])
  await session.draw()
  await session.advance(0)

  await session.spawn(spawnOf('child', { parentAgentId: 'a1' }))
  await session.spawn(spawnOf('mate', { isTeammate: true }))
  await session.spawn(spawnOf('wf', { workflow: { runId: 'wf_1', agentIndex: 1 } }))
  await session.advance(SEC)

  expect(session.values.some(write => write.value?.hasSpawned === true)).toBe(false)
  expect(session.values.some(write => (write.value?.startedIds ?? []).length > 0)).toBe(false)
  expect(await subagentsShown($)).toBeNull()
})

test('the timer notes each main-conversation agent the list shows as one this process can open', async ($, on) => {
  const session = subagentsSession($, on, [textRow('user', 'Look around.'), launchRow('p1')])
  session.held.list = [
    listedAgent({ id: 'p1', spawnedBy: 'other-mod' }),
    listedAgent({ id: 'child', parentId: 'p1' }),
    listedAgent({ id: 'mate', kind: 'in_process_teammate', status: 'idle' }),
  ]
  await session.draw()
  await session.advance(0)

  expect(session.value()?.startedIds).toEqual(['p1'])
})

test('after a restart, the agents read from the transcript have no open button', async ($, on) => {
  const session = subagentsSession($, on, ranAndEnded('a1', 'a2'))
  await session.draw()
  await session.advance(0)

  expect(session.value()?.startedIds).toEqual([])
  const shown = await subagentsShown($)
  expect(shown?.texts).toEqual(['2'])
  expect(shown?.card.filter(line => line.button !== undefined)).toEqual([])
})

test('a spawn the engine refuses does not mark the session', async ($, on) => {
  const session = subagentsSession($, on, [textRow('user', 'Look around.')])
  await session.draw()
  await session.advance(0)
  session.isSpawnRefused = true

  expect(await session.spawn(spawnOf('a1'))).toEqual({ deny: 'no agents here' })
  expect(session.values.some(write => write.value?.hasSpawned === true)).toBe(false)
})

test("an agent's turn notes when it ended and reads on at once", async ($, on) => {
  const session = subagentsSession($, on, [textRow('user', 'Look around.'), launchRow('a1')], 50 * SEC)
  await session.draw()
  await session.advance(0)
  session.held.add(notificationRow('a1', 'completed', 40_000, 9_000))

  await session.agentTurn('a1')
  expect(session.value()?.endedAt).toEqual({ a1: 50 * SEC })
  expect(session.held.reads).toHaveLength(1)
  await session.advance(0)
  expect(session.held.reads).toEqual([{ last: 4096 }, { after: 'row-2' }])
  expect(session.value()?.agents[0]?.end).toBe('completed')
})

test("the main thread's turn does not reach the block", async ($, on) => {
  const session = subagentsSession($, on, [textRow('user', 'Look around.')])
  await session.draw()
  await session.advance(0)
  const writes = session.values.length

  expect(await $.turn.complete(TURN)).toEqual({ text: 'Done.' })
  expect(await $.turn.complete(INTERRUPTED)).toEqual({ text: '' })
  await session.advance(10 * SEC)
  expect(session.values).toHaveLength(writes)
  expect(session.held.reads).toHaveLength(1)
})

test('each hook resolves to what the engine resolved, whether the list and the transcript answer or reject', async ($, on) => {
  const session = subagentsSession($, on, [textRow('user', 'Look around.')])
  session.held.list = [listedAgent({ id: 'a1' })]

  expect(await session.spawn(spawnOf('a1'))).toEqual({ model: 'claude-haiku-5-5', agentId: 'a1' })
  expect(await session.agentTurn('a1')).toEqual({ text: 'Done.' })
  await session.advance(SEC)

  session.held.isReadRefused = true
  session.held.isListRefused = true
  expect(await session.spawn(spawnOf('a2'))).toEqual({ model: 'claude-haiku-5-5', agentId: 'a2' })
  expect(await session.agentTurn('a2')).toEqual({ text: 'Done.' })
  await session.advance(SEC)
})
