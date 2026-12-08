import { expect, mock, test } from 'claude-code/testing'

import type { On } from 'claude-code'

import type { Skills } from '../../types'
import {
  BAND,
  agents,
  cacheEngine,
  fiveHour,
  listedAgent,
  pillKeys,
  promptCache,
  quiet,
  reading,
  sevenDay,
  skillLoad,
  skills,
  skillsSession,
  skillsShown,
  store,
  subagent,
  subagents,
  subagentsShown,
  skillCallRow,
  skillAnswerRow,
} from '../testkit'
import { BOOK_ALT, TINT } from './icon'

const SEC = 1_000
const MIN = 60 * SEC
const HOUR = 60 * MIN

/** Noon; the 5-hour window resets at two. */
const NOW = Date.UTC(2026, 11, 8, 12, 0)

/** The engine beneath with `value` as the skills block's session value; each redraw asked for goes in `redraws`. */
function holding(on: On, value: Skills | null, redraws: string[] = []) {
  on('state.get', { plugin: 'session-state', key: 'skills' }, () => ({ value: { value, version: 1 } }))
  on('ui.invalidate', (_, e) => {
    redraws.push(e.event)
    return { value: undefined }
  })
}

/** The other blocks beneath: a context reading, a 5-hour and a 7-day reading, the prompt cache and a running agent, each shown or not. */
function others(on: On, shown: { context: boolean; fiveHour: boolean; sevenDay: boolean; cache: boolean; subagents: boolean }) {
  if (shown.context) on('state.get', { plugin: 'session-state', key: 'reading' }, () => ({ value: { value: reading(), version: 1 } }))
  const fiveHourValue = shown.fiveHour ? fiveHour({ percentUsed: 37, resetsAt: NOW + 2 * HOUR, at: NOW - MIN }) : null
  on('state.get', { plugin: 'session-state', key: 'fiveHour' }, () => ({ value: { value: fiveHourValue, version: 1 } }))
  const sevenDayValue = shown.sevenDay ? sevenDay({ percentUsed: 12, resetsAt: NOW + 3 * 24 * HOUR, at: NOW - MIN }) : null
  on('state.get', { plugin: 'session-state', key: 'sevenDay' }, () => ({ value: { value: sevenDayValue, version: 1 } }))
  const subagentsValue = shown.subagents ? subagents({ agents: [subagent({ id: 'r1' })], hasSpawned: true }) : subagents()
  on('state.get', { plugin: 'session-state', key: 'subagents' }, () => ({ value: { value: subagentsValue, version: 1 } }))
  const held = agents(on)
  if (shown.subagents) held.list = [listedAgent({ id: 'r1', startTime: NOW - MIN })]
  store(on)
  cacheEngine(on, {
    promptCache: shown.cache ? promptCache({ expiresAt: NOW + 40 * MIN }) : undefined,
    model: 'claude-opus-5-5',
    sessionId: 'session-1',
  })
}

/** Four skills read, one of them active. */
const FOUR = skills({ loads: ['a', 'b', 'c', 'd'].map(name => skillLoad(name)), active: ['b'] })

// Place in the band

test('Every pill shown: the skills pill is drawn right of the subagents pill, which is right of the cache pill', async ($, on) => {
  mock.clock(on, { now: NOW })
  others(on, { context: true, fiveHour: true, sevenDay: true, cache: true, subagents: true })
  holding(on, FOUR)

  expect(await pillKeys($)).toEqual(['context', 'five-hour', 'seven-day', 'cache', 'subagents', 'skills'])
})

test('Subagents pill hidden: the skills pill is drawn right after the cache pill', async ($, on) => {
  mock.clock(on, { now: NOW })
  others(on, { context: true, fiveHour: true, sevenDay: true, cache: true, subagents: false })
  holding(on, FOUR)

  expect(await pillKeys($)).toEqual(['context', 'five-hour', 'seven-day', 'cache', 'skills'])
})

test('Skills pill hidden: the subagents pill is drawn last, right of the cache pill', async ($, on) => {
  mock.clock(on, { now: NOW })
  others(on, { context: true, fiveHour: true, sevenDay: true, cache: true, subagents: true })
  holding(on, skills())

  expect(await pillKeys($)).toEqual(['context', 'five-hour', 'seven-day', 'cache', 'subagents'])
})

test('Alone in the band: the skills pill is drawn first', async ($, on) => {
  mock.clock(on, { now: NOW })
  others(on, { context: false, fiveHour: false, sevenDay: false, cache: false, subagents: false })
  holding(on, FOUR)

  expect(await pillKeys($)).toEqual(['skills'])
})

// The pill

/** The engine beneath a band where only the skills pill can show. */
function alone(on: On, value: Skills | null, redraws: string[] = []) {
  mock.clock(on, { now: NOW })
  quiet(on)
  on('session.id', () => ({ value: 'session-1' }))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  on('state.get', { plugin: 'session-state', key: 'subagents' }, () => ({ value: { value: subagents(), version: 1 } }))
  agents(on)
  holding(on, value, redraws)
}

test('with no skill, the pill is hidden', async ($, on) => {
  alone(on, skills())
  expect(await skillsShown($)).toBeNull()
})

test('four skills, one active: the book, 4 and · 1 active, in the pill\'s tint', async ($, on) => {
  alone(on, FOUR)
  const shown = await skillsShown($)

  expect(shown?.texts).toEqual(['4', '· 1 active'])
  expect(shown?.alt).toBe(BOOK_ALT)
  expect(shown?.icon).toContain('<svg')
  expect(shown?.fill).toBe(TINT.fill)
})

test('four skills, none active: 4 alone', async ($, on) => {
  alone(on, skills({ loads: FOUR.loads }))
  expect((await skillsShown($))?.texts).toEqual(['4'])
})

test('the card is hidden until the pill is hovered, and lists the skills', async ($, on) => {
  alone(on, FOUR)
  const shown = await skillsShown($)

  expect(shown?.isCardOnHover).toBe(true)
  expect(shown?.card.map(line => line.text)).toEqual(['4 skills · 1 active', 'b · ● active', 'd', 'c', 'a'])
})

// Card pages

/** Draws the band once and presses the card's button `key`. */
async function press($: Parameters<typeof skillsShown>[0], key: string) {
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  await ui.drawn()
  await ui.press({ key })
  await ui.unmount()
}

const OLDER = { key: 'skills:page:older', label: 'older', isDim: true }
const NEWER = { key: 'skills:page:newer', label: 'newer', isDim: true }

/** Twelve skills read, `skill-1` the oldest. */
const TWELVE = skills({ loads: Array.from({ length: 12 }, (_, index) => skillLoad(`skill-${index + 1}`)) })

/** The skills a drawn card lists: its lines past the heading, but for the page line. */
const listed = (shown: Awaited<ReturnType<typeof skillsShown>>) => shown?.card.slice(1, -1).map(line => line.text.split(' · ')[0])

test('older and newer turn the page at once, each press asking for a redraw', async ($, on) => {
  const redraws: string[] = []
  alone(on, TWELVE, redraws)

  const first = await skillsShown($)
  expect(listed(first)).toEqual(['skill-12', 'skill-11', 'skill-10', 'skill-9', 'skill-8'])
  expect(first?.card.at(-1)).toEqual({ text: '1–5 of 12', isDim: true, buttons: [OLDER] })

  await press($, 'skills:page:older')
  expect(redraws).toEqual(['ui.render'])
  const middle = await skillsShown($)
  expect(listed(middle)).toEqual(['skill-7', 'skill-6', 'skill-5', 'skill-4', 'skill-3'])
  expect(middle?.card.at(-1)).toEqual({ text: '6–10 of 12', isDim: true, buttons: [NEWER, OLDER] })

  await press($, 'skills:page:older')
  const last = await skillsShown($)
  expect(listed(last)).toEqual(['skill-2', 'skill-1'])
  expect(last?.card.at(-1)).toEqual({ text: '11–12 of 12', isDim: true, buttons: [NEWER] })

  await press($, 'skills:page:newer')
  expect(listed(await skillsShown($))).toEqual(['skill-7', 'skill-6', 'skill-5', 'skill-4', 'skill-3'])
})

test('Skill loads: the card shown on its second page goes back to the first, the new skill first', async ($, on) => {
  const rows = Array.from({ length: 12 }, (_, index) => `skill-${index + 1}`).flatMap(name => [
    skillCallRow(`toolu_${name}`, name),
    skillAnswerRow(`toolu_${name}`, name),
  ])
  const session = skillsSession($, on, rows)
  await session.draw()
  await session.advance(0)
  await press($, 'skills:page:older')
  expect((await skillsShown($))?.card.at(-1)?.text).toBe('6–10 of 12')

  await session.callSkill('toolu_new', 'fresh')
  await session.advance(SEC)
  const shown = await skillsShown($)
  expect(shown?.card[1]?.text).toBe('fresh · project · ● active')
  expect(shown?.card.at(-1)?.text).toBe('1–5 of 13')
})

test('the card holds the widest skill\'s width on every page', async ($, on) => {
  alone(on, skills({ loads: [skillLoad(`plugin-dev:${'x'.repeat(49)}`), ...TWELVE.loads] }))
  const widths: unknown[] = []
  for (const key of ['skills:page:older', 'skills:page:older']) {
    const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
    const tree = await ui.drawn()
    widths.push(JSON.stringify(tree).match(/"minWidth":(\d+)/)?.[1])
    await ui.press({ key })
    await ui.unmount()
  }
  expect(widths).toEqual(['64', '64'])
})

test("with both cards paged, each card's page buttons have keys of their own, and a press turns only its card", async ($, on) => {
  mock.clock(on, { now: NOW })
  quiet(on)
  on('session.id', () => ({ value: 'session-1' }))
  on('session.model', () => ({ value: 'claude-opus-5-5' }))
  const ended = Array.from({ length: 7 }, (_, index) => subagent({ id: `a${index + 1}`, end: 'completed', tookMs: MIN, tokens: 40_000 }))
  on('state.get', { plugin: 'session-state', key: 'subagents' }, () => ({
    value: { value: subagents({ agents: ended, hasSpawned: true }), version: 1 },
  }))
  agents(on)
  holding(on, TWELVE)

  const keysOf = (shown: { card: { buttons?: { key: unknown }[] }[] } | null) => shown?.card.at(-1)?.buttons?.map(button => button.key)
  expect(keysOf(await subagentsShown($))).toEqual(['page:older'])
  expect(keysOf(await skillsShown($))).toEqual(['skills:page:older'])

  await press($, 'skills:page:older')
  expect((await skillsShown($))?.card.at(-1)?.text).toBe('6–10 of 12')
  expect((await subagentsShown($))?.card.at(-1)?.text).toBe('1–5 of 7')
})
