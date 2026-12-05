# Proposal

## Why

A Claude subscription's weekly (7-day) limit is shared by every session of the account, like its 5-hour limit, but it runs for a week: once it runs out, Claude Code waits until it resets, possibly for days. Nothing above the prompt box shows how much of the week is used or whether the pace so far would use it up before the reset. Claude Code already reports the 7-day window beside the 5-hour one, in the same rate-limit readings the five-hour block reads, so a compact pill can show the share used, colored by pace, and keep the details in its hover card.

## What Changes

- Add the seven-day block, a compact pill right after the 5-hour pill and ahead of the cache pill: `7d` and the share used (`7d 12%`). No bar, no time left, no icon.
  - Its color comes from the pace, the share used less the share of the week passed, in whole points, with the 5-hour pill's thresholds: green while not ahead of the clock, amber ahead of it, red more than 15 points ahead or from 90% used. The pace gives no color in the week's first 4 hours; 90% used is red at any time. The pill's tint and the share carry the color.
  - At 100%, `100%` in red.
  - Hidden while no reading is known, and once the week has reset, until a reading of the next week arrives.
- A hover card with the reset day and time and the time left (`Resets Fri 11 Dec at 10:00, in 2d 16h`), the pace in points (or when it starts to count), while ahead of the clock when the limit runs out at the week's average pace so far (`Runs out Thu 10 Dec around 14:34 at this pace`), and when the reading was taken.
- Share the latest 7-day reading among the mod's sessions on the computer through the mod's store, under a key of its own, with the five-hour block's merge rule: within one week the higher share wins; otherwise the newer reading.
- Move the cache pill one more place right: right after the 7-day pill, after the 5-hour pill while the 7-day pill is hidden, and after the context pill while both are hidden.
- Keep the subagents pill last, now stated as right after the last other pill shown, so a new pill does not change its requirement again.
- Widen the band's "Observe only" requirement: the mod's store also holds the latest 7-day reading.

Out of scope:

- A bar, the time left or an icon in the pill.
- A history of readings, and with it the last day's pace and what today used.
- Counting workdays only, a daily budget, a different pill for a plan with the weekly limit alone, a gateway's spend limit, and per-model weekly limits (Claude Code reports one `seven_day` window).
- Use from claude.ai or other computers, which counts toward the limit but reaches no session here: the pill can only show less than the account has used, never more.
- Languages, terminal drawing and settings.

## Capabilities

### New Capabilities

- `seven-day-block`: the 7-day limit pill: what it shows of the account's weekly window, its colors from the pace, its hover card with the run-out time, how it follows the clock, and how the latest reading is shared among the mod's sessions on the computer.

### Modified Capabilities

- `cache-block`: the cache pill shows right after the 7-day pill, after the 5-hour pill while the 7-day pill is hidden, and after the context pill while both are hidden.
- `subagents-block`: the subagents pill shows last, right after the last other pill shown, instead of after a list of named pills that leaves out the 7-day pill.
- `session-band`: the "Observe only" requirement allows the latest 7-day limit reading in the mod's store beside the 5-hour one.

## Impact

- New code: `src/seven-day/` (the block's hook and timer, the view, the day and time formats, the pill) and one line in `src/blocks.ts`, between the 5-hour pill and the cache pill; a session value in `types/index.d.ts`; tests beside each file. The five-hour block's reading check, merge rule, store write, tone, pace line, share format and tints are reused; its `ownReading` and `shareReading` take the window and the store key as parameters, with no change to how the 5-hour pill behaves.
- Hooks: the block adds one `session.measure` hook, under a matcher naming every usage unit so that it sees every measurement (the five-hour block holds the bare one), and no `session.end` hook. Every hook passes its event on unchanged.
- Timer: a one-shot timer, armed by each drawing, redraws the pill at least once a minute and reads the store then, so another session's reading shows within a minute.
- Data: reads only the 7-day window of Claude Code's rate limits. Keeps one more small value in the mod's store (share used, reset time, when it was read), shared by the mod's sessions on the computer and never read by the model. Nothing kept with the conversation, no network requests.
- Risk: what the 7-day window reads at 100% and at its reset has not been seen, and whether the matcher naming every unit reaches every measurement is to be checked. The design lists these with their fallbacks.
