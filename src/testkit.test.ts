// The test kit's store stand-in, checked against what the engine's store does.
// A test's own hooks make no calls on `$`, so the plugin's own store calls
// drive it: each measurement with a 5-hour window reads the store versioned
// and writes it under a condition. Each holds the 5-hour window alone, so the
// seven-day block writes nothing here. The other stand-ins are driven the
// same way, through the blocks' own reads and calls.
import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import {
  AUTO_COMPACT_OFF,
  BAND,
  TURN,
  autoCompactOn,
  cache,
  cacheEngine,
  cacheShown,
  commands,
  engine,
  fiveHourOnly,
  forks,
  launchRow,
  limitsOf,
  listedAgent,
  localCommandRow,
  localOutputRow,
  plainCommandRow,
  skillAnswerRow,
  skillCallRow,
  skillsSession,
  typedSkillRow,
  measured,
  notificationRow,
  promptCache,
  restoredKept,
  store,
  subagentsSession,
  subagentsShown,
  textRow,
  type CacheWorld,
  type World,
} from './testkit'

const HOUR = 3_600_000

/** Answers what a measurement and the clock need beneath the plugin. */
function measuring(on: On) {
  on('session.measure', (_, e) => ({ changed: e.changed }))
  on('ui.invalidate', () => ({ value: undefined }))
  return mock.clock(on, { now: HOUR })
}

test('the store stand-in starts with what it is seeded with, at version 1', async ($, on) => {
  measuring(on)
  const held = store(on, { fiveHour: { percentUsed: 50, resetsAt: 2 * HOUR, at: 0 } })

  // A lower share of the same window: what is stored stays, unwritten.
  await $.session.measure(fiveHourOnly(measured(40, 2 * HOUR)))
  expect(held.version('fiveHour')).toBe(1)
  expect(held.value('fiveHour')).toEqual({ percentUsed: 50, resetsAt: 2 * HOUR, at: 0 })
  expect(held.writes).toEqual([])
})

test('each write moves the version on', async ($, on) => {
  measuring(on)
  const held = store(on)

  await $.session.measure(fiveHourOnly(measured(40, 2 * HOUR)))
  expect(held.version('fiveHour')).toBe(1)
  await $.session.measure(fiveHourOnly(measured(41, 2 * HOUR)))
  expect(held.version('fiveHour')).toBe(2)
  expect(held.writes.map(write => [write.ifVersion, write.isSet])).toEqual([
    [0, true],
    [1, true],
  ])
})

test('a write at a stale version is not set', async ($, on) => {
  measuring(on)
  const held = store(on, { fiveHour: { percentUsed: 20, resetsAt: 2 * HOUR, at: 0 } })
  held.beforeWrite = () => held.put('fiveHour', { percentUsed: 30, resetsAt: 2 * HOUR, at: 1 })

  await $.session.measure(fiveHourOnly(measured(40, 2 * HOUR)))
  expect(held.writes.map(write => [write.ifVersion, write.isSet])).toEqual([
    [1, false],
    [2, true],
  ])
  expect(held.version('fiveHour')).toBe(3)
})

test('the switches make reads or writes reject, writing nothing', async ($, on) => {
  measuring(on)
  const held = store(on, { fiveHour: { percentUsed: 20, resetsAt: 2 * HOUR, at: 0 } })

  held.isWriteRefused = true
  await $.session.measure(fiveHourOnly(measured(40, 2 * HOUR)))
  held.isWriteRefused = false
  held.isReadRefused = true
  await $.session.measure(fiveHourOnly(measured(41, 2 * HOUR)))

  expect(held.writes).toEqual([])
  expect(held.version('fiveHour')).toBe(1)
  expect(held.value('fiveHour')).toEqual({ percentUsed: 20, resetsAt: 2 * HOUR, at: 0 })
})

test('values read back as JSON, as the store keeps them', async ($, on) => {
  measuring(on)
  const held = store(on, { other: { at: 1, dropped: undefined } })

  expect(held.value('other')).toEqual({ at: 1 })
  const read = held.value('other') as Record<string, unknown>
  read.at = 2
  expect(held.value('other')).toEqual({ at: 1 })
})

// The transcript and agent list stand-ins. A test's `$` has no
// `session.messages` or `agent.list`, so the subagents block's own reads drive
// them: its first read at once after the first drawing, and a read at once
// after an agent's turn.

test('a full read gives each row its uuid, and an after read only the newer rows', async ($, on) => {
  const session = subagentsSession($, on, [textRow('user', 'Look around.'), launchRow('a1')])
  await session.draw()
  await session.advance(0)

  expect(session.held.reads).toEqual([{ last: 4096 }])
  expect(session.value()).toMatchObject({ lastRow: 'row-2', isRead: true })
  expect(session.value()?.agents.map(agent => agent.id)).toEqual(['a1'])

  session.held.add(notificationRow('a1', 'completed', 40_000, 8_000), launchRow('a2'))
  await session.agentTurn('a1')
  await session.advance(0)

  expect(session.held.reads).toEqual([{ last: 4096 }, { after: 'row-2' }])
  expect(session.value()?.lastRow).toBe('row-4')
  expect(session.value()?.agents.map(agent => [agent.id, agent.end])).toEqual([
    ['a1', 'completed'],
    ['a2', null],
  ])
})

test('an after read from a row that is gone answers a deny, and the block reads in full', async ($, on) => {
  const session = subagentsSession($, on, [textRow('user', 'Look around.'), launchRow('a1')])
  await session.draw()
  await session.advance(0)

  session.held.gone.add('row-2')
  session.held.add(launchRow('a2'))
  await session.agentTurn('a1')
  await session.advance(0)

  expect(session.held.reads).toEqual([{ last: 4096 }, { after: 'row-2' }, { last: 4096 }])
  expect(session.value()?.agents.map(agent => agent.id)).toEqual(['a1', 'a2'])
})

test('the switches make transcript reads and the agent list reject', async ($, on) => {
  const session = subagentsSession($, on, [textRow('user', 'Look around.'), launchRow('a1')])
  session.held.list = [listedAgent({ id: 'a1' })]
  session.held.isReadRefused = true
  session.held.isListRefused = true
  await session.draw()
  await session.advance(0)

  expect(session.value()).toMatchObject({ agents: [], isRead: false })

  session.held.isReadRefused = false
  await session.agentTurn('a1')
  await session.advance(0)

  expect(session.value()).toMatchObject({ isRead: true })
  // The list rejects, so the agent it would show running reads as ended.
  expect((await subagentsShown($))?.texts).toEqual(['1'])
})

// The fork stand-in, driven by the cache block's own pings: a press on the
// cache card's `8h` while the cache is near its expiry pings at once.

/** A session near its cache's expiry, with a replied conversation kept, and the fork stand-in. */
function nearExpiry(on: On) {
  const world: CacheWorld = { promptCache: promptCache({ expiresAt: 5 * 60_000 }), model: 'claude-opus-5-5', sessionId: 'session-1' }
  cacheEngine(on, world)
  const clock = mock.clock(on)
  on('ui.invalidate', () => ({ value: undefined }))
  restoredKept(on, cache())
  return { world, clock, fork: forks(on, { world, clock }) }
}

/** Presses the cache card's button `key`. */
async function pressCard($: Parameters<typeof cacheShown>[0], key: string) {
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.drawn()
  await ui.press({ key })
  await ui.unmount()
}

test('the fork stand-in answers each call with the next queued answer, then its default, recording each request', async ($, on) => {
  const { clock, fork } = nearExpiry(on)
  fork.queue = [{ kind: 'api-error', status: 529 }]

  await pressCard($, 'warm-8h')
  await clock.settle()
  expect(fork.calls).toHaveLength(1)
  // The 529 is retried a minute later and gets the default: answered, reading 741,000.
  await clock.advance(60_000)
  expect(fork.calls).toHaveLength(2)
  expect(fork.calls.every(call => typeof call.prompt === 'string' && call.effort === undefined)).toBe(true)
  expect((await cacheShown($))?.card.slice(-2)).toEqual(['1 ping read 741k', 'Restart from now'])
})

test('a fork that read the cache moves the expiry as Claude Code does; one that read nothing does not', async ($, on) => {
  const { world, clock, fork } = nearExpiry(on)
  await clock.set(60_000)
  await pressCard($, 'warm-8h')
  await clock.settle()
  expect(world.promptCache?.expiresAt).toBe(60_000 + HOUR)

  await pressCard($, 'warm-stop')
  world.promptCache = promptCache({ expiresAt: 5 * 60_000 })
  fork.answer = { kind: 'answered', read: 0, write: 741_000 }
  await pressCard($, 'warm-8h')
  await clock.settle()
  expect(world.promptCache?.expiresAt).toBe(5 * 60_000)
  expect((await cacheShown($))?.card.at(-1)).toBe('Warming stopped: the cache was already gone')
})

test('the fork stand-in holds calls until released, and a reject answer makes the call reject', async ($, on) => {
  const { clock, fork } = nearExpiry(on)
  fork.isHeld = true
  fork.answer = { kind: 'reject' }
  await pressCard($, 'warm-8h')
  await clock.advance(30_000)
  expect(fork.calls).toHaveLength(1)
  expect((await cacheShown($))?.card.slice(-2)).toEqual(['No ping yet', 'Restart from now'])

  fork.release()
  await clock.settle()
  expect((await cacheShown($))?.card.at(-1)).toBe('Warming stopped: the ping failed')
})

test('the fork stand-in gives an empty reply and nothing to fork as Claude Code does', async ($, on) => {
  const { clock, fork } = nearExpiry(on)
  fork.queue = [{ kind: 'empty-reply', read: 741_000, write: 0 }, { kind: 'nothing-to-fork' }]
  await pressCard($, 'warm-8h')
  await clock.settle()
  expect((await cacheShown($))?.card.slice(-2)).toEqual(['1 ping read 741k', 'Restart from now'])
  // The empty reply renewed the cache: the next ping is due 10 minutes before the new expiry.
  await clock.set(50 * 60_000)
  expect(fork.calls).toHaveLength(2)
  expect((await cacheShown($))?.card.at(-1)).toBe('Warming stopped: nothing to fork until the turn ends')
})

// The engine stand-in's rate limits, driven by the windows hook's own read of
// Claude Code's usage after each main-thread reply.

test('the engine stand-in reports the rate limits its world holds, none when not given', async ($, on) => {
  const world: World = { context: { tokens: 48_000, window: 266_000 }, sessionId: 'session-1' }
  engine(on, world)
  const values: unknown[] = []
  on('state.set', { plugin: 'session-state', key: 'windows' }, (_, e, next) => {
    values.push(e.value)
    return next(e)
  })

  await $.turn.complete(TURN)
  world.rateLimits = limitsOf('five_hour', 'seven_day', 'spend_limit')
  await $.turn.complete({ ...TURN, turnId: 'turn-2' })

  expect(values).toEqual([
    { fiveHour: false, sevenDay: false },
    { fiveHour: true, sevenDay: true },
  ])
})

// The breakdown and command list stand-ins (adapt-context-to-compaction),
// driven by the context block's own reads at each main-thread turn's end.

/** Records the compaction state of each reading the context block keeps; null when none is known. */
function keptCompaction(on: On) {
  const states: unknown[] = []
  on('state.set', { plugin: 'session-state', key: 'reading' }, (_, e, next) => {
    states.push(e.value?.compaction ?? null)
    return next(e)
  })
  return states
}

test('the engine stand-in gives a summary breakdown when its world has one, the plain answer without, and rejects on its switch', async ($, on) => {
  const world: World = { context: { tokens: 130_000, window: 266_000 }, sessionId: 'session-1', usageCalls: [] }
  engine(on, world)
  commands(on)
  const states = keptCompaction(on)

  await $.turn.complete(TURN)
  world.compaction = autoCompactOn(213_000)
  await $.turn.complete({ ...TURN, turnId: 'turn-2' })
  world.isSummaryRefused = true
  await $.turn.complete({ ...TURN, turnId: 'turn-3' })

  expect(states).toEqual([null, { mode: 'auto', at: 213_000 }, null])
  expect(world.usageCalls).toContain('summary')
  expect(world.usageCalls).toContain(null)
})

test('the command list stand-in lists /compact or not, rejects on its switch, and counts the calls', async ($, on) => {
  const world: World = { context: { tokens: 130_000, window: 266_000 }, sessionId: 'session-1', compaction: AUTO_COMPACT_OFF }
  engine(on, world)
  const list = commands(on)
  const states = keptCompaction(on)

  await $.turn.complete(TURN)
  list.hasCompact = false
  await $.turn.complete({ ...TURN, turnId: 'turn-2' })
  list.isRefused = true
  await $.turn.complete({ ...TURN, turnId: 'turn-3' })

  expect(states).toEqual([{ mode: 'manual' }, { mode: 'off' }, { mode: 'manual' }])
  expect(list.calls).toBe(3)
})

test("the skill rows read back through the skills block's own reads as the Findings record them", async ($, on) => {
  const session = skillsSession($, on, [
    typedSkillRow('openspec-explore', 'add a pill'),
    textRow('assistant', 'Exploring.'),
    skillCallRow('toolu_1', 'plugin-dev:plugin-structure', { args: 'second' }),
    skillAnswerRow('toolu_1', 'plugin-dev:plugin-structure'),
    localCommandRow('model', 'sonnet'),
    localOutputRow('Set model to `sonnet (claude-sonnet-5-5)`'),
    plainCommandRow('probe-fork'),
    skillCallRow('toolu_2', 'probe-fork', { answer: 'forked' }),
    skillAnswerRow('toolu_2', 'probe-fork', 'forked'),
    skillCallRow('toolu_3', 'nope', { answer: 'error' }),
    skillCallRow('toolu_4', 'claude-api', { answer: 'unanswered' }),
  ])
  await session.draw()
  await session.advance(0)

  expect(session.held.reads).toEqual([{ last: 4096 }])
  expect(session.value()?.loads).toEqual([
    { id: 'row-1', name: 'openspec-explore' },
    { id: 'toolu_1', name: 'plugin-dev:plugin-structure' },
  ])
  expect(session.value()?.pending).toEqual([{ id: 'toolu_4', name: 'claude-api' }])
  expect(session.value()?.lastRow).toBe('row-11')
})

test("a typed skill reaches the hooks in Claude Code's order: its prompt expanded while the message enters, its row in the transcript", async ($, on) => {
  const session = skillsSession($, on)
  await session.draw()
  await session.advance(0)

  const result = await session.type('/probe-user hello', { skill: { source: 'userSettings', path: '/home/.claude/skills/probe-user/SKILL.md' } })
  expect(result).toEqual({ text: '/probe-user hello' })
  expect(session.submitted).toEqual(['/probe-user hello'])
  expect(session.expanded).toEqual(['Base directory for this skill: /skills/probe-user\n\nDo what probe-user says.'])
  expect(session.held.rows.at(-1)?.text).toBe(
    '<command-message>probe-user</command-message>\n<command-name>/probe-user</command-name>\n<command-args>hello</command-args>',
  )
  expect(session.value()?.active).toEqual(['probe-user'])
  expect(session.value()?.origins).toEqual({ 'probe-user': { source: 'userSettings', plugin: null } })
})

test('a message the engine drops enters nothing and expands no skill', async ($, on) => {
  const session = skillsSession($, on)
  session.dropReason = 'not now'
  expect(await session.type('/probe-user', { skill: {} })).toEqual({ drop: 'not now' })
  expect(session.expanded).toEqual([])
  expect(session.held.rows).toEqual([])
})

test('a Skill call enters the transcript unanswered, then answered with the row carrying its answer, late on its switch', async ($, on) => {
  const session = skillsSession($, on)
  expect(await session.callSkill('toolu_1', 'probe-user', { args: 'second', isAnswerLate: true })).toEqual({
    result: { success: true, commandName: 'probe-user' },
    text: 'Launching skill: probe-user',
  })
  expect(session.expanded).toHaveLength(1)
  expect(session.held.rows.map(row => row.toolUses[0]?.result)).toEqual([undefined])

  session.landAnswer('toolu_1')
  expect(session.held.rows.map(row => row.uuid)).toEqual(['row-1', 'row-2'])
  expect(session.held.rows[0]?.toolUses[0]?.result).toEqual({ success: true, commandName: 'probe-user' })
  expect(session.held.rows[1]?.toolResults?.[0]?.tool_use_id).toBe('toolu_1')
})

test("the Skill call stand-in answers a fork, an error and a refusal as Claude Code does; an agent's call leaves no row", async ($, on) => {
  const session = skillsSession($, on)
  expect(await session.callSkill('toolu_1', 'probe-fork', { answer: 'forked' })).toMatchObject({ result: { status: 'forked' } })
  expect(await session.callSkill('toolu_2', 'nope', { answer: 'error' })).toMatchObject({ isError: true })
  expect(await session.callSkill('toolu_3', 'x', { answer: 'denied' })).toEqual({ deny: 'Permission to use Skill has been denied.' })
  const rowsBefore = session.held.rows.length
  await session.callSkill('toolu_4', 'probe-user', { agentId: 'a1' })
  expect(session.held.rows).toHaveLength(rowsBefore)
  expect(session.expanded).toHaveLength(2)
})
