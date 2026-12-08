// The skills pill: the book, the number of skills the main conversation
// loaded and how many are active in the current turn, with a hover card of
// the skills, five to a page. Each drawing holds the page it drew.
import type { EngineInterface } from 'claude-code'

import type { CardLine, DesktopUi, Pill } from '../band'
import { pageButtons, type PageTurn } from '../card-pages'
import { armRead, heldSkills } from './block'
import { BOOK_ALT, ICON_SIZE, TINT, book } from './icon'
import { heldPage, holdPage } from './page'
import { skillsView, type SkillsLine } from './view'

/** Shows another page of the card: holds it with the loads counted when it was turned, and draws the band again. */
function turnPage($: EngineInterface, turn: PageTurn, loads: number) {
  holdPage({ page: turn.page, loads })
  try {
    $.ui.invalidate('ui.render')
  } catch {
    // The card stays as drawn.
  }
}

/** A card line as the band draws it: with `newer` and `older` where the view names pages. */
function cardLine($: EngineInterface, line: SkillsLine, loads: number): CardLine {
  const { turns, ...shown } = line
  if (turns === undefined) return shown
  // Keys of its own, apart from the subagents card's `page:` buttons in the same band.
  return { ...shown, buttons: pageButtons(turns, turn => turnPage($, turn, loads), 'skills:page') }
}

/** The skills block's pill, or null while it is hidden. */
export async function skillsPill($: EngineInterface, ui: DesktopUi): Promise<Pill | null> {
  const value = await heldSkills($)
  if (value === null) {
    // Nothing read in this process yet: read at once, from the timer.
    armRead($, 0)
    return null
  }
  // No skill yet: hidden, with no other call.
  if (value.loads.length === 0 && value.active.length === 0 && value.isRead) return null

  const view = skillsView(value, heldPage())
  if (view === null) return null
  holdPage({ page: view.page, loads: view.loads })
  const { Svg, Text } = ui

  const parts = [
    <Svg source={book()} alt={BOOK_ALT} width={ICON_SIZE} height={ICON_SIZE} />,
    <Text weight="bold">{`${view.count}`}</Text>,
    ...(view.active > 0 ? [<Text dimColor>{`· ${view.active} active`}</Text>] : []),
  ]

  return { key: 'skills', tint: TINT, parts, card: view.card.map(line => cardLine($, line, view.loads)), cardWidth: view.cardWidth }
}
