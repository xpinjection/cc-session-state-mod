import { expect, test } from 'claude-code/testing'

import type { SkillLoad, SkillOrigin } from '../../types'
import { skillLoad, skills } from '../testkit'
import { FIRST_PAGE, pageShown, skillsView } from './view'

/** `n` loads of distinct skills, `skill-1` the oldest. */
function distinct(n: number): SkillLoad[] {
  return Array.from({ length: n }, (_, index) => skillLoad(`skill-${index + 1}`))
}

const texts = (lines: { text: string }[] | undefined) => (lines ?? []).map(line => line.text)

const PROJECT: SkillOrigin = { source: 'projectSettings', plugin: null }
const BUILT_IN: SkillOrigin = { source: 'built-in', plugin: null }

// Hidden until the first skill

test('New session: no load and none active is hidden', () => {
  expect(skillsView(skills())).toBe(null)
})

test('First skill: a typed skill read and active shows 1 · 1 active', () => {
  const view = skillsView(skills({ loads: [skillLoad('openspec-explore', { id: 'row-1' })], active: ['openspec-explore'] }))
  expect([view?.count, view?.active]).toEqual([1, 1])
})

test('Built-in command first: nothing read and none active is hidden', () => {
  expect(skillsView(skills({ lastRow: 'row-2' }))).toBe(null)
})

// Skills that count

test('Loaded twice: one skill counts once', () => {
  const view = skillsView(skills({ loads: [skillLoad('a', { id: '1' }), skillLoad('a', { id: '2' })] }))
  expect(view?.count).toBe(1)
})

test('an active name no working read found is not shown: a forked skill, say', () => {
  expect(skillsView(skills({ active: ['probe-fork'] }))).toBe(null)
  const view = skillsView(skills({ loads: [skillLoad('a')], active: ['a', 'probe-fork'] }))
  expect([view?.count, view?.active]).toEqual([1, 1])
})

test('while the last read failed, an active name counts on its own', () => {
  const view = skillsView(skills({ isRead: false, lastRow: null, active: ['openspec-explore'] }))
  expect([view?.count, view?.active]).toEqual([1, 1])
  expect(texts(view?.card)).toEqual(['1 skill · 1 active', 'openspec-explore · ● active'])
})

test('while the last read failed, a name this process saw load counts though no longer active; once reads work, it does not', () => {
  const failed = skillsView(skills({ isRead: false, lastRow: null, loads: [skillLoad('a')], seen: ['x'] }))
  expect(texts(failed?.card)).toEqual(['2 skills', 'x', 'a'])
  expect(skillsView(skills({ seen: ['x'] }))).toBe(null)
})

// Count and active skills

test('Some active: four skills, one active', () => {
  const view = skillsView(skills({ loads: distinct(4), active: ['skill-2'] }))
  expect([view?.count, view?.active]).toEqual([4, 1])
})

test('None active: four skills', () => {
  const view = skillsView(skills({ loads: distinct(4) }))
  expect([view?.count, view?.active]).toEqual([4, 0])
})

// Hover card

test('Room for every skill: the heading, the active skill, then the others latest first, no page line', () => {
  const view = skillsView(skills({ loads: distinct(4), active: ['skill-2'] }))
  expect(texts(view?.card)).toEqual(['4 skills · 1 active', 'skill-2 · ● active', 'skill-4', 'skill-3', 'skill-1'])
})

test('One skill: the heading reads 1 skill', () => {
  expect(skillsView(skills({ loads: distinct(1) }))?.card[0]?.text).toBe('1 skill')
})

test('a skill loaded again takes the place of its latest load', () => {
  const loads = [skillLoad('a', { id: '1' }), skillLoad('b', { id: '2' }), skillLoad('a', { id: '3' })]
  expect(texts(skillsView(skills({ loads }))?.card).slice(1)).toEqual(['a · ×2', 'b'])
})

test('active skills are ordered by their latest load too, newest first', () => {
  const view = skillsView(skills({ loads: distinct(3), active: ['skill-1', 'skill-3'] }))
  expect(texts(view?.card).slice(1, 3)).toEqual(['skill-3 · ● active', 'skill-1 · ● active'])
})

// Card pages

test('First page: twelve skills show the first five, then 1–5 of 12 with older', () => {
  const view = skillsView(skills({ loads: distinct(12) }))
  expect(texts(view?.card)).toEqual(['12 skills', 'skill-12', 'skill-11', 'skill-10', 'skill-9', 'skill-8', '1–5 of 12'])
  const last = view?.card.at(-1)
  expect([last?.isDim, last?.turns]).toEqual([true, [{ label: 'older', page: 1 }]])
})

test('Older page: the sixth to tenth skills, then 6–10 of 12 with newer and older', () => {
  const view = skillsView(skills({ loads: distinct(12) }), { page: 1, loads: 12 })
  expect(texts(view?.card).slice(1)).toEqual(['skill-7', 'skill-6', 'skill-5', 'skill-4', 'skill-3', '6–10 of 12'])
  expect(view?.card.at(-1)?.turns).toEqual([
    { label: 'newer', page: 0 },
    { label: 'older', page: 2 },
  ])
})

test('Last page: the eleventh and twelfth skills, then 11–12 of 12 with newer alone', () => {
  const view = skillsView(skills({ loads: distinct(12) }), { page: 2, loads: 12 })
  expect(texts(view?.card).slice(1)).toEqual(['skill-2', 'skill-1', '11–12 of 12'])
  expect(view?.card.at(-1)?.turns).toEqual([{ label: 'newer', page: 1 }])
})

test('Page of one: eleven skills end with 11 of 11 and newer alone', () => {
  const view = skillsView(skills({ loads: distinct(11) }), { page: 2, loads: 11 })
  expect(texts(view?.card).slice(1)).toEqual(['skill-1', '11 of 11'])
  expect(view?.card.at(-1)?.turns).toEqual([{ label: 'newer', page: 1 }])
})

test('Five skills or fewer: all five and no page line', () => {
  const view = skillsView(skills({ loads: distinct(5) }))
  expect(view?.card.length).toBe(6)
  expect(view?.card.some(line => line.turns !== undefined)).toBe(false)
})

// Page shown

test('Pointer comes back: the held page stays while no skill loads', () => {
  expect(skillsView(skills({ loads: distinct(12) }), { page: 1, loads: 12 })?.page).toBe(1)
})

test('Skill loads: the card goes back to its first page, the new skill first', () => {
  const loads = [...distinct(12), skillLoad('fresh')]
  const view = skillsView(skills({ loads, active: ['fresh'] }), { page: 1, loads: 12 })
  expect(view?.page).toBe(0)
  expect(view?.card[1]?.text).toBe('fresh · ● active')
  expect(view?.loads).toBe(13)
})

test('a skill loaded again goes back to the first page too', () => {
  const loads = [...distinct(12), skillLoad('skill-3', { id: 'again' })]
  expect(skillsView(skills({ loads }), { page: 2, loads: 12 })?.page).toBe(0)
})

test('New process: the first page', () => {
  expect(skillsView(skills({ loads: distinct(12) }), FIRST_PAGE)?.page).toBe(0)
})

test('a held page past the last one shows the last page', () => {
  expect(pageShown({ page: 4, loads: 7 }, 7, 7)).toBe(1)
  expect(pageShown({ page: -1, loads: 7 }, 7, 7)).toBe(0)
})

// Skill line

test('Typed project skill: name, project, active, and nothing under it', () => {
  const view = skillsView(
    skills({ loads: [skillLoad('openspec-explore', { id: 'row-1' })], active: ['openspec-explore'], origins: { 'openspec-explore': PROJECT } }),
  )
  expect(view?.card.slice(1)).toEqual([{ text: 'openspec-explore · project · ● active' }])
})

test('Plugin skill loaded twice: commit-commands:commit · ×2', () => {
  const loads = [skillLoad('commit-commands:commit', { id: '1' }), skillLoad('commit-commands:commit', { id: '2' })]
  const origins = { 'commit-commands:commit': { source: 'plugin', plugin: 'commit-commands' } }
  expect(skillsView(skills({ loads, origins }))?.card.slice(1)).toEqual([{ text: 'commit-commands:commit · ×2' }])
})

test('Skills named in one message: each line names its skill, neither telling who loaded it', () => {
  const view = skillsView(
    skills({
      loads: [skillLoad('plugin-dev:hook-development', { id: 'row-1' }), skillLoad('claude-api')],
      active: ['plugin-dev:hook-development', 'claude-api'],
      origins: { 'plugin-dev:hook-development': { source: 'plugin', plugin: 'plugin-dev' }, 'claude-api': BUILT_IN },
    }),
  )
  expect(texts(view?.card).slice(1)).toEqual(['claude-api · ● active', 'plugin-dev:hook-development · ● active'])
})

test('Origin not known: a user skill read after a restart reads review', () => {
  expect(skillsView(skills({ loads: [skillLoad('review', { id: 'row-4' })] }))?.card[1]?.text).toBe('review')
})

// Where a skill comes from

test('Plugin skill named with its prefix: the full name, with no word for where it comes from', () => {
  const loads = [skillLoad('commit-commands:commit')]
  expect(skillsView(skills({ loads }))?.card[1]?.text).toBe('commit-commands:commit')
  const origins = { 'commit-commands:commit': { source: 'plugin', plugin: 'commit-commands' } }
  expect(skillsView(skills({ loads, origins }))?.card[1]?.text).toBe('commit-commands:commit')
})

test('Built-in skill: its name alone', () => {
  const view = skillsView(skills({ loads: [skillLoad('claude-api')], origins: { 'claude-api': BUILT_IN } }))
  expect(view?.card[1]?.text).toBe('claude-api')
})

test('User skill: review · user', () => {
  const view = skillsView(skills({ loads: [skillLoad('review')], origins: { review: { source: 'userSettings', plugin: null } } }))
  expect(view?.card[1]?.text).toBe('review · user')
})

test('each other source word reads as the spec spells it, an unknown one as Claude Code names it', () => {
  const origins = {
    m: { source: 'policySettings', plugin: null },
    p: { source: 'mcp', plugin: null },
    s: { source: 'syncedSkills', plugin: null },
    o: { source: 'somethingNew', plugin: null },
  }
  const view = skillsView(skills({ loads: ['m', 'p', 's', 'o'].map(name => skillLoad(name)), origins }))
  expect(texts(view?.card).slice(1)).toEqual(['o · somethingNew', 's · claude.ai', 'p · MCP', 'm · managed'])
})

// The width

test('the width holds across pages: the widest skill on any page sets it', () => {
  const loads = [skillLoad('x'.repeat(70)), ...distinct(11)]
  const first = skillsView(skills({ loads }))
  const last = skillsView(skills({ loads }), { page: 2, loads: 12 })
  expect(first?.cardWidth).toBe(last?.cardWidth)
  expect(first?.cardWidth).toBe(74)
})

test('the width leaves room for the page line and its two buttons, and stops at 100 cells', () => {
  expect(skillsView(skills({ loads: distinct(12) }))?.cardWidth).toBe('12–12 of 12'.length + 18 + 4)
  const wide = skillsView(skills({ loads: [skillLoad('x'.repeat(120))] }))
  expect(wide?.cardWidth).toBe(100)
})
