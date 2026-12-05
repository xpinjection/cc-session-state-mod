# Tasks

## 1. Live check of the rate-limit figures and the store

- [ ] 1.1 Load the `plugin-authoring` skill, then add a temporary probe, registered first in `src/index.ts` and logging one JSONL file per process to the session's scratchpad as CLAUDE.md describes. It logs, with the session id: `session.start`'s `rateLimits`; every `session.measure` (`changed`, `rateLimits`); `rateLimits` after each `turn.step`'s `next`, main thread and subagents; every 15 seconds, `rateLimits` when they moved; and, on load and every minute, the store's keys after writing a key of its own (`probe:<session id>`). In the desktop app run: a new session and a few turns, one with a subagent; a second session taking turns while the first sits idle, checking that each sees the other's store key; a mod reload; an app restart; a resume; a rewind; a branch; and, if the day allows, the first request after a window resets, noting `resetsAt` before and after and the time of that first request. Record what arrived under a "Findings" heading in `design.md`, then remove the probe and its store keys. Verify the findings answer each risk the design lists (`rateLimits` at `session.start`; `resetsAt` stable or moving within a window, and rounded or not; requests outside the main loop; 100% if reached; one store file shared by the sessions) and that the probe is gone. If a finding contradicts the spec, such as a rounded `resetsAt` that defeats the 15-minute grace or a store the sessions do not share, stop and revisit it with the user before going on.
- [ ] 1.2 Add to CLAUDE.md's "Desktop app behaviour" the findings that hold for any block, and set the design's same-window tolerance from what 1.1 showed of `resetsAt`; verify each added line names `add-five-hour-block` and the design's merge rule states the tolerance with its reason

## 2. Formatting and the shared reading

- [ ] 2.1 Implement `src/five-hour/format.ts` (the share rounded down, the time left rounded down, the points with their singular); verify its tests cover 37.8 as `37%`, 99.9 as `99%`, 100 as `100%`, 2 h 22 min 40 s as `2h 22m`, exactly 4 h as `4h 0m`, 47 min 40 s as `47 min`, 40 s as `< 1 min`, and `1 point` beside `12 points`
- [ ] 2.2 Implement `src/five-hour/shared.ts`, the check of a stored reading and the merge rule; verify its tests cover the spec's "Which reading wins" scenarios (a lower share of the same window keeps the higher one; the same share read again takes the newer time; the next window after a reset; another running window, the newer winning), a reset window losing to a running one whatever their times, the tolerance's edge, either side missing, and the "Stored reading is checked" cases (a share of -5 or 101, a share not a number, a reset time or reading time missing, negative or fractional, a value that is not an object), each counting as nothing stored

## 3. View and bar

- [ ] 3.1 Implement `src/five-hour/view.ts`, the pure function from the reading and the time to hidden or the tone, texts and bar geometry, as the design orders it; verify its tests cover the spec's "Hidden until there is a reading" (no reading; the reset passed), "Colors from the pace" (37% with 3 h passed green, 68% amber, 75% amber, 80% red, 91% with 4 h 45 min passed red, 100% red), "No pace color in the window's first 15 minutes" (12% at 09:10 green, at 09:16 amber, 92% at 09:05 red) and "Bar" (the lesser and greater shares, and which one leads) scenarios
- [ ] 3.2 Add the card lines to the view; verify its tests cover the spec's "Hover card" scenarios (ahead with all three lines, behind, one point, on pace, the first 15 minutes, the limit reached) and `Read at` taken from the reading's time
- [ ] 3.3 Implement `src/five-hour/bar.ts` (the SVG bar and the tints per tone, with the reference credited in the file); verify its tests show the solid and hatched widths for the spec's two "Bar" scenarios, grey hatching with margin and the tone's hatching when ahead, each tone in its own color, and the `alt` text `5-hour limit: 37% used`

## 4. Store stand-in, session value and measurements

- [ ] 4.1 Add an in-memory `$.store` stand-in to `src/testkit.ts` (versioned reads, conditional writes, a seeded value, a switch that makes reads or writes reject) and name it in CLAUDE.md's "Tests" list; verify its own test shows versions changing on each write, a write at a stale version not set, and the switch rejecting
- [ ] 4.2 Declare `FiveHourReading` and the session value `fiveHour` in `types/index.d.ts`, with a write helper that never passes `lasts` and says why, and add to CLAUDE.md's layout notes that a value belonging to the account is a session value written without `lasts`; verify `claude plugin validate .` accepts the contract and a test shows the helper's writes carry no `lasts`
- [ ] 4.3 Implement the bare `session.measure` hook as the design describes (the event passed on first; this session's reading merged into the store with a versioned read and a conditional write, retried once; the session value set to the merge); verify its tests cover a measurement with a `five_hour` window writing the store and the session value, one without it changing nothing, a lower share of the same window lowering neither, a lost conditional write merging the other session's reading on the retry, the same share writing the newer time, the spec's "Store failure changes nothing else" scenario (a refused write leaves the pill on this session's reading), and the result passed on unchanged in every case

## 5. Pill, timer and band

- [ ] 5.1 Implement `src/five-hour/pill.tsx`, add `fiveHourPill` after `cachePill` in `src/blocks.ts` and register the block's hooks in `src/index.ts`; verify desktop tests show the spec's "Place in the band" scenarios (right of the cache pill; right after the context pill while the cache pill is hidden), the pill hidden without a reading, amber and red colors, and its card hidden until hovered, and that every earlier band test still passes
- [ ] 5.2 Add the one-shot timer (armed by each drawing with the design's delays; reading the store and merging it into the session value when it fires) and the `session.end` hook with its own matcher that cancels it; verify tests cover the spec's "Updates as time passes" scenarios (`2h 22m` to `2h 21m`; amber to green as the clock catches up; green to amber when the first 15 minutes end), hiding at the reset, the "Reading shared among the mod's sessions" scenarios (another session's 65% shown within a minute; a new process with a stored reading showing it at once), a malformed stored value ignored, and a store read that rejects leaving the pill as it was
- [ ] 5.3 Extend the band's "observe only" test to the block's hooks; verify the bare `session.measure` and the matched `session.end` resolve to what `next(e)` resolved, with the store answering and with it rejecting
- [ ] 5.4 Add to `README.md` what the 5-hour pill shows (share, bar, time left, colors from the pace, the 15-minute grace, the card), what the mod keeps in its store and that its sessions on the computer share it, and the bar's credit to the reference; verify those sections are present and "What the mod keeps" no longer says the mod keeps no store of its own

## 6. Check in the app

- [ ] 6.1 Run `claude plugin validate .`, `claude plugin test .` and `npx -p typescript tsc -p .`, and verify all three pass, with only the two expected warnings from `validate`
- [ ] 6.2 In the desktop app, walk through a new session's first response, two sessions where the idle one catches up within a minute, a mod reload, an app restart showing the pill at once, a minute passing, the card, and the colors as the session's use allows, tuning the bar and tints in light and dark themes; verify each matches the spec and record any mismatch as a fix task before closing this one

## Workflow follow-up

- Commit the planning files before applying the change, as CLAUDE.md asks.
- Commit and push to `main` as CLAUDE.md describes.
- Archive the change with `openspec-archive-change` once the app check passes, so the `five-hour-block` spec moves to `openspec/specs/` and the `session-band` change merges into its spec.
