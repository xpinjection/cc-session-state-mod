// A hover card's pages, as the subagents and skills cards turn them: five
// items a page, a dim last line placing the page in the list, with `newer`
// and `older` buttons. Pure, but for the buttons' presses, which the pill
// that draws them answers.
import type { BandButton } from './band'

/** How many items a page of a card lists. */
export const PAGE_SIZE = 5

/** A button of the card's page line: its label and the page, from 0, that a press shows. */
export type PageTurn = { label: 'newer' | 'older'; page: number }

/** The card's page line: its text, drawn dim, and its buttons in order. */
export type PageLine = { text: string; isDim: true; turns: PageTurn[] }

/** The last page, from 0, for `count` items. */
export function lastPage(count: number): number {
  return Math.max(0, Math.ceil(count / PAGE_SIZE) - 1)
}

/**
 * The card's last line with more items than a page: where the page's items
 * stand in the list and how many there are (`6–10 of 12`, or `11 of 11` for a
 * page of one), with `newer` while an earlier page exists and `older` while a
 * later one does.
 */
export function pageLine(page: number, count: number): PageLine {
  const first = page * PAGE_SIZE + 1
  const last = Math.min(count, (page + 1) * PAGE_SIZE)
  const turns: PageTurn[] = [
    ...(page > 0 ? [{ label: 'newer' as const, page: page - 1 }] : []),
    ...(page < lastPage(count) ? [{ label: 'older' as const, page: page + 1 }] : []),
  ]
  const place = first === last ? `${first}` : `${first}–${last}`
  return { text: `${place} of ${count}`, isDim: true, turns }
}

/**
 * The page line's buttons as the band draws them, each pressing `onTurn` with
 * its turn and keyed `<prefix>:newer` or `<prefix>:older`: each card in the
 * band needs a prefix of its own, since a surface cannot tell apart two
 * Buttons that share a key. The last page keeps `older`'s place empty, so
 * `newer` does not move under the pointer that just pressed `older`.
 */
export function pageButtons(turns: readonly PageTurn[], onTurn: (turn: PageTurn) => void, prefix = 'page'): (BandButton | null)[] {
  const buttons = turns.map(turn => ({ key: `${prefix}:${turn.label}`, label: turn.label, onPress: () => onTurn(turn) }))
  const hasOlder = turns.some(turn => turn.label === 'older')
  return hasOlder ? buttons : [...buttons, null]
}
