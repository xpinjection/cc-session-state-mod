// The 5-hour pill: `5h`, the bar, the share used and the time left, with a
// hover card. Each drawing sets the timer for its next look.
import type { EngineInterface } from 'claude-code'

import type { DesktopUi, Pill } from '../band'
import { BAR, LOOKS, bar, barAlt } from './bar'
import { armLook, hasLookedAtStore, heldReading } from './block'
import { fiveHourView, nextLook, type Tone } from './view'
import { reportedWindows } from './windows'

/** The share's color for each tone: the theme's own, readable on light and dark. The 7-day pill uses it too. */
export const TEXT_COLOR: Readonly<Record<Tone, 'warning' | 'error' | undefined>> = {
  green: undefined,
  amber: 'warning',
  red: 'error',
}

/**
 * The five-hour block's pill, or null while it is hidden. Hidden too, with no
 * look at the store, once this process's latest reply reported no 5-hour
 * window: the stored reading is another account's.
 */
export async function fiveHourPill($: EngineInterface, ui: DesktopUi): Promise<Pill | null> {
  if ((await reportedWindows($))?.fiveHour === false) {
    armLook($, null)
    return null
  }
  const reading = await heldReading($)
  if (reading === null) {
    // No time read: with no reading the delay does not depend on it.
    armLook($, nextLook(null, 0, hasLookedAtStore()))
    return null
  }
  const now = await $.clock.now()
  armLook($, nextLook(reading, now, hasLookedAtStore()))
  const view = fiveHourView(reading, now)
  if (view === null) return null
  const { Svg, Text } = ui

  const parts = [
    <Text weight="medium">5h</Text>,
    <Svg source={bar(view.bar, view.tone)} alt={barAlt(view.share)} width={BAR.width} height={BAR.height} />,
    <Text weight="bold" color={TEXT_COLOR[view.tone]}>
      {view.share}
    </Text>,
    <Text dimColor>{`· ${view.left}`}</Text>,
  ]

  return { key: 'five-hour', tint: LOOKS[view.tone].tint, parts, card: view.card }
}
