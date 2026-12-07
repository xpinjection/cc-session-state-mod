# Proposal

## Why

The cache pill's `keep warm 8h` button arms one fixed 8-hour window, but the person's breaks vary: lunch, a block of meetings, the rest of the day. A window longer than the break goes on pinging after the person is back and gone again, for a cache nobody returns to, and a person who leaves a second time while a window still runs can only press `stop` and then the button again to match the new break. `add-cache-keep-warm` left other window lengths out of scope; this change adds them, chosen at each press.

## What Changes

- The card's `keep warm 8h` button becomes three: `Keep it warm while you're away` followed by `2h`, `4h` and `8h`. A press keeps the cache warm until that long after the press. The pings, their retries, and when warming ends or stops stay as the `cache-block` spec has them since `add-cache-keep-warm` and `fix-review-findings`.
- While the cache is kept warm, the card adds `Restart from now` with the same three buttons, after the warming lines. A press there starts a new window of that length from the press, whether it ends later or earlier than the one it replaces, and counts its pings anew.
- Two hours is the shortest length: with no press the cache already lasts up to an hour, and the last ping of any window keeps it warm 10 to 60 minutes past the window's end.

Out of scope:

- A default length kept anywhere (settings, the mod's store), and lengths other than the three.
- A setting for when pings go out: the 10-minute threshold follows from the 1-hour lifetime and the retries.
- A `+2h` extension, a `/keepwarm` command, and a picker in the card.
- Carrying the pings count across a restart.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `cache-block`: the keep-warm button line offers `2h`, `4h` and `8h`; the window lasts the pressed length; while warming, the card offers `Restart from now` with the same lengths (a new requirement). The requirements `add-cache-keep-warm` adds that name `keep warm 8h` are restated with the three buttons, and its "Eight-hour window" becomes "Keep-warm window". That requirement's "Press" scenario keeps its name for the `8h` press, since a delta cannot drop a scenario the main spec has.
- `session-band`: "Band buttons act only when pressed" keeps its text; its scenario "Work that goes on after the press", which names `keep warm 8h` and its 8 hours, is restated for the three lengths. Its hover card requirements say nothing about how many buttons a line holds.

## Impact

- Code: `src/cache/warm.ts`: the press takes one of the three lengths in place of the fixed `WINDOW`. `src/cache/view.ts` draws the three buttons and the restart line, and `src/cache/pill.tsx` hands the presses in. `src/band.tsx` is unchanged: a hover card line already holds several buttons since `page-subagents-card`. `types/index.d.ts` is unchanged: a window's length is its `until` less its `armedAt`. The README names the lengths and the restart.
- API: nothing new.
- Cost: at most 3, 5 and 10 pings for the three lengths. Each restart starts a new window, so a person who leaves several times a day can send more than one window's worth.
- Order:
  - This change restates requirements that `add-cache-keep-warm` (archived in 8ee154c) adds to `cache-block`.
  - It builds on `src/cache/warm.ts` as `fix-review-findings` (archived in f9d549d) left it: a ping result that cannot be recorded stops its window in memory, and a warm ping moves the kept expiry. Neither changes here.
  - `adapt-cache-pill-to-settings`, still open, edits `src/cache/view.ts` away from the keep-warm lines: apply one after the other.
