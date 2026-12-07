# Proposal

## Why

The subagents card wraps each agent's line onto a second row: `general-purpose · Opus 5.5 · took 13 min ·` with `260k` under it, beside its `open` button. It also shows only the five ended agents that started last and folds the rest into `… 1 earlier`, with no way to reach them. A hover card cannot scroll up and down in Claude Code 2.1.335: a Box scrolls only sideways, and nothing caps its height with a scrollbar. So the card needs another way to reach every agent.

## What Changes

- **A sign for how each agent stands.** The time drops its words and takes a sign that tells running agents from finished ones: `● 2 min` while active, `✓ 13 min` once completed, `✗ 45 s` once failed, `■ 2 min` once stopped. `took`, `failed after` and `stopped after` go.
- **Wider card.** The subagents card is wide enough for an agent's line and its `open` button to share one row, an active agent's share of its window included.
- **Every agent, five to a page.** The card lists every agent that counts in one order: the active agents newest first, then the ended agents, those that started last first. It shows five at a time. With more than five, a dim last line says which ones it shows (`6–10 of 12`) and holds a `newer` button while an earlier page exists and an `older` button while a later one does. The five-ended cap and the `… N earlier` line go.
- **Which page shows.** The card keeps the page last turned to, until another press or until a new agent starts, which returns it to the first page, where the new agent shows. A page past the last shows the last. A new Claude Code process and a reload of the mod start on the first page.

Out of scope:

- Vertical scrolling in the card, and a pane that lists the agents.
- Other pills' cards, which keep their width.
- Keeping the page anywhere beyond the running process.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `subagents-block`: "Hover card" lists every agent in pages of five and sets the card's width; new requirements "Card pages" and "Page shown" cover the page line, its buttons and which page shows; "Time" and "Agent line" put a sign before the time (`●`, `✓`, `✗`, `■`) in place of its words.

`session-band` is unchanged: its hover card requirement says nothing about a card's width or how many buttons a line holds.

## Impact

- Code:
  - `src/subagents/view.ts` lists every agent, cuts the list into pages and adds the page line. `src/subagents/format.ts` writes the sign before a time in place of `took`, `failed after` and `stopped after`. `src/subagents/pill.tsx` holds the page shown and the presses that turn it.
  - `src/band.tsx`: a pill can ask for a wider card, and a card line can hold several buttons. `src/cache/view.ts` builds its one button as a list of one, and `src/testkit.ts` reads every Button on a drawn line.
  - The README's subagents section describes the pages and the time signs.
- No new hook, kept value or store key. A page turn calls `$.ui.invalidate`, as the block's timer already does.
- Pending changes:
  - `add-keep-warm-lengths` plans the same change to card lines, a list of buttons in place of one (its task 1.1). Whichever change is applied second finds that work done.
  - `adapt-cache-pill-to-settings` also rewrites subagents-block "Agent line", for model names. Whichever change is archived second carries the other's edits into its delta first.
  - `close-coverage-gaps` adds subagents tests that read a line's `button`. If it lands first, this change moves those tests to `buttons`.
