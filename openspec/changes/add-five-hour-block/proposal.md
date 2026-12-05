# Proposal

## Why

A Claude subscription's 5-hour limit is shared by every session of the account: when it runs out, Claude Code waits until the window resets. Nothing above the prompt box shows how much of it is used or whether the pace so far would use it up before the reset, so the person learns it from the limit notice. Claude Code reports the account's rate-limit windows to mods (the 5-hour window's share used and when it resets), so a pill can show the share against the clock.

## What Changes

- Add the five-hour block, the band's second pill, right after the context pill and ahead of the cache pill: `5h`, a bar, the share used and the time until the reset (`5h [bar] 37% · 2h 22m`). Its width changes less than the cache pill's, so ahead of it the pill stays in place as the cache pill changes.
  - The bar is solid up to the share used. The part between it and the share of the window already passed is hatched: grey while there is margin, in the pill's color when the share used runs ahead.
  - Its color comes from the pace, the share used less the share of the window passed, in points: green while not ahead of the clock, amber ahead of it, red more than 15 points ahead or from 90% used. The pace gives no color in the window's first 15 minutes; 90% used is red at any time.
  - The time left in whole minutes under an hour (`47 min`, then `< 1 min`), in hours and minutes from an hour (`2h 22m`).
  - At 100%, `100%` in red.
  - Hidden while no reading is known, and once the window has reset, until the next reading.
- A hover card with the reset time and the time left, the pace in points (or when it starts to count), and when the reading was taken.
- Share the latest reading among the mod's sessions on the computer through the mod's own store, so a session left idle shows what the others used, and a restart shows the reading at once. Within one window the higher share wins; otherwise the newer reading.
- Move the cache pill one place right: right after the 5-hour pill, and right after the context pill while the 5-hour pill is hidden.
- Narrow the band's "Observe only" requirement: besides what blocks keep with the conversation, the mod keeps the latest 5-hour reading in its own store.

Out of scope:

- The weekly (7-day) limit, a gateway's spend limit, a daily budget and a run-out time.
- The last prompt's share of the limit: other sessions' use mixes into it.
- Use from claude.ai or other computers, which counts toward the limit but reaches no session here: the pill can only show less than the account has used, never more.
- Languages, terminal drawing and settings.

## Capabilities

### New Capabilities

- `five-hour-block`: the 5-hour limit pill: what it shows of the account's 5-hour window, its colors from the pace, its hover card, how it follows the clock, and how the latest reading is shared among the mod's sessions on the computer.

### Modified Capabilities

- `cache-block`: the cache pill shows right after the 5-hour pill, and right after the context pill while the 5-hour pill is hidden.
- `session-band`: the "Observe only" requirement allows one value outside the conversation: the latest 5-hour limit reading in the mod's own store.

## Impact

- New code: `src/five-hour/` (block hooks, the shared reading and its merge, the view, formatting, the bar) and one line in `src/blocks.ts`, between the context pill and the cache pill; a session value in `types/index.d.ts`; a `$.store` stand-in in `src/testkit.ts`; tests beside each file.
- Hooks: the block adds `session.measure` (every measurement, to take this session's reading), `session.end` (to stop its timer, under a matcher of its own) and nothing else. Every hook passes its event on unchanged.
- Timer: a one-shot timer, armed by each drawing, redraws the pill at least once a minute and reads the store then, so another session's reading shows within a minute.
- Data: reads only the 5-hour window of Claude Code's rate limits. Keeps one small value in the mod's store (share used, reset time, when it was read), shared by the mod's sessions on the computer, never read by the model. Nothing kept with the conversation, no network requests.
- Risk: whether the reading is there at `session.start`, whether the reset time stays the same through a window or is rounded, whether requests outside the main loop update it, what it reads at 100%, and whether the mod's sessions share one store file are not documented. The design lists these as live checks to run first.
