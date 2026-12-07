// The page the subagents card shows: held by the running process alone, so a
// new process and a reload of the mod start on the first page.
import { FIRST_PAGE, type HeldPage } from './view'

let held: HeldPage = FIRST_PAGE

/** The page the pill last drew, or turned to, and every agent id counted so far. */
export function heldPage(): HeldPage {
  return held
}

/** Holds the page the pill draws or a press turns to, with every agent id counted so far. */
export function holdPage(next: HeldPage) {
  held = next
}

/** Back to the first page, as when the mod registers. */
export function resetPage() {
  held = FIRST_PAGE
}
