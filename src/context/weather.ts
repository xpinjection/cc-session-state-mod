// The weather the context pill shows, from the share in use: of the
// auto-compact point while auto-compact is on, else of the model's window.
//
// The icons and their colors are adapted from the token-weather-usage mod in
// claude-mods (https://github.com/augiefra/claude-mods),
// Copyright 2026 Eric Cologni, itself adapted from Anthropic's Token Weather
// example mod in https://github.com/anthropics/claude-code-playground,
// Copyright 2026 Anthropic PBC; both are licensed under the Apache License,
// Version 2.0. Changed for this mod: the icons are built per weather band in
// TypeScript, the band names and thresholds follow this mod's own spec.
// See NOTICE.

export type WeatherId = 'clear' | 'cloudy' | 'showers' | 'storm' | 'compact'

export type Weather = {
  id: WeatherId
  /** The name the hover card gives. */
  name: string
  /** The icon's color, readable on light and dark themes. */
  color: string
  /** The icon, a 24-unit SVG document. */
  svg: string
}

/** The icon's size in the pill, in CSS pixels. */
export const ICON_SIZE = 15

const BANDS: readonly { below: number; id: WeatherId; name: string; color: string }[] = [
  { below: 25, id: 'clear', name: 'Clear', color: '#e0b000' },
  { below: 50, id: 'cloudy', name: 'Cloudy', color: '#8ea3b8' },
  { below: 75, id: 'showers', name: 'Showers', color: '#2f68c0' },
  { below: 90, id: 'storm', name: 'Storm', color: '#b04fc0' },
  { below: Infinity, id: 'compact', name: 'Compact soon', color: '#d64545' },
]

const SHAPES: Record<WeatherId, (color: string) => string> = {
  clear: c =>
    `<circle cx="12" cy="12" r="4.5" fill="${c}"/><path fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>`,
  cloudy: c =>
    `<path fill="${c}" stroke="${c}" stroke-width="1.5" stroke-linejoin="round" d="M7 18.5a3.75 3.75 0 0 1-.4-7.48A5.6 5.6 0 0 1 17.2 9.6a4.45 4.45 0 0 1 .3 8.9z"/>`,
  showers: c =>
    `<path fill="${c}" stroke="${c}" stroke-width="1.5" stroke-linejoin="round" d="M7 14.5a3.25 3.25 0 0 1-.35-6.48A5 5 0 0 1 16.2 6.8a3.85 3.85 0 0 1 .3 7.7z"/><path fill="none" stroke="${c}" stroke-width="2" stroke-linecap="round" d="M8.5 17.5l-1 2.5M12.5 17.5l-1 2.5M16.5 17.5l-1 2.5"/>`,
  storm: c =>
    `<path fill="${c}" stroke="${c}" stroke-width="1.5" stroke-linejoin="round" d="M13.5 2 5 13.5h6.5L10.5 22 19 10.5h-6.5z"/>`,
  compact: c =>
    `<path fill="none" stroke="${c}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round" d="M14 2 7 12h8l-5 9M14.5 18.8 10 21l-.5-5"/>`,
}

/** The last band's name while compaction is off altogether, when `/compact` cannot be followed. */
const NEARLY_FULL = 'Nearly full'

/**
 * The weather for a share in use, in percent: under 25 Clear, under 50
 * Cloudy, under 75 Showers, under 90 Storm, otherwise Compact soon, named
 * Nearly full while compaction is off altogether (same icon, color and id).
 */
export function weatherFor(percent: number, isCompactionOff = false): Weather {
  const band = BANDS.find(b => percent < b.below) ?? BANDS[BANDS.length - 1]!
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${ICON_SIZE}" height="${ICON_SIZE}" viewBox="0 0 24 24">${SHAPES[band.id](band.color)}</svg>`
  const name = isCompactionOff && band.id === 'compact' ? NEARLY_FULL : band.name
  return { id: band.id, name, color: band.color, svg }
}
