# Design

## Context

See proposal.md for why, and the subagents-block delta for what changes.

- `src/subagents/view.ts` builds the card as pure data: `subagentsView(value, list, now)` lists the active agents newest first, then the five ended agents that started last (`ENDED_SHOWN`), then `… N earlier`. Each `ViewLine` may name an agent to open (`openId`).
- `src/subagents/pill.tsx` turns view lines into `CardLine`s, giving a line with `openId` an `open` button keyed `open:<id>`.
- `src/band.tsx` draws every pill's card the same way: an absolute Box, `bottom={1} left={0}`, shown on hover, with no width of its own. A `CardLine` holds at most one `button`, drawn at the line's right edge in a row Box with `justifyContent="space-between"` and `marginY="xs"`. `src/cache/view.ts` builds its `keep warm 8h` and `stop` lines with `button`, and `src/testkit.ts`'s `ShownLine` reads one Button per drawn line.
- `src/subagents/format.ts`'s `endedTime` writes `took`, `failed after` or `stopped after` before the duration; an active agent's time is the bare duration.
- The block redraws through `$.ui.invalidate('ui.render')` (`redraw` in `src/subagents/block.ts`), and the test kit answers it through a test hook.

## Findings

The in-app walk-through (task 5.2, 2026-12-07) passed, with the button spacing below fixed on the way. Before it, from the API types of Claude Code 2.1.335 (`claude-code.d.ts`):

- A `Box` scrolls only sideways: `overflow` takes `visible` or `hidden`, `overflowX` takes `scroll`, and there is no `maxHeight` or vertical scroll. Only a `Pane` body and the `AbovePrompt` band scroll up and down, and a hover card, drawn `position: "absolute"`, takes no room in the band's layout. So a card cannot scroll its lines.
- `Button` has no disabled state. A page with no page before it has no `newer` button, rather than a dimmed one.
- `width` and `minWidth` take character cells. On the desktop a cell is the width of the site's `0` outside a `mono` Box.
- In the app (walk-through, 2026-12-07): two Buttons in a row Box with no gap, which the types say a desktop spaces `xs` apart, drew `newer` and `older` nearly touching. A `columnGap` of one cell separates them.
- In the app before this change the subagents card was about 57 cells wide (540 px in the person's screenshot), and `general-purpose · Opus 5.5 · took 13 min · 260k` wraps after `took 13 min ·`.

## Goals / Non-Goals

**Goals:**

- Every agent can be reached from the card, five at a time, with nothing new kept beyond the running process.
- An agent's line and its `open` button share one row.

**Non-Goals:**

- Changing how agents are counted, read or opened.
- A width for other pills' cards.

## Decisions

### Pages built in the view, held in the pill

`subagentsView(value, list, now, shown)` takes the page held by the pill and returns the page it drew, clamped. It lists every counted agent in one order: the active agents newest first, then the ended ones in reverse record order (those that started last first), as today but with no cap. It cuts that list into pages of `PAGE_SIZE = 5`. `ENDED_SHOWN` and the `… N earlier` line go.

With more than five agents, the last card line is the page line: dim, `${first}–${last} of ${count}` with an en dash, carrying `turns`: `{ label: 'newer', page: p - 1 }` while `p > 0`, then `{ label: 'older', page: p + 1 }` while a later page exists. `ViewLine` gains `turns?: PageTurn[]` beside `openId`. The pill gives each turn a button keyed `page:newer` or `page:older`.

Alternatives considered:
- *One `older` button that wraps to the first page after the last.* It would fit today's one-button line, but going back a page would take a full cycle.
- *Page line at the top, under the heading.* The bottom keeps the buttons where `… N earlier` was. The card grows upward from the band, so its bottom edge stays put when a shorter last page is shown, and the buttons stay under the pointer.

### Which page shows: a pure rule over a held page

The pill holds `{ page, seen }` in a module variable: the page it last drew and every agent id it has counted in this process. A pure function in `view.ts`, `pageShown(held, ids)`, decides the page to draw from the ids that count now:

- an id not in `seen`: a new agent started, so the first page.
- otherwise `min(held.page, lastPage(ids.length))`, so a page past the last shows the last.

Each drawing holds the page it drew and `seen` with the drawing's ids added; an id is never dropped. So an agent that leaves the count and comes back is not new: a list-only agent while one `$.agent.list()` call is refused, say. A new agent is still seen when another leaves at the same time. A first build compared counts, and review found it misfired on both: it reset the page after a refused list read, and missed a new agent whose start kept the count level. A press holds `{ page: turn.page, seen }` and calls `$.ui.invalidate('ui.render')`, as the block's own `redraw` does. A failed invalidate is caught and leaves the card as drawn. The handler is a function declared at the top of `pill.tsx`, as `openAgent` is, since the validator lets `$` reach only such functions.

`registerSubagentsBlock` resets the held page to the first. A reload runs `register` again and starts module variables over anyway, and the explicit reset also keeps tests that share a module instance apart. The page lives in its own small module, `src/subagents/page.ts`, which both `pill.tsx` and `block.ts` import, so `block.ts` does not import `pill.tsx`, which already imports it.

Alternatives considered:
- *A session value in `$.state`, written without `lasts`.* A page is a passing view setting, not work or data of the session. A state key would need a contract entry, a checked read and a helper, and would still have to be reset in each new process.
- *Resetting to the first page from the `agent.spawn` hook.* That misses an agent counted only from Claude Code's list. Comparing ids catches every way a new agent comes in.
- *Comparing the count with the last drawing's.* See above: a count that dips and comes back is not a new agent, and a count that holds can hide one.
- *Holding only the ids of the last drawing.* An agent that dropped out for one drawing would read as new when it came back.

### Card lines hold a list of buttons

A page in the middle needs `newer` and `older` on one line, so `CardLine.button` becomes `buttons?: readonly BandButton[]`. They are drawn after the text in their own row Box, one cell apart (`columnGap={1}`, as between the text and the buttons), inside the line's `space-between` row, so the text stays left and the buttons sit together at the right. The first build left the gap to the desktop's own `xs` between buttons, which left them nearly touching in the app. A line with none draws its text alone, as today. The subagents `open` and the cache card's `keep warm 8h` and `stop` become lists of one. `ShownLine` reads every Button of a drawn line, in order, as `buttons`.

`add-keep-warm-lengths` describes this same change (its task 1.1). Whichever change is applied second finds it done and keeps its own tests.

### A least width the pill asks for

`Pill` gains `cardWidth?: number`, the card's least width in cells, which `hoverCard` sets as `minWidth`. Only the subagents pill sets it, from the view. `subagentsView` takes the widest agent line among all counted agents, not only the page shown, so the width holds as the pages turn. It adds 13 cells for the `open` button (8, the band's room for a button), the gap, and the card's padding and border, and rounds up to a step of 4 cells, so a time that ticks on rarely moves the edge. The result is kept between 64 and 100 cells. A `general-purpose · Sonnet 5.5 · ● 12 min · 138.5k (69%)` line (53 characters) comes to 68. A plugin type such as `feature-dev:code-architect` widens the card, where a fixed 64 left its line wrapping under the button (found in review). A line past 100 cells still wraps.

`minWidth` rather than `width`: a longer line, such as an 80-character progress label, can still widen the card where the surface allows it. Otherwise the line wraps, as today.

Alternatives considered:
- *A fixed 64 cells.* It fits `general-purpose` lines only: a plugin agent's type, such as `claude-security:attack-surface-verifier`, pushed its line past the button.
- *A width from the longest line on the page shown.* Pages hold different lines, so the card would change width as the pages turn.
- *Cutting long type names.* The type is how the person tells agents apart, and the spec shows it whole.
- *One width for every pill's card.* The other cards' lines are short, so a wide card there is empty space.

### A sign before the time, in place of its words

`format.ts` gives each way an agent stands a sign: `●` active, `✓` completed, `✗` failed, `■` stopped. `endedTime(end, ms)` writes the end's sign, a space and the duration, and `activeTime(ms)` writes `●` the same way; `took`, `failed after` and `stopped after` go. An ended agent whose time is not known shows neither time nor sign, as before.

The first build only dropped `took`, so a completed agent's `2 min` read like a running one's. Review flagged it, and the person chose signs that replace the words over signs beside them or a mark on running agents only.

Alternatives considered:
- *Signs beside the words* (`✗ failed after 45 s`). Clear, but longer, and the sign already says how the run ended.
- *A mark on running agents only.* Tells running from finished, but not a failure from a completion at a glance.
- *`▶` for running.* Windows may draw it as a colour emoji; `●` stays text.

## Risks / Trade-offs

- [A 64-cell card can run past the window's right edge when the subagents pill, last in the band, sits far right in a narrow window] → The walk-through checks a narrow window with every pill shown. If the card is cut, a fix task picks between anchoring the card's right edge and a narrower width.
- [`minWidth` may not widen the card if the desktop caps a floating Box's width] → The walk-through checks the width. If it is capped, the fix is `width`.
- [The page shown is held in memory, so a reload starts on the first page] → The spec says so.
- [`seen` grows with every agent the process counts] → One short id per agent a session started, gone with the process.
- [A press redraws the band while the pointer is on the card, and the card could close or flicker] → The `open` buttons already show that presses reach the card. The walk-through checks a page turn while hovering.
- [Agents shift between pages as new ones start] → A new agent returns the card to the first page, so the list never moves under a page the person has open, except when they come back after an agent started.
- [Overlap with pending changes] → `close-coverage-gaps` adds subagents tests that read `button`; if it lands first, those move to `buttons` here. `adapt-cache-pill-to-settings` rewrites subagents-block "Agent line"; whichever change is archived second rebases its delta on the other's text.
