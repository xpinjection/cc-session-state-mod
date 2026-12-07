// The context pill: the weather, the size and the change, with a hover card.
// During a turn it draws the size of the latest main-thread response over the
// kept reading.
import type { EngineInterface } from 'claude-code'

import type { CardLine, DesktopUi, Pill } from '../band'
import { currentLiveSize, currentReading } from './block'
import { short, signed } from './format'
import { ICON_SIZE, weatherFor } from './weather'

/** The pill's light fill and outline; tuned by eye in light and dark themes. */
const TINT = { fill: 'rgba(64,120,200,0.10)', outline: 'rgba(64,120,200,0.30)' }

/** The context block's pill, or null while no size is held or kept. */
export async function contextPill($: EngineInterface, ui: DesktopUi): Promise<Pill | null> {
  const reading = await currentReading($)
  const live = await currentLiveSize($)
  const size = live ?? reading
  if (size === null) return null
  const { Svg, Text } = ui
  // A response during the turn is fresh, and its change runs from the last
  // turn's reading, none after a compaction; without one, the reading as kept.
  const isStale = live === null && reading !== null && reading.stale
  const change =
    live === null
      ? reading === null || reading.stale ? null : signed(reading.change)
      : reading === null || reading.stale ? null : signed(live.tokens - reading.tokens)
  const weather = weatherFor(size.percent)
  const share = `${weather.name} · ${size.percent}% of ${short(size.window)}`

  const parts = [
    <Svg source={weather.svg} alt={share} width={ICON_SIZE} height={ICON_SIZE} />,
    <Text weight="bold" dimColor={isStale}>
      {short(size.tokens)}
    </Text>,
  ]
  if (change !== null) parts.push(<Text dimColor>{change}</Text>)

  const card: CardLine[] = [{ text: share }]
  if (isStale) card.push({ text: 'Size updates after the next response', isDim: true })
  else if (change !== null) card.push({ text: `${change} since the last turn`, isDim: true })

  return { key: 'context', tint: TINT, parts, card }
}
