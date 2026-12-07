# Proposal

## Why

The code review of the six specs (2026-12-07) left a set of minor findings that `fix-review-findings` did not take. The person chose the ones below. Comments, the manifest and a test fixture say things that are no longer true. Two exports and two tests serve no purpose. One redraw lacks the guard its twin has. The subagents card orders some agents against its own spec. "Observe only" still says every hooked event passes on unchanged, though the restore hooks rightly check and adapt the mod's own values.

## What Changes

- **Stale words corrected.**
  - The cache block's file comment and the `Cache` contract say Claude Code's figures are never kept; the kept value holds its expiry and lifetime.
  - The manifest still describes the band as "starting with the context pill", at version 0.1.0.
  - The comment on `src/blocks.ts` names only one line to add for a new block.
- **Test fixtures set right.**
  - The start event in the test kit says the desktop surface, where a desktop session reports none.
  - A fixture's task output path holds a stray tab and a literal `${id}`.
  - The local-time helper is copied into nine test files instead of living in the test kit.
- **Dead exports dropped.** Four constants and helpers that only their own file uses stop being exported: the week's length, the 5-hour window's length, the five-hour block's write helper, and the same-window check.
- **The 5-hour look's redraw is guarded**, as the 7-day look's already is, so a look that runs after the session ended fails nothing.
- **The subagents card follows its order.**
  - Ended agents sort by start time, those that started last first, as "Hover card" says. Today an agent with no Agent call always comes first among the ended ones, however early it started.
  - An active agent's progress line is left out when its first line repeats the description, as "Label repeats the description" says. Today a label of several lines slips through.
- **Two tests that cannot fail are rewritten** to check what they can:
  - The band's narrow-window test compares trees the band draws the same at any width.
  - The 7-day test of a redraw refused after the session ended cannot be refused in the test kit.
- **"Observe only" allows the restore of the mod's own values.** When the engine brings back a value the mod kept with the conversation, the mod passes it on checked, and adapted to the session it comes back in. Every other hooked event still passes on unchanged.

Out of scope: every other finding of the review. `fix-review-findings` (archived) records why each was left.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `session-band`: "Observe only" and "Waits only for its own writes" make room for the mod's own values coming back, and a new requirement says how those pass on.

## Impact

- Code:
  - `src/cache/block.ts` and `types/index.d.ts` (comments only), `.claude-plugin/plugin.json`, `src/blocks.ts` (comment only).
  - `src/five-hour/block.ts`, `src/five-hour/view.ts`, `src/five-hour/shared.ts`, `src/seven-day/view.ts`: exports and one guard.
  - `src/subagents/view.ts`: the ended agents' order and the label check, with tests in `src/subagents/view.test.ts`.
  - `src/testkit.ts`, and the tests in `src/band.test.tsx`, `src/seven-day/redraw.test.tsx` and the nine files that hold the local-time helper.
- No new hook, `$` call, kept field or store key. The manifest's version moves from 0.1.0 to 0.2.0.
- Pending changes:
  - `adapt-limit-pills-to-account` still needs `armLook($, null)`, which stays.
  - `adapt-cache-pill-to-settings` edits `src/subagents/view.ts` (the agent line, not the order), and needs rebasing after this change, as after `fix-review-findings`.
