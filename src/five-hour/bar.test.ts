import { expect, test } from 'claude-code/testing'

import { BAR, LOOKS, bar, barAlt } from './bar'
import type { Tone } from './view'

const TONES: readonly Tone[] = ['green', 'amber', 'red']

/** The width a part of the bar is drawn with, and where it starts. */
function part(svg: string, id: string) {
  const match = new RegExp(`<rect id="${id}" x="([\\d.]+)" width="([\\d.]+)" height="\\d+" fill="([^"]+)"`).exec(svg)
  return match === null ? null : { x: Number(match[1]), width: Number(match[2]), fill: match[3] }
}

test('with margin, the bar is solid to the share used and hatched grey to the time passed', () => {
  const svg = bar({ solid: 37, hatched: 60, isAhead: false }, 'green')
  expect(part(svg, 'fiveh-solid')).toEqual({ x: 0, width: 25.16, fill: LOOKS.green.color })
  expect(part(svg, 'fiveh-hatch')).toEqual({ x: 25.16, width: 15.64, fill: 'url(#fiveh-margin)' })
})

test('ahead of the clock, the bar is solid to the time passed and hatched in its color to the share used', () => {
  const svg = bar({ solid: 60, hatched: 68, isAhead: true }, 'amber')
  expect(part(svg, 'fiveh-solid')).toEqual({ x: 0, width: 40.8, fill: LOOKS.amber.color })
  expect(part(svg, 'fiveh-hatch')).toEqual({ x: 40.8, width: 5.44, fill: 'url(#fiveh-ahead)' })
  expect(svg).toContain(`<pattern id="fiveh-ahead"`)
  expect(svg).toMatch(new RegExp(`id="fiveh-ahead"[^]*?fill="${LOOKS.amber.color}"/></pattern>`))
})

test('the grey hatching is grey whatever the tone', () => {
  const margin = (tone: Tone) => /<pattern id="fiveh-margin".*?<\/pattern>/.exec(bar({ solid: 10, hatched: 50, isAhead: false }, tone))?.[0]
  expect(margin('green')).toBe(margin('red'))
  for (const tone of TONES) expect(margin(tone)).not.toContain(LOOKS[tone].color)
})

test('the bar is a fixed size, clipped to its rounded track', () => {
  const svg = bar({ solid: 37, hatched: 60, isAhead: false }, 'green')
  expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true)
  expect(svg).toContain(`width="${BAR.width}" height="${BAR.height}" viewBox="0 0 ${BAR.width} ${BAR.height}"`)
  expect(svg).toContain(`<g clip-path="url(#fiveh-track)">`)
  expect(part(bar({ solid: 100, hatched: 100, isAhead: false }, 'red'), 'fiveh-solid')?.width).toBe(BAR.width)
})

test('each tone draws the bar in its own color', () => {
  const colors = TONES.map(tone => LOOKS[tone].color)
  expect(new Set(colors).size).toBe(TONES.length)
  for (const tone of TONES) {
    const svg = bar({ solid: 50, hatched: 70, isAhead: true }, tone)
    expect(part(svg, 'fiveh-solid')?.fill).toBe(LOOKS[tone].color)
    for (const other of TONES.filter(t => t !== tone)) expect(svg).not.toContain(LOOKS[other].color)
  }
})

test('each tone tints the pill in its own color', () => {
  expect(new Set(TONES.map(tone => LOOKS[tone].tint.fill)).size).toBe(TONES.length)
})

test('the bar says what it shows', () => {
  expect(barAlt('37%')).toBe('5-hour limit: 37% used')
})
