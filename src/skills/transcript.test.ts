import type { SessionMessage } from 'claude-code'
import { expect, test } from 'claude-code/testing'

import type { SkillLoad } from '../../types'
import {
  localCommandRow,
  localOutputRow,
  plainCommandRow,
  skillAnswerRow,
  skillCallRow,
  textRow,
  typedSkillRow,
} from '../testkit'
import { applySkillRows, type SkillRows } from './transcript'

const NONE: SkillRows = { loads: [], pending: [] }

/** The rows with uuids, as a ranged read gives them: `row-1`, `row-2`, … */
function numbered(...rows: SessionMessage[]): SessionMessage[] {
  return rows.map((row, index) => ({ ...row, uuid: `row-${index + 1}` }))
}

const names = (rows: SkillRows) => rows.loads.map(load => load.name)

test('a typed skill is a load, its id the row, with or without arguments', () => {
  const read = applySkillRows(NONE, numbered(typedSkillRow('openspec-explore', 'add a skills pill'), typedSkillRow('probe-user')))
  expect(read.loads).toEqual([
    { id: 'row-1', name: 'openspec-explore' },
    { id: 'row-2', name: 'probe-user' },
  ])
})

test("a typed plugin skill keeps its plugin's prefix", () => {
  expect(names(applySkillRows(NONE, numbered(typedSkillRow('hookify:help'))))).toEqual(['hookify:help'])
})

test('a Skill call answered as loaded is a load, its id the call, named by its input', () => {
  const read = applySkillRows(NONE, numbered(skillCallRow('toolu_1', 'plugin-dev:plugin-structure', { args: 'second' })))
  expect(read.loads).toEqual([{ id: 'toolu_1', name: 'plugin-dev:plugin-structure' }])
  expect(read.pending).toEqual([])
})

test("a Skill call with no skill in its input is named by its record's commandName", () => {
  const row = skillCallRow('toolu_1', 'claude-api')
  const [use] = row.toolUses
  const bare: SessionMessage = { ...row, toolUses: use === undefined ? [] : [{ ...use, input: {} }] }
  expect(names(applySkillRows(NONE, numbered(bare)))).toEqual(['claude-api'])
})

test('a failed or refused Skill call is not counted', () => {
  const refused: SessionMessage = {
    role: 'assistant',
    text: '',
    toolUses: [{ tool_use_id: 'toolu_2', tool: 'Skill', input: { skill: 'x' }, result: 'Permission denied', text: 'Permission denied', isError: true }],
  }
  const read = applySkillRows(NONE, numbered(skillCallRow('toolu_1', 'nope', { answer: 'error' }), refused))
  expect(read).toEqual(NONE)
})

test('a Skill call that ran in a fork is not counted', () => {
  expect(applySkillRows(NONE, numbered(skillCallRow('toolu_1', 'probe-fork', { answer: 'forked' })))).toEqual(NONE)
})

test('a Skill call read before its answer is held pending, and its answer row counts it', () => {
  const first = applySkillRows(NONE, numbered(skillCallRow('toolu_1', 'probe-user', { args: 'second', answer: 'unanswered' })))
  expect(first.loads).toEqual([])
  expect(first.pending).toEqual([{ id: 'toolu_1', name: 'probe-user' }])
  const then = applySkillRows(first, [{ ...skillAnswerRow('toolu_1', 'probe-user'), uuid: 'row-2' }])
  expect(then.loads).toEqual([{ id: 'toolu_1', name: 'probe-user' }])
  expect(then.pending).toEqual([])
})

test('a pending call answered with an error, or in a fork, is dropped and not counted', () => {
  const held: SkillRows = { loads: [], pending: [{ id: 'toolu_1', name: 'a' }, { id: 'toolu_2', name: 'b' }] }
  const read = applySkillRows(held, numbered(skillAnswerRow('toolu_1', 'a', 'error'), skillAnswerRow('toolu_2', 'b', 'forked')))
  expect(read).toEqual(NONE)
})

test('an answer row for a call never read as a Skill call counts nothing', () => {
  expect(applySkillRows(NONE, numbered(skillAnswerRow('toolu_9', 'probe-user')))).toEqual(NONE)
})

test("a local built-in's row is not counted", () => {
  const rows = numbered(
    localCommandRow('model', 'sonnet'),
    localOutputRow('Set model to `sonnet (claude-sonnet-5-5)`'),
    localCommandRow('compact'),
    localOutputRow('Compacted'),
  )
  expect(applySkillRows(NONE, rows)).toEqual(NONE)
})

test('a plain /name row, from a typed fork or a refused skill, is not counted', () => {
  expect(applySkillRows(NONE, numbered(plainCommandRow('probe-fork'), plainCommandRow('keybindings-help')))).toEqual(NONE)
})

test('a row whose two tags name different skills is not counted', () => {
  const row = textRow('user', '<command-message>review is running…</command-message>\n<command-name>/review</command-name>')
  expect(applySkillRows(NONE, numbered(row))).toEqual(NONE)
})

test('a typed command quoted inside a message, not opening it, is not counted', () => {
  const row = textRow('user', 'I saw <command-message>x</command-message>\n<command-name>/x</command-name> in a file')
  expect(applySkillRows(NONE, numbered(row))).toEqual(NONE)
})

test('skills named in one message: the typed one, then the ones Claude invokes, each a load', () => {
  const rows = numbered(
    typedSkillRow('plugin-dev:hook-development', '/claude-api /dataviz'),
    skillCallRow('toolu_1', 'claude-api'),
    skillAnswerRow('toolu_1', 'claude-api'),
    skillCallRow('toolu_2', 'dataviz'),
    skillAnswerRow('toolu_2', 'dataviz'),
  )
  expect(names(applySkillRows(NONE, rows))).toEqual(['plugin-dev:hook-development', 'claude-api', 'dataviz'])
})

test('a skill loaded twice gives two loads', () => {
  const rows = numbered(skillCallRow('toolu_1', 'openspec-apply-change'), textRow('assistant', 'done'), typedSkillRow('openspec-apply-change'))
  expect(applySkillRows(NONE, rows).loads.map(load => load.id)).toEqual(['toolu_1', 'row-3'])
})

test('a full read after an earlier one adds no load twice and keeps transcript order', () => {
  const rows = numbered(typedSkillRow('a'), skillCallRow('toolu_1', 'b'), skillAnswerRow('toolu_1', 'b'), typedSkillRow('c'))
  const first = applySkillRows(NONE, rows.slice(0, 2))
  const full = applySkillRows(first, rows)
  expect(full.loads.map(load => load.id)).toEqual(['row-1', 'toolu_1', 'row-4'])
  expect(full.pending).toEqual([])
})

test('loads held from before a compaction stay when the rows no longer hold them', () => {
  const held: SkillRows = { loads: [{ id: 'row-1', name: 'a' }], pending: [] }
  const read = applySkillRows(held, [{ ...typedSkillRow('b'), uuid: 'row-9' }])
  expect(names(read)).toEqual(['a', 'b'])
})

test('a row that does not parse changes nothing', () => {
  const held: SkillRows = { loads: [{ id: 'row-1', name: 'a' } satisfies SkillLoad], pending: [] }
  const odd = [
    { role: 'assistant', text: '', toolUses: [{ tool: 'Skill', input: { skill: 'x' } }] },
    { role: 'assistant', text: '', toolUses: [{ tool_use_id: 'toolu_3', tool: 'Skill', input: 'x', result: { success: true } }] },
    { role: 'user', text: 42, toolUses: [] },
    { role: 'user', text: '', toolUses: [], toolResults: 'x' },
    null,
    { ...typedSkillRow('no-uuid') },
  ] as unknown as SessionMessage[]
  expect(applySkillRows(held, odd)).toEqual(held)
})
