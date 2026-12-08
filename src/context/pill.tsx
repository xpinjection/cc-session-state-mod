// The context pill: the weather, the size and the change, with a hover card.
// During a turn it draws the size of the latest main-thread response over the
// kept reading, measured against what that reading was measured against.
import type { EngineInterface } from 'claude-code'

import type { DesktopUi, Pill } from '../band'
import { currentLiveSize, currentReading } from './block'
import { short } from './format'
import { changeOf, contextCard, contextWeather, shareLine, shownOf } from './view'
import { ICON_SIZE } from './weather'

/** The pill's light fill and outline; tuned by eye in light and dark themes. */
const TINT = { fill: 'rgba(64,120,200,0.10)', outline: 'rgba(64,120,200,0.30)' }

/** The context block's pill, or null while no size is held or kept. */
export async function contextPill($: EngineInterface, ui: DesktopUi): Promise<Pill | null> {
  const shown = shownOf(await currentReading($), await currentLiveSize($))
  if (shown === null) return null
  const { Svg, Text } = ui
  const change = changeOf(shown)

  const parts = [
    <Svg source={contextWeather(shown).svg} alt={shareLine(shown)} width={ICON_SIZE} height={ICON_SIZE} />,
    <Text weight="bold" dimColor={shown.stale}>
      {short(shown.tokens)}
    </Text>,
  ]
  if (change !== null) parts.push(<Text dimColor>{change}</Text>)

  return { key: 'context', tint: TINT, parts, card: contextCard(shown) }
}
