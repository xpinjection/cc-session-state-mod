# Design

## Context

This is the first code in the repository (see proposal.md for why). The mod is a Claude Code plugin of function hooks: a `.claude-plugin/plugin.json` manifest and a `hooks/hooks.json` that names one hooks module exporting `register(on, options)`. It runs in its own environment with no DOM and no Node: everything outside goes through `$`. The `plugin-authoring` skill holds the types, examples and test kit for the installed build; it is loaded before any code is written.

The API facts this design leans on, from that build's typings and reference:

- `ui.render` on `AbovePrompt` answers this plugin's own row of the band above the prompt. Each plugin gets its own row, so another mod's row, or Claude Code's, is never hidden by ours. `e.surface` says where it is drawn; only `desktop` has `Svg`.
- `$.session.usage()` costs nothing and returns `context: { tokens?, window, percent? }`. `tokens` is absent before the first response and right after a compaction, until the next response.
- `turn.complete` fires at the end of every turn; `e.agentId` is set for a subagent's.
- `session.compact` resolves with the compaction's result, including `tokensAfter` when known; `e.agentId` and `e.trigger` (`precompute`) say which compactions to skip.
- `session.load` fires before a resume, clear, branch or rewind swaps the conversation. A rewind passes this session's `id` together with the `messages` it keeps.
- `$.state.set(ref, value, { lasts: "transcript" })` keeps a value with the conversation as a textless notice the model never reads, joined once per turn. A rewind puts back what stood at that point, a resume or fork brings it back ahead of `session.start`, a compaction carries it, and `/clear` starts without it. A restored value comes back as a `state.set` from the engine, carrying `previous`, which the owner's own hook may check or rewrite. A drawing that reads `$.state` redraws when the value changes, and `$.state` survives a hot reload where module variables do not.

## Goals / Non-Goals

**Goals:**

- A layout where each later block (bars, cache, cost, Compact button) is one more file and one more entry in the band, without touching the band's own code.
- Formatting and weather as pure functions, tested without the engine.
- One kept value per block, so all of a block's persistence, rewind and swap behavior goes through a single write path.

**Non-Goals:**

- No timers: nothing in this block changes with time alone.
- No `$.store`, no settings (`userConfig`), no terminal tree.
- No context breakdown call (`usage({ breakdown })`).

## Decisions

### Repository root is the plugin folder

`.claude-plugin/plugin.json` and `hooks/hooks.json` sit at the repository root, so `CLAUDE_CODE_PLUGIN_DIRS` can point at the repo and `claude plugin validate .` and `claude plugin test .` work from the root, as CLAUDE.md expects. Source in TypeScript (`.ts`, `.tsx` with JSX), type-checked with `tsc -p .`.

```
.claude-plugin/plugin.json
hooks/hooks.json            -> ../src/index.ts
src/index.ts                register(on): wires the band and each block's hooks
src/band.tsx                the AbovePrompt hook; draws the pills blocks return
src/context/block.ts        the context block's hooks and its kept value
src/context/pill.tsx        the context pill and its hover card
src/context/format.ts       short form, signed change
src/context/weather.ts      weather bands, icons and colors
src/**/*.test.ts(x)         tests per file
NOTICE                      attribution for the adapted weather icons
```

Alternative: one file, as the reference does (2,043 lines). Rejected: blocks are added one change at a time, and a file per block keeps each spec mapped to its own code.

### The band draws pills that blocks describe

The band owns the only `AbovePrompt` hook. Each block exports a function that reads its own state and returns a pill description (key, tint, parts, hover lines) or nothing. The band asks each block in a fixed order and lays the pills out in a wrapping row; pills do not shrink. Off `desktop`, or when no block returns a pill, the hook returns `next(e)` untouched.

Alternative: one `AbovePrompt` hook per block. Not possible: a plugin answers one row, so the band has to be one tree.

### One reading per main-thread turn, from turn.complete

At `turn.complete` without `agentId`, after `next(e)`, the block reads `$.session.usage().context` and writes the new reading. `session.start` reads once more, in case nothing is kept yet.

Alternative: `session.measure`, which pushes the same figures after a main-thread turn. Rejected: it fires only when a figure moved, so a turn that left the size unchanged would leave the previous change on show, against the spec's "no change" scenario.

### One kept value, always written with `lasts: "transcript"`

The block's state is a single `$.state` value, declared in the plugin's state contract:

```
reading: null | {
  tokens, window, percent,          what the pill shows
  change: number | null,            what the change line shows (null: hidden)
  since: "turn" | "compaction" | "rewind" | null,
  stale: boolean                    dimmed, change hidden
}
```

Every write goes through one helper that passes `lasts: "transcript"`: a single write without it would stop the value coming back. The pill reads this value while drawing, so a write redraws it with no `$.ui.invalidate`. A new reading takes its change from the reading it replaces (`since: "turn"`); a first reading, or a reading after a swap, has none.

Alternatives: module variables (the reference's way), lost on hot reload and never rolled back by a rewind; `$.store`, kept on the machine but not rolled back by a rewind, and needing its own cleanup of idle sessions.

### Rewinds come back from the engine

On `session.load` with this session's `id` and `messages`, the block notes that a rewind is under way. When the engine then restores the kept value, the block's own `state.set` hook sees the restored reading in `value` and the one before the rewind in `previous`. It rewrites the value it passes on so the change is the restored size less the previous size, `since: "rewind"`. When nothing was kept at that point: no prompt kept means the pill hides (as in a new session); otherwise the previous size is kept, marked stale.

Any other restore by the engine (resume, fork) passes on with `change: null`. `session.end` with reason `clear` sets the reading to `null`, which hides the pill until the next response.

Alternative: remember one reading per turn in memory and match the rewind point by message handle or row count. Rejected: neither key was confirmed to line up, and every reload or restart would lose the readings.

### Compactions update at once

At `session.compact` for the main conversation, not `precompute` and not skipped, the new reading is `tokensAfter` against the last reading's window, with the change from the size before and `since: "compaction"`. With no `tokensAfter`, the last reading is marked stale until the next turn's reading. The engine carries the kept value across the compaction.

### Restored values are checked

Before the block uses a value the engine restored, it checks the shape: non-negative whole numbers, a positive window, `percent` from 0, a known `since`, a boolean `stale`. A value that fails counts as nothing kept. The transcript file can be read and edited by the model's tools or by anyone with the file, so a restored value is input, not trusted state.

### Drawing

Desktop only. The pill is a `Box` with a round border, a light tint and its outline, `flexShrink: 0`: the weather `Svg` (with its required `alt`), the size in bold (dimmed when stale), and the change dimmed. The hover card is an absolute, initially hidden `Box` inside the keyed pill that shows on `hover`, as the reference does: a hover needs its keyed Box in the hook's own answer. Percent comes from Claude Code's `percent` when present, otherwise `tokens / window` rounded.

### Weather icons adapted, with attribution

The five weather SVGs and their colors are adapted from the reference mod (Apache-2.0, after Anthropic's Token Weather example). This repository is Apache-2.0 too; a `NOTICE` file credits both. Alternative: draw new icons, more work for no gain.

## Risks / Trade-offs

- [The desktop app's rewind might not restore the kept value, or the mod might hear `session.load` and the restore in another order than assumed] → Task 1 checks it in the app before anything else is built on it. If the restore never comes, the rewind falls back to the stale state on `session.load` and the rewind requirement is revisited with the user.
- [A rewind to a point with nothing kept might restore nothing, or restore `undefined`, with no `state.set` at all] → Task 1 records what happens; the stale and hidden branches cover both outcomes.
- [One textless notice per turn joins the transcript] → Accepted: the model never reads it and the person does not see it; with the mod removed it reads as its empty content.
- [A compaction reading uses the last known window] → If the window changed at the same moment, the next turn's reading corrects it.
- [A rewind under way is a module flag, lost by a hot reload in the middle of a swap] → Negligible: the value is then treated as a resume restore, with no change shown.

## Migration Plan

None: this is the first version. To run it, set `CLAUDE_CODE_PLUGIN_DIRS` to the repository's absolute path and `CLAUDE_CODE_PLUGIN_DIR_WATCH=1` in `~/.claude/settings.json`, as CLAUDE.md describes. To roll back, remove those settings; notices already in transcripts stay and are harmless.

## Open Questions

- The exact tints, outline colors and spacing of the pill, tuned by eye in the app against light and dark themes.
