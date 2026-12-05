// The subagents pill's robot and its colors. A robot, as the agents pill of the
// token-weather-usage mod in claude-mods by Eric Cologni shows one
// (https://github.com/augiefra/claude-mods, Apache License, Version 2.0); this
// one is drawn for this mod: a head with an antenna, two eyes and ears. No code
// is copied; the shapes, sizes and colors are this mod's own.
import { ICON_SIZE } from '../context/weather'

export { ICON_SIZE }

/** The robot's color, readable on light and dark themes; tuned by eye. */
export const ROBOT_COLOR = '#7c5cd6'

/** The pill's light fill and its slightly stronger outline, in the robot's hue. */
export const TINT = { fill: 'rgba(124,92,214,0.10)', outline: 'rgba(124,92,214,0.30)' }

/** What the robot says to a screen reader; the app drops a drawing without one. */
export const ROBOT_ALT = 'Subagents'

/** The robot, a 24-unit SVG document. */
export function robot(): string {
  const c = ROBOT_COLOR
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${ICON_SIZE}" height="${ICON_SIZE}" viewBox="0 0 24 24">` +
    `<path fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" d="M12 4.2v2.8M2.8 11.5v3.5M21.2 11.5v3.5"/>` +
    `<circle cx="12" cy="3.2" r="1.5" fill="${c}"/>` +
    `<rect x="5" y="7" width="14" height="12.5" rx="3.6" fill="none" stroke="${c}" stroke-width="2"/>` +
    `<circle cx="9.4" cy="12.4" r="1.7" fill="${c}"/>` +
    `<circle cx="14.6" cy="12.4" r="1.7" fill="${c}"/>` +
    `<path fill="none" stroke="${c}" stroke-width="1.7" stroke-linecap="round" d="M9.6 16.3h4.8"/>` +
    `</svg>`
  )
}
