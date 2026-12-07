# Design

## Context

See proposal.md, "Why". The review ran one reviewer per spec. The person then weighed each finding for how likely it is, what the fix risks and whether it needs a test, and chose the fixes below. How the code stands today:

- **The band** (`src/band.tsx`, `src/blocks.ts`). `blockPills` awaits the five blocks' pills in turn, with nothing to catch a failure. The engine skips a `ui.render` hook that throws and draws what lies beneath, so one block's rejected `$` call removes every pill.
- **Keep warm** (`src/cache/warm.ts`).
  - `ping()` forks, then writes the result into the warming value: a retry, a stop with its reason, or one more ping counted. The write is inside a `try` that swallows its failure, and `armPing` runs after it either way.
  - `pingedFor` records only a warm result, so after any other result whose write failed, `warmStep` finds the same ping due at once.
  - `stoppedWindow` already keeps one window from pinging, in memory, when the person's stop could not be written. The card then still shows the window, and `stop` can be pressed again.
- **The kept expiry** (`src/cache/block.ts`, `src/cache/kept.ts`, `src/cache/view.ts`).
  - Only `afterRequest`, from a main-thread response's `turn.step`, writes the kept `expiresAt` and `ttl`.
  - `drawnFigures` falls back on them while Claude Code reports no cache: after a restart or a resume, until the next response.
  - `restoredCache` keeps them only for a value kept under the same session id, which is a resume. A rewind or a branch gets a new id and loses them.
  - A ping moves Claude Code's expiry at once (CLAUDE.md, add-cache-keep-warm), but never the kept one.
- **Subagents** (`src/subagents/`).
  - `fromCall` turns every Agent call that has an `agentId` into a record, except one whose result is `remote_launched`. An Agent call that started a teammate answers `{ status: 'teammate_spawned', agentId, … }` (engine typings, `AgentTeammateRecord`). Its input carries nothing that marks a teammate: `team_name` is deprecated and ignored.
  - `subagentsPill` returns early, before it reads `$.agent.list()`, while no record is held, no main spawn was seen and the transcript was read. A forked command's agent raises no `agent.spawn` and has no Agent call, so it never gets past that return.
  - `readOn` adds every listed main agent to `startedIds`. It redraws when the records change, or when `nextRead` asks for another read.
  - `nextRead` keeps reading while a counted agent is active, or while a recorded one's end is awaited. So an agent counted only from the list stops the reads once it ends, and its end and its leaving the list are never drawn.
- **The context pill** (`src/context/block.ts`) reads the size only at a main-thread `turn.complete` that has `usage`. The spec's "first response" and "next response" wording promised more.

Findings of the review left out, by the person's choice:

- **Already handled.** The 5h/7d look that stopped when nothing was stored was fixed by close-coverage-gaps. The cache pill's unguarded warming read needs nothing more once each block is guarded here.
- **Planned elsewhere.**
  - A dated model id read as a minor version, and caching off counted as a miss, are in adapt-cache-pill-to-settings.
  - A session with no 5-hour or 7-day window showing another account's reading is in adapt-limit-pills-to-account.
  - A re-stamped `Read at` moves to adapt-limit-pills-to-account too.
- **Not likely enough to be worth the fix.**
  - Two store races: a refused store write not shared again, and an unversioned merge of the held reading.
  - A stored timestamp too large to format.
  - The early return after the re-read in `ping()`.
  - Several context gaps: a compaction during a turn that is then interrupted, a rewind to a point with no reading, and a restore inside one process.
  - An Agent call read while it is still queued.
  - A stale retry count after a busy ping.
  - The 7-day "higher share wins" rule.
  - Keep warm re-armed during a survey.
  - A stop that failed to write, then a reload.
  - One ended-session slot.
  - A window reported without `resetsAt`.
  - A timer that never fires.
  - The subagents value's unversioned write.
  - The 4096-row first read.
  - Hover cards near the band's right edge.
  - The context block's missing app walk-through.

## Goals / Non-Goals

**Goals:**
- Each fix comes with a test that fails before it and passes after.
- The spec says what the code does in the two places it did not.

**Non-Goals:**
- No change to how a block draws when it succeeds, to the order of the pills, or to any card text.
- No new kept field, store key or network request.

## Decisions

### Each block is guarded where the band calls it

Each line of `blockPills` becomes `await contextPill($, ui).catch(() => null)`, and so on for the other four. Each block is still called by name, as the validator requires, and a failed block simply has no pill.

- *Alternative:* a `try` around `blockPills` in `band.tsx`. That would still lose every pill.
- *Alternative:* a guard inside each block's pill. That is five places to keep right, and a new block could forget it.

### A ping result that cannot be recorded stops its window in memory

`ping()` notes whether it recorded the result.

- When it did not, and the result was anything but warm, it sets `stoppedWindow` to that window's `armedAt` before re-arming. `isLive` then keeps every timer and ping of that window from running, as after a stop that could not be written.
- The card shows what the warming value still says, and `stop` or `keep warm 8h` work as before.
- A window armed anew meanwhile has another `armedAt`, so it goes on.
- A warm result needs nothing more: `pingedFor` already keeps its expiry from being pinged twice.

*Alternatives:* an in-memory retry beside `retryAt`, or a back-off before the next try. Both keep sending pings into a state the block cannot record. Stopping errs toward sending nothing.

### A warm ping writes the kept expiry and lifetime, and nothing else

After a warm readback, `ping()` reads the kept value again. When Claude Code's expiry after the fork is later than the kept one, it writes the kept value with only `expiresAt` and `ttl` taken from Claude Code. It writes through `keepCache`, so the write keeps the value with the conversation.

- `cached`, `model`, `miss`, `compacted`, `replied` and `sessionId` stay, so "Pings are not the conversation's requests" still holds.
- The restore keeps the expiry for a resume only, as now.
- The card line `As the last response left it` stays: the ping's answer is a response over the conversation.

*Alternatives:*
- A separate kept "renewed until" value would need a new kept field, its check and a contract change.
- The warming value cannot carry it: it is not kept with the conversation and ends with the process.

### A teammate's Agent call makes no record

`fromCall` returns null when the call's result has status `teammate_spawned`, as it does for `remote_launched`. Teammates already do not count from the list (`isMainAgent`) or from `agent.spawn` (`isMainSpawn`).

*Alternative:* match the input. Nothing in it marks a teammate (`team_name` is ignored by Claude Code, and `name` is any agent's).

### An agent with no Agent call shows, and its end and its leaving are drawn

- **Un-hide.** The early return in `subagentsPill` also requires that `startedIds` is empty. `readOn` fills it from the list's main agents, so a session that has never had an agent still returns before any new `$` call.
- **Read at its start.** A `turn.start` hook with `{ agentId: /./ }` sets a read a second on, as `agent.spawn` does. A forked command's agent runs turns but raises no `agent.spawn`. Every hook hears a subagent's turn start, except the one whose `$` call ran the fork, so this hook hears it. `armRead` keeps the earlier of two pending reads.
- **Keep reading while listed.** `nextRead` asks for another read while the list shows a main agent that no record names, active or ended.
- **Redraw on change.** `readOn` also redraws when those listed agents, by id and status, differ from what its previous read found. This redraws once when such an agent ends, and once when it leaves the list, after which the reads stop.

*Alternatives:*
- Setting `hasSpawned` from the list would blur its meaning, a main spawn seen.
- Reading the list in every hidden drawing would add a `$` call to every band test (CLAUDE.md, Tests).

### Two spec changes, no code

- **The context size at the turn's end.** The context-block deltas move "the first response" and "the next response" to the end of a main-thread turn that got a reply, which is what `turn.complete` with `usage` means. The card keeps `Size updates after the next response`, still true, so no text or test changes.
- **"Observe only".** It drops "delay". The new requirement "Waits only for its own writes" says what the hooks do: wait for the mod's own writes, then pass the event on unchanged. No hook changes.

## Risks / Trade-offs

- [A block's bug now hides only its pill, silently] → Each block's own tests still draw it. The guard changes only which pills the band shows.
- [An unrecorded ping result stops warming while the card still shows the window] → It is the same state a stop that failed to write leaves today. It needs the mod's own session value to be refused, and `stop` or `keep warm 8h` still work.
- [A ping's kept write could cross a main-thread response's write] → The value is read again right before writing, and written only when Claude Code's expiry is later than the kept one. A response that renewed the cache writes a later expiry itself. Pings seldom run during a turn's requests.
- [One more transcript row per warm ping] → About ten in an 8-hour window. The model never reads them.
- [Reads go on while an agent with no Agent call stays listed] → One read every 5 seconds, for the 30 seconds to minutes Claude Code keeps an ended agent listed. A read of the transcript took a few milliseconds.
- [A teammate's Agent call can count for the moment before its answer is stored] → The call answers once the teammate has started, so the gap is too short for a 5-second read to matter.

## Migration Plan

Nothing to migrate: no kept format changes, and a kept value from before reads as it did. To roll back, revert the change's commit.
