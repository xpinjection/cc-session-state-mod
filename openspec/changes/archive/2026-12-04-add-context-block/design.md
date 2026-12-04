# Design

## Context

This is the first code in the repository (see proposal.md for why). The mod is a Claude Code plugin of function hooks: a `.claude-plugin/plugin.json` manifest and a `hooks/hooks.json` that names one hooks module exporting `register(on, options)`. It runs in its own environment with no DOM and no Node: everything outside goes through `$`. The `plugin-authoring` skill holds the types, examples and test kit for the installed build; it is loaded before any code is written.

The API facts this design leans on, from that build's typings and reference:

- `ui.render` on `AbovePrompt` answers this plugin's own row of the band above the prompt. Each plugin gets its own row, so another mod's row, or Claude Code's, is never hidden by ours. `e.surface` says where it is drawn; only `desktop` has `Svg`.
- `$.session.usage()` costs nothing and returns `context: { tokens?, window, percent? }`. `tokens` is absent before the first response. After a rewind or a branch it already reads the size of the conversation now open (see Findings).
- `turn.complete` fires at the end of every turn; `e.agentId` is set for a subagent's.
- `session.compact` resolves with the compaction's result; `e.agentId`, `e.trigger` (`precompute`) and a `skip` result say which compactions to skip. Its `tokensAfter` is not the context size (see Findings).
- `$.state.set(ref, value, { lasts: "transcript" })` keeps a value with the conversation as a textless notice the model never reads, joined at each write. A rewind or a branch, which the desktop app makes as a fork in a new process under a new session id, brings back what stood at that point; a compaction carries it; `/clear` starts without it. A restored value comes back as a `state.set` from the engine (`next.origin.plugin` is `engine`) ahead of `session.start`, with no `previous` in a new process, and the owner's own hook may check or rewrite it. A drawing that reads `$.state` redraws when the value changes, and `$.state` survives a hot reload where module variables do not.
- `session.load` is not raised by the desktop app's rewind, branch or `/clear`, so the mod does not hook it.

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

At `turn.complete` without `agentId`, after `next(e)`, the block reads `$.session.usage().context` and writes the new reading. A turn with no `usage`, interrupted or failed before any reply, takes no reading: Claude Code's figures still describe the turn before (right after a compaction, the size before it), so a reading then would wipe the change or undo the stale state with an old size. `session.start` reads once more, in case nothing is kept yet.

Alternative: `session.measure`, which pushes the same figures after a main-thread turn. Rejected: it fires only when a figure moved, so a turn that left the size unchanged would leave the previous change on show, against the spec's "no change" scenario.

### One kept value, always written with `lasts: "transcript"`

The block's state is a single `$.state` value, declared in the plugin's state contract:

```
reading: null | {
  tokens, window, percent,          what the pill shows
  change: number | null,            the change since the last turn (null: hidden)
  stale: boolean,                   dimmed, change hidden
  sessionId: string                 the session whose conversation it belongs to
}
```

Every write goes through one helper that passes `lasts: "transcript"`: a single write without it would stop the value coming back. The pill reads this value while drawing, so a write redraws it with no `$.ui.invalidate`. A new reading takes its change from the reading it replaces; a first reading, a reading after a stale one, and a reading restored from another session have none. Every change shown is measured since the last turn, so the value needs no field saying what it is measured since.

Alternatives: module variables (the reference's way), lost on hot reload and never rolled back by a rewind; `$.store`, kept on the machine but not rolled back by a rewind, and needing its own cleanup of idle sessions.

### Restores come back from the engine at a process start

The desktop app makes a rewind or a branch by starting Claude Code again on a fork of the transcript, under a new session id, and makes a reopened conversation (a resume, an app restart) by starting it again on its own transcript. Each time the engine restores the reading kept at that point with a `state.set` ahead of `session.start`, and nothing in the new process knows what the pill showed before. So the block's own `state.set` hook, for a value the engine raised, checks it and then:

- passes it on as kept, change included, when its `sessionId` is this session's: the same conversation reopened;
- passes it on with `change: null` and this session's `sessionId` when its `sessionId` is another's: a fork, so a rewind or a branch, whose size before the swap is unknown here, and whose reading is the fork's from then on;
- passes on `null` when it fails the check, as if nothing was kept.

At `session.start`, when nothing is kept and Claude Code reports a size, the block takes a first reading with no change: a new session after its first response, a conversation from before the mod, or a rewind to a point with no reading. With no size, as in a new session or after a rewind to before the first prompt, the pill stays hidden.

`/clear` in the desktop app starts a new process with nothing kept and no size, so the pill is hidden until the next response. A `/clear` that keeps the process (the terminal) leaves the old conversation's value in `$.state` under the old session id: every read of the kept reading (`currentReading`, for the pill and for the next change) takes only a reading whose `sessionId` is this session's, so the pill hides and the next turn's change is not measured across the two conversations.

Alternative: remember each ending session's last reading in `$.store` and, when a new process restores soon after one ends, show the drop from it. Rejected with the user: a heuristic that can pick the wrong session when several are open, and it brings back the storage this design rules out. Also rejected: hooking `session.load` and computing the drop from `previous`, as first planned, since the desktop app raises neither.

### Compactions mark the reading stale

At `session.compact` for the main conversation, not `precompute` and not skipped, the last reading is marked stale: the size dims, the change hides, and the hover card says the size updates after the next response. The next turn's reading replaces it with no change. `tokensAfter` is not used: it leaves out the system prompt and tools, so it is not the context size. The engine carries the kept value across the compaction.

### Restored values are checked

Before the block uses a value the engine restored, it checks the shape: non-negative whole numbers for `tokens`, a positive whole `window`, a whole `percent` from 0 to 100, a `change` that is a whole number or `null`, a boolean `stale`, and a non-empty `sessionId` string of reasonable length. A value that fails counts as nothing kept. The transcript file can be read and edited by the model's tools or by anyone with the file, so a restored value is input, not trusted state.

### Drawing

Desktop only. The pill is a `Box` with a round border, a light tint and its outline, `flexShrink: 0`: the weather `Svg` (with its required `alt`), the size in bold (dimmed when stale), and the change dimmed. The hover card is an absolute, initially hidden `Box` inside the keyed pill that shows on `hover`, as the reference does: a hover needs its keyed Box in the hook's own answer. Percent comes from Claude Code's `percent` when present, otherwise `tokens / window` rounded.

### Weather icons adapted, with attribution

The five weather SVGs and their colors are adapted from the reference mod (Apache-2.0, after Anthropic's Token Weather example). This repository is Apache-2.0 too; a `NOTICE` file credits both. Alternative: draw new icons, more work for no gain.

## Risks / Trade-offs

- [A rewind or a branch shows no change, though the person may expect the drop] → Accepted with the user: the size at the rewind point shows at once, and the next turn's change is measured from it.
- [The rule for a reopened conversation assumes the desktop app keeps the session id on a resume and an app restart, which task 1.3 did not see] → The app walk-through (task 6.2) checks a resume and a restart. If the id changes, a reopened conversation shows its size with no change, and that is recorded as a fix there.
- [A rewind to a point with nothing kept restores nothing] → `session.start` takes a first reading from the size Claude Code reports, or keeps the pill hidden with none.
- [One textless notice per kept write joins the transcript] → Accepted: the model never reads it and the person does not see it; with the mod removed it reads as its empty content.
- [Between a compaction and the next response the pill shows an old size] → It is dimmed and its card says it updates after the next response.

## Migration Plan

None: this is the first version. To run it, set `CLAUDE_CODE_PLUGIN_DIRS` to the repository's absolute path and `CLAUDE_CODE_PLUGIN_DIR_WATCH=1` in `~/.claude/settings.json`, as CLAUDE.md describes. To roll back, remove those settings; notices already in transcripts stay and are harmless.

## Open Questions

- The exact tints, outline colors and spacing of the pill, tuned by eye in the app against light and dark themes.

## Findings

From the task 1.3 probe, run in the desktop app on 4 December 2026 (Claude Code 2.1.335, Windows, a 1,000,000-token window). The probe kept a counter with `lasts: "transcript"` after each main-thread turn and logged every event it heard. Steps run: four prompts, a rewind to before the third prompt, a rewind meant to go to before the first prompt, two prompts, `/compact`, `/clear` and a branch. The resume step was not run.

Loading:

- The mod loaded from `CLAUDE_CODE_PLUGIN_DIRS` in each desktop session, every hooked event fired, and no transcript holds a line saying one of its hooks was skipped or refused. No debug log was written: `DEBUG_SDK` was not set.
- `session.start` reads `surface: null` in a desktop session, which runs headless with the app attached to it, so drawing goes by `ui.render`'s `e.surface` alone.

Kept values:

- Each `$.state.set` with `lasts` joined the transcript at once, right after the write and not at the end of the turn: a `system` row with empty content carrying `pluginRow: { plugin: "session-state", name: "state:kept", data: { key, value } }`, heard by `session.append` at the door `notice`.
- The kept value survived the compaction.

Rewind:

- A rewind brings the kept value back, and the right one: rewound to before the third prompt, the engine restored the reading taken when turn 2 ended.
- It does not come back the way this design assumed. The desktop app raises no `session.load`. It ends the process (`session.end`, reason `other`) and starts a new one on a fork of the transcript under a new session id (the transcript's `derived-from` record says `via: "fork"`). In the new process the engine raises `state.set` (origin `engine`, tier `core`) with the restored value and no `previous`, then `session.start` reads it at version 1. The new process writes the restored value again as a notice in the forked transcript.
- `$.session.usage().context.tokens` already reads the rewound size at that moment (74,542, the kept transcript's last response).
- So nothing in the new process knows the size before the rewind: the drop cannot come from `previous`, and a rewind's restore looks like any other restore at a process start.
- The step meant to rewind to before the first prompt kept the first exchange in the transcript, so the engine restored turn 1's reading, which is right for that point. A rewind that keeps no prompt was not seen.

Compaction:

- `session.compact` (trigger `manual`) resolved `tokensBefore: 76,063` and `tokensAfter: 16,108`; the next response measured 75,657. `tokensAfter` counts the kept messages alone, without the system prompt and tools (about 73k here), so it is not the context size and cannot be shown as one.
- Right after the compaction `$.session.usage().context.tokens` still read the size from before it (75,917), not absent.

Clear:

- `/clear` ended the process with reason `other`, not `clear`, and started a new one under a new id with nothing kept and no `tokens`.

Branch:

- The branch started a new process under a new id with nothing kept and no `tokens`. Its transcript held no earlier turn: it branched at the very start of the cleared conversation, so a branch from a point with a reading was not seen. Like the rewind, the desktop app makes a branch as a fork.

Resume: not seen.

Live check of the built mod (task 6.2, the part that tools can drive), in a throwaway desktop session sent prompts through the app's session tools:

- The first response kept `76,614` tokens with no change; the next two main-thread turns kept `+2,454` and `+628`, each the difference from the reading before. An Explore subagent ran in the last turn and kept no reading of its own. No line said a hook of the mod was skipped or refused.
- After `/clear` the conversation ran under a new session id with nothing kept; its first response kept `76,429` with no change, not a change from the `79,696` before the clear.
- `/compact` sent as a message reaches the model as text, so compaction, rewind, branch, resume, an app restart and everything on screen (the pill, its dimming, the hover card, a narrow window, light and dark themes) are left to a person in the app. Computer use cannot drive the Claude desktop app's own window.
