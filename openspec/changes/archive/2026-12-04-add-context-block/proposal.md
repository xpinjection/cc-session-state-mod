# Proposal

## Why

In the Claude desktop app, the only way to see how full the context is, and how much the last turn added to it, is to open the session panel. A small pill above the prompt box would show both at a glance while you work. Rewinds, clears and compactions change the size without a new turn, so the pill has to keep up with them too. This is the mod's first feature: it also creates the mod itself and the band that every later block will live in.

## What Changes

- Create the mod in this repository: a plugin with a hooks module, loaded by the Claude desktop app.
- Add a band above the prompt box, drawn in the desktop app only. It shows blocks as pills in a row, wraps them onto another line when the window is narrow, and draws nothing when no block has anything to show. In the terminal, Claude Code draws as it would without the mod.
- Add the context block, the band's first pill:
  - a weather icon from the share of the model's context window in use (Clear, Cloudy, Showers, Storm, Compact soon);
  - the context size in tokens, in short form (950, 98.3k, 107k, 1.2M);
  - the change since the previous main-thread turn (`+5.3k`, `-1.2k`);
  - a hover card with the weather, the share of the window and the change.
- Keep the pill right when the conversation changes without a new turn:
  - after a compaction, dim the size until the next response brings the new one, since Claude Code does not report it before;
  - after a rewind, show at once the size at the rewind point, from the reading the mod took when that turn ended, with no change, since the size before the rewind is not known to the rewound conversation;
  - after a clear or a branch, never compute a change across the swap.
- Keep the latest reading with the conversation itself, as a textless notice in Claude Code's transcript that the model never reads. A rewind or a branch then brings back the reading of that point, and a reload, a restart or a resume brings back the conversation's own reading.
- English only, no settings, and no storage of the mod's own.

Out of scope, each planned as a later change:

- Bars for the last few prompts, with history saved per session.
- Distance to auto-compaction (the weather would then follow the compaction threshold rather than the whole window).
- A Compact button on the pill.

Also out of scope: the terminal, other languages, and a breakdown of what fills the context (the session panel already shows one).

## Capabilities

### New Capabilities

- `session-band`: the band above the prompt box in the desktop app: when it draws, how it lays out its blocks as pills, and how a pill shows its hover card.
- `context-block`: the context pill: what it shows, how the weather is chosen, how the change is computed, and how it follows compactions, rewinds and other conversation swaps.

### Modified Capabilities

None: the project has no specs yet.

## Impact

- New code: the first mod code in this repository (plugin manifest, hooks module, tests), checked with `claude plugin validate .`, `claude plugin test .` and `tsc`.
- Hooks: the mod observes session start, main-thread measurements, compactions and conversation swaps, and draws above the prompt. Every hook passes its event on unchanged: the mod never changes, delays or refuses anything. The one value it rewrites is its own kept reading as Claude Code restores it, to check it and to drop a change that no longer applies.
- Data: reads only the context figures Claude Code provides. Keeps one small reading (token counts, window, the last change) with the conversation, in the transcript, at each reading; the model never reads it, so it adds nothing to the context it measures. No network requests, no file reads, no store of the mod's own.
- Licensing: the weather icons are adapted from the Apache-2.0 reference mod (`augiefra/claude-mods`, itself after Anthropic's Token Weather example), which needs a NOTICE entry.
- Risk: the first task checked in the app that a rewind brings back the value kept with the conversation; it does, though not as first assumed (design.md, Findings). The rule for a reopened conversation assumes the desktop app keeps its session id on a resume and a restart, which the app check (task 6.2) confirms.
