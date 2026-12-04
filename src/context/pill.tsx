// The context pill: the weather, the size and the change, with a hover card.
import type { EngineInterface } from 'claude-code'

import type { CardLine, DesktopUi, Pill } from '../band'
import { currentReading } from './block'
import { short, signed } from './format'
import { ICON_SIZE, weatherFor } from './weather'

/** The pill's light fill and outline; tuned by eye in light and dark themes. */
const TINT = { fill: 'rgba(64,120,200,0.10)', outline: 'rgba(64,120,200,0.30)' }

/** The context block's pill, or null while no size is kept. */
export async function contextPill($: EngineInterface, ui: DesktopUi): Promise<Pill | null> {
  const reading = await currentReading($)
  if (reading === null) return null
  const { Svg, Text } = ui
  const weather = weatherFor(reading.percent)
  const share = `${weather.name} · ${reading.percent}% of ${short(reading.window)}`
  const change = reading.stale ? null : signed(reading.change)

  const parts = [
    <Svg source={weather.svg} alt={share} width={ICON_SIZE} height={ICON_SIZE} />,
    <Text weight="bold" dimColor={reading.stale}>
      {short(reading.tokens)}
    </Text>,
  ]
  if (change !== null) parts.push(<Text dimColor>{change}</Text>)

  const card: CardLine[] = [{ text: share }]
  if (reading.stale) card.push({ text: 'Size updates after the next response', isDim: true })
  else if (change !== null) card.push({ text: `${change} since the last turn`, isDim: true })

  return { key: 'context', tint: TINT, parts, card }
}
