# Tasks

## 1. Live check of the cache figures

- [x] 1.1 Load the `plugin-authoring` skill, then add a temporary probe that logs, for each main-thread `turn.step`, `promptCache` and `$.session.model()` before `next(e)` and `usage` with `promptCache` after it, plus every `session.measure` (`changed`, `promptCache`), `session.start`'s figures, and once a time formatted with `Intl.DateTimeFormat` beside `$.clock.now()`. In the desktop app run: a new session; a few turns, one with tool calls; a minute with nothing sent; a model switch in the picker and back, noting whether the band redraws and when `$.session.model()` changes; `/compact`; a rewind; a branch; a resume; a cache left to expire; a session with prompt caching off. Record what arrived under a "Findings" heading in `design.md`, then remove the probe. Verify the findings answer each risk the design lists (figures after resume, rewind and branch; `expiresAt` after expiry; `recacheTokens` at a compaction; the model after a switch; caching off; time zone) and the probe is gone. If a finding contradicts the spec, stop and revisit it with the user before going on.
- [x] 1.2 Add to CLAUDE.md's "Desktop app behaviour" the findings that hold for any block, and verify each added line names where `design.md` has the detail

## 2. Formatting, causes and icon

- [x] 2.1 Implement `src/cache/format.ts` (minutes left rounded down, `< 1 min`, 24-hour clock time) and verify its tests cover 47 min 40 s as `47 min`, 3 min 20 s as `3 min`, exactly 10 min as `10 min`, 40 s as `< 1 min` and a clock time of `14:52`
- [x] 2.2 Implement `src/cache/causes.ts` with the 18 causes in plain words from the design's table and the folding of any other string into `unknown`; verify tests cover every cause, an unknown string, and repeats removed
- [x] 2.3 Implement `src/cache/hourglass.ts` (the icon in the calm, amber, red and dim colors); verify a test that each state gives an SVG in its own color

## 3. View

- [x] 3.1 Implement `src/cache/view.ts`, the pure function from figures, time, model and kept value to the state, the pill's text and the card's lines, in the design's order; verify tests cover every scenario of the spec's "Hidden until there is a cache" (figures absent, no `expiresAt`), "Time left", "Warning near expiry", "Expired", "Compacted" (from the kept flag and from missing `recacheTokens`), "Model switch warning", "One state at a time", "Miss mark" and "Miss mark before the figures" requirements that the view decides
- [x] 3.2 Add the card lines to the view; verify tests cover the spec's hover card scenarios: warm with its lifetime, near expiry, expired, compacted, the model switch's three lines, one miss with its cause, the expired-after-1-hour cause, no cause given, two misses in a turn with causes once and tokens summed, and the mark alone before the figures

## 4. Kept value and requests

- [x] 4.1 Declare the kept value `cache` in `types/index.d.ts`, with its single write helper that always passes `lasts: "transcript"`, the check of restored values and the block's `state.set` hook; verify tests show every write carries `lasts`, a malformed restored value (negative `cached`, an unknown cause, a repeated cause, `compacted` not a boolean, no session id) counts as nothing kept, a value from this session passes on as kept, and one from another session passes on whole under this session's id
- [x] 4.2 Implement the `turn.step` hook as the design describes (model and figures read before the request, the miss judged after it, the per-turn miss kept by `turnId`, `compacted` written false); verify tests cover the spec's "Miss detection" scenarios (700k + 40k then 20k read is a miss; 30k + 10k then 40k read is not; the first request after a rewrite, kept or read from the figures, is not), a first request with nothing kept, a subagent request that changes nothing, a request with no response that changes nothing, a miss kept across the turn's later hits and gone at the next turn's first response, causes read after the response, and the result passed on unchanged
- [x] 4.3 Implement the `session.compact` hook (matcher `manual`, `auto` or `plugin`; main thread, not skipped) that keeps `compacted: true`; verify tests show `compacted` at once after a compaction, nothing written when nothing is kept, a subagent's, a precomputed or a skipped compaction changing nothing, and a rewind to just after a compaction whose first request reads nothing and is not a miss
- [x] 4.4 Verify with tests the spec's "Kept with the conversation" scenarios the test kit can reach: a reload keeps `missed`, a resumed conversation brings back `missed` (alone until the figures come), a rewind's next request judged against the restored `cached`, a rewind whose next request reads nothing counted as a miss with the cause unknown, and a clear's first request not judged

## 5. Pill, redraws and band

- [x] 5.1 Implement `src/cache/pill.tsx`, add `cachePill` after `contextPill` in `src/blocks.ts` and register the block's hooks in `src/index.ts`; verify desktop tests show the cache pill right of the context pill, hidden before the first response, in amber, red and dim for those states, the `missed` mark, the mark alone before the figures, and its card hidden until hovered
- [x] 5.2 Add the `session.measure` redraw and the one-shot timer (armed by each drawing for the next change of the text, so again after it fires and redraws; cancelled at `session.end`; none while hidden, showing the mark alone, compacted or expired); verify tests cover the spec's "Updates as time passes" scenarios (47 min to 46 min, near expiry to expired, a response showing the renewed time at once) and no timer armed once expired
- [x] 5.3 Extend the band's "observe only" test to the new hooks, and verify every hooked event, `turn.step`, `session.compact` and `session.measure` included, resolves to what `next(e)` resolved
- [x] 5.4 Add to `README.md` what the cache pill shows in each state and what the block keeps with the conversation; verify both sections are present and say no dollars and no advice are shown

## 6. Check in the app

- [x] 6.1 Run `claude plugin validate .`, `claude plugin test .` and `npx -p typescript tsc -p .`, and verify all three pass
- [ ] 6.2 In the desktop app, walk through a new session, several turns, a minute passing, the warning near expiry, expiry, a model switch and back, a compaction, a miss (such as a message sent after a model switch), a rewind, a branch, a resume, a mod reload and every hover card, tuning the hourglass and tints in light and dark themes; verify each matches the spec and record any mismatch as a fix before closing the task

## 7. Fixes from the app check

- [x] 7.1 Add the `command.run` hook on `model` that redraws the band once the command has run; verify tests show `/model` redrawing, another command redrawing nothing, and the command's result passed on unchanged
- [x] 7.2 Add `model_changed` to a miss's causes when the request's model is not the kept one; verify tests cover a miss after a switch with no cause given (`model changed`), with Claude Code's own causes (`model changed` once), and a miss on the same model with no cause (`unknown cause`)
- [x] 7.3 Keep `expiresAt` and `ttl` from the figures after each main request, drop them from a value restored into a rewind or a branch, and draw from them while Claude Code reports nothing; verify tests cover the spec's "The cache before the figures after a restart or a resume" scenarios (warm with the card's extra line, expired in red, a rewind or branch showing no time), the timer counting down from them, a malformed `expiresAt` or `ttl` counted as nothing kept, and a value without them read as none
- [x] 7.4 Correct `README.md` on rewinds and branches, and describe the cache shown after a restart; verify the README no longer says a rewind usually rewrites the cache
- [x] 7.5 Run `claude plugin validate .`, `claude plugin test .` and `npx -p typescript tsc -p .`, and verify all three pass
- [x] 7.6 Change the miss rule to under three quarters of what was cached; verify tests cover the spec's "Model switch in a short conversation" (65% read is a miss) and "Switch back to a model's earlier cache" (98% read is not) scenarios, and the edge (exactly three quarters is not a miss, a token under it is)
- [x] 7.7 Update the README's miss rule and run `claude plugin validate .`, `claude plugin test .` and `npx -p typescript tsc -p .`; verify all three pass
- [x] 7.8 Take a miss's causes from Claude Code only when `lastMissCauses` changed during the request; verify tests show an earlier miss's causes, still reported, not given to a later miss (`model changed` after a switch, `unknown cause` without one)

## Workflow follow-up

- Commit and push to `main` as CLAUDE.md describes.
- Archive the change with `openspec-archive-change` once the app check passes, so the `cache-block` spec moves to `openspec/specs/`.
