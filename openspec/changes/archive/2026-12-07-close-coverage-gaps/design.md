# Design

## Context

See proposal.md, "Why". The audit came from one read-only reviewer per spec, which matched every scenario to its tests. The fixes below are the ones the person chose: A1 to A4, and B1 to B6.

How the 5-hour and 7-day pills keep up with other sessions today (`src/five-hour/block.ts`, `src/seven-day/block.ts`):

- Each block has one timer. Each drawing of its pill arms it through `armLook` with the delay from `nextLook`, which is a minute when the session holds no reading.
- When the timer fires, `look()` reads the store, merges it into the held value, and redraws only when some reading exists. That redraw is what arms the next look.
- So when there is no reading anywhere, nothing arms another look. The next look waits for some other block to redraw the band. Two tests lock that behaviour in, both named "with nothing stored, the pill stays hidden and looks again a minute after the next drawing": `src/five-hour/redraw.test.tsx:132` and `src/seven-day/redraw.test.tsx:151`.
- A store read that rejects counts as nothing stored. A session holding nothing then stops looking too.
- `armLook` keeps a pending look when it is asked for a delay of a minute or more. When the timer fires it is cleared first, so `look()` can set a new one.
- The five-hour block cancels its timer in a `session.end` hook. The seven-day block has none, by design: a pending timer makes at most one guarded store read as the process ends.

How the cache pill shows a compaction (`src/cache/block.ts`, `src/cache/view.ts`):

- The `session.compact` hook marks the kept value `compacted`, but only when a value is kept.
- The view also reads `compacted` when Claude Code's figures lose `recacheTokens`. Claude Code drops it about ten seconds after a compaction and raises no measurement then.
- The pill redraws when its minutes drop, at least once a minute while warm.
- `src/cache/block.test.ts:438`, "a compaction with nothing kept writes nothing", asserts the pill still reads `60 min` right after such a compaction.

## Goals / Non-Goals

**Goals:**
- A session with no reading keeps looking at the store once a minute, with no redraw, until a reading turns up.
- Every scenario the audit marked partial in this change's scope gets a test that drives its WHEN and asserts its THEN.

**Non-Goals:**
- No change to how a session that holds a reading looks or redraws, or to the merge rule.
- No code change for the survey (A2), the stale subagents scenario (A3) or a compaction with nothing kept (A4). The code already does what the corrected specs say. OpenSpec refuses a MODIFIED block that drops a scenario, so A3 keeps "Agent no longer listed" under its name with corrected content, rather than deleting it.
- No fix in this change for any fault a new test turns up (see Decisions).

## Decisions

### A look that finds nothing sets the next look itself

When a look ends with no reading, `look()` calls `armLook($, MINUTE)` before returning. It does not redraw.

Alternatives considered:
- **Redraw after every look.** Rejected: it redraws the whole band once a minute in a session that has nothing to show.
- **A repeating interval.** Rejected: a second timer beside the one `armLook` owns, for the same job.

`armLook` already keeps a pending look for a delay of a minute or more. So a drawing that armed a look while the store was being read is not doubled.

The five-hour block's `session.end` hook already cancels the timer. It also sets a flag, so a look still in flight at the end does not arm another.

The seven-day block keeps its stance of no `session.end` hook. A look that finds nothing after the end arms one more store read a minute. That costs nothing visible, and stops when the process exits, which follows `session.end`. Its comment says so.

The requirement "Reading shared among the mod's sessions" already promises "within a minute", so no spec delta is needed.

### The two locked-in tests change, with new ones beside them

Each block's "with nothing stored … looks again a minute after the next drawing" becomes "with nothing stored, the pill stays hidden and looks again a minute later, with no drawing". It checks:
- no redraw at the first empty look;
- another session's first reading put in the store;
- a redraw a minute later, with the pill showing that reading.

New tests sit beside them:
- a store read that rejects while the session holds nothing still looks again a minute later;
- in the five-hour block, the end of the session stops an empty look from arming another.

### A4 stays a spec change

When nothing is kept, a compaction shows `compacted` at the pill's next minute after Claude Code drops `recacheTokens`.

This happens only when the mod loaded mid-conversation or a kept value failed its check. It lasts at most a minute, which does not justify new held state.

`src/cache/block.test.ts:438` goes on to:
- drop `recacheTokens` from the figures;
- advance to the pill's next minute;
- expect a redraw and `compacted`, dimmed.

### Where each new test goes

| Gap | Test |
|---|---|
| B1 | `src/observe.test.tsx:291` also watches `model.fork`, the mod's only network path, and expects no call. Instead of checking only `user`-type rows, it expects no row the model reads from the mod. If the kit lists the engine's kept-value notices among appended rows, those are matched by name (`state:kept`) and nothing else is allowed. This also covers the context-block scenario "Nothing for the model". |
| B2 | `src/subagents/redraw.test.tsx`: a session with no agent draws a hidden pill. The main conversation then spawns its first agent before any launch row reaches the transcript, with that agent listed. A redraw is asked for and the pill shows `1 · 1 active`. |
| B3 | `src/subagents/redraw.test.tsx`: an agent listed as started from the main conversation, spawned through `agent.spawn` with no Agent call in the transcript, counts as `1 · 1 active`. Once the list no longer holds it, it no longer counts. |
| B4 | `src/subagents/redraw.test.tsx:54` also asserts that the agent's `turn.complete` asks for a redraw. A new case has the list turn an agent `killed` with no `turn.complete`. The next 5-second tick redraws, and the pill shows `4`. |
| B5 | In `src/five-hour/block.test.ts` and `src/seven-day/block.test.ts`: the store holds an older reading of a later window, and the session measures a newer reading of an earlier one. The store, the session value and the pill all take the newer reading (`10%`, `7d 10%`). In each `redraw.test.tsx`: the session holds the older reading, and the store gets another session's newer one of another window. Within a minute the pill shows it. |
| B6 | `src/band.test.tsx:71` also asserts that no `context` pill is drawn during the survey. A new test draws the band again with the survey closed and finds the pill. |

### A failing new test is a finding, not a task

The tests besides A1's describe what the specs already promise. If one fails, the code is not changed to make it pass in this change. The failure goes to the person with what it shows, and the tasks wait.

## Risks / Trade-offs

- **[A session that never gets a reading looks forever]**, for example on an API key. → Cost: one read of a local file a minute. `adapt-limit-pills-to-account` will cancel the look for a session whose account has no window. Its apply must also keep `look()` from arming another look while the window flag is false, or the empty look re-arms itself. This is recorded there as a note when that change is applied.
- **[A4 relies on Claude Code dropping `recacheTokens` after a compaction]**, which was seen in add-cache-block. → If a build stops doing so, `compacted` shows only at the next response. The pill would then read a warm time left over a compacted conversation until that response, which is what happens today.
- **[The in-app walk-through needs an empty store]** to show A1. → Clear the `fiveHour` and `sevenDay` keys in `~/.claude/plugins/store/session-state_inline-<hash>.json`. Every open session's 5h and 7d pills hide until their next response, then come back. Nothing else is in the store.

## Migration Plan

Nothing to migrate. Rolling back means reverting the commit.
