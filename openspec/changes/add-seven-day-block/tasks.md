# Tasks

## 1. Shared limit code

- [x] 1.1 Load the `plugin-authoring` skill. Declare `LimitReading` in `types/index.d.ts`, make `FiveHourReading` and the new `SevenDayReading` that type (each documented for its window), add the session value `sevenDay`, and type the five-hour block's helpers on `LimitReading`; verify `claude plugin validate .` accepts the contract and `npx -p typescript tsc -p .` passes
- [x] 1.2 Give `ownReading` the window's kind and `shareReading` the store key, with the five-hour block passing `'five_hour'` and `'fiveHour'`, and export `toneOf`, `paceLine` and the share's color per tone; verify the five-hour tests pass with only the new arguments, and new tests show `ownReading` reading a `seven_day` window (null without one or without `resetsAt`) and `shareReading` writing under the key it is given

## 2. Formats and view

- [x] 2.1 Implement `src/seven-day/format.ts` (the time left with days, the short day and date); verify its tests cover the spec's "Time left in the card" scenarios (`2d 16h`, `3d 0h`, `14h 5m`, `47 min`, `< 1 min`) and `Fri 11 Dec` for a moment on that day in the computer's time zone, with no comma and the parts in that order
- [x] 2.2 Implement `src/seven-day/view.ts`, the pure function from the reading and the time to hidden or the tone and share, as the design orders it; verify its tests cover the spec's "Hidden until there is a reading" (no reading; the reset passed), "Share used" (37.8, 99.9, 100), "Colors from the pace" (40%, 58%, 65% and 66% with 3 days 12 hours passed; 91% with 6 days 12 hours passed; 100%) and "No pace color in the week's first 4 hours" (6% at 13:00 green, at 14:01 amber, 92% at 12:00 red) scenarios
- [x] 2.3 Add the card lines and the run-out time to the view; verify its tests cover the spec's "Hover card" scenarios (ahead with all four lines; behind and on pace without a run-out line; one point; the first 4 hours; the limit reached; a reading taken on an earlier day), "Run-out time" (Thu 10 Dec around 14:34, and 16:00 an hour later) and "Day and time in the card" (a run-out at 14:34:50 given as 14:34)
- [x] 2.4 Add the timer's delay (`nextLook`) to the view; verify its tests show, while shown, the next minute of the time left, the end of the first 4 hours when sooner, and the reset when sooner; a minute while hidden with a reading; at once with no reading before the first look, and a minute after

## 3. Session value, measurements and timer

- [x] 3.1 Extend `src/testkit.ts` with a measurement whose 7-day window's share and reset a test chooses, and a well-formed 7-day reading; verify `src/testkit.test.ts` still passes and every existing caller of `measured` builds the same measurement as before
- [x] 3.2 Add the session value's write helper in `src/seven-day/block.ts`, which never passes `lasts` and says why; verify a test shows its writes carry no `lasts`
- [x] 3.3 Implement the `session.measure` hook under the matcher naming every usage unit, as the design describes (the event passed on first; this session's 7-day reading merged into the store under `sevenDay`; the session value set to the merge); verify its tests cover a measurement with a `seven_day` window writing the store and the session value, one without it changing nothing, measurements whose `changed` names only `context`, only `rateLimits`, only `cost` and only `promptCache` each reaching the hook, a lower share of the same week lowering neither, a lost conditional write merging the other session's reading on the retry, the same share writing the newer time, the spec's "Store failure changes nothing else" scenario, the `fiveHour` key written only by the five-hour block, and the result passed on unchanged in every case. If a measurement naming a single unit does not reach the hook, switch to the design's fallback matcher and record why in `design.md`
- [x] 3.4 Add the one-shot timer (armed by each drawing with the design's delays; reading the store and merging it into the session value when it fires); verify tests cover the spec's "Updates as time passes" scenarios (amber to green as the clock catches up at 51%; green to amber when the first 4 hours end; `14h 5m` to `14h 4m`), hiding at the reset, the "Reading shared among the mod's sessions" scenarios (another session's 65% shown within a minute; a new process with a stored reading showing it at once), the "Stored reading is checked" scenario (a share of 101 ignored and replaced by the next reading), and a store read that rejects leaving the pill as it was

## 4. Pill and band

- [x] 4.1 Implement `src/seven-day/pill.tsx`, add `sevenDayPill` between `fiveHourPill` and `cachePill` in `src/blocks.ts`, and register the block's hook in `src/index.ts`; verify desktop tests show the seven-day-block "Place in the band" scenarios, the cache-block ones (all five) and the subagents-block ones (all four), the pill as `7d` and the share with each tone's tint and share color, and its card hidden until hovered; update earlier band tests only where the weekly window `measured` already carries now shows a 7-day pill, with nothing else they check changed
- [x] 4.2 Extend the observe-only tests to the seven-day hook; verify the matched `session.measure` resolves to what `next(e)` resolved with the store answering and rejecting, and the whole-session test shows the store holding only the 5-hour and 7-day readings
- [x] 4.3 Update CLAUDE.md: the line on account values names the seven-day block's `sevenDay` beside `fiveHour`, and the validator section notes the seven-day block's `session.measure` matcher naming every unit; verify both lines name `add-seven-day-block`
- [x] 4.4 Add to `README.md` a section on the 7-day pill (its place, the share, the colors from the pace, the 4-hour grace, the card with the run-out time, when it hides, the shared reading) with the run-out line's credit to the reference, move the cache pill's place sentence after the 7-day pill, and say in "What the mod keeps" and "Run it in the desktop app" that the store holds the 5-hour and 7-day readings; verify those sections read so

## 5. Check in the app

- [x] 5.1 Run `claude plugin validate .`, `claude plugin test .` and `npx -p typescript tsc -p .`; verify all three pass, with only the two expected warnings from `validate`
- [x] 5.2 In the desktop app, walk through a new session's first response (the `7d` pill right after the 5-hour pill), the card's lines, `Read at` following each turn, two sessions where the idle one catches up within a minute, a mod reload, an app restart showing the pill at once, and the colors as the week's use allows; if the timing allows, the weekly reset on Friday 11 December at 10:00 (the pill hiding, then showing the new week's first reading). Verify each matches the spec, and record any mismatch as a fix task before closing this one

## Workflow follow-up

- Commit the planning files before applying the change, as CLAUDE.md asks.
- Commit and push the implementation to `main` only once the 5.2 walk-through passes.
- Archive the change with `openspec-archive-change` once the app check passes, so the `seven-day-block` spec moves to `openspec/specs/` and the `cache-block`, `subagents-block` and `session-band` changes merge into their specs.
