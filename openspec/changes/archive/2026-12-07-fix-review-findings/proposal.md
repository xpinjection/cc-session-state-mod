# Proposal

## Why

A code review of the six specs (2026-12-07) found faults that a person can hit, which the tests miss. One block that cannot draw hides the whole band. A keep-warm ping whose result cannot be recorded is sent again at once, over and over, until the cache expires. After a restart, a cache kept warm by pings shows as expired. Teammates count as subagents. An agent with no Agent call, such as a forked command's, is never shown, and the pill does not update when one ends. Two spec texts also promise what the code has never done: the context pill shows its size when a turn ends, not with the first response, and the mod's hooks wait for its own writes before an event passes on.

## What Changes

- **One block's failure stays its own.** When a block cannot work out its pill, for example because a read it makes is refused, the band leaves out that pill and shows every other block's. Today the whole band disappears.
- **A ping result that cannot be recorded ends the pings.** When a ping finds the API busy or failing, finds the cache gone, or finds nothing to fork, and the block cannot record that result, no further ping of that window goes out in the running process. Today the block sends the ping again at once, and keeps doing so until the cache expires.
- **A ping moves the kept expiry.** A ping that finds the cache warm moves the cache's expiry kept with the conversation as well. After a restart or a resume, the pill then shows the time left that the last ping gave, not the expired time the last response left.
- **Teammates do not count.** An Agent call that started a teammate no longer counts as a subagent. The spec already says so; the code counted it.
- **Agents with no Agent call show and update.** An agent started from the main conversation with no Agent call, such as a forked command's or a plugin's, shows the pill as soon as Claude Code lists it. The pill updates when such an agent ends and when Claude Code stops listing it. The spec already counts these agents; the code never showed a forked command's agent, and drew none of these ends.
- **Spec: the context size comes with the turn's end.** The context pill first shows a size, and leaves the stale state after a compaction, when a main-thread turn that got a reply ends, not with the first response. The code has always worked this way. The card still says the size updates after the next response.
- **Spec: brief waits for the mod's own writes.** "Observe only" no longer says the mod never delays anything. A new requirement says a hooked event waits for nothing but the mod's brief writes of its own values, then passes on unchanged. The hooks have always done this.

Out of scope:

- Every other finding of the review: the reasons are in design.md, Context.
- The context block's remaining gaps around compaction and rewinds. `adapt-context-to-compaction` reworks that block.
- The `Read at` time of a 5-hour or 7-day reading taken from a turn interrupted before any reply. That goes to `adapt-limit-pills-to-account`, which reworks those readings.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `session-band`: a block that cannot draw leaves out only its own pill; a hooked event waits only for the mod's brief writes of its own values, and "Observe only" drops "delay".
- `cache-block`: a ping that found the cache warm moves the kept expiry, which a restart or a resume shows; a ping result that cannot be recorded ends that window's pings in the running process.
- `subagents-block`: a teammate's Agent call does not count; an agent with no Agent call shows the pill while listed, and its end and its leaving the list update the pill.
- `context-block`: the size first shows, and the stale state ends, when a main-thread turn that got a reply ends.

## Impact

- Code:
  - `src/blocks.ts`: each block's pill guarded.
  - `src/cache/warm.ts`: a ping result that cannot be recorded stops the window in memory, and a warm ping writes the kept expiry and lifetime through `src/cache/kept.ts`.
  - `src/subagents/transcript.ts`: a teammate's Agent call is skipped.
  - `src/subagents/pill.tsx`, `src/subagents/view.ts`, `src/subagents/block.ts`: a listed agent with no Agent call un-hides the pill, a read is set when a subagent's turn starts, and reads go on while such an agent is listed.
  - Tests beside each file, with new stand-in fixtures in `src/testkit.ts`: a teammate's Agent call and a forked command's listed agent.
- One new hook: `turn.start` for subagents' turns. No new kept field, store key or network request. One more kept write per warm ping, about every 50 minutes while warming.
- Pending changes:
  - Apply this change first; then rebase the pending plans on it, as `close-coverage-gaps` did.
  - `add-keep-warm-lengths` edits `src/cache/warm.ts`.
  - `adapt-cache-pill-to-settings` edits `src/subagents/view.ts`.
  - `adapt-context-to-compaction` modifies "Stale state" too, so its copy must take this change's wording on the turn's end.
