// The subagents pill follows agents starting and ending, and moves on its own
// every 5 seconds while one is active: each drawing sets one timer, which reads
// the transcript on, folds in what the list shows of the ended agents, and
// redraws.
import { expect, test } from 'claude-code/testing'

import {
  forkedCommandAgent,
  launchRow,
  listedAgent,
  notificationRow,
  spawnOf,
  subagentsSession,
  subagentsShown,
  textRow,
} from '../testkit'

const SEC = 1_000
const MIN = 60 * SEC

/** Noon on 5 December 2026. */
const NOW = Date.UTC(2026, 11, 5, 12, 0)

/** The rows of a conversation that started agents `ids` and saw each end. */
function ranAndEnded(...ids: string[]) {
  return ids.flatMap(id => [launchRow(id), notificationRow(id, 'completed', 40_000, 9_000)])
}

test('the first drawing in a new process reads the transcript at once', async ($, on) => {
  const session = subagentsSession($, on, ranAndEnded('a1', 'a2'), NOW)
  expect(await subagentsShown($)).toBeNull()
  expect(session.held.reads).toEqual([])

  await session.advance(0)
  expect(session.held.reads).toEqual([{ last: 4096 }])
  expect(session.redraws).toEqual([NOW])
  expect((await subagentsShown($))?.texts).toEqual(['2'])
})

test('when the main conversation starts another agent, 3 becomes 4 · 1 active', async ($, on) => {
  const session = subagentsSession($, on, ranAndEnded('a1', 'a2', 'a3'), NOW)
  await session.draw()
  await session.advance(0)
  expect((await subagentsShown($))?.texts).toEqual(['3'])

  session.held.add(launchRow('a4'))
  session.held.list = [listedAgent({ id: 'a4', startTime: NOW })]
  await session.spawn(spawnOf('a4'))
  await session.advance(SEC)

  expect(session.redraws).toEqual([NOW, NOW + SEC])
  expect((await subagentsShown($))?.texts).toEqual(['4', '· 1 active'])
})

test('when the main conversation starts its first agent, the hidden pill shows 1 · 1 active', async ($, on) => {
  const session = subagentsSession($, on, [textRow('user', 'Look around.')], NOW)
  await session.draw()
  await session.advance(0)
  expect(await subagentsShown($)).toBeNull()
  expect(session.redraws).toEqual([])

  // Listed at once; its launch row has not reached the transcript yet.
  session.held.list = [listedAgent({ id: 'a1', startTime: NOW })]
  await session.spawn(spawnOf('a1'))
  await session.advance(SEC)

  expect(session.redraws).toEqual([NOW + SEC])
  expect((await subagentsShown($))?.texts).toEqual(['1', '· 1 active'])
})

test('an agent started from the main conversation with no Agent call counts while Claude Code lists it', async ($, on) => {
  const session = subagentsSession($, on, [textRow('user', 'Look around.')], NOW)
  await session.draw()
  await session.advance(0)
  expect(await subagentsShown($)).toBeNull()

  // A plugin starts it: listed, and no Agent call ever reaches the transcript.
  session.held.list = [listedAgent({ id: 'p1', description: 'A task of a plugin', startTime: NOW })]
  await session.spawn(spawnOf('p1', { description: 'A task of a plugin' }))
  await session.advance(SEC)
  expect(session.redraws).toEqual([NOW + SEC])
  expect((await subagentsShown($))?.texts).toEqual(['1', '· 1 active'])

  session.held.list = []
  await session.advance(5 * SEC)
  expect(session.held.rows.flatMap(row => row.toolUses)).toEqual([])
  expect(await subagentsShown($)).toBeNull()
})

test("a command's agent, forked with no spawn and no Agent call, shows the hidden pill as 1 · 1 active a second after its turn starts", async ($, on) => {
  const session = subagentsSession($, on, [textRow('user', 'Review this.')], NOW)
  await session.draw()
  await session.advance(0)
  expect(await subagentsShown($)).toBeNull()
  expect(session.redraws).toEqual([])

  const forked = forkedCommandAgent({ startTime: NOW })
  session.held.list = [forked]
  await session.agentTurnStart(forked.id)
  await session.advance(SEC - 1)
  expect(session.redraws).toEqual([])
  await session.advance(1)

  expect(session.redraws).toEqual([NOW + SEC])
  expect((await subagentsShown($))?.texts).toEqual(['1', '· 1 active'])
})

/** A session whose main conversation's plugin started agent `p1` at noon, with no Agent call: drawn as `1 · 1 active`. */
async function pluginAgent($: Parameters<typeof subagentsShown>[0], session: ReturnType<typeof subagentsSession>) {
  await session.draw()
  await session.advance(0)
  session.held.list = [listedAgent({ id: 'p1', description: 'A task of a plugin', startTime: NOW })]
  await session.spawn(spawnOf('p1', { description: 'A task of a plugin' }))
  await session.advance(SEC)
  expect((await subagentsShown($))?.texts).toEqual(['1', '· 1 active'])
}

test('when an agent with no Agent call ends while the session is idle, the next tick turns 1 · 1 active into 1', async ($, on) => {
  const session = subagentsSession($, on, [textRow('user', 'Look around.')], NOW)
  await pluginAgent($, session)
  expect(session.redraws).toEqual([NOW + SEC])

  // Its end reaches no hook: the list shows it completed.
  session.held.list = [listedAgent({ id: 'p1', description: 'A task of a plugin', status: 'completed', startTime: NOW, tokenCount: 30_000 })]
  await session.advance(5 * SEC)

  expect(session.redraws).toEqual([NOW + SEC, NOW + 6 * SEC])
  expect((await subagentsShown($))?.texts).toEqual(['1'])
})

test('when Claude Code stops listing an ended agent with no Agent call, the next tick turns 2 into 1 and the reads stop', async ($, on) => {
  const session = subagentsSession($, on, ranAndEnded('a1'), NOW)
  session.held.list = [listedAgent({ id: 'p1', description: 'A task of a plugin', status: 'completed', startTime: NOW - 20 * SEC, tokenCount: 30_000 })]
  await session.draw()
  await session.advance(0)
  expect((await subagentsShown($))?.texts).toEqual(['2'])
  expect(session.redraws).toEqual([NOW])

  session.held.list = []
  await session.advance(5 * SEC)
  expect(session.redraws).toEqual([NOW, NOW + 5 * SEC])
  expect((await subagentsShown($))?.texts).toEqual(['1'])

  const reads = session.held.reads.length
  await session.advance(10 * MIN)
  expect(session.held.reads).toHaveLength(reads)
  expect(session.redraws).toEqual([NOW, NOW + 5 * SEC])
})

test('when that agent ends, 4 · 1 active becomes 4', async ($, on) => {
  const session = subagentsSession($, on, [...ranAndEnded('a1', 'a2', 'a3'), launchRow('a4')], NOW)
  session.held.list = [listedAgent({ id: 'a4', startTime: NOW - 10 * SEC })]
  await session.draw()
  await session.advance(0)
  expect((await subagentsShown($))?.texts).toEqual(['4', '· 1 active'])
  expect(session.redraws).toEqual([NOW])

  // Two seconds on, its last turn ends: a redraw at once.
  await session.advance(2 * SEC)
  session.held.list = [listedAgent({ id: 'a4', status: 'completed', startTime: NOW - 10 * SEC, tokenCount: 41_000 })]
  await session.agentTurn('a4')
  await session.advance(0)

  expect(session.redraws).toEqual([NOW, NOW + 2 * SEC])
  expect((await subagentsShown($))?.texts).toEqual(['4'])
})

test('when the list shows that agent stopped, with no turn ending, the next 5-second tick turns 4 · 1 active into 4', async ($, on) => {
  const session = subagentsSession($, on, [...ranAndEnded('a1', 'a2', 'a3'), launchRow('a4')], NOW)
  session.held.list = [listedAgent({ id: 'a4', startTime: NOW - 10 * SEC })]
  await session.draw()
  await session.advance(0)
  expect((await subagentsShown($))?.texts).toEqual(['4', '· 1 active'])
  expect(session.redraws).toEqual([NOW])

  session.held.list = [listedAgent({ id: 'a4', status: 'killed', startTime: NOW - 10 * SEC, tokenCount: 41_000 })]
  await session.advance(5 * SEC - 1)
  expect(session.redraws).toEqual([NOW])
  await session.advance(1)

  expect(session.redraws).toEqual([NOW, NOW + 5 * SEC])
  expect((await subagentsShown($))?.texts).toEqual(['4'])
})

test('while an agent is active, 5 seconds on its 55 s reads 1 min', async ($, on) => {
  const session = subagentsSession($, on, [textRow('user', 'Look around.'), launchRow('a1')], NOW)
  session.held.list = [listedAgent({ id: 'a1', startTime: NOW - 55 * SEC, tokenCount: 38_000 })]
  await session.draw()
  await session.advance(0)
  expect((await subagentsShown($))?.card[1]?.text).toBe('Explore · Haiku 5.5 · ● 55 s · 38k (19%)')

  await session.advance(5 * SEC)
  expect(session.redraws).toEqual([NOW, NOW + 5 * SEC])
  expect((await subagentsShown($))?.card[1]?.text).toBe('Explore · Haiku 5.5 · ● 1 min · 38k (19%)')
})

test('an agent that ended during a main turn keeps its time, context size and open button once Claude Code drops it', async ($, on) => {
  const session = subagentsSession($, on, [textRow('user', 'Look around.'), launchRow('a1')], NOW)
  session.held.list = [listedAgent({ id: 'a1', startTime: NOW, tokenCount: 30_000 })]
  await session.draw()
  await session.advance(0)

  // It ends 8 seconds in. Its notification waits as a queued command, which
  // the transcript read does not return.
  await session.advance(8 * SEC)
  session.held.list = [listedAgent({ id: 'a1', status: 'completed', startTime: NOW, tokenCount: 49_567 })]
  await session.agentTurn('a1')
  await session.advance(0)
  expect(session.value()?.agents[0]).toMatchObject({ end: 'completed', tookMs: 8 * SEC, tokens: 49_567 })

  // Half a minute on, Claude Code no longer lists it.
  session.held.list = []
  await session.advance(30 * SEC)
  const line = (await subagentsShown($))?.card[1]
  expect(line?.text).toBe('Explore · Haiku 5.5 · ✓ 8 s · 49.6k')
  expect(line?.buttons).toEqual([{ key: 'open:a1', label: 'open', isDim: true }])
})

test('a notification read after the fold leaves the same figures', async ($, on) => {
  const session = subagentsSession($, on, [textRow('user', 'Look around.'), launchRow('a1')], NOW)
  session.held.list = [listedAgent({ id: 'a1', startTime: NOW, tokenCount: 30_000 })]
  await session.draw()
  await session.advance(8 * SEC)
  session.held.list = [listedAgent({ id: 'a1', status: 'completed', startTime: NOW, tokenCount: 49_567 })]
  await session.agentTurn('a1')
  await session.advance(0)
  const folded = (await subagentsShown($))?.card[1]?.text

  session.held.add(notificationRow('a1', 'completed', 49_567, 8_012))
  session.held.list = []
  session.held.add(launchRow('a2'))
  await session.spawn(spawnOf('a2'))
  await session.advance(SEC)

  expect(session.value()?.agents[0]).toMatchObject({ end: 'completed', tookMs: 8_012, tokens: 49_567 })
  expect((await subagentsShown($))?.card.map(line => line.text)).toContain(folded)
})

test('with nothing active and every end held, no timer runs', async ($, on) => {
  const session = subagentsSession($, on, ranAndEnded('a1', 'a2'), NOW)
  await session.draw()
  await session.advance(0)
  await session.draw()

  await session.advance(10 * MIN)
  expect(session.held.reads).toEqual([{ last: 4096 }])
  expect(session.redraws).toEqual([NOW])
})

test('a session with no agent reads once and runs no timer after', async ($, on) => {
  const session = subagentsSession($, on, [textRow('user', 'hi'), textRow('assistant', 'Hello.')], NOW)
  await session.draw()
  await session.advance(0)
  await session.draw()

  await session.advance(10 * MIN)
  expect(session.held.reads).toEqual([{ last: 4096 }])
  expect(session.redraws).toEqual([])
  expect(await subagentsShown($)).toBeNull()
})
