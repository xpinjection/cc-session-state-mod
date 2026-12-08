# Design

## Context

See proposal.md for why, and specs/context-block/spec.md for what the pill shows. Today the context block (`src/context/`) takes one reading per main-thread turn: at `turn.complete` without `agentId` and with `usage`, plus once at `session.start` when nothing is kept. It reads `$.session.usage().context` and keeps the result as the `reading` value with `lasts: "transcript"`. A compaction marks that reading stale. The pill draws the kept reading alone. The archived design (`openspec/changes/archive/2026-12-04-add-context-block/design.md`) gives the restore, stale and fork behaviour this change keeps.

The facts this design leans on, from the typings of the build the mod runs on (Claude Code 2.1.335) and from CLAUDE.md's findings:

- `turn.step` fires for each model request of a turn, main's or a subagent's (`e.agentId`), and `next(e)` resolves to the whole response. Its `usage` holds `input_tokens`, `cache_creation_input_tokens` and `cache_read_input_tokens`, or is null for a request with no response. The cache block already hooks it bare, as a generator that reads the result as `yield* next(e)`.
- `context.tokens` is "input tokens the last response was answered over: uncached, cache-written and cache-read together": the same sum as a step's `usage`.
- `turn.complete`'s `usage` is absent "when nothing counted (an interrupt, an API error)". A turn interrupted after one of its responses still carries it.
- Right after a compaction, `context.tokens` still reads the size from before it; from the next request's send it is absent until that request's response (Findings). At a restore it was once absent and once right.
- A main-thread step's three input counts sum to `context.tokens` read right after it, and Claude Code's `percent` is that sum's share of the window, rounded. No compaction raises a step, and a subagent's responses do not move `context` (Findings).
- A `session.measure` raised as a response arrives carries that response's `context`, but the prompt cache figures from before it (Findings, add-cache-block), and it comes for some responses only.
- Each `$.state.set` with `lasts` joins the transcript at once as a `state:kept` row (add-context-block).
- A value written without `lasts` is a session value: it redraws the band when written and never comes back after a rewind, a branch, a resume or a restart. CLAUDE.md names this the place for work of the running process (`warming`).

Validator and test-kit rules that shape this (CLAUDE.md):

- One plugin may not register the same event twice without a matcher.
- A test's `$` answers nothing but `$.state`, `ui.render` and `session.append`; drawing may add a `$.state` read without a new stand-in.
- The test kit's `kept` stand-in answers every `$.state.get` with the same value, whatever the key.

## Goals / Non-Goals

**Goals:**

- The kept reading keeps its meaning and its cadence: one per main-thread turn with a reply, plus the stale mark at a compaction. Restore, rewind, branch and resume behave as today, and every existing context block and pill test passes unchanged. Only the tests in `src/observe.test.tsx` that list what a main-thread step writes gain the live size.
- The pill stays a drawing of `$.state` values: no new kind of call while drawing.
- Nothing about a response is ever changed: the step hook passes it on as it came, and its own failures are caught.

**Non-Goals:**

- No write to the transcript per response.
- No `$.ui.invalidate` and no timer: a write redraws the band.
- No change to `session.start`, the restore hook or the kept reading's fields.

## Decisions

### Layout

```
src/context/block.ts   a main-thread turn.step hook keeps the live size; turn.complete drops it
                       after keeping the reading; session.compact keeps the last size shown as stale
src/context/live.ts    pure: a step's usage + the window -> LiveSize; asLiveSize checks a value
                       (or inside block.ts, if it stays short)
src/context/pill.tsx   draws the live size over the kept reading
types/index.d.ts       LiveSize; liveSize in the plugin's state
```

### The size during a turn is a session value of its own

```
LiveSize = {
  tokens: number      the response's input side: uncached + cache-written + cache-read
  window: number      $.session.usage().context.window when the response came
  percent: number     a whole share of the window, 0 to 100, as measure() rounds it
  turnId: string      the turn whose response it is
  sessionId: string   the session it was read in
}
```

It is written without `lasts`, through one helper of its own whose comment says why: it is work of the running process, so a rewind, a branch, a resume or a restart never brings a size from the middle of a turn back. `asLiveSize` checks it as `asReading` checks a reading, and the pill takes it only when its `sessionId` is this session's. `turnId` says which turn the size belongs to. A `Reading` has none, so a kept reading never passes for a live size, which matters in tests, where the `kept` stand-in answers every key with a reading.

Alternatives:

- Write the kept reading at each response. Rejected: one transcript row per response, and the change would be measured from the last response instead of the last turn. A rewind would also restore a size from the middle of a turn.
- A module variable and `$.ui.invalidate`. Rejected: lost at a reload, out of a test's reach, and against CLAUDE.md's rule for values of the running process.
- Draw `$.session.usage().context` while a turn runs. Rejected: the pill would still need a value saying a response of this turn came, since right after a compaction or a restore the figures are old or absent, and a redraw at each response. It would also add a call while drawing that every band test's stand-ins would have to answer.

### The size comes from the step's own usage

The hook runs on main-thread steps only (`agentId` undefined), and after `yield* next(e)` takes the sum of the response's three input counts when `usage` is not null. The window comes from `$.session.usage().context.window`, and the share is the sum over the window as a whole percentage, clamped to 0 to 100, as `measure` computes it when Claude Code gives no `percent`. The probe found Claude Code's `context.tokens` and `percent` equal to these at every main-thread step, and the reading kept at a turn's end equal to its last response's size (Findings).

It skips no other step: no compaction, manual or automatic, raises one, and the first step after a compaction reports the compacted conversation's size (Findings).

The step's own figures belong to that response alone, whatever another loop's response did meanwhile, and do not depend on when Claude Code moves `context`.

Alternatives:

- A `session.measure` hook on `{ changed: 'context' }`. Rejected: it comes for some responses only.

### Turn end keeps the reading, then drops the live size

The `turn.complete` hook keeps today's reading first, then drops the live size when one is held, for every main-thread turn, with `usage` or without. Keeping first means the pill goes from the last response's size to the reading of the same size, never back to the previous turn's for a moment. Between the two writes the change reads zero and hides, which a redraw folds away.

A turn without `usage` had no response that counted, so it holds no live size and keeps no reading, as today.

### A compaction dims the last size shown

The `session.compact` hook, today marking the kept reading stale, takes the live size's `tokens`, `window` and `percent` into that stale reading when one is held for this session, and drops the live size. The pill then dims what it showed last, not the previous turn's size. The next main-thread response writes a fresh live size, which the pill draws not dimmed and with no change, since the kept reading is stale. The turn's end keeps a reading with no change, as `measure` gives none after a stale one.

A `/compact` between turns holds no live size and marks the reading stale as today.

### Drawing

```
live    = this session's live size, or null
reading = this session's kept reading, or null

live    -> its tokens, window and percent; not dimmed;
           change = live.tokens - reading.tokens when the reading is there and not stale, else none
reading -> as today
neither -> hidden
```

The card is built as today from what is drawn: the stale line only without a live size, and the change line `… since the last turn`, which stays true during a turn.

### The hook's matcher

The cache block holds the bare `turn.step`, so this hook takes a matcher of its own that every main-thread step meets, such as `{ model: /./ }`, and checks `agentId` itself. The validator's `hooks:` line confirms it is free.

## Risks / Trade-offs

- [A later build may part the step's figures from Claude Code's `context`, or raise a step for a compaction's own request] → The probe found neither (Findings). A gap would show as a jump in the size or the weather at the turn's end, when the kept reading is taken from `context`, and a probe like task 1.1's would settle it.
- [A dropped write at turn end leaves the last response's size over the new reading] → Caught. The sizes are the same and the change hides until the next response or turn writes again.
- [A reload during a turn may lose the session value] → The pill shows the kept reading until the next response.
- [One state write and one redraw per response] → Responses come seconds apart, and the band draws a handful of pills.
- [adapt-context-to-compaction edits the same files and spec] → It lands after this change, and its artifacts get an update with `openspec-update-change`: the live size is measured against the kept reading's auto-compact point, and a first turn, with no kept reading, against the window until it ends.

## Migration Plan

None. The kept reading's shape does not change, so a conversation kept before this change draws as before. To roll back, revert the change: the session value is gone with the process.

## Findings

From the task 1.1 probe, run on 7 December 2026 on Windows with the model's 1,000,000-token window throughout. Steps (a) to (d) ran in the desktop app (Claude Code 2.1.335): all four in one new session on Sonnet 5.5, whose subagent ran on Sonnet, and (b) again in a new session on Opus 5.5, whose Explore subagent ran on Haiku 5.5. Step (e) ran in a CLI session (Claude Code 2.1.337) on Opus 5.5: the person's settings turn auto-compact off (`autoCompactEnabled: false`), and the variables in `~/.claude/settings.json` would have reached every open session, so the session was started from a shell with `CLAUDE_CODE_AUTO_COMPACT_WINDOW=130000` and with `--settings` naming a file that turns `autoCompactEnabled` on for that process alone. The probe logged each `turn.step` with `context` before and after `next(e)` and the response's three input counts, each `session.measure`, each `session.compact` around `next(e)`, and each `turn.complete`, and from the second run on Claude Code's auto-compact point from a summary breakdown after each main-thread step.

The step's figures:

- In all 123 main-thread responses, the three input counts summed exactly to `context.tokens` read right after `next(e)`, and Claude Code's `percent` had moved with them, equal each time to the sum's share of `context.window` rounded to a whole number. At all 20 main-thread turn ends with `usage`, `context.tokens` was the turn's last response's sum. So the step's own sum and the computed share give what Claude Code reports, and the reading kept at a turn's end has the size of its last response.
- A `session.measure` raised as a response arrived carried that response's `context`, unlike its `promptCache` (add-cache-block). Measurements came for some responses only.
- None of the 10 subagent responses moved `context.tokens`, though their own sums (34k to 185k) differed from the main thread's.

Turn ends:

- The interrupted turn of (c): the step in flight resolved with `stopReason` and `usage` null, then `turn.complete` came with `isAborted: true` and with `usage`, `context.tokens` standing at the last response's size. Today's hook keeps a reading of that size, as "Turn interrupted after responses" needs.
- `turn.complete`'s `usage` sums the turn's requests (1,436,678 for a turn that ended at 122,950), or after an auto-compaction those since it (78,344, its last request alone). It is never the context size.

Compactions:

- Neither `/compact` between turns nor the three auto-compactions during the one turn of (e) raised a `turn.step`: no step came between a compaction's start and its end, and the turn's step indices ran on across each. No `precompute` compaction came. So the hook skips no main-thread step with a response.
- The first step after each auto-compaction reported the compacted conversation's size (81,921, 65,970 and 78,344, after compactions begun at 81,600, 81,921 and 96,254), with a lower `messageCount` than the step before.
- When a compaction ended, `context.tokens` still read the size from before it. By the next request's send (the next turn's after `/compact`, the next step's during a turn) it was absent, until that request's response came.
- Auto-compaction ran between a turn's steps, before its next request, with the last response at 81,600, 81,921 and 96,254 tokens and Claude Code's `tokensBefore` at 92,161, 90,290 and 105,991, against the reported point of 97,000: twice it ran before either figure reached the point. Each took 27 to 39 seconds. (Corrected on 8 December 2026: this line first said `tokensBefore` was past the point each time.)

Elsewhere, for `adapt-context-to-compaction`:

- With `autoCompactEnabled` off, the summary breakdown gave `isAutoCompactEnabled: false` and no `autoCompactThreshold`, while `CLAUDE_CODE_AUTO_COMPACT_WINDOW` still moved `rawMaxTokens` (`autocompactSource: env`).
- With it on, the point was the compaction window less 33,000: 97,000 for 130,000 and, in a one-request `claude -p` check, 167,000 for 200,000. There `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE=60` left the point at 167,000.
- `context.window` and `percent` stayed against the model's window of 1,000,000 under the smaller compaction window.

The walk-through (task 4.2) ran in the desktop app on 7 December 2026, and the person reported that every step matched the spec. It left out the compaction during a turn, at the person's choice: auto-compact is off in their settings, and turning it on reaches every open session.
