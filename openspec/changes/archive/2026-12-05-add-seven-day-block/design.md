# Design

## Context

See proposal.md for why. The five-hour block (`src/five-hour/`) already reads the account's rate limits from every `session.measure`, shares the latest 5-hour reading through `$.store` under the key `fiveHour` with a versioned read and a conditional write, holds it as a session value without `lasts`, and redraws through one one-shot timer armed by each drawing. Its archived design (`openspec/changes/archive/2026-12-05-add-five-hour-block/design.md`) gives the API facts this change leans on as well: `session.measure`, `$.store`, `$.state` without `lasts`, `$.clock.after`.

What is known of the 7-day window:

- `rateLimits` held `seven_day` beside `five_hour` in every reading of the add-five-hour-block probe (5 December 2026). In its 310 readings of the week, `percentUsed` was a whole number (6, then 7), and `resetsAt` read `2026-12-11T09:00:00.000Z` every time: on the hour, never moving. So this account's week runs from Friday 10:00 to Friday 10:00 in the computer's time zone (Europe/Warsaw).
- Claude Code reports one `seven_day` window, with `kind`, `percentUsed` (0 to 100, at most one decimal) and an optional ISO 8601 `resetsAt`. No per-model weekly window reaches mods.
- Not seen: the week at 100%, and the first reading after a weekly reset.

Validator rules that shape the layout (CLAUDE.md):

- The five-hour block holds the bare `session.measure` hook, the cache block `{ changed: 'promptCache' }`. A second hook on the event needs a matcher of its own.
- The cache block holds the bare `session.end`, the five-hour block one matching every reason.
- A `$.state` reference constant may be used only as the reference of `$.state` calls, and `$` may only be passed to a function declared at the top of a file or imported from one. So code that reads or writes a session value is written per value; only pure code and code taking plain parameters (a store key, a window's kind) can serve both windows.

## Goals / Non-Goals

**Goals:**

- One reading of the 7-day window per computer, merged by the five-hour block's rule, so that within a week the order in which sessions write cannot lower the share shown.
- The pill's tone, share and card lines are a pure function of the reading and the time, tested without the engine.
- The five-hour block's merge, check and store write serve both windows, so there is one merge rule to keep right; the 5-hour pill behaves exactly as before.
- The store is read and written only by the hook and the timer, never while drawing, and every store call is guarded.

**Non-Goals:**

- No history of readings: the run-out time comes from the latest reading alone.
- No shared "limits" module and no single hook for both windows (see Layout).
- Nothing kept with the conversation, so no restore hook.
- No settings, no terminal drawing.

## Decisions

### Layout

```
src/seven-day/block.ts   the session.measure hook (matched); the timer; the session value
                         and its write helper
src/seven-day/view.ts    pure: reading + now -> hidden, or tone, share, card lines; the
                         timer's delay
src/seven-day/format.ts  the time left with days; the short day and date
src/seven-day/pill.tsx   draws the view as a Pill and arms the timer
src/five-hour/shared.ts  ownReading takes the window's kind; typed on LimitReading
src/five-hour/block.ts   shareReading takes the store key
src/five-hour/view.ts    toneOf and paceLine exported
src/five-hour/pill.tsx   the share's color per tone exported
src/blocks.ts            one more line, between fiveHourPill and cachePill
src/testkit.ts           a measurement with a seven_day window; a 7-day reading
types/index.d.ts         LimitReading, SevenDayReading, the session value sevenDay
```

The seven-day block imports the five-hour block's window-agnostic code as it is, as the five-hour block imports the cache block's `clockTime` and the cache block the context block's `short`:

- `asReading`, `merge`, `isSameReading` and `isSameWindow` (`src/five-hour/shared.ts`) never read the 5-hour span. The same-window tolerance, one minute, stays far below the week between one account's weekly windows, as it does below the 5 hours.
- `ownReading(rateLimits, now)` becomes `ownReading(rateLimits, kind, now)`; the five-hour block passes `'five_hour'`.
- `shareReading($, own, now)` becomes `shareReading($, key, own, now)`; the five-hour block passes `'fiveHour'`.
- `toneOf(used, pace, isEarly)` and `paceLine(pace, isEarly, graceEnds)` (`src/five-hour/view.ts`) take no window: the 7-day pill uses the same thresholds and the same pace words.
- `share`, `timeLeft` and `points` (`src/five-hour/format.ts`), `LOOKS` (`src/five-hour/bar.ts`) and the share's text color per tone (`src/five-hour/pill.tsx`, exported).

Alternatives:
- A shared `src/limits/` module with the reading, the merge, the store, one `session.measure` hook and one timer for both windows. Rejected for this change: it moves the five-hour block's files and tests for no change in behavior, and the validator's rules leave per-window session-value code in each block anyway.
- A copy of the merge and store code in `src/seven-day/`. Rejected: two merge rules to keep in step.

### Place in the band

Between the 5-hour pill and the cache pill. The 7-day pill is narrow and keeps nearly one width (`7d 7%` to `7d 100%`), so the 5-hour pill keeps its place and only the pills after it move by a few characters. Next to the 5-hour pill the two limits read as a pair. The cache pill, which changes width most, stays after both, and the subagents pill stays last. The subagents-block requirement now says "right after the last of the other pills that is shown", so the next pill does not change it again.

### The reading

```
LimitReading = {
  percentUsed: number,   0 to 100, as Claude Code reports it
  resetsAt: number,      Date.parse of the window's resetsAt, in ms
  at: number             $.clock.now() when a session took it, in ms
}
```

`types/index.d.ts` declares `LimitReading` once; `FiveHourReading` and the new `SevenDayReading` are that type, each documented for its window. The five-hour block's helpers take `LimitReading`. The contract stays self-contained.

The 7-day reading is stored under the store key `sevenDay` and held in the session value `sevenDay` (`$.state`, never `lasts`), through a write helper of its own that says why: the reading belongs to the account, not to the conversation, so a rewind or a branch must not bring back an old one, and after a restart the store has the latest anyway. A value read from the store passes `asReading` before use, as the 5-hour one does. The store holds nothing else of the week, as session-band's "Observe only" now says.

Alternative: one store key holding both windows. Rejected: a write of one window would race with the other's, and each block would read and rewrite the other's reading.

### This session's reading comes from every measurement

A `session.measure` hook under the matcher `{ changed: ['context', 'rateLimits', 'cost', 'promptCache'] }`. It passes the event on first, then, when `e.rateLimits` holds a `seven_day` window with a parseable `resetsAt`, takes `own = ownReading(e.rateLimits, 'seven_day', now)`, merges it into the store with `shareReading($, 'sevenDay', own, now)`, and sets the session value to the merge of the session value, `own` and the store's value. Everything after `next(e)` is caught, and the hook returns what `next(e)` resolved to.

Every measurement, for the reason the five-hour block takes every one: `rateLimits` changes only on a whole-point move, which on a week can be hours apart, while every main-thread turn raises a measurement as of its last response. Taking each keeps the card's `Read at` close to the last time a session saw the reading.

The matcher: `changed` is never empty (the typings), every value is a `UsageUnit` (`context`, `rateLimits`, `cost`, `promptCache`), and an array in a matcher matches one of its values. So naming every unit matches every measurement, while the hook stands apart from the five-hour block's bare one, as the validator requires. Task 3.3 checks it with measurements whose `changed` names a single unit each, and the walk-through sees `Read at` follow each turn.

Alternatives:
- `{ changed: 'rateLimits' }`. Kept as the fallback should the matcher not reach every measurement: `Read at` would then mark the last whole-point move.
- One hook for both windows. Rejected with the shared module (Layout).

No `session.end` hook, as in the subagents block: a third hook on the event would need yet another matcher, and a pending one-shot timer at most makes one guarded store read and a redraw as the process ends.

### The view

```
no reading, or resetsAt <= now          -> hidden
start   = resetsAt - 7 d
passed  = (now - start) / 7 d, as a percentage clamped to 0..100
pace    = round(percentUsed - passed)    whole points, nearest
early   = now < start + 4 h
tone    = toneOf(used, pace, early)      red from 90% used, or not early and pace > 15;
                                         amber not early and pace > 0; green otherwise
runOut  = start + (now - start) * 100 / percentUsed
          shown when not early, pace > 0 and percentUsed < 100
```

The run-out time is when the share would reach 100% at the week's average pace so far, the share used over the time passed. While the pace is above 0 the share used is ahead of the share passed, so `runOut` falls before the reset: amber and red mean the limit runs out before the reset at that pace, and the card says when. It is the projection the reference's 7-day gauge makes after the week's first day; here the 4-hour grace gates it with the color, so the card never shows a run-out beside a green pill.

The share shown is `percentUsed` rounded down (`share`), as on the 5-hour pill.

Card lines:
1. `Resets Fri 11 Dec at 10:00, in 2d 16h`, or `Limit reached · resets Fri 11 Dec at 10:00, in 2d 16h` from 100%.
2. `paceLine(pace, early, start + 4 h)`: `8 points ahead of the clock`, `10 points behind the clock`, `1 point ahead of the clock`, `On pace with the clock`, or while early `Pace counts from 14:00`. A clock time is enough there: the grace ends within 4 hours.
3. `Runs out Thu 10 Dec around 14:34 at this pace`, only when `runOut` is shown.
4. `Read at 17:58`, dimmed; `Read Fri 4 Dec at 17:58` when the reading was taken on an earlier calendar day in the computer's time zone. A 5-hour reading is at most hours old; a stored 7-day reading can be days old after the computer was off.

### Formats

- Time left (`src/seven-day/format.ts`): rounded down; from a day `${days}d ${hours}h` (`2d 16h`, `3d 0h`); under a day the five-hour block's `timeLeft` (`14h 5m`, `47 min`, `< 1 min`).
- Day and date: `Intl.DateTimeFormat('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })`, read with `formatToParts` and put together as `weekday day month` (`Fri 11 Dec`), so the runtime's locale data can neither reorder the parts nor add a comma. English names, since the card's words are English; the computer's time zone, as `clockTime` uses (CLAUDE.md: `Intl.DateTimeFormat` works in the mod).
- Times: the cache block's `clockTime`, 24-hour, which drops the seconds, so a run-out time is the minute it falls in.

### Pill

Parts, left to right: `7d` (medium weight, as `5h`) and the share (bold; `warning` when amber and `error` when red, the theme's text color when green). The pill's tint is `LOOKS[tone].tint`, the 5-hour pill's tints, so a tone reads the same on both. No bar, no time left, no icon: the tint and the share carry the tone, and the card the details. No `Svg`, so no `alt` is needed.

The pill reads the session value first and the clock only when there is a reading, as the 5-hour pill does: a pill that makes a new `$` call while drawing breaks every band test whose stand-in does not answer it.

### Redraws and the timer

- The session value: every `set` redraws through the drawing's subscription.
- Time: one module-level one-shot `$.clock.after` timer in `src/seven-day/block.ts`, armed again by each drawing. Its delay (`nextLook` in `src/seven-day/view.ts`, written for the week as the five-hour block's is for its window):
  - shown: until the next change of the minute in the time left (at most a minute), the end of the first 4 hours, or the reset, whichever comes first;
  - no session value yet: at once, so a restart shows the stored reading within a moment; once the timer has looked in this load, a minute;
  - hidden with a value (its week reset): a minute, since another session may read the next week.
- When it fires, it reads the store (guarded), sets the session value to the merge of both when that changes it, and calls `$.ui.invalidate("ui.render")`, unless no reading is known anywhere. That drawing arms the next timer.

A minute is far finer than any change of color: one point of a week is about 1 hour 41 minutes. The run-out line moves later faster than the clock while nothing is used, and the card's time left shows minutes under a day, so the minute keeps the card current.

Alternative: one timer for both limit pills. Rejected: two pills arming one timer would cancel each other's delays, and the per-window session values need per-block code anyway.

### Credits

The run-out line follows the 7-day run-out estimate of the token-weather-usage mod in augiefra/claude-mods (Apache-2.0): the week's average pace so far, projected to 100%. No code or drawing is taken from it, and nothing is drawn after it, so `NOTICE` is unchanged; the README credits the idea, as it does the bar and the robot.

## Risks / Trade-offs

- [The week at 100% and the first reading after a weekly reset have not been seen] → The pill shows `7d 100%` in red from the share alone. A reset week loses to a running one in the merge, and the pill hides at the reset time until a reading of the new week arrives. This account's next reset is Friday 11 December, 10:00: the walk-through checks it if the timing allows.
- [The week's `resetsAt` was on the hour, so it may be rounded and the week may start up to an hour before its first request] → An hour is 0.6 points of pace on a week; the 4-hour grace still covers the start.
- [The matcher naming every unit may not reach every measurement] → Task 3.3 and the walk-through check it; the fallback is `{ changed: 'rateLimits' }`, with a coarser `Read at`.
- [Claude Code may add a usage unit later] → A measurement naming only the new unit is missed; the next turn's measurement, which names `context`, catches up.
- [The average pace counts nights and idle days] → Idle days early in the week pull the run-out later and a burst pulls it earlier. The 15-point and 90% red thresholds still flag a week far ahead or nearly used up. Accepted: it is the week's own average, and the card says `around` and `at this pace`.
- [The run-out time moves later while nothing is used] → By design; the line follows within a minute.
- [Another store key doubles the store writes per measurement] → Two small writes per main-thread turn per session, serialized by the store's lock. Accepted.
- [Changing `ownReading` and `shareReading` could change the 5-hour pill] → Only parameters are added; the five-hour tests pass with the new arguments and no other change.
- [A session on an API key, two accounts on one configuration folder, use from claude.ai or another computer] → As for the 5-hour pill: rare, or the pill shows less than the account used, never more.

## Migration Plan

None beyond loading the mod as before. Nothing is kept with the conversation, and the store key is new. To roll back, remove the block's line from `src/blocks.ts` and its hook from `src/index.ts`; the five-hour block's added parameters can stay. The store key stays, unread and harmless.

## Findings

Recorded while applying the change.

- The matcher naming every unit (`{ changed: ['context', 'rateLimits', 'cost', 'promptCache'] }`) reached measurements whose `changed` names a single unit, each of the four, in the test kit (task 3.3), so the fallback `{ changed: 'rateLimits' }` is not used. The walk-through checks it in the app.
- A test can drive `shareReading` only through the plugin's own hooks: the test's `$` has no `store` noun, a test hook's store calls are refused (the test file's scan lists none), and a stand-in plugin passed through a test's `plugins` cannot import from the mod. So task 1.2's check that it writes under the key it is given is made through the seven-day hook's tests (task 3.3), which see it write `sevenDay`.
- `measured` carries a weekly window, so once the seven-day block was registered, the five-hour block's and the test kit's store tests also saw `sevenDay` writes, and a write staged for "another session" landed on the wrong key. Those tests now measure the 5-hour window alone through the test kit's `fiveHourOnly`, which leaves what they check as it was; the one about a measurement with no 5-hour window keeps its inputs and checks the `fiveHour` key alone.
- Found in review: each drawing re-armed a limit pill's one-shot timer, and a hidden pill's delay is a minute from now, so every band redraw started that minute over. With both limit pills, the shown one's minute redraws (and a counting cache pill's, or a running agent's every 5 seconds) kept putting off the hidden one's look: after a 5-hour reset, or the weekly one, an idle session never showed another session's reading of the next window. Both blocks' `armLook` now keep a pending look when the new delay is a minute or more, since no delay is longer, as the subagents block's timer never lets a drawing put off what is due. The 7-day `look` also guards its redraw, since its timer, with no `session.end` hook, may fire after the session ended; the test kit does not throw on a refused redraw, so no test can show the guard.
- Walk-through in the desktop app (Claude Code 2.1.335, 5 December 2026), all as the spec says: a new session's first response showed `7d 12%` in green right after the 5-hour pill and ahead of the cache pill, its card `Resets Fri 11 Dec at 10:00, in 5d 10h`, `10 points behind the clock` and a dimmed `Read at`, with no run-out line; `Read at` followed each turn, and an idle session caught up within a minute; the pill stayed through a mod reload and showed at once after an app restart, before any response. In the store, `sevenDay` and `fiveHour` were written by the same measurements each time, so the matcher naming every unit hears every measurement in the app too. Amber, red and the weekly reset (Friday 11 December, 10:00) were not seen: the week's use stayed behind the clock, and the reset fell after the walk-through.
