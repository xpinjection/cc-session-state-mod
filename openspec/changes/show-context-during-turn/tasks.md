# Tasks

## 1. Probe of the size during a turn in the app

- [ ] 1.1 Load the `plugin-authoring` skill, then add a temporary probe, registered first in `src/index.ts` and logging one JSONL file per process to the session's scratchpad as CLAUDE.md describes. With the session id, it logs:
  - every `turn.step`, main thread and subagent: `agentId`, `turnId`, `index`, `messageCount`, `model`, `$.session.usage().context` before and after `next(e)`, and the response's three input counts and their sum;
  - every `session.measure`: `changed` and `context`;
  - every `session.compact`: `trigger`, `agentId`, when it began and when `next(e)` resolved;
  - every `turn.complete`: `agentId`, whether `usage` came, and `$.session.usage().context`.

  In the desktop app run, each from a new session:
  - (a) a long first turn with many tool calls, such as reading a dozen files, watching the app's own context panel beside the log;
  - (b) a turn that starts a subagent while the main thread goes on working;
  - (c) a turn interrupted after a few responses;
  - (d) `/compact` between turns, then a turn;
  - (e) with `CLAUDE_CODE_AUTO_COMPACT_WINDOW=100000` and a low `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE` in the `env` block of `~/.claude/settings.json` and the app restarted, a long turn that crosses the point, so Claude Code compacts during it.

  Record what arrived under "Findings" in `design.md`, then remove the probe and the variables. Verify the findings answer each question in the design's Risks: whether the step's sum equals `context.tokens` after `next(e)` and at `turn.complete`, whether Claude Code's `percent` moves with the step, whether a compaction's own request (or a precomputed one's) raises a main-thread step and with what input, and whether a subagent's response moves `context.tokens`. Also verify `git diff src/index.ts` shows no probe. If a main-thread step can come whose input is not the conversation's size and nothing tells it apart, stop and revisit the spec with the person before going on
- [ ] 1.2 With `openspec-update-change`, settle what the probe leaves open: the step's own figures or `context` read after it, Claude Code's `percent` or the computed share, and which steps the hook skips, if any. Keep the chosen way in `design.md` and drop the rest. Add the findings that hold for any block to CLAUDE.md's "Desktop app behaviour", each naming `show-context-during-turn`. Verify `openspec validate show-context-during-turn --strict` passes and the design no longer says "should the probe show" or "as task 1.2 settles"

## 2. The live size

- [ ] 2.1 Declare `LiveSize` and `liveSize: LiveSize | null` in the plugin's state in `types/index.d.ts`, with a comment saying it is work of the running process and why it has no `lasts`. Implement the pure parts the design names: the live size from a step's input counts and the window, and `asLiveSize`. Verify:
  - `claude plugin validate .` accepts the contract;
  - tests show the sum of the three counts, the share rounded and clamped as `measure` does, and a window of 0 giving no live size;
  - tests show a malformed value refused (a negative or fractional count, a share past 100, an empty `turnId` or `sessionId`) and a kept `Reading` refused, since it has no `turnId`
- [ ] 2.2 Add the main-thread `turn.step` hook to `src/context/block.ts` with a matcher of its own, writing the live size through one helper that writes without `lasts` and says why. Drive steps in tests through `$.turn.step`, as the `requests` stand-in does, adding a context stand-in to `src/testkit.ts` only if `requests` cannot serve, and naming it in CLAUDE.md's "Tests" list if added. Verify tests cover:
  - a main-thread response keeping its size, and the next one replacing it;
  - a subagent's response and a request with no response keeping nothing;
  - a write that rejects leaving the response as it came;
  - the hook resolving to what `next(e)` resolved to;
  - the validator's `hooks:` line showing the new matcher beside the cache block's bare `turn.step`
- [ ] 2.3 Make the `turn.complete` hook drop the live size after keeping the reading, and the `session.compact` hook keep the last live size as the stale reading and drop it, as the design describes. Verify tests cover:
  - the spec's "Turn ends after its responses", "Turn interrupted after responses" and "Turn interrupted before any reply" scenarios;
  - "Nothing more kept": a turn of several responses appending one `state:kept` value;
  - "Compaction during a turn" keeping `512k` stale, not the previous turn's `480k`, and "Turn ends after a compaction" keeping no change;
  - a `/compact` between turns marking the reading stale as today;
  - a live size from another session ignored;
  - every existing `src/context/block.test.ts` test passing unchanged

## 3. The pill and the docs

- [ ] 3.1 Draw the live size over the kept reading in `src/context/pill.tsx`, as the design's Drawing section gives it. Verify tests cover:
  - "Response during a turn" (`48k` then `53.3k`), "Weather during a turn" (Cloudy, 26% in the card) and "Change during a turn" (`62k`, `+14k`, the card's line);
  - "First response" and "First turn still running" with no change, and "First turn before its first response" hidden;
  - "First response after a compaction", the stale state's "Response during the turn" and "Next response after the stale state" (a stale reading restored): not dimmed, no change, no stale line;
  - "Subagent response during a turn" leaving the pill as it was;
  - every existing pill and band test passing with no new stand-in
- [ ] 3.2 Extend `src/observe.test.tsx`: the new `turn.step` hook passes on unchanged on the main thread and a subagent, with a response or none, and the tests that list what a step writes now list the live size beside the cache. Verify the whole-session test still shows that nothing the model reads is added and that the live size is not kept with the conversation
- [ ] 3.3 Update `README.md`:
  - the context pill section says the size follows each response during a turn, the change grows during the turn, the pill appears with the first response instead of at the end of the first turn, and after a compaction the next response takes the dimming away;
  - "What the mod keeps" says the size during a turn is kept only for the running session, beside the keep-warm window.

  Also add `liveSize` (show-context-during-turn) to CLAUDE.md's list of values that are work of the running process. Verify those sections read so

## 4. Check in the app

- [ ] 4.1 Run `claude plugin validate .`, `claude plugin test .` and `npx -p typescript tsc -p .`, and verify all three pass, with only the two expected warnings from `validate`
- [ ] 4.2 In the desktop app, walk through:
  - a new session with a long first turn: the pill appears with the first response and its size follows the app's own context panel through the turn;
  - a later long turn: the size and the change grow with each response, and the turn ends on the same size with the change since the turn before;
  - a turn that starts a subagent: its responses do not move the pill;
  - a turn interrupted after a few responses: the pill keeps the last size;
  - `/compact` between turns, then a turn: dimmed until the first response, then fresh with no change;
  - with the variables from 1.1 (e), a compaction during a turn: the last size dims, the next response takes the dimming away;
  - a rewind and a resume after those turns: the pill shows the reading kept for that point, not a size from the middle of a turn;
  - the pill in light and dark themes.

  Remove the variables afterwards. Verify each matches the spec, and record any mismatch as a fix task before closing this one

## Workflow follow-up

- Commit this change's planning files before applying it, as CLAUDE.md asks, leaving `add-keep-warm-lengths`'s uncommitted work out of that commit.
- `add-keep-warm-lengths` has uncommitted edits to `types/index.d.ts`, `src/observe.test.tsx`, `src/band.test.tsx`, `src/testkit.test.ts` and `README.md`. Apply this change once that one is committed, or keep each commit to its own change's hunks.
- Commit and push the implementation to `main` only after the walk-through in 4.2 passes.
- Archive the change with `openspec-archive-change`, so the `context-block` delta merges into its spec.
- Then update `adapt-context-to-compaction` with `openspec-update-change`, so the live size is measured against the kept auto-compact point, and a first turn against the window until it ends.
