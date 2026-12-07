# Tasks

Before writing code, load the `plugin-authoring` skill.

## 1. The subagents card's order and label

- [x] 1.1 In `src/subagents/view.test.ts`, add four tests. Then, in `src/subagents/view.ts`, sort the ended agents as design.md says: the start is `listed.startTime`, or else `endedAt` less `tookMs` (or `endedAt` alone); an agent with no start counts as oldest; reverse transcript order, then a stable sort, newest first.
  - An agent with no Agent call that started before the ended records (their starts from `endedAt` and `tookMs`) comes after them.
  - One that started after records from an earlier process (no start) comes before them.
  - Ended records with no start keep their reverse transcript order.
  - A record that ran long sorts by its start (`endedAt` less `tookMs`), not by its end. Added in review: no other test fails if the subtraction is left out.

  See the first two fail before the fix. Verify they cover subagents-block "Hover card" ("the ended agents, those that started last first"), and that the existing card and page tests still pass
- [x] 1.2 In `src/subagents/view.test.ts`, add a test where an active agent's label has two lines and the first equals the description. Expect no progress line. See it fail. Then, in `src/subagents/view.ts`, leave the progress line out when the whole label, or its first line before the cut, equals the description. Add a test where the label is a description longer than 80 characters, or one of two lines, and see it fail against a check of the cut line alone (found in review). Verify it covers "Label repeats the description" and that the existing label tests pass

## 2. Two tests that cannot fail, rewritten

- [x] 2.1 In `src/band.test.tsx`, rewrite "a narrow window keeps every pill whole…" to draw once and check:
  - the row's `flexWrap` is `wrap`;
  - every pill's `flexShrink` is `0`;
  - no text in a pill wraps.

  Drop the comparison of two widths. Verify it fails if `flexWrap` is changed to `nowrap` for a moment, then put it back
- [x] 2.2 In `src/seven-day/redraw.test.tsx`, rename "a look after the session ended, when the redraw is refused, …" to "after the session ends, a pending look still takes the stored reading". Record redraws without refusing them, and keep its checks on the reading and the pill. Verify it passes

## 3. Tidy

- [x] 3.1 Guard `$.ui.invalidate` in `look()` in `src/five-hour/block.ts` with `try`/`catch` and the 7-day look's comment. Verify the 5-hour tests pass
- [x] 3.2 Drop `export` from `WEEK` (`src/seven-day/view.ts`), `WINDOW` (`src/five-hour/view.ts`), `holdReading` (`src/five-hour/block.ts`) and `isSameWindow` (`src/five-hour/shared.ts`). Keep `armLook`'s `null` case. Verify `npx -p typescript tsc -p .` passes
- [x] 3.3 Correct the words:
  - the file comment in `src/cache/block.ts`;
  - the `Cache` doc in `types/index.d.ts`, saying the kept value holds Claude Code's expiry and lifetime for drawing before the figures come;
  - the comment on `src/blocks.ts`: a new block is a folder, a line here, a `register` line in `src/index.ts`, and its values in `types/index.d.ts`;
  - in `.claude-plugin/plugin.json`, a description of the band as it stands, and version `0.2.0`.

  Verify `claude plugin validate .` passes with only its two expected warnings
- [x] 3.4 In `src/testkit.ts`:
  - set `START`'s `surface` to `null`, as a desktop session reports it;
  - write the two task output paths with forward slashes (`C:/tasks/${id}.output`);
  - export `localTime(day, hours, minutes, seconds = 0)` and `onDay(day)`.

  Replace the local-time helper in the nine test files that define one: `src/cache/keepwarm.test.tsx`, `src/cache/warm.test.ts`, `src/cache/view.test.ts`, `src/five-hour/pill.test.tsx`, `src/five-hour/redraw.test.tsx`, `src/five-hour/view.test.ts`, `src/seven-day/pill.test.tsx`, `src/seven-day/redraw.test.tsx` and `src/seven-day/view.test.ts`. Verify `claude plugin test .` passes with no test's times changed

## 4. Checks

- [x] 4.1 Run `claude plugin validate .`, `claude plugin test .`, `npx -p typescript tsc -p .` and `openspec validate tidy-review-nits --strict`. Verify all four pass, with only the two expected warnings from `validate`
- [x] 4.2 Walk through in the desktop app with the person: hover over the subagents pill in a session with several ended agents. Verify they read newest first, and that the band and every pill draw as before

## Workflow follow-up

- Commit and push the implementation only after 4.2 passes.
- Archive the change.
- Then rebase `add-keep-warm-lengths`, `adapt-cache-pill-to-settings` and `adapt-context-to-compaction` on it and on `fix-review-findings`, and fold the re-stamped `Read at` finding into `adapt-limit-pills-to-account`.
