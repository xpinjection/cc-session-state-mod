# Tasks

## 1. Card lines with several buttons

- [x] 1.1 Load the `plugin-authoring` skill. In `src/band.tsx`, replace `CardLine.button` with `buttons`, a list drawn after the line's text in a row Box of their own with no gap, inside the line's `space-between` row, as the design describes. Make the subagents pill's `open` and the cache card's `keep warm 8h` and `stop` lists of one. Make `src/testkit.ts`'s `ShownLine` read every Button of a drawn line, in order, as `buttons`, and move every test that reads `button` to `buttons`. Verify:
  - `src/band.test.tsx` covers a line with no button, one, and two (keys and order kept);
  - every cache and subagents test passes reading `buttons`;
  - `claude plugin validate .` passes

## 2. A wider subagents card

- [x] 2.1 Add `cardWidth?: number` to `Pill`, drawn by `hoverCard` as the card's `minWidth`, and set `CARD_WIDTH = 64` on the subagents pill. Verify a band test finds `minWidth` 64 on the subagents card and no `minWidth` on the other pills' cards (subagents-block "Line and button on one row", as far as a test can see it)

## 3. Time without `took`

- [x] 3.1 In `src/subagents/format.ts`, write a completed run's time as the bare duration, keeping `failed after` and `stopped after`. Update the format and view tests. Verify they cover subagents-block "Completed agent" (`13 min`), "Over an hour" (`1h 5m`), "Stopped agent" (`stopped after 2 min`) and "Ended agent" (`web-fetch · Haiku 5.5 · 1 min · 64.7k`), and that no test or source still expects `took`

## 4. Pages of five

- [x] 4.1 In `src/subagents/view.ts`, list every counted agent in the card's order and cut the list into pages of five. Add the dim page line with its `turns`, and add the pure `pageShown(held, count)`. Remove `ENDED_SHOWN` and the `… N earlier` line. Verify view tests cover:
  - "Room for every agent" (five agents, two active, no page line);
  - "More ended agents than shown" (nine agents, one active: the active one and four ended ones, then `1–5 of 9`);
  - "First page" (`1–5 of 12` with `older`), "Older page" (`6–10 of 12` with `newer` then `older`), "Last page" (`11–12 of 12` with `newer` alone), "Page of one" (`11 of 11`) and "Five agents or fewer";
  - `pageShown`: the held page kept, the first page once the count grew, and the last page once fewer count ("Fewer agents than the page needs": `6–10 of 10`)
- [x] 4.2 Add `src/subagents/page.ts`, holding the page shown and its count. In `src/subagents/pill.tsx`, draw the page `pageShown` gives and turn each `turns` entry into a button keyed `page:newer` or `page:older`. A press holds the new page and the count and calls `$.ui.invalidate('ui.render')`, with a failure caught. `registerSubagentsBlock` resets the page to the first. Verify pill tests, driven through the band and `ui.press`:
  - "Older page" and "Newer page": a press redraws the card on that page;
  - "Pointer comes back": a later drawing keeps the page turned to;
  - "New agent starts": a further agent counted shows the first page with that agent listed first;
  - "New process": a fresh registration starts on the first page;
  - an `open` button on the second page still opens its agent;
  - `claude plugin validate .` passes
- [x] 4.3 Update the README's subagents section with the pages, the page line and its buttons, which page shows, and the time without `took`. Verify the section reads so and no longer mentions `… 3 earlier`

## 5. Check in the app

- [x] 5.1 Run `claude plugin validate .`, `claude plugin test .` and `npx -p typescript tsc -p .`, and verify all three pass, with only the two expected warnings from `validate`
- [ ] 5.2 In the desktop app, with more than ten subagents in a session, walk through:
  - each agent's line and its `open` button on one row, an active agent's too;
  - the card's width in a wide window and in a narrow one with every pill shown;
  - `older` and `newer` turning pages while the pointer stays on the card;
  - the page kept after the pointer leaves and comes back;
  - the first page again once a new agent starts;
  - an `open` button on a later page;
  - the card in light and dark themes.

  Record what the app showed under "Findings" in `design.md`, and add the findings that hold for any block to CLAUDE.md's "Desktop app behaviour", naming `page-subagents-card`. Verify each matches the spec, and record any mismatch as a fix task before closing this one
- [x] 5.3 Fix from the walk-through: `newer` and `older` drew nearly touching. Give the buttons' row a `columnGap` of one cell. Verify `src/band.test.tsx` asserts the gap and the suite passes
- [x] 5.4 Fix from review: on the last page `newer` moved into `older`'s place, so a second press on `older` went back. A `null` in a card line's buttons keeps a button's room empty, and the page line keeps `older`'s room on the last page. Verify `src/band.test.tsx` draws the empty room and the suite passes
- [x] 5.5 Fix from review: a fixed 64-cell card left a plugin agent's line, such as `feature-dev:code-architect · Sonnet 5.5 · 12 min · 138k (69%)`, wrapping under its button. Size the card from the widest agent line among all counted agents plus room for the button, in steps of 4 cells, between 64 and 100. Verify a view test covers 64 for short lines, 76 for that line on both pages, and 100 at most
- [x] 5.6 Fix from review: the page rule compared counts, so a refused `$.agent.list()` read sent the card back to its first page, and a new agent that started as another left the list kept a later page. Hold every agent id counted in the process (`seen`) and go to the first page when an id not seen before counts. Freeze `FIRST_PAGE` and make `HeldPage` read-only. Verify view tests cover the rule and pill tests cover a refused list read keeping `6–10 of 12`, the swap bringing `1–5 of 12`, and a frozen `FIRST_PAGE`
- [x] 5.7 Change from review: a completed agent's time read like a running one's. Put a sign before every time in place of its words: `●` active, `✓` completed, `✗` failed, `■` stopped. Update the format, view, pill and redraw tests and the README. Verify tests cover subagents-block "Under a minute" (`● 45 s`), "Completed agent" (`✓ 13 min`), "Over an hour" (`✓ 1h 5m`), "Stopped agent" (`■ 2 min`), "Failed agent" (`✗ 45 s`), "Active agent" and "Ended agent", that no test or source still expects `took`, `failed after` or `stopped after`, and that the suite passes

## Workflow follow-up

- Commit this change's planning files before applying it, as CLAUDE.md asks.
- `add-keep-warm-lengths` plans the same `buttons` change, and `close-coverage-gaps` adds subagents tests that read `button`. Apply the changes one after another, and carry `buttons` into whichever lands later.
- Commit and push the implementation to `main` only after the walk-through in 5.2 passes.
- Archive the change with `openspec-archive-change`, so the `subagents-block` delta merges into its spec. If `adapt-cache-pill-to-settings` was archived first, rebase this delta's "Agent line" on its text before archiving.
