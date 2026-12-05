import { expect, test } from 'claude-code/testing'

import { ICON_SIZE, LOOKS, hourglass, type Tone } from './hourglass'

const TONES: readonly Tone[] = ['calm', 'amber', 'red', 'dim']

test('each tone draws the hourglass in its own color', () => {
  const colors = TONES.map(tone => LOOKS[tone].color)
  expect(new Set(colors).size).toBe(TONES.length)

  for (const tone of TONES) {
    const svg = hourglass(tone)
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true)
    expect(svg).toContain(`width="${ICON_SIZE}" height="${ICON_SIZE}" viewBox="0 0 24 24"`)
    expect(svg).toContain(LOOKS[tone].color)
    for (const other of TONES.filter(t => t !== tone)) expect(svg).not.toContain(LOOKS[other].color)
  }
})

test('each tone tints the pill in its own color', () => {
  const fills = TONES.map(tone => LOOKS[tone].tint.fill)
  expect(new Set(fills).size).toBe(TONES.length)
})
