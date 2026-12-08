// The page the skills card shows: held by the running process alone, so a
// new process and a reload of the mod start on the first page.
import { FIRST_PAGE, type HeldSkillsPage } from './view'

let held: HeldSkillsPage = FIRST_PAGE

/** The page the pill last drew, or turned to, and how many loads it had counted then. */
export function heldPage(): HeldSkillsPage {
  return held
}

/** Holds the page the pill draws or a press turns to, with the loads counted then. */
export function holdPage(next: HeldSkillsPage) {
  held = next
}

/** Back to the first page, as when the mod registers. */
export function resetPage() {
  held = FIRST_PAGE
}
