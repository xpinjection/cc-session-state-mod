import { expect, test } from 'claude-code/testing'

import type { LiveSize } from '../../types'
import { reading } from '../testkit'
import { changeOf, contextCard, contextWeather, shareLine, shownOf, type ContextShown } from './view'

const AUTO = { mode: 'auto', at: 213_000 } as const

/** The card's lines as text, each dim line marked with a leading `~`. */
const lines = (shown: ContextShown) => contextCard(shown).map(line => (line.isDim === true ? `~${line.text}` : line.text))

const live = (fields: Partial<LiveSize> = {}): LiveSize => ({
  tokens: 150_000,
  window: 266_000,
  percent: 56,
  turnId: 'turn-2',
  sessionId: 'session-1',
  ...fields,
})

// ---- Hover card

test('after a turn with auto-compact on: the share of the point, the point, then the change', () => {
  expect(lines(reading({ tokens: 98_300, percent: 46, change: 5_300, compaction: AUTO }))).toEqual([
    'Cloudy · 46%',
    '~Auto-compact is on at 213k',
    '~+5.3k since the last turn',
  ])
})

test('auto-compact off: the share of the window, named, then that auto-compact is off', () => {
  expect(lines(reading({ tokens: 218_000, percent: 82, change: null, compaction: { mode: 'manual' } }))).toEqual([
    'Storm · 82% of 266k',
    '~Auto-compact is off',
  ])
})

test('compaction off: that compaction is off', () => {
  expect(lines(reading({ tokens: 160_000, percent: 60, change: null, compaction: { mode: 'off' } }))).toEqual([
    'Showers · 60% of 266k',
    '~Compaction is off',
  ])
})

test('compaction off and nearly full: Nearly full, and what frees the window', () => {
  const shown = reading({ tokens: 248_000, percent: 93, change: null, compaction: { mode: 'off' } })
  expect(lines(shown)).toEqual(['Nearly full · 93% of 266k', '~Compaction is off: /clear or a new session frees the window'])
  expect(contextWeather(shown).id).toBe('compact')
})

test('compaction state not known: the first line alone, with the window', () => {
  expect(lines(reading({ tokens: 98_300, percent: 37, change: null, compaction: null }))).toEqual(['Cloudy · 37% of 266k'])
})

test('no change to show: the first line and the line on auto-compact alone', () => {
  expect(lines(reading({ tokens: 98_300, percent: 46, change: null, compaction: AUTO }))).toEqual([
    'Cloudy · 46%',
    '~Auto-compact is on at 213k',
  ])
  expect(lines(reading({ tokens: 98_300, percent: 46, change: 0, compaction: AUTO }))).toHaveLength(2)
})

test('a stale card gives the line on what the share was measured against between the first line and the stale line', () => {
  const stale = reading({ tokens: 150_000, percent: 70, change: null, stale: true, compaction: AUTO })
  expect(lines(stale)).toEqual(['Showers · 70%', '~Auto-compact is on at 213k', '~Size updates after the next response'])
  expect(changeOf(stale)).toBeNull()
  expect(changeOf({ ...stale, change: 1_200 })).toBeNull()
})

test('a reading kept before compaction was read draws as it did', () => {
  const kept = reading({ tokens: 98_300, percent: 37, change: null })
  expect('compaction' in kept).toBe(false)
  expect(lines(kept)).toEqual(['Cloudy · 37% of 266k'])
  expect(shareLine(kept)).toBe('Cloudy · 37% of 266k')
})

// ---- The size in view during a turn

test('a response during a turn is measured against what the kept reading was measured against', () => {
  const shown = shownOf(reading({ tokens: 120_000, percent: 56, compaction: AUTO }), live({ tokens: 150_000, percent: 56 }))
  expect(shown).toEqual({ tokens: 150_000, window: 266_000, percent: 70, change: 30_000, stale: false, compaction: AUTO })
  expect(lines(shown!)).toEqual(['Showers · 70%', '~Auto-compact is on at 213k', '~+30k since the last turn'])
})

test('a response with no kept reading is measured against the window, with no line on compaction', () => {
  const shown = shownOf(null, live({ tokens: 61_000, percent: 23 }))
  expect(shown).toEqual({ tokens: 61_000, window: 266_000, percent: 23, change: null, stale: false, compaction: null })
  expect(lines(shown!)).toEqual(['Clear · 23% of 266k'])
})

test('a response over a stale reading is fresh, keeps its state, and shows no change', () => {
  const shown = shownOf(reading({ change: null, stale: true, compaction: { mode: 'off' } }), live({ tokens: 248_000, percent: 93 }))
  expect(shown).toMatchObject({ percent: 93, change: null, stale: false, compaction: { mode: 'off' } })
  expect(shareLine(shown!)).toBe('Nearly full · 93% of 266k')
})

test('with no response held, the size in view is the kept reading; with neither, none', () => {
  const kept = reading({ compaction: AUTO })
  expect(shownOf(kept, null)).toBe(kept)
  expect(shownOf(null, null)).toBeNull()
})
