// The 5-hour pill's bar and its colors. Drawn for this mod after the limit
// gauge of the token-weather-usage mod in augiefra/claude-mods (Apache-2.0):
// a rounded track, solid to the lesser of the share used and the share of the
// window passed, hatched to the greater. No code is copied.
import type { BarShape, Tone } from './view'

/** The bar's size in the pill, in CSS pixels. */
export const BAR = { width: 68, height: 9 } as const

type Look = {
  /** The bar's color, readable on light and dark themes. */
  color: string
  /** The pill's light fill and its slightly stronger outline. */
  tint: { fill: string; outline: string }
}

/** Each tone's colors; tuned by eye in light and dark themes. */
export const LOOKS: Readonly<Record<Tone, Look>> = {
  green: { color: '#3a9a62', tint: { fill: 'rgba(58,154,98,0.10)', outline: 'rgba(58,154,98,0.30)' } },
  amber: { color: '#d08a00', tint: { fill: 'rgba(208,138,0,0.12)', outline: 'rgba(208,138,0,0.38)' } },
  red: { color: '#d64545', tint: { fill: 'rgba(214,69,69,0.10)', outline: 'rgba(214,69,69,0.34)' } },
}

/** The empty track, and the grey hatching of the time passed ahead of the share used. */
const TRACK = 'rgba(138,143,152,0.22)'
const GREY = { back: 'rgba(138,143,152,0.14)', line: 'rgba(138,143,152,0.70)' }

/** A diagonal hatching, `id`, of `line` stripes on `back`. */
function hatching(id: string, back: string, line: string): string {
  return (
    `<pattern id="${id}" width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">` +
    `<rect width="4" height="4" fill="${back}"/><rect width="1.6" height="4" fill="${line}"/></pattern>`
  )
}

/** A share of the bar as a width in pixels. */
const px = (percent: number) => ((Math.min(100, Math.max(0, percent)) / 100) * BAR.width).toFixed(2)

/** The bar in `tone`'s colors, an SVG document of `BAR`'s size. */
export function bar(shape: BarShape, tone: Tone): string {
  const { width, height } = BAR
  const color = LOOKS[tone].color
  const solid = px(shape.solid)
  const hatchWidth = (Number(px(shape.hatched)) - Number(solid)).toFixed(2)
  const fill = shape.isAhead ? 'url(#fiveh-ahead)' : 'url(#fiveh-margin)'
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<defs>` +
    hatching('fiveh-margin', GREY.back, GREY.line) +
    hatching('fiveh-ahead', `${color}59`, color) +
    `<clipPath id="fiveh-track"><rect width="${width}" height="${height}" rx="${height / 2}"/></clipPath>` +
    `</defs>` +
    `<g clip-path="url(#fiveh-track)">` +
    `<rect width="${width}" height="${height}" fill="${TRACK}"/>` +
    `<rect id="fiveh-solid" x="0" width="${solid}" height="${height}" fill="${color}"/>` +
    `<rect id="fiveh-hatch" x="${solid}" width="${hatchWidth}" height="${height}" fill="${fill}"/>` +
    `</g></svg>`
  )
}

/** What the bar says to someone who cannot see it; the app drops a drawing without one. */
export function barAlt(share: string): string {
  return `5-hour limit: ${share} used`
}
