# Design

## Context

See proposal.md, "Why". What stands today:

- **The subagents card's order** (`src/subagents/view.ts`).
  - `countedAgents` gives the agents read from the transcript in transcript order, then the listed agents no Agent call names, by start time.
  - `subagentsView` puts the active agents first, newest first by the list's `startTime`.
  - It then simply reverses the rest, so every ended agent with no Agent call comes before every ended record, whenever it started.
  - A transcript row carries no time. A record knows its start only while Claude Code lists it (`listed.startTime`), or from its end (`endedAt`, written in this process at its last turn's end) less its length (`tookMs`).
  - Every listed agent started in the running process: `$.agent.list()` is empty in a new one.
- **The progress line.** `agentLines` adds `labelLine(listed.label)` unless the whole trimmed label equals the description. So a label of several lines whose first line is the description shows that line twice.
- **The 5-hour look** calls `$.ui.invalidate` bare. The 7-day look guards it. A test's `$.ui.invalidate` never throws, so no test can reach either guard (CLAUDE.md, Tests).
- **The two tests that cannot fail:**
  - `src/band.test.tsx`, "a narrow window keeps every pill whole", draws at 120 and 16 columns and compares the trees, but the band never reads the width. Its checks on `flexShrink` and on wrapped text do hold meaning.
  - `src/seven-day/redraw.test.tsx`, "a look after the session ended, when the redraw is refused, …", refuses a redraw the kit never refuses. Its check that the look still takes the stored reading does hold.
- **The local-time helper** comes in three shapes across nine test files: hours on 5 December, hours on 6 December, and day plus hours.
- **The restore hooks.** The context and cache blocks' `state.set` hooks for the engine's restore pass on their own value checked: nothing kept when malformed; for the context block, no change for a fork; for the cache block, no expiry when kept in another session. Each block's spec already says so. Only session-band's wording says every hooked event passes on unchanged.

## Goals / Non-Goals

**Goals:**
- Comments, the manifest, fixtures and specs say what the code does.
- The card's order follows "Hover card" in every case the mod can tell.

**Non-Goals:**
- No other change to what any pill shows, nor to any hook.

## Decisions

### Ended agents sort by a start the mod can tell

Each ended agent gets a start:

1. the list's `startTime` while Claude Code lists it;
2. otherwise `endedAt` less `tookMs` (or `endedAt` alone when its length is not known), when it ended in this process;
3. otherwise none.

An agent with no start is a record from an earlier process. It started before every agent the running process lists, so it counts as older than all of them.

The ended agents are taken in reverse transcript order, then sorted by that start, newest first, with a stable sort. Records keep their order among themselves wherever they have no start to compare.

*Alternatives:*
- Comparing only with records that are still listed would place an agent with no Agent call wrongly once the records near it leave the list, typically within minutes.
- Keeping a start time in each record would add a field to the `$.state` contract for an ordering detail.

### The label check compares the label and its first line

The progress line is left out when the whole trimmed label, or its first line before it is cut to fit, equals the description. Today the check compares the whole label alone.

*Alternative:* comparing `labelLine(listed.label)`, the line the card would draw, was the first plan. Review found that it misses every description longer than a label line, since that line is cut with `…`. Claude Code labels an agent with its description until the agent reports progress, so such a description would show twice.

### The 5-hour look's redraw is guarded as the 7-day one is

`try { $.ui.invalidate('ui.render') } catch {}`, with the same comment as the 7-day look. It needs no test of its own, since none can reach it (CLAUDE.md, Tests).

### The two tests check what they can, under truthful names

- **The narrow-window test** draws once and checks the row's `flexWrap: 'wrap'`, each pill's `flexShrink: 0` and that no text wraps. Those are the three things that make a narrow window wrap the row instead of the pill.
- **The 7-day test** becomes "after the session ends, a pending look still takes the stored reading". It records redraws without refusing them, and checks the reading and that the pill draws it.

### One local-time helper in the test kit

`src/testkit.ts` exports `localTime(day, hours, minutes, seconds = 0)`, a time on that day of December 2026 in the computer's time zone, and `onDay(day)`, which fixes the day.

- The 5-hour and cache tests write `const at = onDay(5)` or `onDay(6)`.
- The 7-day tests use `localTime` as `at`.

No test's times change.

### Dead exports lose `export`, not their code

- `WEEK` (`src/seven-day/view.ts`), `WINDOW` (`src/five-hour/view.ts`), `holdReading` (`src/five-hour/block.ts`) and `isSameWindow` (`src/five-hour/shared.ts`) each stay for their own file.
- `holdReading` is the one write of the 5-hour session value that CLAUDE.md asks for, so it stays a named helper.
- `armLook`'s `null` case stays: `adapt-limit-pills-to-account` uses it.

### The manifest

- The description becomes a sentence about the band as it now stands: context, 5-hour and 7-day limits, prompt cache with keep warm, and subagents.
- The version moves to 0.2.0. That is an assumption, chosen as the first version after five capabilities, with nothing else bound to it.

### "Observe only" names the restore as its one exception

- "Observe only" changes "every Claude Code event it hooks SHALL pass on unchanged" to "each event it hooks SHALL pass on unchanged, bar its own values coming back". This keeps the requirement under the 500-character limit.
- "Waits only for its own writes" takes the same words.
- A new requirement, "Its own values coming back", says how those values pass on and points to each block's own spec for the detail.

## Risks / Trade-offs

- [An ended agent's derived start is only as good as `endedAt` and `tookMs`] → Both come from Claude Code's own events and records. Where either is missing, the order falls back to transcript order among records, as today.
- [Nine test files change their imports] → Times stay the same, and the whole suite passing shows it.
- [The manifest's version means nothing yet] → It is not read anywhere. Changing it is free.

## Migration Plan

Nothing to migrate. To roll back, revert the change's commit.
