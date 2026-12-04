import { expect, test } from 'claude-code/testing'

import { short, signed } from './format'

test('a size in short form', () => {
  expect(short(950)).toBe('950')
  expect(short(98_312)).toBe('98.3k')
  expect(short(5_000)).toBe('5k')
  expect(short(107_400)).toBe('107k')
  expect(short(1_234_000)).toBe('1.2M')
})

test('a size that rounds up to the next step is shown in it', () => {
  expect(short(999)).toBe('999')
  expect(short(99_960)).toBe('100k')
  expect(short(999_600)).toBe('1M')
  expect(short(1_000_000)).toBe('1M')
})

test('a change with its sign', () => {
  expect(signed(5_300)).toBe('+5.3k')
  expect(signed(-412_000)).toBe('-412k')
  expect(signed(-950)).toBe('-950')
})

test('no change shows nothing', () => {
  expect(signed(0)).toBeNull()
  expect(signed(null)).toBeNull()
})
