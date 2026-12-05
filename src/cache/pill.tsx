// The cache pill: the hourglass, the time left or the state, and the `missed`
// mark, with a hover card. Each drawing sets the timer for its next change.
import type { EngineInterface } from 'claude-code'

import type { DesktopUi, Pill } from '../band'
import { armTimer, currentCache } from './block'
import { ICON_SIZE, LOOKS, hourglass, type Tone } from './hourglass'
import { cacheView, isShown, nextChange, type CacheInput } from './view'

/** The text's color for each tone: the theme's own, readable on light and dark. */
const TEXT_COLOR: Readonly<Record<Tone, 'warning' | 'error' | undefined>> = {
  calm: undefined,
  amber: 'warning',
  red: 'error',
  dim: undefined,
}

/** The cache block's pill, or null while it is hidden. */
export async function cachePill($: EngineInterface, ui: DesktopUi): Promise<Pill | null> {
  const kept = await currentCache($)
  const figures = (await $.session.usage()).promptCache
  if (!isShown(figures, kept)) {
    armTimer($, null)
    return null
  }
  const input: CacheInput = { figures, kept, now: await $.clock.now(), model: await $.session.model() }
  armTimer($, nextChange(input))
  const view = cacheView(input)
  if (view === null) return null
  const { Svg, Text } = ui

  const parts = [
    <Svg source={hourglass(view.tone)} alt={view.card[0]?.text ?? 'Prompt cache'} width={ICON_SIZE} height={ICON_SIZE} />,
  ]
  if (view.text !== null) {
    parts.push(
      <Text weight="bold" color={TEXT_COLOR[view.tone]} dimColor={view.tone === 'dim'}>
        {view.text}
      </Text>,
    )
  }
  if (view.isMissed) {
    parts.push(
      <Text weight="medium" color="warning">
        missed
      </Text>,
    )
  }

  return { key: 'cache', tint: LOOKS[view.tone].tint, parts, card: view.card }
}
