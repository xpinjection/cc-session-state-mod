# Design

## Context

See proposal.md for why. The band (`src/band.tsx`) asks each block in `src/blocks.ts` for a pill and lays them out. The context block (`src/context/`) and the cache block (`src/cache/`) each keep one value with the conversation, written through a helper that always passes `lasts: "transcript"`. This change adds `src/five-hour/`, drawn between them. Unlike them, it keeps nothing with the conversation: the 5-hour limit belongs to the account, not to a conversation.

The reference mod (`augiefra/claude-mods`, token-weather-usage) draws the 5-hour window as one of its "limit gauges", beside the 7-day window and a gateway's spend limit. It keeps all windows under one `$.store` key, `limits`, as `{ at, list }`. A `session.measure` hook that sees `rateLimits` change writes this session's reading unless the stored one is newer by `at`. At `session.start` and every minute, each session takes the stored reading when it is newer than its own and redraws. Drawing reads only a module variable. A window whose reset time has passed is hidden. Its pill is a gauge icon, `5h`, a 68 px bar with the gap to the time passed hatched, the share, and a clock icon with the time left. The tone is green, yellow when the share used runs ahead of the time passed, and red beyond 15 points or from 90% used. The card gives the reset time. The writes read, then set without `ifVersion`, so two sessions can race. Its `$.store.set` in the `session.measure` hook is not guarded, so a refused write fails the hook before `next(e)`. And the stored list's items are not checked.

These are the API facts this design leans on, from the typings of the build this mod runs on (Claude Code 2.1.335):

- `$.session.usage().rateLimits`, also on `session.measure`: `SessionRateLimit[]`, "the rate-limit windows the last API response reported". Each has `kind` (`five_hour`, `seven_day`, or a gateway's `spend_limit`), `percentUsed` (0 to 100, at most one decimal; past 100 only on an exceeded spend limit) and `resetsAt` (an ISO 8601 timestamp, optional). The list is empty off a subscription or before the first reading.
- `session.measure` fires when a unit moved: after each main-thread turn, and when a rate-limit window moves a whole point. `changed` lists the units that moved. For `rateLimits` that means a window moved a whole point, appeared or left, or the account's limit status changed.
- `$.store`: a JSON file of the plugin's own under the Claude Code configuration folder, shared by sessions. On this computer the files are `~/.claude/plugins/store/<plugin>_<source>-<hash>.json`. `get(key, { isVersioned: true })` answers `{ value, version }`, and `set(key, value, { ifVersion })` writes only while the key stands at that version, answering `{ isSet, version }`. A write holds the store's lock and rejects with nothing written when it cannot get the lock in time. Nothing tells a session that another one wrote.
- `$.state` without `lasts`: the session's value, held by the host. It survives a hot reload of the mod but not a new process (a restart, a resume, a rewind, a branch). A `get` made while drawing subscribes the drawing, and a later `set` redraws it.
- `$.clock.after(ms, fn)` calls `fn` once and returns a timer that can be cancelled. `$.ui.invalidate("ui.render")` redraws.

## Goals / Non-Goals

**Goals:**

- One reading of the 5-hour window per computer, merged so that within a window the order in which sessions write cannot lower the share shown.
- The pill's state, texts, bar and card lines are a pure function of the reading and the time, tested without the engine.
- The store is read and written only by hooks and the timer, never while drawing, and every store call is guarded.

**Non-Goals:**

- Nothing kept with the conversation, so no restore hook and nothing to follow through rewinds, branches and resumes.
- No other window read or stored: the stored value holds the 5-hour window alone.
- No settings, no terminal drawing.

## Decisions

### Layout

```
src/five-hour/block.ts   the session.measure and session.end hooks; the timer; the store
                         read and write; the session value and its write helper
src/five-hour/shared.ts  pure: the reading's check, the merge rule
src/five-hour/view.ts    pure: reading + now -> hidden, or tone, texts, bar geometry, card lines
src/five-hour/format.ts  share rounded down, time left, points
src/five-hour/bar.ts     the bar as SVG, per tone, and the tints
src/five-hour/pill.tsx   draws the view as a Pill and arms the timer
src/blocks.ts            one more line, between contextPill and cachePill
src/testkit.ts           an in-memory $.store stand-in
types/index.d.ts         the session value `fiveHour`
```

Clock times use the cache block's `clockTime` (`src/cache/format.ts`), imported as it is, as the cache block imports the context block's `short`. Alternative: move both to a shared module first. Rejected for this change: it would touch two blocks for no change in behavior.

### Place in the band

Second, between the context pill and the cache pill. The cache pill changes width with its state (`47 min`, `4 min · 741k at stake`, `model changed · 741k to rewrite`, the `missed` mark) and hides and shows, while the 5-hour pill keeps nearly one width. Ahead of the cache pill it stays in place, and only the cache pill, last, moves. The cache pill comes right after it, or right after the context pill while it is hidden. Asked for in the walk-through (task 6.2). Alternative: after the cache pill, as first planned. Rejected: each change of the cache pill's width moved the 5-hour pill.

### The reading

```
FiveHourReading = {
  percentUsed: number,   0 to 100, as Claude Code reports it
  resetsAt: number,      Date.parse of the window's resetsAt, in ms
  at: number             $.clock.now() when a session took it, in ms
}
```

The same shape is stored under the store key `fiveHour` and held in the session value `fiveHour` (`$.state`, never `lasts`). The store holds nothing else, as session-band's "Observe only" now says.

The check, for a value read from the store: an object whose `percentUsed` is a finite number from 0 to 100, and whose `resetsAt` and `at` are non-negative safe integers. Anything else counts as nothing stored, and the next merge writes over it. The file can be edited by anyone with access to it, and an older version of the mod may have written it.

### This session's reading comes from every measurement

A bare `session.measure` hook. The cache block's hook carries the matcher `{ changed: 'promptCache' }`, so a bare one is still free. It passes the event on first, then, when `e.rateLimits` holds a `five_hour` window with a parseable `resetsAt`, takes `own = { percentUsed, resetsAt, at: now }`, merges it into the store, and sets the session value to the merge of the session value, `own` and the store's value. Everything after `next(e)` is caught, and the hook returns what `next(e)` resolved to.

Every measurement, not only those whose `changed` names `rateLimits`. `rateLimits` changes only on a whole-point move, while every main-thread turn raises a measurement whose `rateLimits` is as of that turn's last response. Taking each one keeps the card's `Read at` close to the last time a session saw the reading. Alternative: the matcher `{ changed: 'rateLimits' }`. Rejected: `Read at` would show the last whole-point move, possibly an hour old although sessions confirmed the same share since.

This session's readings enter only here. The timer never stamps `$.session.usage().rateLimits` with the current time: an idle session's old reading would pass for a new one every minute, and with two windows running (two accounts on one configuration folder) the sessions would overwrite each other.

### The merge rule

```
merge(a, b, now):
  either missing                           -> the other
  a's window reset (resetsAt <= now), b's not -> b        (and the mirror)
  same window (|a.resetsAt - b.resetsAt| < 1 min):
    the higher percentUsed; equal -> the later at
  otherwise                                -> the later at
```

Within a window the share only grows, so the higher share is never wrong, and the rule does not depend on order: a late measurement or a lost race cannot lower it. Across windows the newer reading wins, so a reset and a switch of account both take over at once. Two readings are of the same window when their reset times are less than a minute apart. Task 1.1 saw `resetsAt` as a whole minute that read the same to the millisecond in every reading, from every process and model (Findings), so equality would do today. The minute keeps the rule right should Claude Code round the time differently between responses (to the second, say), and stays far below the 5 hours between one account's windows, so no two windows of an account can pass for one.

Alternatives:
- The reference's rule, the newer reading always wins. Rejected: a measurement that carries figures from before its request, as `session.measure` did for the prompt cache (add-cache-block), would lower the share.
- The higher share always wins. Rejected: after a switch of account the other account's window would stay until it resets.

### The store is written with a versioned read and a conditional write

```
read  = $.store.get('fiveHour', { isVersioned: true })
next  = merge(check(read.value), own, now)
next equals the stored value             -> no write
$.store.set('fiveHour', next, { ifVersion: read.version })
not set                                  -> read, merge and write once more; then give up
any rejection                            -> caught; the session value still takes own
```

A write also happens when only `at` moved, so other sessions' cards show the newer `Read at`. That is about one small write per main-thread turn per session, serialized by the store's lock. After a refused or lost write, the next measurement or the timer catches up.

### The session value, not a module variable

The drawing reads the session value, which subscribes it, so each `set` redraws the pill. The value survives a hot reload (every save reloads the mod in all desktop sessions), so the pill does not blink. A new process starts without it, and the first timer fills it from the store.

It is written without `lasts`. The reading belongs to the account, so a rewind or a branch must not bring back an old one, and after a restart the store has the latest anyway. That departs from the CLAUDE.md line that a block writes its kept values with `lasts: "transcript"`: this is a session value, not a kept one. Its write helper says so, and CLAUDE.md gets a line once the change lands. Since the engine never restores it, it needs no `state.set` hook and no restore check.

Alternative: a module variable and `$.ui.invalidate`. Rejected: a reload would hide the pill until the timer fires.

### Redraws and the timer

- The session value: every `set` redraws through the subscription.
- Time: one module-level one-shot `$.clock.after` timer, armed again by each drawing and cancelled by `session.end`. Its delay:
  - shown: until the next change of the minute shown in the time left (at most a minute), the end of the window's first 15 minutes, or the reset, whichever comes first;
  - no session value yet (a new process, a reload into an empty value): at once, so a restart shows the stored reading within a moment; once the timer has looked in this load, a minute;
  - hidden with a value (its window reset): a minute, since another session may read the next window.
- When it fires, it reads the store (guarded), sets the session value to the merge of both when that changes it, and calls `$.ui.invalidate("ui.render")`. That drawing arms the next timer. A look that finds no reading anywhere (an API key, or nothing read yet on the computer) does not redraw, since there is nothing to draw: the next drawing of the band for any other reason arms the next look, a minute on. The callback calls a top-level function with `$`, as the validator requires.

A minute is enough for the bar and the pace: one point of a 5-hour window is three minutes, and one pixel of a 68 px bar about four and a half.

The drawing arms the timer, as in the cache block: `session.start` is held bare by the context block, a drawing also covers a reload (the band draws as soon as the mod loads), and nothing runs while nothing is drawn.

`session.end` is held bare by the cache block, so this block's hook needs a matcher of its own: `{ reason: ['clear', 'resume', 'logout', 'prompt_input_exit', 'other', 'unload'] }`, every reason the typings list.

Alternative: the reference's `$.clock.every(60_000)`. Rejected: a fixed tick is up to a minute late at each boundary, so a rounded-down time left would show more time than is left.

### The view

```
no reading, or resetsAt <= now          -> hidden
start  = resetsAt - 5 h
passed = (now - start) / 5 h, as a percentage clamped to 0..100
pace   = round(percentUsed - passed)    whole points, nearest
early  = now < start + 15 min
red    percentUsed >= 90, or (not early and pace > 15)
amber  not early and pace > 0
green  otherwise
```

The share shown is `percentUsed` rounded down, so `100%` shows only once the limit is reached. The 90% threshold reads the share as reported, so `89%` (89.9) is not red and `90%` is. Pace colors and the card's pace line read the same rounded pace, so the card never says `On pace with the clock` beside an amber pill.

Time left is `resetsAt - now` rounded down: `< 1 min`, `47 min`, `2h 22m`, `4h 0m`.

Card lines:
1. `Resets at 14:52, in 2h 22m`, or `Limit reached · resets at 14:52, in 2h 22m` from 100%.
2. `12 points ahead of the clock`, `8 points behind the clock`, `1 point ahead of the clock`, `On pace with the clock`, or while early `Pace counts from 09:15` (`start + 15 min`).
3. `Read at 14:02` (`at`), dimmed.

### Pill and bar

Parts, left to right: `5h`, the bar, the share (bold; `warning` when amber and `error` when red, the theme's own colors, as in the cache pill; the theme's text color when green), and `· 2h 22m`. No icon: the bar is the pill's picture, and the label names it.

The bar is an SVG drawn for this mod after the reference's gauge (Apache-2.0, credited in the file and in the README, as the context weather is): a rounded track 68 by 9 px, solid in the tone's color up to the lesser of the share used and the share passed, then hatched up to the greater one, in grey on the track when the time passed is ahead, in the tone's color when the share used is ahead. Its `alt` reads `5-hour limit: 37% used`, since the app drops a drawing without one. The pill's tint follows the tone. Colors and tints are tuned by eye in light and dark themes, as the other pills' were.

## Risks / Trade-offs

- [`rateLimits` may be empty at `session.start` in a new process] → The store shows the latest reading at once, and this session's own enters at its first measurement. Task 1.1 found it empty in every new process until its first response.
- [`resetsAt` may move a little between responses within a window] → Task 1.1 saw it never move (Findings). The 1-minute same-window tolerance stays as a margin.
- [`resetsAt` may be rounded, for example to the hour, so the window seems to start before its first request] → The share passed is overstated early, so the pace reads lower and the 15-minute grace may already be over at the first prompt. Task 1.1 found it a whole minute, matching the day's first use: rounded at most to the minute, so the grace holds.
- [Requests outside the main loop (the cache renewal after a turn, titles) may update `rateLimits` with no measurement] → Their reading reaches the pill at the session's next measurement. Accepted.
- [What `rateLimits` reads at 100%, and what "the account's limit status changed" brings, is not documented] → The pill shows `100%` in red from the share alone. Task 1.1 did not reach it.
- [The mod's sessions may not share one store file: its name carries a hash] → Task 1.1 found one file serving every desktop session, through an app restart.
- [After a reset, a late measurement may carry the old window] → The merge rule's first line: a reset window loses to a running one.
- [A session on an API key on the same computer shows the subscription's reading that other sessions shared] → Accepted: rare, and the reading is still the account's.
- [Two accounts used at once on one configuration folder would replace each other's reading at each measurement] → Accepted: rare.
- [Use from claude.ai or another computer is never seen] → The card's `Read at` line. The pill shows no more than the account used.
- [The store's file may stay on the computer after the mod is uninstalled; the typings do not say] → It holds three numbers.
- [A store write can be refused when the lock is busy] → Caught. The session value still takes the reading, and the next measurement or the timer catches up.

## Migration Plan

None beyond loading the mod as before. Nothing is kept with the conversation, and the store key is new. To roll back, remove the block's line from `src/blocks.ts` and its hooks from `src/index.ts`. The store key stays, unread and harmless.

## Open Questions

- The bar's exact width, colors and tints, and the label's weight, tuned by eye in the app.

## Findings

From the task 1.1 probe, run in the desktop app on 5 December 2026 from 12:51 to 13:13 UTC (Claude Code 2.1.335, Windows, time zone Europe/Warsaw). The probe logged, in every session, `rateLimits` before and after `session.start`'s `next`, every `session.measure` (`changed`, `rateLimits`), `rateLimits` before and after each `turn.step`'s `next` (main thread and subagents) and at `turn.complete`, every 15 seconds `rateLimits` when they had moved, and on load and every minute the store's keys and values after writing its own key. Its own load was a hot reload into six open sessions. Steps run: a new session with three prompts, one starting a background Explore subagent on Haiku; a second new session with three prompts while the first sat idle; an app restart, with the first session reopened and left a minute before a prompt; a resume of an older session; a rewind and a branch in the first session, each with a prompt. Not run: the first request after the window reset (15:20 UTC). In all, 12 processes, 133 readings of the 5-hour window, 134 store rounds.

The reading:

- `rateLimits` held `five_hour` and `seven_day`. Every `percentUsed` seen was a whole number (12 to 18).
- `resetsAt` read `2026-12-05T15:20:00.000Z` in all 133 readings, from every process and model (Opus, Sonnet, Haiku): a whole minute, never moving within the window.
- The window's start, 10:20 UTC, matches the first use of the day: desktop sessions in this project were in use from about 10:20 UTC (the app's markers of five sessions released from 10:22:59), and nothing earlier since 01:46. Their transcripts were deleted, so the first request's second is not known. Rounding to the minute fits; rounding down to the hour (15:00) is ruled out. So the window starts at most about a minute away from its first request, and the 15-minute grace holds.
- Each process reports its own last response's reading: at the probe's load the open sessions read 12%, 15% and 16% at once, and those with no response since their process started read none.

When it arrives:

- `rateLimits` is empty at `session.start` in every new process (a new session, each session after the app restart, the resume, the rewind and the branch) and stays so until that process's first response. A hot reload keeps it. So after a restart only the store can show the reading at once (the first risk's fallback).
- A `session.measure` is raised as each main-thread response arrives that moved a unit, and carries that response's `rateLimits`, unlike the prompt cache's figures (add-cache-block): the measurement and `$.session.usage()` right after the step read the same, 16% to 17% included. Every main-thread turn raises one more at `turn.complete`, also with `rateLimits`, aborted turns included.
- A new process's first measurement names `rateLimits` in `changed`; later ones name it only on a whole-point move.
- The subagent's two requests raised no measurement, and its share did not move, so whether its responses update `rateLimits` is not known. The 15-second readings never moved without a main-thread response, so no request outside the main loop was seen to move the share.
- 100% was not reached.

The store:

- One file, `~/.claude/plugins/store/session-state_inline-453dbeaa7144.json`, served all 12 processes and kept its keys through the app restart. Each live session's minute round listed every other session's key, with the other sessions' writes less than a minute old. No store call rejected.
- On the app quit only one process logged `session.end` (reason `other`); the rest logged nothing, so a quit may end a process without it.
