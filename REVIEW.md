# REVIEW.md

Instructions for `/code-review` in this repository. They come from ten earlier reviews of this mod and from what the person did with each finding. About three in four important findings were fixed; about one in three nits were. The person weighs a finding by how likely it is in ordinary use of the desktop app, what the fix risks, and whether a test can hold it. These rules make the report weigh findings the same way.

The mod draws only in the Claude desktop app. There, a rewind, a branch and `/clear` start a new process (CLAUDE.md, "Desktop app behaviour").

## Scope

- New files under `src/`, `types/` and `scripts/` that git does not track yet belong to the change, though the diff leaves them out. Review each one whole.

## Before reporting a finding

1. **Ground engine behaviour.** When a finding rests on how Claude Code behaves, cite where that behaviour is recorded: a line of CLAUDE.md's "Desktop app behaviour", the "Findings" of a change's `design.md` under `openspec/changes/` or `openspec/changes/archive/`, the engine's typings under `.claude-plugin/types/`, or the `plugin-authoring` reference. Drop a finding that a recorded observation contradicts. If nothing records the behaviour, write "unverified" in the summary and name the probe or walk-through step that would settle it.
2. **Check what is already planned.** If an active change under `openspec/changes/` (not `archive/`) already plans the fix, name that change in the summary.
3. **Read the decision behind the code.** Before suggesting a fix, read the `design.md` decision that explains that code. A suggested fix must not undo a recorded decision or bring back a bug that an earlier change fixed. Name the decision when it limits the fix.
4. **Name a test that can fail.** A test-coverage finding names the test and the fault it would catch, and the test kit must be able to express it (CLAUDE.md, "Tests"). Each test loads the plugin anew, so module state does not leak from one test to the next. A test's `$.ui.invalidate` never throws. A test's `$` has no `session.messages` or `agent.list`.
5. **Name both sides of a race.** Name the two event sources that overlap (a timer, a hook, a press, another session's write) and how often they line up in ordinary use. Say whether the next redraw, look, read or turn puts it right. Write "can" for an outcome that depends on timing, not "never" or "always".
6. **Show the numbers for layout.** Work a width out from the real strings and the cells they take. Without that, a layout concern (wrapping, clipping, a theme colour) is a step for the in-app walk-through, not a code finding.
7. **Say how the trigger happens.** In `failure_scenario`, say whether ordinary use reaches it, or name the rare condition it needs.

## What matters more

Report these as `important` whenever someone can hit them:

- One block's failure blanking the band: a pill whose drawing can throw or reject outside the per-block catch in `src/blocks.ts`, or a new `$` call in a drawing ahead of its early return.
- A model request sent when it should not be: `$.model.fork` sent twice for one expiry, back to back, in a loop, or after the person pressed stop.
- Blocks interfering through the shared band: one pill's timer or redraw putting off another's, or two cards using the same Button keys.
- Code that contradicts a scenario in `openspec/specs/` or in the active change's spec deltas. Quote the scenario, and say which side looks wrong: the fix may be a spec amendment.
- A kept or session value that is wrong after a rewind, a branch, a resume, a restart or a hot reload, against the rules in CLAUDE.md's "Project" section.
- A wrong name or figure in text the person reads: a model name, a share, a time, a count, a page line.

## Lower to `nit`

Unless the finding falls under "What matters more", lower it to `nit` when its trigger is one of these, and name the trigger in the summary:

- A `$` call that is refused or rejects: a `$.state` or `$.store` write refused, `$.clock.after` refused, `$.agent.list()` rejecting once, `next(e)` rejecting.
- A path that only a terminal session takes: an in-process `/clear` or `/resume`, or one process holding two conversations.
- Two presses, or a press and a timer, within milliseconds of each other; or a read-modify-write race that the next look, read or turn corrects.
- A conversation from before the mod was installed, which holds no kept value.

## Leave out

- Hand-edited or corrupted files: a transcript, the `$.store` file, `settings.json`. The `as…` checks on stored and restored values are enough.
- Values that only a future Claude Code build could send, or that the engine's typings rule out.
- Ranges no session reaches: token counts above the largest context window (1,000,000), or names equal to `Object.prototype` members such as `constructor`.
- The workflow around the change, which CLAUDE.md sets for the session rather than the code: whether planning files were committed before applying, which tasks are ticked, a change archived with a task open, the order of commits and pushes. A wrong statement in a document stays in scope.

