// The cache pill's hourglass and its colors. The context pill's Storm is
// already a bolt, so the cache has an icon of its own.
import { ICON_SIZE } from '../context/weather'

/** How the pill reads: calm while warm, amber to warn, red once expired, dim otherwise. */
export type Tone = 'calm' | 'amber' | 'red' | 'dim'

type Look = {
  /** The icon's color, readable on light and dark themes. */
  color: string
  /** The pill's light fill and its slightly stronger outline. */
  tint: { fill: string; outline: string }
}

/** Each tone's colors; tuned by eye in light and dark themes. */
export const LOOKS: Readonly<Record<Tone, Look>> = {
  calm: { color: '#2e9a83', tint: { fill: 'rgba(46,154,131,0.10)', outline: 'rgba(46,154,131,0.30)' } },
  amber: { color: '#d08a00', tint: { fill: 'rgba(208,138,0,0.12)', outline: 'rgba(208,138,0,0.38)' } },
  red: { color: '#d64545', tint: { fill: 'rgba(214,69,69,0.10)', outline: 'rgba(214,69,69,0.34)' } },
  dim: { color: '#8a8f98', tint: { fill: 'rgba(138,143,152,0.10)', outline: 'rgba(138,143,152,0.30)' } },
}

export { ICON_SIZE }

/** The hourglass in `tone`'s color, a 24-unit SVG document. */
export function hourglass(tone: Tone): string {
  const c = LOOKS[tone].color
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${ICON_SIZE}" height="${ICON_SIZE}" viewBox="0 0 24 24">` +
    `<path fill="none" stroke="${c}" stroke-width="2.2" stroke-linecap="round" d="M5.5 3h13M5.5 21h13"/>` +
    `<path fill="none" stroke="${c}" stroke-width="2" stroke-linejoin="round" d="M7.5 3c0 4.2 3.2 6.2 4.5 9-1.3 2.8-4.5 4.8-4.5 9M16.5 3c0 4.2-3.2 6.2-4.5 9 1.3 2.8 4.5 4.8 4.5 9"/>` +
    `<path fill="${c}" d="M9.2 19.6c.4-1.9 1.8-2.9 2.8-4.1 1 1.2 2.4 2.2 2.8 4.1zM10 7.2h4c-.5.9-1.2 1.6-2 2.4-.8-.8-1.5-1.5-2-2.4z"/>` +
    `</svg>`
  )
}
