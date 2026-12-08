// The 7-day pill: `7d` and the share used, tinted by the pace, with a hover
// card. No bar, no time left, no icon. Each drawing sets the timer for its
// next look.
import type { EngineInterface } from 'claude-code'

import type { DesktopUi, Pill } from '../band'
import { LOOKS } from '../five-hour/bar'
import { TEXT_COLOR } from '../five-hour/pill'
import { reportedWindows } from '../five-hour/windows'
import { armLook, hasLookedAtStore, heldSevenDay } from './block'
import { nextLook, sevenDayView } from './view'

/**
 * The seven-day block's pill, or null while it is hidden. Hidden too, with no
 * look at the store, once this process's latest reply reported no 7-day
 * window: the stored reading is another account's.
 */
export async function sevenDayPill($: EngineInterface, ui: DesktopUi): Promise<Pill | null> {
  if ((await reportedWindows($))?.sevenDay === false) {
    armLook($, null)
    return null
  }
  const reading = await heldSevenDay($)
  if (reading === null) {
    // No time read: with no reading the delay does not depend on it.
    armLook($, nextLook(null, 0, hasLookedAtStore()))
    return null
  }
  const now = await $.clock.now()
  armLook($, nextLook(reading, now, hasLookedAtStore()))
  const view = sevenDayView(reading, now)
  if (view === null) return null
  const { Text } = ui

  const parts = [
    <Text weight="medium">7d</Text>,
    <Text weight="bold" color={TEXT_COLOR[view.tone]}>
      {view.share}
    </Text>,
  ]

  return { key: 'seven-day', tint: LOOKS[view.tone].tint, parts, card: view.card }
}
