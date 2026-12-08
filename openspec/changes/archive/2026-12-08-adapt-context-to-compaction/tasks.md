# Tasks

## 1. Probe of the compaction state in the app

- [x] 1.1 Load the `plugin-authoring` skill, then add a temporary probe, registered first in `src/index.ts` and logging one JSONL file per process to the session's scratchpad as CLAUDE.md describes. With the session id, it logs at `session.start` and at every main-thread `turn.complete` with `usage`:
  - `$.session.usage().context`;
  - the summary breakdown's `isAutoCompactEnabled`, `autoCompactThreshold`, `rawMaxTokens`, `autocompactSource`, `totalTokens` and `percentage`, whether a breakdown came at all, and how long the call took;
  - whether `$.command.list()` holds `compact`;
  - `$.env.get('DISABLE_COMPACT')`.

  It also logs every `session.compact`: its `trigger`, its `agentId`, and the result's `tokensBefore` and `tokensAfter`, and every main-thread `turn.step`'s response size, so the size before each compaction shows. The person's settings turn auto-compact off, and a variable in `~/.claude/settings.json` reaches every open session, so run each step from a new CLI session started from a shell, as CLAUDE.md's "Probes and diagnosis" describes: the step's variables set in that shell, and `--settings` naming a file that turns `autoCompactEnabled` on or off as the step needs:
  - (a) auto-compact on, three turns;
  - (b) auto-compact off, a turn, then on in `/config` and a turn;
  - (c) `DISABLE_AUTO_COMPACT=1`, a turn, then `/compact`;
  - (d) `DISABLE_COMPACT=1`, a turn, then `/compact`;
  - (e) auto-compact on with `CLAUDE_CODE_AUTO_COMPACT_WINDOW=130000` (100,000 compacts almost at once, a new session starting near 60k), a long turn until auto-compact runs; then the same with `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE=60`, to see whether it moves the point;
  - (f) a switch to a model with another window, then a turn.

  Record what arrived under "Findings" in `design.md`, then remove the probe and the variables. Verify the findings answer each question in the design's Risks: where auto-compact ran against the reported threshold, how long a summary breakdown takes, whether `/compact` stays listed and whether `isAutoCompactEnabled` reads true under `DISABLE_COMPACT`, and whether a breakdown comes at `session.start`. Also verify `git diff src/index.ts` shows no probe. If no threshold is reported while auto-compact is on, or auto-compact runs far from it, stop and revisit the spec with the person before going on
- [x] 1.2 With `openspec-update-change`, settle what the probe leaves open: the command list or the `DISABLE_COMPACT` fallback, a breakdown at every reading or only when the model or window changed, and where the `off` test goes. Keep the chosen way in `design.md` and drop the rest. Add the findings that hold for any block to CLAUDE.md's "Desktop app behaviour", each naming `adapt-context-to-compaction`. Verify `openspec validate adapt-context-to-compaction --strict` passes and the design no longer says "should the probe show"

## 2. The compaction state and the kept reading

- [x] 2.1 Declare `Compaction` and the optional `Reading.compaction` in `types/index.d.ts`, and extend `asReading` and `restoredReading` in `src/context/block.ts` as the design describes. Verify:
  - `claude plugin validate .` accepts the contract;
  - tests show a kept reading of each mode used as kept, and a missing field read as null;
  - tests show a malformed state refused (an unknown mode, `at` of 0, -1, 1.5 or a string), as the spec's "Malformed compaction state" asks;
  - a fork's restore keeps the state, with its change dropped as before
- [x] 2.2 Implement the pure `src/context/compaction.ts`: the compaction state from the breakdown's fields and whether `/compact` is offered, and the share against it, for a reading and for the live size. Verify tests cover the spec's "What the share is measured against" scenarios (61%, 82%, 100% past the point, 37% with nothing reported), rounding to the nearest (150,000 of 160,000 is 94%), and auto-compact on with no threshold read as auto-compact off

## 3. Reading the state in the block's hooks

- [x] 3.1 Add to `src/testkit.ts` a `session.usage` stand-in that answers a `breakdown: 'summary'` call with a breakdown whose auto-compact flag and threshold a test chooses, and a `command.list` stand-in that lists `compact` or not, or rejects. Name both in CLAUDE.md's "Tests" list. Verify `src/testkit.test.ts` drives them through the plugin's own calls, and every existing caller of the usage stand-ins builds the same answer as before
- [x] 3.2 Make `measure` in `src/context/block.ts` take one summary call, fall back to the plain call when it rejects, and ask for the command list only while auto-compact is off. Verify tests cover:
  - a main-thread turn with auto-compact on at 213,000 keeping `{ mode: 'auto', at: 213000 }` and 61%;
  - auto-compact off with `compact` listed keeping `manual`, and unlisted keeping `off`;
  - no breakdown keeping null and the same reading as today;
  - a summary call that rejects falling back to the plain one, with null;
  - a command list that rejects giving `manual`;
  - the first reading at `session.start` making the plain call alone and keeping no compaction state, while a breakdown would report auto-compact on, and the next turn's reading keeping the state, as the spec's "Reading when a session starts" scenario asks;
  - a compaction keeping the state while stale, and a compaction during a turn keeping the kept reading's state in the stale reading it builds from the live size;
  - the spec's "Compaction state follows the next reading" scenarios and both "Window change follows the model" scenarios;
  - no command list asked for while auto-compact is on;
  - each hook resolving to what `next(e)` resolved to;
  - every existing `src/context/block.test.ts` test passing unchanged, the live-size tests included

## 4. Weather, card and pill

- [x] 4.1 Give `weatherFor` in `src/context/weather.ts` the flag for compaction off. Verify tests cover the spec's "Weather from the share in use" scenarios (12% Clear, 50% Showers, 93% Compact soon, 195,000 of a 213,000-token point Compact soon) and "Nearly full when compaction is off" scenarios, and show that `Nearly full` keeps the icon and color of Compact soon and the id `compact`
- [x] 4.2 Implement `contextCard` in the new `src/context/view.ts` and draw its lines in `src/context/pill.tsx`. Verify:
  - view tests cover the six spec "Hover card" scenarios, "Stale card" with the compaction line between the first line and the stale line, and "Reading kept before compaction was read";
  - desktop tests show the lines in order, every line after the first dim, the icon's `alt` as the first line, and every earlier pill and band test passing with no new stand-in;
  - pill tests cover the spec's "Share during a turn" scenarios: a response measured against the kept point (`Showers · 70%`), a first turn against the window (`Clear · 23% of 266k`) and its end against the point (`Cloudy · 29%`)
- [x] 4.3 Extend `src/observe.test.tsx` to the new calls. Verify the context block's hooks still resolve to what `next(e)` resolved to with a breakdown and a command list answering, and that a reading appends nothing to the session but the kept value, as before
- [x] 4.4 Update `README.md`:
  - the context pill section says what the share measures (the auto-compact point while auto-compact is on, else the window), the card's second line, `Nearly full`, and that a settings change shows from the next turn;
  - "What the mod keeps" says the kept reading holds the compaction state;
  - the pill keeps the point Claude Code reports, which `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE` does not move, so with that variable set auto-compact runs before the pill reaches Compact soon;
  - a reading taken as a session starts with nothing kept measures against the window until the first turn ends.

  Verify those sections read so

## 5. Check in the app

- [x] 5.1 Run `claude plugin validate .`, `claude plugin test .` and `npx -p typescript tsc -p .`, and verify all three pass, with only the two expected warnings from `validate`
- [x] 5.2 In the desktop app, walk through. The person's settings turn auto-compact off, and a change to `~/.claude/settings.json` reaches every open session: ask the person before setting a variable there, and turn auto-compact on through `/config`. The probe saw the point at 367,000 (an experiment's 400,000-token compaction window) once a process had sent its first request, and 967,000 before:
  - auto-compact off, as the person's settings have it: the share against the window and `Auto-compact is off`;
  - auto-compact turned on in `/config`, then the next turn: the card's `<weather> · NN%` and `Auto-compact is on at <point>`;
  - a long turn with auto-compact on: each response's share and weather measured against the kept point;
  - a new session's first turn: the share against the window with no line on compaction, then against the point once the turn ends;
  - `DISABLE_COMPACT=1`, if the person agrees to set it: `Compaction is off`, and `Nearly full` if the window can be filled within the session;
  - a session on a model with a 200,000-token window (`/model claude-haiku-4-5`) and auto-compact on: the pill reaching Compact soon before auto-compact runs;
  - a resume and a rewind showing the kept line;
  - the card in light and dark themes.

  Remove any variable and put `autoCompactEnabled` back as the person had it afterwards. Verify each matches the spec, and record any mismatch as a fix task before closing this one

## Workflow follow-up

- Commit and push the implementation to `main` only after the walk-through in 5.2 passes.
- Archive the change with `openspec-archive-change`, so the `context-block` delta merges into its spec.
