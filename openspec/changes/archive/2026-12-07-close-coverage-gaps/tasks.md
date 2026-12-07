# Tasks

Before writing code, load the `plugin-authoring` skill.

If a new test in groups 2 to 4 fails, stop and bring the failure to the person (design, "A failing new test is a finding").

## 1. The 5-hour and 7-day looks keep going (A1)

- [x] 1.1 In `src/five-hour/block.ts`, make `look()` arm the next look a minute later when it ends with no reading, with no redraw. Also make the `session.end` hook set a flag that stops a look in flight from arming another. In `src/five-hour/redraw.test.tsx`, replace "with nothing stored, the pill stays hidden and looks again a minute after the next drawing" with a test showing all of:
  - no redraw at the first empty look;
  - another session's first reading put in the store;
  - a redraw a minute later, and the pill showing `37%`.

  Add tests for a store read that rejects while the session holds nothing (it looks again a minute later), and for a session that ends while a look finds nothing (no look after). Verify `claude plugin test .` passes
- [x] 1.2 Do the same in `src/seven-day/block.ts` and `src/seven-day/redraw.test.tsx`, with no `session.end` hook. Update the comment beside `registerSevenDayBlock` to say an empty look after the end re-arms until the process exits. Verify `claude plugin test .` passes

## 2. Spec corrections with their tests (A2, A3, A4, B6)

- [x] 2.1 In `src/band.test.tsx`, extend "while a survey holds the band, the mod yields to it" to assert no `context` pill is drawn. Add a test that draws the band again with the survey closed and finds the `context` pill. Verify both tests pass and cover session-band "Survey above the prompt" and "Survey closed"
- [x] 2.2 Extend `src/cache/block.test.ts`, "a compaction with nothing kept writes nothing":
  - drop `recacheTokens` from the figures, as Claude Code does after a compaction;
  - advance to the pill's next minute;
  - expect a redraw and the pill reading `compacted`, dimmed.

  Verify it passes and covers cache-block "Compaction with nothing kept"
- [x] 2.3 Check that a subagents test asserts the corrected "Agent no longer listed": an ended agent the running process started, no longer listed, keeps its button (`src/subagents/pill.test.tsx:203`, `src/subagents/redraw.test.tsx:80`, each reading the line's `buttons`). Check that no test asserts the old reading. Verify by reading those tests, and add the assertion if neither makes it

## 3. Observe-only and subagents tests (B1 to B4)

- [x] 3.1 In `src/observe.test.tsx`, "over a whole session the mod sends nothing…", watch `model.fork` with a hook that records the call and refuses it, and expect no call. Replace the `user`-row filter with "no row the model reads from the mod", as the design describes. Verify the test passes. Also check that it fails if a temporary `$.session.append` of an assistant row is added to a block, then remove that line
- [x] 3.2 In `src/subagents/redraw.test.tsx`, add a test for subagents-block "First subagent": a hidden pill, then a first main spawn, listed, with no launch row yet. Expect a redraw and `1 · 1 active`. Verify it passes
- [x] 3.3 In `src/subagents/redraw.test.tsx`, add a test for "Agent with no Agent call": an agent listed as started from the main conversation and spawned with no Agent call in the transcript. Expect `1 · 1 active`, and the pill hidden once the list no longer holds it. Verify it passes
- [x] 3.4 In `src/subagents/redraw.test.tsx`, make "when that agent ends, 4 · 1 active becomes 4" assert that the agent's `turn.complete` asks for a redraw. Add a case where the list turns the agent `killed` with no `turn.complete`, and the next 5-second tick redraws to `4`. Verify both pass

## 4. Readings of another window (B5)

- [x] 4.1 In `src/five-hour/block.test.ts`, seed the store with 60% of a window resetting at 16:00, read earlier. Measure a newer 10% of a window resetting at 15:00. Expect the store, the session value and the pill at `10%`. In `src/five-hour/redraw.test.tsx`, have the session hold the 60% reading while another session's 10% reaches the store. Expect `10%` within a minute. Verify both pass and cover five-hour-block "Another window still running"
- [x] 4.2 Do the same in `src/seven-day/block.test.ts` and `src/seven-day/redraw.test.tsx`, with weeks resetting Friday 10:00 and Thursday 09:00 and the pill at `7d 10%`. Verify both pass and cover seven-day-block "Another week still running"

## 5. Checks

- [x] 5.1 Run `claude plugin validate .`, `claude plugin test .`, `npx -p typescript tsc -p .` and `openspec validate close-coverage-gaps --strict`. Verify all four pass, with only the two expected warnings from `validate`
- [x] 5.2 Walk through in the desktop app with the person:
  - Clear the `fiveHour` and `sevenDay` keys in the mod's store file.
  - Open a new session and leave it idle.
  - Send a message in another session.

  Verify the idle session shows the 5h and 7d pills within a minute, with no message sent in it

## Workflow follow-up

- Commit and push the implementation only after 5.2 passes.
- Archive the change, then apply `adapt-limit-pills-to-account`, and remember the empty-look note in this design's Risks.
