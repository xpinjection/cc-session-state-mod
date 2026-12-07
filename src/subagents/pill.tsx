// The subagents pill: the robot, the number of agents the main conversation
// started and how many are active, with a hover card whose lines open each
// listed agent, five agents to a page. Each drawing sets the timer for its
// next read and holds the page it drew.
import type { AgentInfo, EngineInterface } from 'claude-code'

import type { CardLine, DesktopUi, Pill } from '../band'
import { armRead, heldSubagents } from './block'
import { ICON_SIZE, ROBOT_ALT, TINT, robot } from './icon'
import { heldPage, holdPage } from './page'
import { nextRead, subagentsView, type PageTurn, type ViewLine } from './view'

/** Shows the agent's transcript in the app; a refused or failed switch shows nothing new. */
async function openAgent($: EngineInterface, agentId: string) {
  try {
    await $.ui.view({ agentId })
  } catch {
    // The view stays where it is.
  }
}

/** Shows another page of the card: holds it with the agents seen when it was turned, and draws the band again. */
function turnPage($: EngineInterface, turn: PageTurn, seen: readonly string[]) {
  holdPage({ page: turn.page, seen })
  try {
    $.ui.invalidate('ui.render')
  } catch {
    // The card stays as drawn.
  }
}

/**
 * A card line as the band draws it: with an `open` button where the view
 * names an agent to open, and `newer` and `older` where it names pages.
 */
function cardLine($: EngineInterface, line: ViewLine, seen: readonly string[]): CardLine {
  const { openId, turns, ...shown } = line
  if (openId !== undefined) {
    return { ...shown, buttons: [{ key: `open:${openId}`, label: 'open', onPress: () => openAgent($, openId) }] }
  }
  if (turns !== undefined) {
    const buttons = turns.map(turn => ({ key: `page:${turn.label}`, label: turn.label, onPress: () => turnPage($, turn, seen) }))
    // The last page keeps `older`'s place, so `newer` does not move under the pointer that just pressed `older`.
    const hasOlder = turns.some(turn => turn.label === 'older')
    return { ...shown, buttons: hasOlder ? buttons : [...buttons, null] }
  }
  return shown
}

/** The agents Claude Code lists, or none when it cannot list them. */
async function listed($: EngineInterface): Promise<AgentInfo[]> {
  try {
    return await $.agent.list()
  } catch {
    return []
  }
}

/** The subagents block's pill, or null while it is hidden. */
export async function subagentsPill($: EngineInterface, ui: DesktopUi): Promise<Pill | null> {
  const value = await heldSubagents($)
  if (value === null) {
    // Nothing read in this process yet: read at once, from the timer.
    armRead($, 0)
    return null
  }
  // No agent yet: hidden, with no other call. An agent with no Agent call and
  // no spawn, such as a command's forked one, is in `startedIds` once a read
  // found it listed.
  if (value.agents.length === 0 && !value.hasSpawned && value.isRead && value.startedIds.length === 0) return null

  const list = await listed($)
  const now = await $.clock.now()
  armRead($, nextRead(value, list, now), now)
  const view = subagentsView(value, list, now, heldPage())
  if (view === null) return null
  holdPage({ page: view.page, seen: view.seen })
  const { Svg, Text } = ui

  const parts = [
    <Svg source={robot()} alt={ROBOT_ALT} width={ICON_SIZE} height={ICON_SIZE} />,
    <Text weight="bold">{`${view.count}`}</Text>,
    ...(view.active > 0 ? [<Text dimColor>{`· ${view.active} active`}</Text>] : []),
  ]

  return { key: 'subagents', tint: TINT, parts, card: view.card.map(line => cardLine($, line, view.seen)), cardWidth: view.cardWidth }
}
