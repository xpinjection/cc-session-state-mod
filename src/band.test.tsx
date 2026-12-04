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
  expect(cards[0]?.props).toMatchObject({ display: 'none' })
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
