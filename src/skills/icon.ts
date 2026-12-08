// The skills pill's icon and its colors: an open book, the skill's text the
// conversation reads. Drawn for this mod.
import { ICON_SIZE } from '../context/weather'

export { ICON_SIZE }

/** The book's color, readable on light and dark themes; tuned by eye. */
export const BOOK_COLOR = '#c0479a'

/** The pill's light fill and its slightly stronger outline, in the book's hue. */
export const TINT = { fill: 'rgba(192,71,154,0.10)', outline: 'rgba(192,71,154,0.30)' }

/** What the book says to a screen reader; the app drops a drawing without one. */
export const BOOK_ALT = 'Skills'

/** The open book, a 24-unit SVG document. */
export function book(): string {
  const c = BOOK_COLOR
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${ICON_SIZE}" height="${ICON_SIZE}" viewBox="0 0 24 24">` +
    `<path fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round" d="M12 6.6C9.8 5 6.9 4.5 3 5v13.4c3.9-.5 6.8 0 9 1.6 2.2-1.6 5.1-2.1 9-1.6V5c-3.9-.5-6.8 0-9 1.6z"/>` +
    `<path fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" d="M12 6.6V19"/>` +
    `</svg>`
  )
}
