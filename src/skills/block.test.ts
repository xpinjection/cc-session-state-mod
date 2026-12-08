// The skills block reads the main conversation's skill loads from its
// transcript through Claude Code, again in each new process, and holds what
// it read, with the skills active in the current turn, as a session value
// written without `lasts`. Its hooks note loads and the person's messages, and
// pass every event on as it resolved.
import type { SessionMessage } from 'claude-code'
import { expect, test } from 'claude-code/testing'

import { TURN, skillAnswerRow, skillCallRow, skillsSession, skillsShown, textRow, typedSkillRow } from '../testkit'

const SEC = 1_000

/** The rows of a conversation that loaded skills `names`, each by a Skill call answered as loaded. */
function loaded(...names: string[]): SessionMessage[] {
  return names.flatMap(name => [skillCallRow(`toolu_${name}`, name), skillAnswerRow(`toolu_${name}`, name)])
}

/** What the pill's parts read, or null while it is hidden. */
async function pill($: Parameters<typeof skillsShown>[0]) {
  return (await skillsShown($))?.texts ?? null
}

// The session value

test("the session value's writes carry no lasts: it is read again in each new process", async ($, on) => {
  const session = skillsSession($, on, loaded('a'))
  await session.draw()
  await session.advance(0)
  await session.type('hello')
  await session.callSkill('toolu_b', 'b')
  await session.advance(SEC)

  expect(session.values.length).toBeGreaterThan(2)
  expect(session.values.map(write => write.lasts)).toEqual(session.values.map(() => undefined))
})

// Transcript reads

test('the first read in a process reads the newest 4096 rows, and later reads only what follows', async ($, on) => {
  const session = skillsSession($, on, loaded('a', 'b'))
  await session.draw()
  expect(session.held.reads).toEqual([])
  await session.advance(0)
  await session.callSkill('toolu_c', 'c')
  await session.advance(SEC)

  expect(session.held.reads).toEqual([{ last: 4096 }, { after: 'row-4' }])
  expect(session.value()?.loads.map(load => load.name)).toEqual(['a', 'b', 'c'])
})

test('a read from a row that is gone is answered by a full read, merged by load id', async ($, on) => {
  const session = skillsSession($, on, loaded('a', 'b'))
  await session.draw()
  await session.advance(0)
  session.held.gone.add('row-4')
  await session.callSkill('toolu_c', 'c')
  await session.advance(SEC)

  expect(session.held.reads).toEqual([{ last: 4096 }, { after: 'row-4' }, { last: 4096 }])
  expect(session.value()?.loads.map(load => load.id)).toEqual(['toolu_a', 'toolu_b', 'toolu_c'])
})

test('a failed read leaves the loads as they were, marked not read', async ($, on) => {
  const session = skillsSession($, on, loaded('a'))
  await session.draw()
  await session.advance(0)
  session.held.isReadRefused = true
  await session.callSkill('toolu_b', 'b')
  await session.advance(SEC)

  expect(session.value()).toMatchObject({ isRead: false, lastRow: 'row-2' })
  expect(session.value()?.loads.map(load => load.name)).toEqual(['a'])
})

// Transcript is the record

test('Rewind: a new process counts the skills of the conversation it restored', async ($, on) => {
  // Rewound to a point before the third skill loaded.
  const session = skillsSession($, on, [textRow('user', 'Look around.'), typedSkillRow('openspec-explore', 'x'), ...loaded('b'), textRow('user', 'hi')])
  await session.draw()
  await session.advance(0)

  expect(await pill($)).toEqual(['2'])
})

test('Branch: a branch from after two skills loaded counts those two', async ($, on) => {
  const session = skillsSession($, on, [textRow('user', 'Look around.'), ...loaded('a', 'b')])
  await session.draw()
  await session.advance(0)

  expect(await pill($)).toEqual(['2'])
})

test('Resume: a conversation that loaded five skills shows 5, each as the transcript holds it', async ($, on) => {
  const session = skillsSession($, on, [
    typedSkillRow('openspec-explore', 'add a pill'),
    ...loaded('plugin-authoring', 'commit-commands:commit'),
    typedSkillRow('review'),
    skillCallRow('toolu_api', 'claude-api', { args: 'opus id' }),
    skillAnswerRow('toolu_api', 'claude-api'),
  ])
  await session.draw()
  await session.advance(0)

  const shown = await skillsShown($)
  expect(shown?.texts).toEqual(['5'])
  expect(shown?.card.map(line => line.text)).toEqual([
    '5 skills',
    'claude-api',
    'review',
    'commit-commands:commit',
    'plugin-authoring',
    'openspec-explore',
  ])
})

test('Compaction in a running process: the pill still counts the five skills read before it', async ($, on) => {
  const session = skillsSession($, on, loaded('a', 'b', 'c', 'd', 'e'))
  await session.draw()
  await session.advance(0)

  // A running process still reads the earlier rows after /compact; the summary follows them.
  session.held.add(textRow('user', 'This session is being continued from a previous conversation.'))
  await session.type('hi after compact')
  await session.advance(SEC)

  expect(await pill($)).toEqual(['5'])
})

test('Compaction, then a restart: only the skills loaded since the compaction count', async ($, on) => {
  const session = skillsSession($, on, [textRow('user', 'This session is being continued from a previous conversation.'), ...loaded('f', 'g')])
  await session.draw()
  await session.advance(0)

  expect(await pill($)).toEqual(['2'])
})

// Transcript read failure

test('Read fails in a new process: a typed skill shows 1 · 1 active from the hooks alone', async ($, on) => {
  const session = skillsSession($, on, loaded('a', 'b', 'c'))
  session.held.isReadRefused = true
  await session.draw()
  await session.advance(0)
  expect(await pill($)).toBeNull()

  await session.type('/openspec-explore', { skill: {} })
  await session.advance(SEC)
  expect(await pill($)).toEqual(['1', '· 1 active'])
})

test('Next read succeeds: once the transcript can be read, the pill shows 5 · 2 active', async ($, on) => {
  const session = skillsSession($, on, loaded('a', 'b', 'c'))
  session.held.isReadRefused = true
  await session.draw()
  await session.advance(0)
  await session.type('/openspec-explore', { skill: {} })
  await session.advance(SEC)

  session.held.isReadRefused = false
  await session.callSkill('toolu_d', 'plugin-authoring')
  await session.advance(SEC)
  expect(await pill($)).toEqual(['5', '· 2 active'])
})

test('while reads fail, a skill the process saw load still counts once the next message clears it', async ($, on) => {
  const session = skillsSession($, on, loaded('a', 'b', 'c'))
  session.held.isReadRefused = true
  await session.draw()
  await session.advance(0)
  await session.type('/openspec-explore', { skill: {} })
  await session.callSkill('toolu_p', 'plugin-authoring')
  await session.advance(SEC)
  expect(await pill($)).toEqual(['2', '· 2 active'])

  await session.type('thanks')
  await session.advance(SEC)
  expect(await pill($)).toEqual(['2'])
})

test('a read that works forgets the skills seen loading that it found, and keeps any it did not', async ($, on) => {
  const session = skillsSession($, on, loaded('a'))
  session.held.isReadRefused = true
  await session.draw()
  await session.advance(0)
  await session.callSkill('toolu_b', 'b')
  await session.callSkill('toolu_c', 'c', { isAnswerLate: true })
  expect(session.value()?.seen).toEqual(['b', 'c'])

  session.held.isReadRefused = false
  await session.advance(SEC)
  expect(session.value()?.seen).toEqual(['c'])
  // While reads work, a skill no read found does not count, as with a forked skill's.
  expect(await pill($)).toEqual(['2', '· 1 active'])
})

// Active skills

/** A session that read `names`, drawn once. */
async function readSession($: Parameters<typeof skillsShown>[0], on: Parameters<typeof skillsSession>[1], ...names: string[]) {
  const session = skillsSession($, on, loaded(...names))
  await session.draw()
  await session.advance(0)
  return session
}

test('Loaded in the running turn: a skill Claude invokes is active', async ($, on) => {
  const session = await readSession($, on, 'a', 'b', 'c')
  await session.type('Build the pill.')
  await session.callSkill('toolu_p', 'plugin-authoring')
  await session.advance(SEC)

  expect(session.value()?.active).toEqual(['plugin-authoring'])
  expect(await pill($)).toEqual(['4', '· 1 active'])
})

test('Turn ends: the skill stays active while the person sends nothing', async ($, on) => {
  const session = await readSession($, on, 'a')
  await session.type('Build the pill.')
  await session.callSkill('toolu_p', 'plugin-authoring')
  await session.advance(SEC)
  await $.turn.complete(TURN)
  await session.advance(10 * SEC)

  expect(await pill($)).toEqual(['2', '· 1 active'])
})

test('Next message: a message after the turn ended leaves no skill active', async ($, on) => {
  const session = await readSession($, on, 'a')
  await session.callSkill('toolu_p', 'plugin-authoring')
  await session.advance(SEC)
  await session.type('Thanks, that is all.')

  expect(session.value()?.active).toEqual([])
  expect(await pill($)).toEqual(['2'])
})

test('Typed with the message: the typed skill is active and every earlier one is not', async ($, on) => {
  const session = await readSession($, on, 'a')
  await session.callSkill('toolu_p', 'plugin-authoring')
  await session.type('/openspec-explore', { skill: {} })
  await session.advance(SEC)

  expect(session.value()?.active).toEqual(['openspec-explore'])
  expect(await pill($)).toEqual(['3', '· 1 active'])
})

test('Loaded again: a skill an earlier turn loaded is active once loaded again', async ($, on) => {
  const session = await readSession($, on, 'a', 'b')
  await session.type('Again, please.')
  await session.callSkill('toolu_a2', 'a')

  expect(session.value()?.active).toEqual(['a'])
  expect(await pill($)).toEqual(['2', '· 1 active'])
})

test('Message during a turn: a message carrying the running turn changes nothing', async ($, on) => {
  const session = await readSession($, on, 'a')
  await session.callSkill('toolu_p', 'plugin-authoring')
  await session.type('hello during the turn', { turnId: 'turn-1' })

  expect(session.value()?.active).toEqual(['plugin-authoring'])
})

test("Turn woken by a background agent: its notice changes nothing", async ($, on) => {
  const session = await readSession($, on, 'a')
  await session.callSkill('toolu_p', 'plugin-authoring')
  await session.type('<task-notification>\n<task-id>a1</task-id>\n</task-notification>', { origin: { kind: 'task-notification' } })

  expect(session.value()?.active).toEqual(['plugin-authoring'])
})

test('a message through Remote Control is the person\'s too', async ($, on) => {
  const session = await readSession($, on, 'a')
  await session.callSkill('toolu_p', 'plugin-authoring')
  await session.type('from my phone', { origin: { kind: 'bridge' } })

  expect(session.value()?.active).toEqual([])
})

test('a dropped prompt puts the earlier active skills back', async ($, on) => {
  const session = await readSession($, on, 'a')
  await session.callSkill('toolu_p', 'plugin-authoring')
  session.dropReason = 'not now'
  expect(await session.type('hello')).toEqual({ drop: 'not now' })

  expect(session.value()?.active).toEqual(['plugin-authoring'])
})

test('a prompt the engine fails puts the earlier active skills back, and fails as it did', async ($, on) => {
  const session = await readSession($, on, 'a')
  await session.callSkill('toolu_p', 'plugin-authoring')
  await session.advance(SEC)
  session.rejectReason = 'the host refused the prompt'
  // The test kit skips a stand-in that throws, so the prompt fails with no engine to answer it.
  const outcome = await session.type('hello').then(
    () => 'entered',
    () => 'failed',
  )

  expect(outcome).toBe('failed')
  expect(session.value()?.active).toEqual(['plugin-authoring'])
  expect(await pill($)).toEqual(['2', '· 1 active'])
})

// Active in a new process

test('Restart after a load: a new process shows the four skills, none active', async ($, on) => {
  const session = await readSession($, on, 'a', 'b', 'c', 'plugin-authoring')
  expect(session.value()?.active).toEqual([])
  expect(await pill($)).toEqual(['4'])
})

test('Load after a restart: a skill that loads in the restarted process is active', async ($, on) => {
  const session = await readSession($, on, 'a', 'b', 'c', 'd')
  await session.callSkill('toolu_b2', 'b')
  expect(await pill($)).toEqual(['4', '· 1 active'])
})

// Events at the same moment

test("a typed skill stays active when a background agent's notice enters while the message does", async ($, on) => {
  const session = await readSession($, on, 'a')
  const notice = '<task-notification>\n<task-id>a1</task-id>\n</task-notification>'
  await session.type('/openspec-explore', {
    skill: {},
    within: () => session.type(notice, { origin: { kind: 'task-notification' } }),
  })

  expect(session.value()?.active).toEqual(['openspec-explore'])
})

test('two hooks changing the value at the same moment each keep their change', async ($, on) => {
  // Holds the block's reads of its value while switched on, as a slow engine would.
  const waiting: (() => void)[] = []
  const hold = { isOn: false }
  on('state.get', { plugin: 'session-state', key: 'skills' }, async (_, e, next) => {
    if (hold.isOn) await new Promise<void>(resolve => waiting.push(resolve))
    return next(e)
  })
  const session = await readSession($, on, 'x', 'y')

  hold.isOn = true
  const first = session.expand('x', { source: 'userSettings' })
  const second = session.expand('y', { source: 'projectSettings' })
  for (let tick = 0; tick < 200; tick += 1) await Promise.resolve()
  hold.isOn = false
  for (const release of waiting.splice(0)) release()
  await Promise.all([first, second])

  expect(session.value()?.origins).toEqual({
    x: { source: 'userSettings', plugin: null },
    y: { source: 'projectSettings', plugin: null },
  })
})

// What changes nothing

test("a subagent's Skill call and a preload only note where the skill comes from", async ($, on) => {
  const session = await readSession($, on, 'a')
  await session.callSkill('toolu_x', 'probe-user', { agentId: 'a1', source: 'userSettings' })
  await session.expand('probe-preload-skill', { source: 'plugin', pluginName: 'tools' })

  expect(session.value()?.active).toEqual([])
  expect(session.value()?.origins).toEqual({
    'probe-user': { source: 'userSettings', plugin: null },
    'probe-preload-skill': { source: 'plugin', plugin: 'tools' },
  })
  expect(await pill($)).toEqual(['1'])
})

test('a forked Skill call does not make its skill active, nor does a typed fork\'s prompt', async ($, on) => {
  const session = await readSession($, on, 'probe-fork')
  await session.callSkill('toolu_f', 'probe-fork', { answer: 'forked', source: 'userSettings' })
  // A typed skill that runs as a fork raises its prompt with no prompt.submit.
  await session.expand('probe-fork', { source: 'userSettings' })
  await session.advance(SEC)

  expect(session.value()?.active).toEqual([])
  expect(await pill($)).toEqual(['1'])
})

test('a failed or refused Skill call makes nothing active', async ($, on) => {
  const session = await readSession($, on, 'a')
  await session.callSkill('toolu_e', 'nope', { answer: 'error' })
  await session.callSkill('toolu_d', 'a', { answer: 'denied' })

  expect(session.value()?.active).toEqual([])
})

test('a skill prompt that comes once a typed command has entered is not taken for it', async ($, on) => {
  const session = await readSession($, on, 'a')
  await session.type('/compact')
  await session.expand('compact')

  expect(session.value()?.active).toEqual([])
})

// Each hook passes its event on

test('each hook resolves to what the engine resolved, whether the transcript answers or rejects', async ($, on) => {
  const session = await readSession($, on, 'a')
  let calls = 0
  const check = async () => {
    calls += 1
    expect(await session.type('/probe-user hi', { skill: { source: 'userSettings' } })).toEqual({ text: '/probe-user hi' })
    expect(await session.type('plain')).toEqual({ text: 'plain' })
    expect(await session.callSkill(`toolu_call${calls}`, 'b')).toEqual({
      result: { success: true, commandName: 'b' },
      text: 'Launching skill: b',
    })
    expect(await session.expand('c')).toEqual({ text: 'Base directory for this skill: /skills/c\n\nDo what c says.' })
    await session.advance(SEC)
  }
  await check()
  session.held.isReadRefused = true
  await check()
})

test("a skill's text reaches the engine unchanged", async ($, on) => {
  const session = await readSession($, on)
  await session.type('/probe-user', { skill: {} })
  await session.callSkill('toolu_b', 'b')

  expect(session.expanded).toEqual([
    'Base directory for this skill: /skills/probe-user\n\nDo what probe-user says.',
    'Base directory for this skill: /skills/b\n\nDo what b says.',
  ])
})
