// The cache pill: the hourglass, the time left or the state, and the
// `warming` and `missed` marks, with a hover card that offers to keep the
// cache warm. Each drawing sets the timer for its next change, and while
// warming the ping timer too.
import type { EngineInterface } from 'claude-code'

import type { DesktopUi, Pill } from '../band'
import { armTimer, currentCache } from './block'
import { ICON_SIZE, LOOKS, hourglass, type Tone } from './hourglass'
import { cacheView, isShown, nextChange, type CacheInput } from './view'
import { armPingQuietly, currentWarming, pressKeepWarm, pressStop } from './warm'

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
  const warming = await currentWarming($)
  const input: CacheInput = { figures, kept, now: await $.clock.now(), model: await $.session.model(), warming }
  armTimer($, nextChange(input))
  // Again after a reload of the mod, whose old copy's timer ended. A failure
  // there leaves the drawing whole.
  if (warming?.state === 'on') await armPingQuietly($)
  const view = cacheView(input, { keepWarm: length => pressKeepWarm($, length), stop: () => pressStop($) })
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
  if (view.isWarming) {
    parts.push(
      <Text weight="medium" dimColor>
        warming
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
