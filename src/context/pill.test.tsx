import type { On } from 'claude-code'
import { expect, test } from 'claude-code/testing'

import { BAND, elementsOf, reading, shown } from '../testkit'

function kept(on: On, value: unknown) {
  on('state.get', () => ({ value: { value, version: 1 } }))
}

test('the card gives the weather, the share of the window and the turn change', async ($, on) => {
  kept(on, reading({ tokens: 98_420, window: 266_000, percent: 37, change: 5_300 }))

  expect(await shown($)).toEqual({
    size: '98.4k',
    isDim: false,
    change: '+5.3k',
    card: ['Cloudy · 37% of 266k', '+5.3k since the last turn'],
  })
})

test('a drop shows with its sign', async ($, on) => {
  kept(on, reading({ change: -1_200 }))

  expect(await shown($)).toMatchObject({
    change: '-1.2k',
    card: ['Cloudy · 37% of 266k', '-1.2k since the last turn'],
  })
})

test('with no change, the card has the first line alone', async ($, on) => {
  kept(on, reading({ change: null }))

  expect(await shown($)).toMatchObject({ change: null, card: ['Cloudy · 37% of 266k'] })
})

test('a stale pill dims its size and says when it updates', async ($, on) => {
  kept(on, reading({ change: null, stale: true }))

  expect(await shown($)).toEqual({
    size: '98.4k',
    isDim: true,
    change: null,
    card: ['Cloudy · 37% of 266k', 'Size updates after the next response'],
  })
})

test('the weather icon names what it shows', async ($, on) => {
  kept(on, reading({ percent: 93, tokens: 930_000, window: 1_000_000 }))

  const ui = await $.ui.mount({ ...BAND, surface: 'desktop' })
  const [icon] = elementsOf(await ui.drawn(), el => el.type === 'Svg')
  await ui.unmount()

  expect(icon?.props?.alt).toBe('Compact soon · 93% of 1M')
  expect(String(icon?.props?.source)).toContain('#d64545')
})
