import type { On } from 'claude-code'
import { expect, mock, test } from 'claude-code/testing'

import type { ReportedWindows } from '../types'
import { drawPill } from './band'
import {
  BAND,
  agents,
  cacheEngine,
  elementsOf,
  fiveHour,
  kept,
  listedAgent,
  pillKeys,
  promptCache,
  quiet,
  reading,
  sevenDay,
  store,
  subagent,
  subagents,
} from './testkit'

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR

const SURFACES = ['terminal', 'desktop'] as const

test('the terminal shows nothing of the mod, even with a pill to show', async ($, on) => {
  kept(on, reading())
  // Stands for what Claude Code draws above the prompt without the mod.
  on('ui.render', { component: 'AbovePrompt' }, ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })

  const ui = await $.ui.mount({ ...BAND, surface: 'terminal' })

  expect(await ui.drawn()).toMatchObject({ type: 'Text' })
  expect((await ui.find({ type: 'Text' }))?.text).toBe('engine')
  expect(await ui.find({ type: 'Box', key: 'context' })).toBeUndefined()
  await ui.unmount()
})

test('with no pill to show, no surface shows anything of the mod', async ($, on) => {
  quiet(on)
  on('ui.render', { component: 'AbovePrompt' }, ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })

  for (const surface of SURFACES) {
    const ui = await $.ui.mount({ ...BAND, surface })
    expect((await ui.find({ type: 'Text' }))?.text).toBe('engine')
    expect(await ui.find({ type: 'Box' })).toBeUndefined()
    await ui.unmount()
  }
})

test('the desktop app shows a pill in a wrapping row', async ($, on) => {
  kept(on, reading())

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const row = await ui.drawn()
  const pill = await ui.find({ type: 'Box', key: 'context' })

  expect(row).toMatchObject({ type: 'Box' })
  expect((row as { props: Record<string, unknown> }).props).toMatchObject({
    flexDirection: 'row',
    flexWrap: 'wrap',
  })
  expect(pill?.props).toMatchObject({ flexShrink: 0, borderStyle: 'round' })
  await ui.unmount()
})

test('a pill hides its hover card until the pointer is over it', async ($, on) => {
  kept(on, reading())

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const [pill] = elementsOf(await ui.drawn(), el => el.props?.key === 'context')
  const cards = elementsOf(pill, el => el.props?.position === 'absolute')

  expect(cards).toHaveLength(1)
  // Placed over what is above the pill, so it shows above the band.
  expect(cards[0]?.props).toMatchObject({ display: 'none', position: 'absolute', bottom: 1 })
  expect(cards[0]?.props?.key).toBeUndefined()
  expect(cards[0]?.hover).toEqual({ display: 'flex' })
  await ui.unmount()
})

/** Stands for Claude Code above the prompt: its survey while one is open, else its own line. */
function surveyEngine(on: On) {
  on('ui.render', { component: 'AbovePrompt' }, ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>{e.props.hasSurvey ? 'survey' : 'engine'}</Text>
  })
}

test('while a survey holds the band, the mod yields to it', async ($, on) => {
  kept(on, reading())
  surveyEngine(on)

  const ui = await $.ui.mount({
    ...BAND,
    surface: 'desktop',
    props: { ...BAND.props, hasSurvey: true },
  })

  expect(await ui.drawn()).toMatchObject({ type: 'Text', children: ['survey'] })
  expect((await ui.find({ type: 'Text' }))?.text).toBe('survey')
  expect(await ui.find({ type: 'Box', key: 'context' })).toBeUndefined()
  await ui.unmount()
})

test('once the survey closes, the band is drawn again with its pill', async ($, on) => {
  kept(on, reading())
  surveyEngine(on)

  const during = await $.ui.mount({ ...BAND, surface: 'desktop', props: { ...BAND.props, hasSurvey: true } })
  expect(await during.find({ type: 'Box', key: 'context' })).toBeUndefined()
  await during.unmount()

  const after = await $.ui.mount({ ...BAND, surface: 'desktop', props: { ...BAND.props, hasSurvey: false } })
  expect(await after.find({ type: 'Box', key: 'context' })).toBeDefined()
  expect(elementsOf(await after.drawn(), el => el.props?.key === 'context')).toHaveLength(1)
  await after.unmount()
})

test('a narrow window keeps every pill whole: it wraps the row, never the pill', async ($, on) => {
  // Every block has a pill to show: a context reading, both limit readings, a
  // warm prompt cache, and an ended agent beside a running one.
  mock.clock(on, { now: DAY })
  on('ui.invalidate', () => ({ value: undefined }))
  store(on)
  cacheEngine(on, { promptCache: promptCache({ expiresAt: DAY + 40 * MIN }), model: 'claude-opus-5-5', sessionId: 'session-1' })
  on('state.get', { plugin: 'session-state', key: 'reading' }, () => ({ value: { value: reading(), version: 1 } }))
  on('state.get', { plugin: 'session-state', key: 'fiveHour' }, () => ({
    value: { value: fiveHour({ at: DAY, resetsAt: DAY + HOUR }), version: 1 },
  }))
  on('state.get', { plugin: 'session-state', key: 'sevenDay' }, () => ({ value: { value: sevenDay({ at: DAY }), version: 1 } }))
  const running = subagents({ agents: [subagent({ id: 'a1', end: 'completed', tookMs: MIN }), subagent({ id: 'r1' })], hasSpawned: true })
  on('state.get', { plugin: 'session-state', key: 'subagents' }, () => ({ value: { value: running, version: 1 } }))
  agents(on).list = [listedAgent({ id: 'r1', startTime: DAY - MIN })]

  // The band never reads the window's width: the row's wrap and each pill's
  // fixed width are what move a pill onto another line instead of shrinking it.
  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const row = await ui.drawn()
  await ui.unmount()
  const pills = elementsOf(row, el => el.props?.borderStyle === 'round' && el.props?.key !== undefined)

  expect((row as { props: Record<string, unknown> }).props).toMatchObject({ flexDirection: 'row', flexWrap: 'wrap' })
  expect(pills.map(pill => pill.props?.key)).toEqual(['context', 'five-hour', 'seven-day', 'cache', 'subagents'])
  for (const pill of pills) {
    expect(pill.props).toMatchObject({ flexShrink: 0 })
    // No text in a pill sets a wrap of its own: at the pill's full width, none breaks or is cut.
    expect(elementsOf(pill, el => el.type === 'Text' && el.props?.wrap !== undefined)).toHaveLength(0)
  }
})

test("a block that cannot work out its pill leaves out only its own: the others are drawn in the band's order", async ($, on) => {
  quiet(on)
  mock.clock(on, { now: DAY })
  on('ui.invalidate', () => ({ value: undefined }))
  store(on)
  on('session.id', () => ({ value: 'session-1' }))
  on('state.get', { plugin: 'session-state', key: 'reading' }, () => ({ value: { value: reading(), version: 1 } }))
  // The 5-hour block's read of what it draws from is refused.
  on('state.get', { plugin: 'session-state', key: 'fiveHour' }, () => ({ deny: 'not now' }))
  on('state.get', { plugin: 'session-state', key: 'sevenDay' }, () => ({ value: { value: sevenDay({ at: DAY }), version: 1 } }))

  expect(await pillKeys($)).toEqual(['context', 'seven-day'])
})

/**
 * Every block but the subagents block has something to show: a context
 * reading, both limit readings and a warm prompt cache; `windows` says which
 * windows the session's latest reply reported.
 */
function everyPill(on: On, windows: ReportedWindows) {
  mock.clock(on, { now: DAY })
  on('ui.invalidate', () => ({ value: undefined }))
  store(on)
  cacheEngine(on, { promptCache: promptCache({ expiresAt: DAY + 40 * MIN }), model: 'claude-opus-5-5', sessionId: 'session-1' })
  on('state.get', { plugin: 'session-state', key: 'reading' }, () => ({ value: { value: reading(), version: 1 } }))
  on('state.get', { plugin: 'session-state', key: 'fiveHour' }, () => ({
    value: { value: fiveHour({ at: DAY, resetsAt: DAY + HOUR }), version: 1 },
  }))
  on('state.get', { plugin: 'session-state', key: 'sevenDay' }, () => ({ value: { value: sevenDay({ at: DAY }), version: 1 } }))
  on('state.get', { plugin: 'session-state', key: 'windows' }, () => ({ value: { value: windows, version: 1 } }))
}

test('with both windows reported, both limit pills are drawn between the context and cache pills', async ($, on) => {
  everyPill(on, { fiveHour: true, sevenDay: true })

  expect(await pillKeys($)).toEqual(['context', 'five-hour', 'seven-day', 'cache'])
})

test('with no 5-hour window reported, the 7-day pill is drawn right after the context pill', async ($, on) => {
  everyPill(on, { fiveHour: false, sevenDay: true })

  expect(await pillKeys($)).toEqual(['context', 'seven-day', 'cache'])
})

test('with neither window reported, the cache pill is drawn right after the context pill', async ($, on) => {
  everyPill(on, { fiveHour: false, sevenDay: false })

  expect(await pillKeys($)).toEqual(['context', 'cache'])
})

test('when no block can work out its pill, the band leaves the area above the prompt to Claude Code', async ($, on) => {
  quiet(on)
  mock.clock(on, { now: DAY })
  on('ui.invalidate', () => ({ value: undefined }))
  store(on)
  on('session.id', () => ({ value: 'session-1' }))
  // Every block's read of what it draws from is refused.
  on('state.get', { plugin: 'session-state' }, () => ({ deny: 'not now' }))
  on('ui.render', { component: 'AbovePrompt' }, ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>engine</Text>
  })

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  expect(await ui.drawn()).toMatchObject({ type: 'Text', children: ['engine'] })
  expect(await ui.find({ type: 'Box' })).toBeUndefined()
  await ui.unmount()
})

/** Another mod that draws a row of its own above the prompt. */
const OTHER_MOD = {
  name: 'other-mod',
  register: (hooks: On) => {
    hooks('ui.render', { component: 'AbovePrompt' }, ($, e) => {
      const { Text } = $.ui.resolve(e)
      return <Text>other mod</Text>
    })
  },
}

test(
  "another mod's row above the prompt is drawn as that mod drew it, beside the band",
  { plugins: [OTHER_MOD] },
  async ($, on) => {
    kept(on, reading())

    const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
    const tree = await ui.drawn()
    await ui.unmount()

    // The band stacks one row per mod, each marked with the mod that drew it.
    const rows = elementsOf(tree, el => (el as { part?: { plugin?: string } }).part !== undefined) as {
      part: { plugin: string }
    }[]
    const byMod = Object.fromEntries(rows.map(row => [row.part.plugin, row]))
    expect(Object.keys(byMod).sort()).toEqual(['other-mod', 'session-state'])
    expect(byMod['other-mod']).toMatchObject({ type: 'Text', children: ['other mod'] })
    expect(elementsOf(byMod['session-state'], el => el.props?.key === 'context')).toHaveLength(1)
  },
)

test('a pill with no card lines draws without a card', async ($, on) => {
  quiet(on)
  // Stands for a block whose pill has no hover card: drawn where the band is.
  on('ui.render', { component: 'AbovePrompt' }, ($, e) => {
    const ui = $.ui.resolve({ ...e, surface: 'desktop' })
    return drawPill(ui, {
      key: 'bare',
      tint: { fill: 'rgba(0,0,0,0.1)', outline: 'rgba(0,0,0,0.3)' },
      parts: [<ui.Text>bare</ui.Text>],
      card: [],
    })
  })

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const [pill] = elementsOf(await ui.drawn(), el => el.props?.key === 'bare')
  await ui.unmount()

  expect(pill?.children).toEqual([expect.objectContaining({ type: 'Text', children: ['bare'] })])
})

test("a card line's buttons are drawn dim, in order and a cell apart at the end of its line, with room above and below", async ($, on) => {
  quiet(on)
  // Stands for a block whose card lines hold buttons: drawn where the band is.
  on('ui.render', { component: 'AbovePrompt' }, ($, e) => {
    const ui = $.ui.resolve({ ...e, surface: 'desktop' })
    return drawPill(ui, {
      key: 'buttons',
      tint: { fill: 'rgba(0,0,0,0.1)', outline: 'rgba(0,0,0,0.3)' },
      parts: [<ui.Text>buttons</ui.Text>],
      card: [
        { text: 'Heading' },
        { text: 'First line', buttons: [{ key: 'open:1', label: 'open', onPress: () => undefined }] },
        { text: 'A detail', isDim: true },
        {
          text: 'Pages',
          isDim: true,
          buttons: [
            { key: 'page:newer', label: 'newer', onPress: () => undefined },
            { key: 'page:older', label: 'older', onPress: () => undefined },
          ],
        },
        { text: 'No buttons', buttons: [] },
        { text: 'Last page', buttons: [{ key: 'page:newer', label: 'newer', onPress: () => undefined }, null] },
        {
          text: 'Three lengths',
          buttons: [
            { key: 'len:2', label: '2h', onPress: () => undefined },
            { key: 'len:4', label: '4h', onPress: () => undefined },
            { key: 'len:8', label: '8h', onPress: () => undefined },
          ],
        },
      ],
    })
  })

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const [pill] = elementsOf(await ui.drawn(), el => el.props?.key === 'buttons')
  const [card] = elementsOf(pill, el => el.props?.position === 'absolute')
  const lines = (card?.children ?? []) as { type?: string; props?: Record<string, unknown>; children?: unknown[] }[]

  // A line with no button, or an empty list, is its Text alone.
  expect(lines.map(line => line.type)).toEqual(['Text', 'Box', 'Text', 'Box', 'Text', 'Box', 'Box'])
  for (const row of [lines[1], lines[3], lines[6]]) {
    expect(row?.props).toMatchObject({
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginY: 'xs',
    })
  }
  // The text at the left, the buttons together at the right, a cell apart.
  const buttonRow = (props: Record<string, unknown>) => {
    expect(props).toMatchObject({ flexDirection: 'row', columnGap: 1 })
  }
  expect(lines[1]?.children).toEqual([
    expect.objectContaining({ type: 'Text', children: ['First line'] }),
    expect.objectContaining({
      type: 'Box',
      children: [expect.objectContaining({ type: 'Button', props: expect.objectContaining({ key: 'open:1', label: 'open', dimColor: true }) })],
    }),
  ])
  expect(lines[3]?.children).toEqual([
    expect.objectContaining({ type: 'Text', props: expect.objectContaining({ dimColor: true }), children: ['Pages'] }),
    expect.objectContaining({
      type: 'Box',
      children: [
        expect.objectContaining({ type: 'Button', props: expect.objectContaining({ key: 'page:newer', label: 'newer', dimColor: true }) }),
        expect.objectContaining({ type: 'Button', props: expect.objectContaining({ key: 'page:older', label: 'older', dimColor: true }) }),
      ],
    }),
  ])
  // Three buttons on one line keep their keys and their order.
  expect(lines[6]?.children).toEqual([
    expect.objectContaining({ type: 'Text', children: ['Three lengths'] }),
    expect.objectContaining({
      type: 'Box',
      children: [
        expect.objectContaining({ type: 'Button', props: expect.objectContaining({ key: 'len:2', label: '2h', dimColor: true }) }),
        expect.objectContaining({ type: 'Button', props: expect.objectContaining({ key: 'len:4', label: '4h', dimColor: true }) }),
        expect.objectContaining({ type: 'Button', props: expect.objectContaining({ key: 'len:8', label: '8h', dimColor: true }) }),
      ],
    }),
  ])
  for (const row of [lines[1], lines[3], lines[5], lines[6]]) buttonRow(((row?.children?.[1] as { props?: Record<string, unknown> })?.props) ?? {})
  // A null keeps a button's room empty after the buttons before it.
  expect(lines[5]?.children?.[1]).toEqual(
    expect.objectContaining({
      children: [
        expect.objectContaining({ type: 'Button', props: expect.objectContaining({ key: 'page:newer' }) }),
        expect.objectContaining({ type: 'Box', props: expect.objectContaining({ width: 8 }) }),
      ],
    }),
  )
  // The pill's own parts hold no button.
  expect((pill?.children ?? []).filter(child => (child as { type?: string }).type === 'Button')).toEqual([])

  await ui.unmount()
})
