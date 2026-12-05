// The band's blocks, in the order their pills show: a new block is one more
// file and one more line here.
import type { DesktopUi, Pill } from './band'
import type { EngineInterface } from 'claude-code'
import { cachePill } from './cache/pill'
import { contextPill } from './context/pill'
import { fiveHourPill } from './five-hour/pill'
import { sevenDayPill } from './seven-day/pill'
import { subagentsPill } from './subagents/pill'

/** The pills of the blocks that have something to show, in the band's order. */
export async function blockPills($: EngineInterface, ui: DesktopUi): Promise<Pill[]> {
  const pills = [
    await contextPill($, ui),
    await fiveHourPill($, ui),
    await sevenDayPill($, ui),
    await cachePill($, ui),
    await subagentsPill($, ui),
  ]
  return pills.filter(pill => pill !== null)
}
