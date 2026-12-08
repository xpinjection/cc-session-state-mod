import { expect, test } from 'claude-code/testing'

import { asCompaction, autoCompactAt, compactionFrom, shareAgainst, wholeShare } from './compaction'

const AUTO = { mode: 'auto', at: 213_000 } as const

// ---- What the share is measured against

test('auto-compact on: the share of the point', () => {
  expect(shareAgainst(130_000, 49, AUTO)).toBe(61)
})

test('auto-compact off: the share of the window', () => {
  expect(shareAgainst(218_000, 82, { mode: 'manual' })).toBe(82)
  expect(shareAgainst(218_000, 82, { mode: 'off' })).toBe(82)
})

test('past the auto-compact point: at most 100%', () => {
  expect(shareAgainst(220_000, 83, AUTO)).toBe(100)
})

test('nothing reported about compaction: the share of the window', () => {
  expect(shareAgainst(98_300, 37, null)).toBe(37)
})

test('the share rounds to the nearest whole percent', () => {
  expect(shareAgainst(150_000, 15, { mode: 'auto', at: 160_000 })).toBe(94)
  expect(shareAgainst(150_000, 56, AUTO)).toBe(70)
  expect(shareAgainst(61_000, 23, AUTO)).toBe(29)
  expect(wholeShare(36.5)).toBe(37)
  expect(wholeShare(-4)).toBe(0)
})

// ---- The state from the breakdown and the command list

test('auto-compact on at a reported point gives the point, whatever the command list says', () => {
  const on = { isAutoCompactEnabled: true, autoCompactThreshold: 213_000 }
  expect(compactionFrom(on, true)).toEqual(AUTO)
  expect(compactionFrom(on, false)).toEqual(AUTO)
  expect(compactionFrom(on, null)).toEqual(AUTO)
  expect(autoCompactAt({ isAutoCompactEnabled: true, autoCompactThreshold: 212_999.6 })).toBe(213_000)
})

test('auto-compact off gives manual with /compact offered, off without, and manual when the list is not known', () => {
  const off = { isAutoCompactEnabled: false }
  expect(compactionFrom(off, true)).toEqual({ mode: 'manual' })
  expect(compactionFrom(off, false)).toEqual({ mode: 'off' })
  expect(compactionFrom(off, null)).toEqual({ mode: 'manual' })
})

test('auto-compact on with no positive point reads as auto-compact off', () => {
  for (const autoCompactThreshold of [undefined, 0, -1, 0.2, Number.NaN, Number.POSITIVE_INFINITY]) {
    const fields = { isAutoCompactEnabled: true, autoCompactThreshold }
    expect(autoCompactAt(fields)).toBeNull()
    expect(compactionFrom(fields, true)).toEqual({ mode: 'manual' })
    expect(compactionFrom(fields, false)).toEqual({ mode: 'off' })
  }
  // A point reported while auto-compact is off counts for nothing.
  expect(compactionFrom({ isAutoCompactEnabled: false, autoCompactThreshold: 213_000 }, true)).toEqual({ mode: 'manual' })
})

test('no breakdown: not known', () => {
  expect(compactionFrom(undefined, true)).toBeNull()
  expect(compactionFrom(undefined, false)).toBeNull()
})

// ---- A kept state

test('a kept state of each mode is used as kept, extra fields dropped', () => {
  expect(asCompaction(AUTO)).toEqual(AUTO)
  expect(asCompaction({ mode: 'manual' })).toEqual({ mode: 'manual' })
  expect(asCompaction({ mode: 'off' })).toEqual({ mode: 'off' })
  expect(asCompaction({ mode: 'manual', at: 5 })).toEqual({ mode: 'manual' })
  expect(asCompaction({ ...AUTO, extra: true })).toEqual(AUTO)
})

test('a malformed state is refused', () => {
  const malformed = [
    { mode: 'auto', at: 0 },
    { mode: 'auto', at: -1 },
    { mode: 'auto', at: 1.5 },
    { mode: 'auto', at: '213000' },
    { mode: 'auto' },
    { mode: 'sometimes' },
    { at: 213_000 },
    'auto',
    [AUTO],
    null,
    undefined,
  ]
  for (const value of malformed) expect(asCompaction(value)).toBeNull()
})
