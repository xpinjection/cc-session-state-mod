# Tasks

Before writing code, load the `plugin-authoring` skill.

Write each group's new test before its fix, and see it fail for the reason the finding gives. A test that already passes before the fix is a finding: bring it to the person.

## 1. One block's failure stays its own

- [ ] 1.1 In `src/blocks.ts`, guard each block's pill with `.catch(() => null)`, still calling each block by name. In `src/band.test.tsx`, add two tests.
  - One block fails: a kept context reading, a held 5-hour reading, and a test hook that refuses `state.get` for `{ plugin: 'session-state', key: 'fiveHour' }`. Expect the `context` pill drawn and no 5-hour pill.
  - Every block fails: refuse every `state.get` of the plugin. Expect the band to leave the area above the prompt to Claude Code.

  Verify both cover session-band "One block fails" and "Every block fails", that `claude plugin test .` passes, and that `claude plugin validate .` accepts the guarded calls

## 2. Keep warm

- [ ] 2.1 In `src/cache/warm.ts`, have `ping()` note whether it recorded the result. When it did not and the result was not warm, set `stoppedWindow` to the window's `armedAt` before `armPing` runs. In `src/cache/keepwarm.test.tsx`, add two tests with a test hook that refuses `state.set` of `warming` once the press has been written.
  - Busy ping not recorded: the fork answers `api-error` 529. Advance the clock to the expiry, and expect exactly one fork.
  - Warm ping not recorded: the fork reads the cache. Expect no second fork before the next due time, and one at it.

  Verify both cover cache-block "Busy ping not recorded" and "Warm ping not recorded", and that the existing keep-warm tests still pass
- [ ] 2.2 In `src/cache/warm.ts`, after a warm readback, read the kept value again. When Claude Code's expiry after the fork is later than the kept one, write the kept value through `keepCache` with only `expiresAt` and `ttl` taken from Claude Code. In `src/cache/keepwarm.test.tsx`, add three tests.
  - A ping renews the kept expiry: after a warm ping, the kept value's `expiresAt` is the moved expiry and `ttl` is `1h`, with `cached`, `model` and `miss` unchanged.
  - Restart after keep-warm pings: restore that value under the same session with no `promptCache`, at 15:50. Expect `30 min` and the card lines `Cache warm until 16:20 · 1-hour lifetime`, `If it lapses, the next message writes 741k again` and `As the last response left it`.
  - No kept write when the fork did not move the expiry later.

  Verify the tests cover cache-block "A ping renews the kept expiry" and "Restart after keep-warm pings", and that `src/cache/block.test.ts` and `src/cache/view.test.ts` still pass

## 3. Subagents

- [ ] 3.1 In `src/testkit.ts`, add a launch row for an Agent call that started a teammate: result `{ status: 'teammate_spawned', agentId, … }`. In `src/subagents/transcript.ts`, have `fromCall` return null for that status. Add a test in `src/subagents/transcript.test.ts` that `applyRows` makes no record of it. Add a test in `src/subagents/pill.test.tsx` where a teammate's call and one subagent's call give `1`, and the teammate listed as `idle` changes nothing. Verify both cover subagents-block "Teammate started by an Agent call"
- [ ] 3.2 In `src/subagents/pill.tsx`, make the early return also require that `startedIds` is empty. In `src/subagents/block.ts`, add a `turn.start` hook with `{ agentId: /./ }` that sets a read a second on, as the `agent.spawn` hook does. In `src/testkit.ts`, add a listed agent for a forked command: `local_agent` with no `parentId`, no spawn and no Agent call. In `src/subagents/redraw.test.tsx`, raise that agent's `turn.start` while the pill is hidden. Expect a redraw a second later and `1 · 1 active`. Verify the test covers subagents-block "First agent with no Agent call" and "Command's forked agent", that the band tests still pass with no new `$` call while hidden, and that `claude plugin validate .` lists the new hook
- [ ] 3.3 In `src/subagents/view.ts`, have `nextRead` ask for another read while the list shows a main agent that no record names, active or ended. In `src/subagents/block.ts`, have `readOn` also redraw when those listed agents, by id and status, differ from its previous read. In `src/subagents/redraw.test.tsx`, add two tests for an agent a plugin started.
  - Ends while idle: the list turns it `completed` with no `turn.complete`. Expect a redraw at the next tick and `1`.
  - Leaves the list: with one more agent recorded, the list then drops it. Expect a redraw at the next tick, `1`, and no further reads.

  Verify they cover subagents-block "Agent with no Agent call ends" and "Agent with no Agent call leaves the list"

## 4. Spec amendments, held by tests

- [ ] 4.1 In `src/context/block.test.ts`, add two tests.
  - First turn still running: a session whose first turn has a response but no `turn.complete` yet. Expect the pill hidden, then shown with no change once the turn ends.
  - Response during the turn: a compaction during a turn, then a measurement with a new size before `turn.complete`. Expect the pill still dimmed until the turn ends.

  Verify both pass with no change to `src/context/`, and cover context-block "First turn still running", "Compaction during a turn" and "Response during the turn"
- [ ] 4.2 Check that `src/observe.test.tsx` asserts each hooked event passes on unchanged after the mod's own writes. Verify by reading it, and add the assertion if it is missing. It covers session-band "A hook writes the mod's own value"

## 5. Checks

- [ ] 5.1 Run `claude plugin validate .`, `claude plugin test .`, `npx -p typescript tsc -p .` and `openspec validate fix-review-findings --strict`. Verify all four pass, with only the two expected warnings from `validate`
- [ ] 5.2 Walk through in the desktop app with the person:
  - With less than 10 minutes left on a 1-hour cache, press `keep warm 8h`, and wait for the ping to be answered.
  - Restart the app.

  Verify the pill shows the time left that the ping gave, with `As the last response left it` in the card. If a command that runs in a forked agent is at hand, run it and verify the subagents pill appears while it runs and shows its end

## Workflow follow-up

- Commit and push the implementation only after 5.2 passes.
- Archive the change.
- Rebase `add-keep-warm-lengths`, `adapt-cache-pill-to-settings` and `adapt-context-to-compaction` on it.
- Fold the re-stamped `Read at` finding into `adapt-limit-pills-to-account`.
