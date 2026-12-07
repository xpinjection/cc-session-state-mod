// The band above the prompt box in the desktop app: one row of pills, one per
// block that has something to show, in a fixed order.
import type { Elements, On, RenderElement } from 'claude-code'

import { blockPills } from './blocks'

/** The desktop app's element table, which every block draws its parts with. */
export type DesktopUi = Elements['desktop']

/** A small button in the band: its own key, its label, and what a press does. */
export type BandButton = { key: string; label: string; onPress: () => Promise<unknown> | void }

/**
 * One line of a pill's hover card; a dim line is a detail of the one above.
 * A line's buttons are drawn together at its end, in order; a `null` keeps a
 * button's room empty, so the buttons beside it stay where they were.
 */
export type CardLine = { text: string; isDim?: boolean; buttons?: readonly (BandButton | null)[] }

/** The room a band button takes, in cells: a short label's native button on the desktop, with a little to spare. */
const BUTTON_ROOM = 8

/** What a block shows in the band. */
export type Pill = {
  /** Names the pill: its hover scope, unique in the band. */
  key: string
  /** The pill's light fill and its slightly stronger outline. */
  tint: { fill: string; outline: string }
  /** What the pill holds, left to right. */
  parts: RenderElement[]
  /** The hover card's lines; none, no card. */
  card: readonly CardLine[]
  /** The hover card's least width, in character cells; none, as wide as its lines. */
  cardWidth?: number
}

/**
 * Hooks the band: on the desktop app it draws the pills the blocks describe, in
 * their order (src/blocks.ts); anywhere else, or when no block has a pill, it
 * leaves the area above the prompt to Claude Code.
 */
export function registerBand(on: On) {
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.surface !== 'desktop' || e.props.hasSurvey) return next(e)
    const ui = $.ui.resolve({ ...e, surface: 'desktop' })
    const pills = await blockPills($, ui)
    if (pills.length === 0) return next(e)
    const { Box } = ui

    // A narrow window wraps the pills onto another line; no pill shrinks.
    return (
      <Box
        flexDirection="row"
        flexWrap="wrap"
        alignItems="center"
        columnGap={1}
        rowGap={1}
        paddingX={1}
      >
        {pills.map(pill => drawPill(ui, pill))}
      </Box>
    )
  })
}

/**
 * One pill: tinted, outlined, never shrunk. The app rounds a Box only through
 * its border, and `paddingY` takes back the height the border adds. Keyed, the
 * pill is the hover scope of its card.
 */
export function drawPill(ui: DesktopUi, pill: Pill): RenderElement {
  const { Box } = ui
  return (
    <Box
      key={pill.key}
      flexDirection="row"
      alignItems="center"
      columnGap={1}
      flexShrink={0}
      paddingX={1}
      paddingY={0}
      borderStyle="round"
      borderColor={pill.tint.outline}
      backgroundColor={pill.tint.fill}
    >
      {pill.parts}
      {pill.card.length > 0 ? hoverCard(ui, pill.card, pill.cardWidth) : null}
    </Box>
  )
}

/**
 * A pill's hover card: hidden until the pointer is over its pill, then drawn
 * above the band without moving anything. It takes no key, since a keyed Box
 * scopes its own hover and a hidden one is never hovered. A line with buttons
 * gets the surface's smallest spacing above and below, since a desktop draws
 * its native button taller than a line of text, and holds them together at
 * its right edge, a cell apart: the desktop's own spacing between buttons in a
 * row with no gap left them nearly touching. A least width, where given,
 * widens the card past what its lines would take.
 */
export function hoverCard(ui: DesktopUi, lines: readonly CardLine[], minWidth?: number): RenderElement {
  const { Box, Text } = ui
  return (
    <Box
      position="absolute"
      bottom={1}
      left={0}
      display="none"
      hover={{ display: 'flex' }}
      flexDirection="column"
      {...(minWidth === undefined ? {} : { minWidth })}
      paddingX={1}
      borderStyle="round"
      borderColor="subtle"
      backgroundColor="background"
    >
      {lines.map(line =>
        line.buttons === undefined || line.buttons.length === 0 ? (
          <Text dimColor={line.isDim === true}>{line.text}</Text>
        ) : (
          <Box flexDirection="row" alignItems="center" justifyContent="space-between" columnGap={1} marginY="xs">
            <Text dimColor={line.isDim === true}>{line.text}</Text>
            <Box flexDirection="row" alignItems="center" columnGap={1} flexShrink={0}>
              {line.buttons.map(button => (button === null ? <Box width={BUTTON_ROOM} /> : drawButton(ui, button)))}
            </Box>
          </Box>
        ),
      )}
    </Box>
  )
}

/** A band button: drawn small and dim, keyed so a surface finds it again after a redraw. */
export function drawButton(ui: DesktopUi, button: BandButton): RenderElement {
  const { Button } = ui
  return <Button key={button.key} label={button.label} dimColor onPress={() => button.onPress()} />
}
