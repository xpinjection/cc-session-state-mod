# Design

## Context

See proposal.md for why, and specs/context-block/spec.md for what the pill and its card show. Today the context block (`src/context/`) takes one reading per main-thread turn: at `turn.complete` without `agentId` and with `usage`, plus once at `session.start` when nothing is kept. It reads `$.session.usage().context` (`tokens`, `window`, `percent`) and keeps the result as the `reading` value with `lasts: "transcript"`. During a turn it also holds the size of each main-thread response as `liveSize` (`tokens`, `window`, a window `percent`, `turnId`, `sessionId`), a session value without `lasts` that the turn's end drops after keeping the reading; a compaction during a turn keeps the live size's figures as the stale reading (`openspec/changes/archive/2026-12-07-show-context-during-turn/design.md`). The pill draws the live size over the kept reading, with the change since the last turn. `weatherFor(percent)` picks the band, and the card is built inline in `pill.tsx`. The archived design (`openspec/changes/archive/2026-12-04-add-context-block/design.md`) gives the restore, stale and fork behaviour this change keeps.

The API facts this design leans on, from the typings of the build the mod runs on (Claude Code 2.1.335):

- `$.session.usage({ breakdown: 'summary' })` adds `context.breakdown`, which Claude Code estimates on the computer and sends no request for (`full` sends token-count requests). It is present only with a session bound. Its fields:
  - `isAutoCompactEnabled`;
  - `autoCompactThreshold`, "the token count at which auto-compaction runs; absent when it is off";
  - `rawMaxTokens`, the compaction window, which may be smaller than the model's window;
  - `autocompactSource`, saying who set that window: `env` (`CLAUDE_CODE_AUTO_COMPACT_WINDOW`), `settings`, the account, an experiment, the model's default, or `auto`.
- `context.tokens` is the input side of the last response, and `context.window` the model's window: the figures the pill already reads.
- `$.command.list()` returns the slash commands the person can run now.
- `$.env.get(name)` takes a string literal, which `claude plugin validate` lists.
- Claude Code docs (env-vars, settings): `DISABLE_AUTO_COMPACT` turns off auto and idle compaction over `autoCompactEnabled`, and `/compact` still works. `DISABLE_COMPACT` turns off all compaction, `/compact` included. `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE` (1 to 100) and `CLAUDE_CODE_AUTO_COMPACT_WINDOW` (100,000 tokens or more) move the point. The docs give no default point.
- `session.compact` resolves with `tokensBefore?` and `tokensAfter?` (the probe compares `tokensBefore` with the threshold).

What the show-context-during-turn probe already saw of compaction (its design's Findings; CLI 2.1.337 for auto-compaction):

- The person's settings turn auto-compact off (`autoCompactEnabled: false` in `~/.claude/settings.json`), and a variable there reaches every open session. A CLI session started from a shell with the variables set and `--settings` naming a file that sets `autoCompactEnabled` keeps both to that process, but draws no band.
- With auto-compact off, the summary breakdown gave `isAutoCompactEnabled: false` and no `autoCompactThreshold`, while `CLAUDE_CODE_AUTO_COMPACT_WINDOW` still moved `rawMaxTokens` (`autocompactSource: env`).
- With it on, `autoCompactThreshold` was the compaction window less 33,000: 97,000 for 130,000, and 167,000 for 200,000. There `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE=60` left it at 167,000.
- `context.window` and `percent` stayed against the model's window of 1,000,000 under the smaller compaction window.
- With the point reported at 97,000, auto-compaction ran three times in one turn, between its steps: with the last response at 81,600, 81,921 and 96,254 tokens and `tokensBefore` at 92,161, 90,290 and 105,991. Twice it ran before either figure reached the point.
- No compaction raises a `turn.step`. After one ends, `context.tokens` reads the size from before it until the next request goes out, then nothing until that request's response.

Validator and test-kit rules that shape this (CLAUDE.md):

- A test's `$` answers nothing but `$.state`, `ui.render` and `session.append`. Every other call a hook makes needs a test hook. The existing tests' `session.usage` stand-ins answer whatever the arguments, with no `breakdown`.
- The test kit refuses a call it has no hook for, so a new call made in every reading would break every test that takes one.

## Goals / Non-Goals

**Goals:**

- One place decides what the share is measured against: the reading, taken in the block's hooks and kept. The pill stays a pure drawing of the kept value.
- A reading with no breakdown behaves exactly as today. Every existing test then passes unchanged, and a reading kept before this change draws as it did.
- New calls happen only in hooks, after `next(e)`, never while drawing. The step hook that holds the live size makes no new call either.
- The card's lines come from a pure function of the reading, tested without the engine.

**Non-Goals:**

- No new hook event, and no `config.set` hook (see Decisions).
- No computing of the auto-compact point by the mod: it is read as Claude Code reports it.
- No `full` breakdown and no per-category figures in the pill or the card.

## Decisions

### Layout

```
src/context/block.ts     measure() reads the summary breakdown and the compaction state;
                         asReading() checks the new field
src/context/compaction.ts  pure: breakdown fields + whether /compact is offered -> Compaction;
                           the share against it, for a reading and for the live size
src/context/view.ts      pure: reading -> the card's lines (new; the card leaves pill.tsx)
src/context/weather.ts   weatherFor(percent, isCompactionOff): the last band's name
src/context/pill.tsx     draws the view's lines; measures the live size against the kept
                         reading's compaction state
types/index.d.ts         Compaction; Reading.compaction
src/testkit.ts           a usage stand-in with a summary breakdown; a command list stand-in
```

### The compaction state, kept in the reading

```
Compaction =
  | { mode: 'auto', at: number }    auto-compact on at `at` tokens
  | { mode: 'manual' }              auto-compact off, /compact offered
  | { mode: 'off' }                 compaction off altogether

Reading = { tokens, window, percent, change, stale, sessionId,
            compaction?: Compaction | null }    absent or null: not known
```

`percent` keeps its name and becomes the share in use against whatever the reading was measured against. `window` stays, for the card's `of 266k`. The field is optional in the contract, since a reading kept before this change has none. `asReading` reads a missing field as null and refuses any other shape: an unknown mode, or an `at` that is not a positive safe integer.

Alternative: two flat fields (`compactAt: number | null`, `autoCompact: boolean | null`). Rejected: they allow combinations that mean nothing, such as a point with auto-compact off, which the check would then have to refuse one by one.

### Where the state comes from

`measure($, previous)` makes one call, `$.session.usage({ breakdown: 'summary' })`, instead of the plain `usage()`, and reads both the figures and the breakdown from its answer:

1. No `breakdown` in the answer, or the call rejects (the plain `usage()` is then tried once for the figures): compaction null.
2. `isAutoCompactEnabled` and a positive `autoCompactThreshold`: `{ mode: 'auto', at }`.
3. Auto-compact off: `$.command.list()`. `compact` in it gives `manual`, and no `compact` gives `off`. A list that rejects gives `manual`, the state that claims least.

The share is then `round(tokens / at * 100)`, clamped to 0..100, for `auto`. Otherwise it is today's `context.percent`, or `tokens / window`.

Should the probe show `/compact` still listed with `DISABLE_COMPACT=1`, step 3 reads `$.env.get('DISABLE_COMPACT')` in its place. A value Claude Code counts as set (`1`, `true`, `yes`, `on`, any case) gives `off`, and anything else `manual`. Task 1.2 records which way was taken. The env read is the fallback, not the first choice: the command list shows the effect whatever turned compaction off, the variable only one cause.

Alternatives considered:

- `$.config.list()`, the `autoCompact` row. Rejected: it shows the `/config` toggle alone, misses `DISABLE_AUTO_COMPACT`, and gives no point.
- Reading `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE`, `CLAUDE_CODE_AUTO_COMPACT_WINDOW` and the model's window, and working out the point in the mod. Rejected: it copies a formula Claude Code owns and that the docs do not give, and it would drift on the next build.
- `breakdown: 'full'`. Rejected: it sends a token-count request per tool and memory file.

### When the state is read

The state is read with every reading: at the main thread's `turn.complete` with `usage`, and at `session.start` when nothing is kept. Those are the readings the block takes today, so a model switch, a `/config` toggle or a new value of a variable shows from the next one. A compaction marks the reading stale and keeps its compaction state. A restore brings the state back as kept, and a fork's restore keeps it too: it describes the point the conversation was at.

Alternative: a `config.set` hook on `{ key: 'autoCompact' }` that re-reads at once. Rejected for this change: it catches only the `/config` toggle, and the next reading catches every cause. The proposal leaves it out of scope.

### The size during a turn

The live size keeps its share of the window, as the step hook takes it today. While drawing, the pill measures it against the kept reading's compaction state with the same pure share function a reading uses: `round(tokens / at * 100)`, clamped, for `auto`, and the live size's window share otherwise. The card's lines then come from the kept reading's compaction state with the live size's figures. So the step hook makes no new call, and drawing makes none either.

In a first turn no reading is kept, so the live size is measured against the window and the card has no line on compaction, until the turn ends and its reading carries the compaction state. The share may then move a band, from the window's to the point's.

A compaction during a turn builds its stale reading from the live size, as today, and takes the kept reading's compaction state into it, with the live size's share measured against that state. The card of the stale state then gives the line on what the share was measured against, as "Stale card" asks.

Alternative: read the kept reading's compaction state in the step hook and store the share against it in the live size. Rejected: one more `$.state` read per response, and a live size whose `percent` means two things.

### The card's lines

`contextCard(reading)` in `view.ts` returns the lines, in this order:

| Compaction | First line | Second line (dim) |
|---|---|---|
| `auto` | `Showers · 61%` | `Auto-compact is on at 213k` |
| `manual` | `Storm · 82% of 266k` | `Auto-compact is off` |
| `off` | `Showers · 60% of 266k` | `Compaction is off` |
| `off`, last band | `Nearly full · 93% of 266k` | `Compaction is off: /clear or a new session frees the window` |
| null | `Cloudy · 37% of 266k` | none |

Then, dim, the stale line (`Size updates after the next response`) or the change line (`+5.3k since the last turn`), as today. The point uses the context pill's short form. The icon's `alt` text stays the first line.

### The last band's name

`weatherFor(percent, isCompactionOff)` returns the `compact` band named `Nearly full` when compaction is off, with the same icon and color. The `WeatherId` stays `compact`, so nothing that branches on the id changes.

### Tests and the test kit

The test kit gets two stand-ins:

- a `session.usage` stand-in that answers a call with `breakdown: 'summary'` with a breakdown whose `isAutoCompactEnabled` and `autoCompactThreshold` a test chooses;
- a `command.list` stand-in that lists `compact` or not.

Existing tests keep their stand-ins, which answer with no breakdown, so their readings have compaction null and their cards stay as they are. The live-size tests from show-context-during-turn pass unchanged for the same reason.

## Risks / Trade-offs

- [The reported `autoCompactThreshold` may not be where auto-compact actually runs: Claude Code may compare its own count, not `context.tokens`] → The show-context-during-turn probe already saw it run before the point: with the last response 16% under it (81,600 against 97,000), on a 130,000-token compaction window. Probe task 1.1, run (e), compares `tokensBefore` of each auto compaction, and the last response's size before it, with the threshold, at the default window as well as a smaller one. Should they differ by more than a few percent, the design records the gap and the share keeps the reported point. The card says `on at 213k`, which is what Claude Code reports.
- [A summary breakdown may be slow: it estimates every category] → The probe times it at each turn's end. It runs after `next(e)`, so the turn has already ended for the person. Should it take more than about 200 ms, the block reads it only when the model or the window differs from the kept reading's, and otherwise carries the kept compaction state forward. A `/config` toggle then shows after the next model switch or restart, a trade-off recorded in the design if taken.
- [`/compact` may stay in the command list with `DISABLE_COMPACT=1`] → The `DISABLE_COMPACT` fallback above. It misses any other way compaction could be off, and those then read as `manual`: `Compact soon` and `Auto-compact is off`, which is today's look and not wrong for a person who can still free the window.
- [`isAutoCompactEnabled` may read true with `DISABLE_COMPACT=1`] → The probe checks it. Should it, the `off` test moves ahead of step 2, run only when the threshold is absent.
- [A breakdown may be absent at `session.start` in a new process, before a session is bound] → That reading has compaction null and draws as today, and the next turn's reading fills it in.
- [Share past 100 before compaction runs] → Clamped to 100, so the pill shows Compact soon. The size beside it still shows the true count.
- [A reading kept by this change, read by an older copy of the mod after a rollback] → The older `asReading` ignores the unknown field and draws against the window as it always did.

## Migration Plan

None beyond loading the mod. A reading kept before this change has no `compaction` and draws as today until the next turn's reading. To roll back, revert the change: a kept `compaction` field is then ignored.

## Open Questions

- The second line's wording and whether it stays dim, tuned in the app.

## Findings

To be filled in by task 1.1.
