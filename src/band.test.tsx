import type { On } from 'claude-code'
import { expect, test } from 'claude-code/testing'

import { BAND, elementsOf, reading } from './testkit'

const SURFACES = ['terminal', 'desktop'] as const

test('the terminal shows nothing of the mod, even with a pill to show', async ($, on) => {
  on('state.get', () => ({ value: { value: reading(), version: 1 } }))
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
  on('state.get', () => ({ value: { value: reading(), version: 1 } }))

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
  on('state.get', () => ({ value: { value: reading(), version: 1 } }))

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

test('while a survey holds the band, the mod yields to it', async ($, on) => {
  on('state.get', () => ({ value: { value: reading(), version: 1 } }))
  on('ui.render', { component: 'AbovePrompt' }, ($, e) => {
    const { Text } = $.ui.resolve(e)
    return <Text>survey</Text>
  })

  const ui = await $.ui.mount({
    ...BAND,
    surface: 'desktop',
    props: { ...BAND.props, hasSurvey: true },
  })

  expect((await ui.find({ type: 'Text' }))?.text).toBe('survey')
  await ui.unmount()
})

test('a narrow window keeps every pill whole: it wraps the row, never the pill', async ($, on) => {
  on('state.get', () => ({ value: { value: reading(), version: 1 } }))

  const drawn = []
  for (const bodyColumns of [120, 16]) {
    const ui = await $.ui.mount({ ...BAND, surface: 'desktop', props: { ...BAND.props, bodyColumns } })
    drawn.push(await ui.drawn())
    await ui.unmount()
  }

  // The same tree at any width: a row that wraps, pills that never shrink.
  expect(drawn[1]).toEqual(drawn[0])
  const [pill] = elementsOf(drawn[1], el => el.props?.key === 'context')
  expect(pill?.props).toMatchObject({ flexShrink: 0 })
  expect(elementsOf(pill, el => el.type === 'Text' && el.props?.wrap !== undefined)).toHaveLength(0)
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
    on('state.get', () => ({ value: { value: reading(), version: 1 } }))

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
