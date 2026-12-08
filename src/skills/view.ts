// What the skills pill shows, from the session value and the page the card
// holds: pure, so every state is tested without the engine.
import type { SkillLoad, Skills } from '../../types'
import { PAGE_SIZE, lastPage, pageLine, type PageTurn } from '../card-pages'
import { sourceWord } from './format'

/** A line of the hover card; `turns` are the page line's buttons, in order. */
export type SkillsLine = { text: string; isDim?: boolean; turns?: PageTurn[] }

/** The page the pill holds: the page it last drew, from 0, and how many loads it had counted then. */
export type HeldSkillsPage = { readonly page: number; readonly loads: number }

/** The first page, before any load: where a new process and a reload start. Frozen, since it is shared. */
export const FIRST_PAGE: HeldSkillsPage = Object.freeze({ page: 0, loads: 0 })

/** What the pill shows. */
export type SkillsView = {
  /** How many skills count. */
  count: number
  /** How many of them are active. */
  active: number
  /** The hover card's lines. */
  card: SkillsLine[]
  /** The page the card shows, from 0. */
  page: number
  /** How many loads this drawing counted: what the pill holds with its page. */
  loads: number
  /** The card's least width, in cells: room for the widest skill's line, and the page line's buttons. */
  cardWidth: number
}

/** The card's widest, in cells. */
const CARD_MOST = 100

/** Cells the card takes beside a line's text: its padding and border, a cell each side. */
const CARD_ROOM = 4

/** Cells the page line's two buttons take beside its text: two buttons and the gaps before them, as the band draws them. */
const PAGE_BUTTONS_ROOM = 2 * 8 + 2

/** One skill that counts: its name as loaded, its loads read, and whether it is active. */
type Counted = { name: string; loads: SkillLoad[]; isActive: boolean; order: number }

/**
 * The skills that count, each with its loads: every name a read found, and,
 * while the last read failed, the names this process saw load (and those
 * active) that no read found. Active names a working read did not find show
 * nowhere: no load of the main conversation holds them, as with a forked
 * skill's.
 */
function countedSkills(value: Skills): Counted[] {
  const byName = new Map<string, Counted>()
  value.loads.forEach((load, index) => {
    const held = byName.get(load.name)
    if (held === undefined) byName.set(load.name, { name: load.name, loads: [load], isActive: false, order: index })
    else {
      held.loads.push(load)
      held.order = index
    }
  })
  if (!value.isRead) {
    value.seen.forEach((name, index) => {
      if (!byName.has(name)) byName.set(name, { name, loads: [], isActive: false, order: value.loads.length + index })
    })
  }
  value.active.forEach((name, index) => {
    const held = byName.get(name)
    if (held !== undefined) held.isActive = true
    else if (!value.isRead) byName.set(name, { name, loads: [], isActive: true, order: value.loads.length + value.seen.length + index })
  })
  return [...byName.values()]
}

/** The skills newest first by their latest load; a name loaded only in this process, unread, is newer than any read. */
const newestFirst = (a: Counted, b: Counted) => b.order - a.order

/** Where a skill comes from, as `skill.prompt` reported it in this process; null when not known, or for a plugin's or a built-in skill. */
function originOf(value: Skills, name: string): string | null {
  const origin = value.origins[name]
  return origin === undefined ? null : sourceWord(origin.source)
}

/**
 * A skill's line in the card: its name as loaded, a plugin's prefix
 * included, where it comes from, how often it loaded and whether it is
 * active. Who loaded it is left out: a skill the person names in a message
 * after the typed one is loaded by Claude.
 */
function skillLine(skill: Counted, value: Skills): SkillsLine {
  const parts = [
    skill.name,
    originOf(value, skill.name),
    skill.loads.length >= 2 ? `×${skill.loads.length}` : null,
    skill.isActive ? '● active' : null,
  ].filter((part): part is string => part !== null && part !== '')
  return { text: parts.join(' · ') }
}

/** The card's first line: `4 skills · 1 active`, `4 skills`, `1 skill`. */
function heading(count: number, active: number): string {
  const skills = `${count} ${count === 1 ? 'skill' : 'skills'}`
  return active > 0 ? `${skills} · ${active} active` : skills
}

/**
 * The page to draw: the first once more loads count than when the pill last
 * drew, since a skill loaded; otherwise the page it holds, or the last page
 * when fewer skills count than that page needs.
 */
export function pageShown(held: HeldSkillsPage, loads: number, count: number): number {
  if (loads > held.loads) return 0
  return Math.min(Math.max(0, Math.floor(held.page)), lastPage(count))
}

/**
 * The pill's count, active number and card, or null while it is hidden: no
 * skill counts. The card lists every skill that counts, the active ones
 * first, then the others, each group by its latest load, newest first, five to
 * a page; with more than five it ends with the page line. `held` is the page
 * the pill holds, which `pageShown` turns into the page drawn.
 */
export function skillsView(value: Skills, held: HeldSkillsPage = FIRST_PAGE): SkillsView | null {
  const counted = countedSkills(value)
  if (counted.length === 0) return null
  const active = counted.filter(skill => skill.isActive).sort(newestFirst)
  const others = counted.filter(skill => !skill.isActive).sort(newestFirst)
  const ordered = [...active, ...others]
  // A name counted only from the hooks is a load the pill has not drawn yet.
  const loads = value.loads.length + counted.filter(skill => skill.loads.length === 0).length
  const page = pageShown(held, loads, counted.length)
  const shown = ordered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE)
  const isPaged = counted.length > PAGE_SIZE
  const top = { text: heading(counted.length, active.length) }

  // Every skill's line counts, not only the page's, so the width holds as the pages turn.
  const widest = Math.max(top.text.length, ...ordered.map(skill => skillLine(skill, value).text.length))
  // The page line's longest place, `11–12 of 12`, is no wider than the count written three times.
  const pageRoom = isPaged ? `${counted.length}–${counted.length} of ${counted.length}`.length + PAGE_BUTTONS_ROOM : 0
  const cardWidth = Math.min(CARD_MOST, Math.max(widest, pageRoom) + CARD_ROOM)

  const card: SkillsLine[] = [
    top,
    ...shown.map(skill => skillLine(skill, value)),
    ...(isPaged ? [pageLine(page, counted.length)] : []),
  ]
  return { count: counted.length, active: active.length, card, page, loads, cardWidth }
}
