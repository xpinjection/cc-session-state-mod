# Proposal

## Why

The context pill takes a size only when a main-thread turn ends. In a long first turn it stays hidden for minutes, and in every later turn it shows the size the previous turn ended at, while the app's own context panel updates the size with each response. Claude Code reports each response's size as it arrives, so the pill can follow it during the turn.

## What Changes

- During a main-thread turn the pill follows the size of each response as it arrives: the number, the weather and the share in the card. In a new session it appears with the turn's first response instead of when the turn ends.
- During a turn the change is measured from the reading the last turn ended with, so `+14k since the last turn` grows as the turn goes on. In a first turn, or after a compaction, no change is shown until a turn has ended with a fresh reading, as today.
- After a compaction the pill dims the last size it showed, which during a turn is the last response's, and the next main-thread response takes the dimming away. Today the dimming lasts until the turn ends.
- A subagent's responses still move nothing.
- What is kept with the conversation does not change: one reading per main-thread turn that got a reply, plus the one a compaction marks stale. The size during a turn belongs to the running process only, so a rewind, a branch, a resume or a restart shows the reading kept for that point, never a size from the middle of a turn.

Out of scope:

- The breakdown of the context by category during a turn, as the app's own panel shows it after the turn.
- Measuring the size during a turn against the auto-compact point: `adapt-context-to-compaction`, planned to land after this change, takes that up once it reads the point.
- A subagent's own context size.
- Settings of the mod's own, toasts, and terminal drawing.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `context-block`: the size follows each main-thread response during a turn, not only the end of the turn; the change is shown during a turn, measured from the last turn's reading; a compaction's stale state ends at the next main-thread response; a subagent's responses join its turns and compactions in changing nothing.

## Impact

- Code: `src/context/block.ts` gets a `turn.step` hook for the main thread, writes the size of each response as a session value, drops it when the turn ends, and at a compaction keeps the last size shown as the stale reading. `src/context/pill.tsx` draws the size during a turn over the kept reading. `types/index.d.ts` declares the new session value. Tests sit beside each file; `src/testkit.ts` may need a step stand-in that reports a context size.
- API: `turn.step`'s response `usage` for the main thread. The cache block holds the bare `turn.step` hook, so this one takes a matcher of its own. No new kind of call while drawing: the pill reads one more `$.state` value.
- Data: one session value without `lasts`, holding the size of the turn's last response. Nothing more is written to the transcript than today.
- Compatibility: readings kept before this change draw as before. With no response during a turn, the pill looks as it does today, so existing tests keep passing.
- Risk: the first task's probe found each main-thread response's input counts equal to the context size Claude Code reports right after it, no step raised by a compaction's own request, and no subagent response moving the size (design.md, Findings). What is left is a later build parting the two figures, which would show as a jump when the turn ends.
- Other changes: `adapt-context-to-compaction` edits the same spec and files. Its artifacts get an update once this change lands, so that the size during a turn is measured against the kept auto-compact point.
