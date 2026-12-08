// What the context pill shows, as plain data: the size in view (the turn's
// latest response over the kept reading), its weather, and the hover card's
// lines. Pure: the pill draws it.
import type { LiveSize, Reading } from '../../types'
import type { CardLine } from '../band'
import { compactionOf } from './block'
import { shareAgainst } from './compaction'
import { short, signed } from './format'
import { weatherFor, type Weather } from './weather'

/** The size in view, shaped as a reading: its share is against `compaction`, and `change` is shown unless stale. */
export type ContextShown = Pick<Reading, 'tokens' | 'window' | 'percent' | 'change' | 'stale' | 'compaction'>

/**
 * The size in view, or null while none is held or kept. A response during
 * the turn is fresh, measured against what the kept reading was measured
 * against (the window when none is kept), and its change runs from the last
 * turn's reading, none after a compaction; without one, the reading as kept.
 */
export function shownOf(reading: Reading | null, live: LiveSize | null): ContextShown | null {
  if (live === null) return reading
  const compaction = compactionOf(reading)
  return {
    tokens: live.tokens,
    window: live.window,
    percent: shareAgainst(live.tokens, live.percent, compaction),
    change: reading === null || reading.stale ? null : live.tokens - reading.tokens,
    stale: false,
    compaction,
  }
}

/** The weather for the size in view: its last band is Nearly full while compaction is off altogether. */
export function contextWeather(shown: ContextShown): Weather {
  return weatherFor(shown.percent, shown.compaction?.mode === 'off')
}

/** The change in short form with its sign, or null when none is shown (stale, none known, or zero). */
export function changeOf(shown: ContextShown): string | null {
  return shown.stale ? null : signed(shown.change)
}

/**
 * The weather and the share: of the auto-compact point while auto-compact is
 * on (`Showers · 61%`), else of the window, which it names (`Storm · 82% of 266k`).
 */
export function shareLine(shown: ContextShown): string {
  const { name } = contextWeather(shown)
  return shown.compaction?.mode === 'auto'
    ? `${name} · ${shown.percent}%`
    : `${name} · ${shown.percent}% of ${short(shown.window)}`
}

/** What the share is measured against, or null when that is not known. */
function compactionLine(shown: ContextShown): string | null {
  const { compaction } = shown
  if (compaction === null || compaction === undefined) return null
  if (compaction.mode === 'auto') return `Auto-compact is on at ${short(compaction.at)}`
  if (compaction.mode === 'manual') return 'Auto-compact is off'
  return contextWeather(shown).id === 'compact'
    ? 'Compaction is off: /clear or a new session frees the window'
    : 'Compaction is off'
}

/**
 * The hover card's lines: the weather and the share; then, dim, what the
 * share is measured against when known; then, dim, that a stale size updates
 * after the next response, or the change since the last turn.
 */
export function contextCard(shown: ContextShown): CardLine[] {
  const card: CardLine[] = [{ text: shareLine(shown) }]
  const measured = compactionLine(shown)
  if (measured !== null) card.push({ text: measured, isDim: true })
  const change = changeOf(shown)
  if (shown.stale) card.push({ text: 'Size updates after the next response', isDim: true })
  else if (change !== null) card.push({ text: `${change} since the last turn`, isDim: true })
  return card
}
