// The skills pill follows loads and the person's messages: a hook's own write
// redraws it at once, and one timer reads the transcript on a second after a
// load or the person's message, and only then.
import type { SessionMessage } from 'claude-code'
import { expect, test } from 'claude-code/testing'

import { skillAnswerRow, skillCallRow, skillsSession, skillsShown } from '../testkit'

const SEC = 1_000
const MIN = 60 * SEC

/** The rows of a conversation that loaded skills `names`, each by a Skill call answered as loaded. */
function loaded(...names: string[]): SessionMessage[] {
  return names.flatMap(name => [skillCallRow(`toolu_${name}`, name), skillAnswerRow(`toolu_${name}`, name)])
}

/** What the pill's parts read, or null while it is hidden. */
async function pill($: Parameters<typeof skillsShown>[0]) {
  return (await skillsShown($))?.texts ?? null
}

// Updates as skills load

test('New skill loads: 3 becomes 4 · 1 active once the read a second on finds it', async ($, on) => {
  const session = skillsSession($, on, loaded('a', 'b', 'c'))
  await session.draw()
  await session.advance(0)
  expect(await pill($)).toEqual(['3'])

  await session.callSkill('toolu_d', 'd')
  expect(await pill($)).toEqual(['3'])
  await session.advance(SEC)
  expect(await pill($)).toEqual(['4', '· 1 active'])
})

test('Next message: 4 · 1 active becomes 4 at once', async ($, on) => {
  const session = skillsSession($, on, loaded('a', 'b', 'c', 'd'))
  await session.draw()
  await session.advance(0)
  await session.callSkill('toolu_d2', 'd')
  expect(await pill($)).toEqual(['4', '· 1 active'])

  await session.type('Thanks.')
  expect(await pill($)).toEqual(['4'])
})

test('Counted skill loads again: 4 becomes 4 · 1 active at once', async ($, on) => {
  const session = skillsSession($, on, loaded('a', 'b', 'c', 'd'))
  await session.draw()
  await session.advance(0)
  expect(await pill($)).toEqual(['4'])

  await session.callSkill('toolu_b2', 'b')
  expect(await pill($)).toEqual(['4', '· 1 active'])
})

// The timer

test('a new process reads the transcript at once, from the first drawing', async ($, on) => {
  const session = skillsSession($, on, loaded('a'))
  await session.draw()
  expect(session.held.reads).toEqual([])
  await session.advance(0)
  expect(session.held.reads).toEqual([{ last: 4096 }])
})

test('a load reads on a second later', async ($, on) => {
  const session = skillsSession($, on, loaded('a'))
  await session.draw()
  await session.advance(0)
  await session.callSkill('toolu_b', 'b')

  await session.advance(SEC - 1)
  expect(session.held.reads).toHaveLength(1)
  await session.advance(1)
  expect(session.held.reads).toEqual([{ last: 4096 }, { after: 'row-2' }])
})

test('a typed skill reads on a second later', async ($, on) => {
  const session = skillsSession($, on, loaded('a'))
  await session.draw()
  await session.advance(0)
  await session.type('/openspec-explore', { skill: {} })
  await session.advance(SEC)

  expect(session.held.reads).toEqual([{ last: 4096 }, { after: 'row-2' }])
  expect(await pill($)).toEqual(['2', '· 1 active'])
})

test("the person's message that starts a turn reads on a second later", async ($, on) => {
  const session = skillsSession($, on, loaded('a'))
  await session.draw()
  await session.advance(0)
  await session.type('hello')
  await session.advance(SEC)

  expect(session.held.reads).toEqual([{ last: 4096 }, { after: 'row-2' }])
})

test('a message typed over a running turn, or a notice, sets no read', async ($, on) => {
  const session = skillsSession($, on, loaded('a'))
  await session.draw()
  await session.advance(0)
  await session.type('during', { turnId: 'turn-1' })
  await session.type('<task-notification></task-notification>', { origin: { kind: 'task-notification' } })
  await session.advance(MIN)

  expect(session.held.reads).toEqual([{ last: 4096 }])
})

test('with nothing loading, no timer runs', async ($, on) => {
  const session = skillsSession($, on, loaded('a', 'b'))
  await session.draw()
  await session.advance(0)
  await session.draw()
  await session.advance(10 * MIN)

  expect(session.held.reads).toEqual([{ last: 4096 }])
})

test('a Skill call still waiting on its answer reads again a second on, five times at most in a row', async ($, on) => {
  const session = skillsSession($, on, loaded('a'))
  await session.draw()
  await session.advance(0)
  await session.callSkill('toolu_b', 'b', { isAnswerLate: true })

  for (let second = 0; second < 8; second += 1) await session.advance(SEC)
  // The hook's read, then five more.
  expect(session.held.reads).toHaveLength(1 + 1 + 5)
  expect(session.value()?.pending).toEqual([{ id: 'toolu_b', name: 'b' }])
  expect(await pill($)).toEqual(['1'])
})

test('a late answer that lands before the reads stop is counted at the next one', async ($, on) => {
  const session = skillsSession($, on, loaded('a'))
  await session.draw()
  await session.advance(0)
  await session.callSkill('toolu_b', 'b', { isAnswerLate: true })
  await session.advance(SEC)
  expect(await pill($)).toEqual(['1'])

  session.landAnswer('toolu_b')
  await session.advance(SEC)
  expect(await pill($)).toEqual(['2', '· 1 active'])
  expect(session.value()?.pending).toEqual([])

  await session.advance(10 * MIN)
  expect(session.held.reads).toHaveLength(3)
})
