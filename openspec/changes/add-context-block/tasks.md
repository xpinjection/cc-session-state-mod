# Tasks

## 1. Scaffold and rewind check

- [x] 1.1 Load the `plugin-authoring` skill, then create `.claude-plugin/plugin.json`, `hooks/hooks.json`, `src/index.ts` with an empty `register`, and `tsconfig.json`; verify `claude plugin validate .` passes and `npx -p typescript tsc -p .` reports no errors
- [x] 1.2 Add to `README.md` how to run the mod in the desktop app (`CLAUDE_CODE_PLUGIN_DIRS` and `CLAUDE_CODE_PLUGIN_DIR_WATCH` in `~/.claude/settings.json`), follow it, and verify the app loads the mod (its hooks appear in the debug log, no skip lines)
- [x] 1.3 Add a temporary probe that writes a counter with `lasts: "transcript"` each turn and logs `session.load`, `state.set` (value, previous, origin), `turn.complete` and `session.end`; in the desktop app run a few turns, then a rewind to a middle turn, a rewind to before the first prompt, a compaction, `/clear`, a resume and a branch; record what arrived and in what order under a "Findings" heading in `design.md`, and remove the probe; verify the findings are written and the probe is gone (if the rewind does not restore the value, stop and revisit the rewind requirement with the user before going on)

## 2. Formatting and weather

- [x] 2.1 Implement `src/context/format.ts` (short form, signed change) and verify its tests cover `950`, `98.3k`, `5k`, `107k`, `1.2M`, `+5.3k`, `-412k` and a zero change that shows nothing
- [x] 2.2 Implement `src/context/weather.ts` (five bands, icons adapted from the reference mod, colors) and add `NOTICE` crediting the reference mod and Anthropic's Token Weather example; verify tests cover 12%, 25%, 50%, 75%, 90% and 93%, and that `NOTICE` names both sources

## 3. Band

- [x] 3.1 Implement `src/band.tsx`: the `AbovePrompt` hook, drawing on `desktop` only and returning `next(e)` elsewhere or when no block has a pill; pills in a wrapping row, fixed order, no shrinking; the hover card helper; verify tests mounted on both `terminal` and `desktop` show nothing of the mod on the terminal, nothing on the desktop with no pill, a row with a pill, and a hover card hidden until hovered
- [x] 3.2 Verify with a test that every Claude Code event the mod hooks resolves to what `next(e)` resolved, unchanged

## 4. Context block: readings and pill

- [x] 4.1 Declare the block's kept value in the plugin's state contract and add the single write helper that always passes `lasts: "transcript"`, plus the check of restored values; verify tests show a malformed restored value (negative tokens, zero window, a change that is not a whole number, no session id) counts as nothing kept and every write carries `lasts`
- [x] 4.2 Take a reading at `session.start` and at each main-thread `turn.complete`, computing the change from the reading it replaces; verify tests cover a first reading with no change, `+5.3k` after a turn, a same-size turn with no change, a subagent turn that changes nothing, and the pill hidden while no size is reported
- [x] 4.3 Implement `src/context/pill.tsx`: weather icon, size, change, stale dimming, and the hover card with the weather, the share of the window and the change with what it is since; verify desktop tests cover `Cloudy · 37% of 266k`, the change line for a turn, a card with no change line, and a stale pill with its "updates after the next response" line
- [x] 4.4 Add to `README.md` what the context pill shows and what the mod keeps with the conversation (one textless notice per turn, never read by the model, no other storage); verify both sections are present

## 5. Compactions and conversation swaps

- [x] 5.1 Handle `session.compact` for the main conversation by marking the reading stale, skipping subagents, `precompute` and skipped compactions; verify tests cover the stale state after a compaction, the next response's `100k` with no change, and a subagent compaction that changes nothing
- [x] 5.2 Handle rewinds as the design and the task 1.3 findings say: the engine's restore ahead of `session.start`, passed on with no change when it was read in another session, and a first reading at `session.start` when nothing is kept; verify tests cover a rewind's `150k` with no change, the next turn's `+2k` measured from it, a rewind to an unread point showing the reported `95k` with no change, and a rewind to before the first prompt hiding the pill
- [x] 5.3 Handle `/clear`, resume and branch; verify tests cover the pill hidden after a clear until the next response, a resumed conversation's `240k` with its `+2.1k`, and a branch's `120k` with no change

## 6. Check in the app

- [ ] 6.1 Run `claude plugin validate .`, `claude plugin test .` and `npx -p typescript tsc -p .`, and verify all three pass
- [ ] 6.2 In the desktop app, walk through a new session, several turns, a compaction, a rewind, `/clear`, a resume, a branch, a mod reload, an app restart, a narrow window and the hover card, tuning tints in light and dark themes; verify each matches the specs and record any mismatch as a fix before closing the task

## Workflow follow-up

- Commit and push to `main` as CLAUDE.md describes.
- Archive the change with `openspec-archive-change` once the app check passes, so the specs move to `openspec/specs/`.
