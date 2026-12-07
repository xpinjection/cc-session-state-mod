# Proposal

## Why

An audit matched each of the 270 scenarios in `openspec/specs/` to the tests (2026-12-07). Every scenario has a test, but 21 are only partly checked. In four places the spec and the code disagree. One of those is a real fault: a session with no 5-hour or 7-day reading stops looking at the shared store when the store holds nothing either. It may then never show another session's first reading, though the spec promises that within a minute.

## What Changes

- **The 5-hour and 7-day looks keep going.** A look at the store that finds no reading anywhere sets the next look a minute later. Today it waits for something else to redraw the band. This covers the mod's first use on a computer and a store read that fails while the session holds nothing. The requirement already says "within a minute", so its text stays as it is.
- **The band gives way to a survey.** The session-band spec says that while Claude Code shows a survey above the prompt box, the band draws nothing. That is what the code does, as Claude Code asks of anything drawn there. The scenario about Claude Code's own content now names content other than a survey.
- **A stale subagents scenario is corrected.** "Agent no longer listed" said an ended agent that Background tasks no longer lists has no button. That contradicts its own requirement and the scenario "Open an ended agent no longer listed". The code follows the requirement, so the scenario now says such an agent's line still holds its button when the running process started it. OpenSpec cannot drop a scenario through a delta, so it keeps its name.
- **Compacted with nothing kept.** The cache spec says that when the mod holds no reading of the cache, a compaction shows `compacted` at the pill's next minute rather than at once. This happens when the mod loaded mid-conversation or a kept reading failed its check. `compacted` then appears within a minute of Claude Code reporting that the cache must be written again.
- **Tests for the partly checked scenarios:**
  - the observe-only test watches keep-warm pings and every row the mod adds;
  - the subagents pill's first agent, an agent with no Agent call, and an agent's end;
  - a newer reading of another 5-hour window or 7-day week, taken through the hooks and the timer;
  - the band during and after a survey.

Out of scope:

- The cache block treating cleared tool results like a compaction. The pending change `adapt-cache-pill-to-settings` already rewrites "Miss detection", so that wording goes there.
- The low-priority gaps the audit listed.
- Whether a workflow's agents are listed with no `parentId`. That needs a probe in the app.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `session-band`: "Band keeps what others draw above the prompt" gives way to a survey.
- `subagents-block`: "Open an agent from the card" corrects its stale "Agent no longer listed" scenario.
- `cache-block`: "Compacted" says how soon `compacted` shows when nothing is kept.

## Impact

- Code:
  - `look()` in `src/five-hour/block.ts` and `src/seven-day/block.ts`.
  - Tests in `src/observe.test.tsx`, `src/band.test.tsx` and `src/cache/block.test.ts`.
  - Tests in `src/subagents/`, `src/five-hour/` and `src/seven-day/`.
- No new hook, `$` call, kept field or store key.
- Cost: a session that has no reading anywhere reads the local store once a minute.
- Pending changes:
  - `adapt-limit-pills-to-account` edits the same pills' looks, and rewrites "Reading shared among the mod's sessions" in full.
  - `adapt-cache-pill-to-settings` is to add the cleared-tool-results wording to "Compacted" on top of this change's text.
  - Apply this change first, so the other two build on it.
  - `page-subagents-card` (archived in 1070472) made a card line's `button` a list, `buttons`, and put a sign before each agent's time (`● 2 min`, `✓ 8 s`). The subagents tests this change adds read `buttons` and expect the signed times.
