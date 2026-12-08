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

The probe saw `DISABLE_COMPACT=1` take `compact` out of the command list and leave `isAutoCompactEnabled` false (Findings). So the command list tells compaction off from auto-compact off, and the `off` test stays in step 3, made only while auto-compact is off. No variable is read. The list shows the effect whatever turned compaction off, where a variable would show only one cause.

The point is used as Claude Code reports it. `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE` moves where auto-compact runs without moving the reported point (Findings). At the person's choice, the block does not correct for it, and the README says that with the variable set, auto-compact runs before the pill reaches Compact soon.

Alternatives considered:

- `$.env.get('DISABLE_COMPACT')` in place of the command list. Rejected: the list already shows it, and other causes too.
- `$.config.list()`, the `autoCompact` row. Rejected: it shows the `/config` toggle alone, misses `DISABLE_AUTO_COMPACT`, and gives no point.
- Reading `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE`, `CLAUDE_CODE_AUTO_COMPACT_WINDOW` and the model's window, and working out the point in the mod. Rejected: it copies a formula Claude Code owns and that the docs do not give, and it would drift on the next build.
- `breakdown: 'full'`. Rejected: it sends a token-count request per tool and memory file.

### When the state is read

The state is read with every reading at the main thread's `turn.complete` with `usage`, so a model switch, a `/config` toggle or a new value of a variable shows from the next one. A summary breakdown took 9 to 131 ms in the probe (Findings), so it is read at every such reading, and no kept state is carried forward. A compaction marks the reading stale and keeps its compaction state. A restore brings the state back as kept, and a fork's restore keeps it too: it describes the point the conversation was at.

The reading at `session.start`, taken when nothing is kept, makes the plain `usage()` call alone, as today, and keeps compaction null. Before a new process's first request Claude Code reports a provisional point: 967,000 from the model's default, where 367,000 applies once the first request has gone out (Findings). `session.start` cannot tell a new process from a reload of a running one. So that reading measures against the window with no line on compaction, at the person's choice, and the next turn's reading fills the state in.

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
- a `command.list` stand-in that lists `compact` or not, or rejects.

Existing tests keep their stand-ins, which answer with no breakdown, so their readings have compaction null and their cards stay as they are. The live-size tests from show-context-during-turn pass unchanged for the same reason.

## Risks / Trade-offs

- [Auto-compact runs before the reported point] → It runs when the next request would cross the point, so the last response's size, and the share, can be up to one tool result short of it. In the probe that was 86% to 98% of the point with 16k- to 21k-token tool results (Findings). The share keeps the reported point, and the card says `on at 213k`, which is what Claude Code reports. At the default point of 367,000 a 20k-token tool result is about 5% of it, inside the Compact soon band.
- [`CLAUDE_AUTOCOMPACT_PCT_OVERRIDE` moves where auto-compact runs, not the reported point] → With it set, auto-compact runs before the pill reaches Compact soon (at 60%, near 70,000 to 75,000 tokens against a reported 97,000). Kept as reported at the person's choice, and the README says so.
- [The reported point is provisional before a new process's first request] → The `session.start` reading keeps compaction null (see When the state is read). A turn's reading always follows a request, so it reads the point that applies.
- [A summary breakdown may be slow: it estimates every category] → 9 to 131 ms in the probe, made after `next(e)`, when the turn has already ended for the person.
- [Another cause could leave `/compact` listed while compaction cannot run] → It reads as `manual`: `Compact soon` and `Auto-compact is off`, which is today's look. `DISABLE_COMPACT`, the one cause the docs give, takes `/compact` out of the list.
- [No session bound, as after the process has ended] → The summary call answers with no breakdown and the command list rejects (Findings): compaction null, or `manual` from a list that rejects.
- [Share past 100 before compaction runs] → Clamped to 100, so the pill shows Compact soon. The size beside it still shows the true count.
- [A reading kept by this change, read by an older copy of the mod after a rollback] → The older `asReading` ignores the unknown field and draws against the window as it always did.

## Migration Plan

None beyond loading the mod. A reading kept before this change has no `compaction` and draws as today until the next turn's reading. To roll back, revert the change: a kept `compaction` field is then ignored.

## Open Questions

- The second line's wording and whether it stays dim, tuned in the app.

## Findings

From the task 1.1 probe, run on 8 December 2026 on Windows. Each step ran in its own CLI process (Claude Code 2.1.337), `claude -p` over stream-json with one message per turn, started in a scratch folder outside the repo with the step's variables set for that process alone and `--settings` naming a file that turns `autoCompactEnabled` on or off for it alone. The mod loaded through `CLAUDE_CODE_PLUGIN_DIRS`. Every step ran on Haiku 5.5 unless another model is named. The probe also logged the person's open desktop sessions (Claude Code 2.1.335) as they reloaded.

The auto-compact point:

- Haiku 5.5, Sonnet 5.5 and Opus 5.5 all reported `context.window` 1,000,000.
- With auto-compact on and no variable, each new process's breakdown at `session.start` gave `autoCompactThreshold` 967,000 (`rawMaxTokens` 1,000,000, `autocompactSource: model-default`). From about its first request on it gave 367,000 (`rawMaxTokens` 400,000, `autocompactSource: experiment`), for all three models. In a process that sent no request, the breakdown still gave 967,000 twenty seconds after `session.start`; in another it gave 367,000 two seconds after, once the first request had gone out. So in a new process the reported point is provisional until its first request.
- With `CLAUDE_CODE_AUTO_COMPACT_WINDOW=130000` the point was 97,000 (`env`) from `session.start` on.
- `/model claude-haiku-4-5` moved the breakdown at once: `context.window` 200,000 and the point 167,000 (`rawMaxTokens` 200,000, `auto`). A switch among the 5.5 models (the SDK's `set_model`, or `/model sonnet`) left the point at 367,000.
- In the desktop sessions, where the person's settings turn auto-compact off: `isAutoCompactEnabled: false`, no threshold, `rawMaxTokens` 1,000,000 (`auto`).

Where auto-compact ran:

- At the point of 97,000, four auto-compactions in one turn: the last response at 95,409, 87,486, 84,780 and 83,757 tokens (98%, 90%, 87% and 86% of the point), `tokensBefore` at 110,247, 101,041, 96,751 and 94,701. Each came before the request that would have carried the turn's next tool result (16k to 21k tokens) past the point, never after a response that, with its tool result, stayed under it. So Claude Code compacts when the next request would cross the point, and the last response's size can be up to one tool result short of it. This explains the show-context-during-turn probe's compactions "before the point".
- With `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE=60` on top, the breakdown still reported 97,000, but auto-compaction ran after responses at 61,161, 62,882 and 66,946 tokens (`tokensBefore` 72,690, 73,726 and 81,922), and not after ones at 40,142 and 45,694: near 70,000 to 75,000 tokens, about 60% of the 130,000-token window. The variable moves where auto-compact runs without moving `autoCompactThreshold`. Claude Code then ended the turn as thrashing (three compactions within three turns of each other).
- At the default point of 367,000 (a 400,000-token compaction window), one auto-compaction, with the last response at 355,738 tokens (97% of the point) and `tokensBefore` at 366,937. The response before it, at 338,188, was followed by a request and no compaction. That is the same rule at the default window.

Compaction off:

- `DISABLE_AUTO_COMPACT=1`: `isAutoCompactEnabled: false`, no threshold, `compact` in `$.command.list()`, and `/compact` ran (`tokensBefore` 33,837, `tokensAfter` 16,071).
- `DISABLE_COMPACT=1`: `isAutoCompactEnabled: false`, no threshold, and no `compact` in the command list. `/compact` answered "/compact isn't available in this environment." and raised no `session.compact`. So the command list tells compaction off from auto-compact off, and `isAutoCompactEnabled` did not read true under it.
- Rewriting the `--settings` file between two turns of one process did not move `isAutoCompactEnabled`. A `/config` toggle cannot be made from `-p`, so whether the breakdown follows it within a process is left to the walk-through.

Cost and timing:

- A summary breakdown took 9 to 75 ms in the CLI processes (contexts up to 115k tokens) and 105 to 131 ms in the desktop sessions holding 251k to 377k tokens. `$.command.list()` took 1 to 6 ms.
- A breakdown came at every `session.start`, before any response and with no `context.tokens`.
- A call made after the process had ended found no session bound: the summary call answered with no breakdown, and `$.command.list()` rejected.

From the task 5.2 walk-through in the desktop app (Claude Code 2.1.335), 8 December 2026, with `autoCompactEnabled` turned on and then `DISABLE_COMPACT=1` added in `~/.claude/settings.json`, both reaching every open session at once. The person reported every step matching the spec, and the auto-compaction check was done in a separate session.

- The desktop sessions reported the model's default point, 967,000 (`rawMaxTokens` 1,000,000), after their replies too, where the CLI processes above moved to 367,000. So the 400,000-token compaction window came from an experiment the CLI processes were in, not the desktop app.
- With `DISABLE_COMPACT=1` added while a session was running, its next reading had `isAutoCompactEnabled: false` but still found `compact` in `$.command.list()`. So it kept `manual` and the card read `Auto-compact is off`. A session started after the variable read `Compaction is off`. Whether `/compact` still runs in such a session was not checked. The person chose to record this rather than change the block.
