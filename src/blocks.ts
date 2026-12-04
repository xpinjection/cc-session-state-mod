// The band's blocks, in the order their pills show: a new block is one more
// file and one more line here.
import type { DesktopUi, Pill } from './band'
import type { EngineInterface } from 'claude-code'
import { contextPill } from './context/pill'

/** The pills of the blocks that have something to show, in the band's order. */
export async function blockPills($: EngineInterface, ui: DesktopUi): Promise<Pill[]> {
  const pills = [await contextPill($, ui)]
  return pills.filter(pill => pill !== null)
}
