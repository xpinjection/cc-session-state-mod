// The subagents pill: the robot, the number of agents the main conversation
// started and how many are active, with a hover card whose lines open each
// listed agent. Each drawing sets the timer for its next read.
import type { AgentInfo, EngineInterface } from 'claude-code'

import type { CardLine, DesktopUi, Pill } from '../band'
import { armRead, heldSubagents } from './block'
import { ICON_SIZE, ROBOT_ALT, TINT, robot } from './icon'
import { nextRead, subagentsView, type ViewLine } from './view'

/** Shows the agent's transcript in the app; a refused or failed switch shows nothing new. */
async function openAgent($: EngineInterface, agentId: string) {
  try {
    await $.ui.view({ agentId })
  } catch {
    // The view stays where it is.
  }
}

/** A card line as the band draws it: with an `open` button where the view names an agent to open. */
function cardLine($: EngineInterface, line: ViewLine): CardLine {
  const { openId, ...shown } = line
  if (openId === undefined) return shown
  return { ...shown, button: { key: `open:${openId}`, label: 'open', onPress: () => openAgent($, openId) } }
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
  // No agent yet: hidden, with no other call.
  if (value.agents.length === 0 && !value.hasSpawned && value.isRead) return null

  const list = await listed($)
  const now = await $.clock.now()
  armRead($, nextRead(value, list, now), now)
  const view = subagentsView(value, list, now)
  if (view === null) return null
  const { Svg, Text } = ui

  const parts = [
    <Svg source={robot()} alt={ROBOT_ALT} width={ICON_SIZE} height={ICON_SIZE} />,
    <Text weight="bold">{`${view.count}`}</Text>,
    ...(view.active > 0 ? [<Text dimColor>{`· ${view.active} active`}</Text>] : []),
  ]

  return { key: 'subagents', tint: TINT, parts, card: view.card.map(line => cardLine($, line)) }
}
