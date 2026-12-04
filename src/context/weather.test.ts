import { expect, test } from 'claude-code/testing'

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
  const all = [12, 37, 62, 80, 93].map(weatherFor)
  expect(new Set(all.map(w => w.svg)).size).toBe(5)
  expect(new Set(all.map(w => w.color)).size).toBe(5)
  for (const weather of all) {
    expect(weather.svg).toStartWith('<svg ')
    expect(weather.svg).toContain(weather.color)
  }
})
