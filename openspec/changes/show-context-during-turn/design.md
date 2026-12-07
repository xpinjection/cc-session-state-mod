# Design

## Context

See proposal.md for why, and specs/context-block/spec.md for what the pill shows. Today the context block (`src/context/`) takes one reading per main-thread turn: at `turn.complete` without `agentId` and with `usage`, plus once at `session.start` when nothing is kept. It reads `$.session.usage().context` and keeps the result as the `reading` value with `lasts: "transcript"`. A compaction marks that reading stale. The pill draws the kept reading alone. The archived design (`openspec/changes/archive/2026-12-04-add-context-block/design.md`) gives the restore, stale and fork behaviour this change keeps.

The facts this design leans on, from the typings of the build the mod runs on (Claude Code 2.1.335) and from CLAUDE.md's findings:

- `turn.step` fires for each model request of a turn, main's or a subagent's (`e.agentId`), and `next(e)` resolves to the whole response. Its `usage` holds `input_tokens`, `cache_creation_input_tokens` and `cache_read_input_tokens`, or is null for a request with no response. The cache block already hooks it bare, as a generator that reads the result as `yield* next(e)`.
- `context.tokens` is "input tokens the last response was answered over: uncached, cache-written and cache-read together": the same sum as a step's `usage`.
- `turn.complete`'s `usage` is absent "when nothing counted (an interrupt, an API error)". A turn interrupted after one of its responses still carries it.
- Right after a compaction, `context.tokens` still reads the size from before it until the next response. At a restore it was once absent and once right.
- A `session.measure` raised as a response arrives carried the prompt cache figures from before that request (add-cache-block). Whether it does the same for `context` is not known.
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

The hook runs on main-thread steps only (`agentId` undefined), and after `yield* next(e)` takes the sum of the response's three input counts when `usage` is not null. The window comes from `$.session.usage().context.window`, and the share is rounded and clamped as `measure` does it when Claude Code gives no `percent`.

The step's own figures belong to that response alone, whatever another loop's response did meanwhile, and do not depend on when Claude Code moves `context`.

Alternatives:

- `$.session.usage().context` read after `next(e)`. Kept as the fallback should the probe show the sum and `context.tokens` differ, so the size does not jump when the turn ends and the kept reading is taken from `context`.
- A `session.measure` hook on `{ changed: 'context' }`. Rejected: it may carry the figures from before the response, as it did for the prompt cache, and it fires only when the fill moved.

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

- [A compaction's own request, or a precomputed compaction's, may raise a main-thread step whose input is not the conversation's size] → The probe logs every main-thread step around a compaction with its `turnId`, `index`, `messageCount` and `model`. If such steps come, the hook skips them by what tells them apart, as task 1.2 settles.
- [The step's sum may differ from `context.tokens`] → The probe compares them at each main-thread step and at `turn.complete`. If they differ, the hook reads `context` after the step instead.
- [The share may round differently from Claude Code's `percent`, moving the weather a band when the turn ends] → The probe compares the two. If Claude Code's `percent` moves with the step, the live size takes it.
- [A subagent's response may move `context.tokens`] → Irrelevant to the step's own figures; it matters only if the fallback is taken, and the probe answers it.
- [A dropped write at turn end leaves the last response's size over the new reading] → Caught. The sizes are the same and the change hides until the next response or turn writes again.
- [A reload during a turn may lose the session value] → The pill shows the kept reading until the next response.
- [One state write and one redraw per response] → Responses come seconds apart, and the band draws a handful of pills.
- [adapt-context-to-compaction edits the same files and spec] → It lands after this change, and its artifacts get an update with `openspec-update-change`: the live size is measured against the kept reading's auto-compact point, and a first turn, with no kept reading, against the window until it ends.

## Migration Plan

None. The kept reading's shape does not change, so a conversation kept before this change draws as before. To roll back, revert the change: the session value is gone with the process.
