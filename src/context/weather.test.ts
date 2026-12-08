import { expect, test } from 'claude-code/testing'

import { shareAgainst } from './compaction'
import { weatherFor } from './weather'

test('each share of the window has its weather', () => {
  expect(weatherFor(12).name).toBe('Clear')
  expect(weatherFor(25).name).toBe('Cloudy')
  expect(weatherFor(37).name).toBe('Cloudy')
  expect(weatherFor(50).name).toBe('Showers')
  expect(weatherFor(75).name).toBe('Storm')
  expect(weatherFor(90).name).toBe('Compact soon')
  expect(weatherFor(93).name).toBe('Compact soon')
})

test('each weather has its own icon and color', () => {
  const all = [12, 37, 62, 80, 93].map(percent => weatherFor(percent))
  expect(new Set(all.map(w => w.svg)).size).toBe(5)
  expect(new Set(all.map(w => w.color)).size).toBe(5)
  for (const weather of all) {
    expect(weather.svg).toStartWith('<svg ')
    expect(weather.svg).toContain(weather.color)
  }
})

// ---- Weather from the share in use (adapt-context-to-compaction)

test('the weather follows the share in use, whatever it is measured against', () => {
  expect(weatherFor(12).id).toBe('clear')
  expect(weatherFor(50).id).toBe('showers')
  expect(weatherFor(93).id).toBe('compact')
  // Auto-compact near, window not: 195,000 of a 213,000-token point, 73% of a 266,000-token window.
  const share = shareAgainst(195_000, 73, { mode: 'auto', at: 213_000 })
  expect(share).toBe(92)
  expect(weatherFor(share).id).toBe('compact')
  expect(weatherFor(73).id).toBe('showers')
})

test('compaction off names the last band Nearly full, with the icon, color and id of Compact soon', () => {
  const off = weatherFor(93, true)
  const soon = weatherFor(93)
  expect(off.name).toBe('Nearly full')
  expect(soon.name).toBe('Compact soon')
  expect(off.id).toBe('compact')
  expect(off.svg).toBe(soon.svg)
  expect(off.color).toBe(soon.color)
  // 248,000 of a 266,000-token window, auto-compact off with /compact offered: Compact soon.
  expect(weatherFor(93, false).name).toBe('Compact soon')
})

test('compaction off leaves the other bands as they are', () => {
  for (const percent of [12, 37, 62, 80]) {
    expect(weatherFor(percent, true)).toEqual(weatherFor(percent))
  }
})
