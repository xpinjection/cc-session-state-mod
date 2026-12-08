# Proposal

## Why

The context pill picks its weather from the share of the model's window in use, but what a person needs to know is how close the conversation is to being compacted. Auto-compact runs before the window is full, at a point the person can move (`CLAUDE_AUTOCOMPACT_PCT_OVERRIDE`, `CLAUDE_CODE_AUTO_COMPACT_WINDOW`). With the point at half the window, the pill still shows Showers when compaction runs. With auto-compact off (`autoCompactEnabled`, `DISABLE_AUTO_COMPACT`), nothing says that nothing will compact on its own. With compaction off altogether (`DISABLE_COMPACT`), `Compact soon` is advice the person cannot follow. Claude Code reports the auto-compact point and whether auto-compact is on, worked out on the computer with no request, so the pill can measure against what will actually happen.

## What Changes

- While auto-compact is on, the share and the weather measure the context against the auto-compact point Claude Code reports, not the window: `Compact soon` then means auto-compact is near. The share is at most 100%.
- While auto-compact is off, the share and the weather measure against the model's window, as today.
- When compaction is off altogether, so neither auto-compact nor `/compact` can run, the last weather band is named `Nearly full` instead of `Compact soon`, with the same icon and color.
- The hover card's first line gets shorter: `Showers · 61%` while measured against the auto-compact point, and `Storm · 82% of 266k` while measured against the window. A second line says what the share is measured against:
  - `Auto-compact is on at 213k`;
  - `Auto-compact is off`;
  - `Compaction is off`, and in the `Nearly full` band `Compaction is off: /clear or a new session frees the window`.

  The change line and the stale line follow as today.
- During a turn, the size of each response (show-context-during-turn) is measured against what the last reading was measured against, so the weather moves toward Compact soon as the turn goes on. In a first turn, with no reading yet, it is measured against the window until the turn ends.
- The auto-compact point and whether auto-compact and compaction are on are read with each turn's reading and kept with it, so they follow a model switch or a settings change from the next reading. A rewind, a branch or a resume shows them as kept. A reading taken when a session starts with nothing kept measures against the window until the next turn's reading, since the point Claude Code reports before a new process's first request can still change.
- When Claude Code reports none of this, and for a reading kept before this change, the pill measures against the window and the card shows today's single line (`Cloudy · 37% of 266k`).

Out of scope:

- The window in the card while auto-compact is on.
- Updating the pill at once when the auto-compact setting changes in `/config`: it follows from the next reading.
- Idle compaction (`CLAUDE_CODE_IDLE_COMPACT_MIN_TOKENS`, `idleCompaction`), and a subagent's compaction point.
- Correcting the point for `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE`, which moves where auto-compact runs but not the point Claude Code reports.
- Settings of the mod's own (thresholds, band names), toasts, and terminal drawing.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `context-block`: what the share and the weather measure against (the auto-compact point, or the window when auto-compact is off), the `Nearly full` band when compaction is off altogether, the hover card's shorter first line and its line on compaction, the compaction state following the next reading, and the kept reading's new fields and their check.

## Impact

- Code: `src/context/block.ts` reads the compaction state with each reading. `src/context/weather.ts` names the last band from it. `src/context/pill.tsx` draws the new card lines and measures the size during a turn against the kept reading's compaction state. `types/index.d.ts` adds the compaction state to `Reading`. `src/testkit.ts` gets stand-ins for the breakdown and the command list. Tests sit beside each file.
- API: `$.session.usage({ breakdown: 'summary' })`, which Claude Code works out locally without sending a request, and `$.command.list()` to see whether `/compact` is offered, which `DISABLE_COMPACT` takes out of the list. Both calls run in the block's hooks after the event has passed on, never while drawing. No new hook event.
- Data: the kept reading gains the auto-compact point and the compaction state. It is still kept with the conversation and nowhere else, never read by the model, and a reading kept before reads as measured against the window.
- Compatibility: the existing tests' usage stand-ins report no breakdown, so their pills keep today's look.
- Risk: the first task's probe (design, Findings) saw auto-compact run when the next request would cross the reported point, so the share can be one tool result short of 100% when it runs. It also saw `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE` move where auto-compact runs without moving the reported point. The pill keeps the reported point, and the README says so. A summary breakdown took 9 to 131 ms.
