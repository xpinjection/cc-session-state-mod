// The band's blocks, in the order their pills show. A new block is a folder of
// its own under src/, one more line here, a `register` line in src/index.ts,
// and its values in types/index.d.ts.
import type { DesktopUi, Pill } from './band'
import type { EngineInterface } from 'claude-code'
import { cachePill } from './cache/pill'
import { contextPill } from './context/pill'
import { fiveHourPill } from './five-hour/pill'
import { sevenDayPill } from './seven-day/pill'
import { skillsPill } from './skills/pill'
import { subagentsPill } from './subagents/pill'

/**
 * The pills of the blocks that have something to show, in the band's order. A
 * block that cannot work out its pill, such as when a read it makes is
 * refused, has none, and every other block's pill is drawn as it would be.
 * Each block is called by name: `$` may not be passed to a function held in a
 * list.
 */
export async function blockPills($: EngineInterface, ui: DesktopUi): Promise<Pill[]> {
  const pills = [
    await contextPill($, ui).catch(() => null),
    await fiveHourPill($, ui).catch(() => null),
    await sevenDayPill($, ui).catch(() => null),
    await cachePill($, ui).catch(() => null),
    await subagentsPill($, ui).catch(() => null),
    await skillsPill($, ui).catch(() => null),
  ]
  return pills.filter(pill => pill !== null)
}
