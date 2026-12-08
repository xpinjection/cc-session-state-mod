import { expect, test } from 'claude-code/testing'

import { sourceWord } from './format'

test('each source Claude Code names reads in the card as the spec spells it', () => {
  expect(sourceWord('projectSettings')).toBe('project')
  expect(sourceWord('userSettings')).toBe('user')
  expect(sourceWord('policySettings')).toBe('managed')
  expect(sourceWord('mcp')).toBe('MCP')
  expect(sourceWord('syncedSkills')).toBe('claude.ai')
})

test("a plugin's skill and a built-in one have no word: a plugin's name carries its prefix", () => {
  expect(sourceWord('plugin')).toBe(null)
  expect(sourceWord('built-in')).toBe(null)
})

test('a source the mod does not know reads as Claude Code names it', () => {
  expect(sourceWord('flagSettings')).toBe('flagSettings')
  expect(sourceWord('constructor')).toBe('constructor')
})
