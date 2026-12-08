# Design

## Context

See proposal.md for why, and specs/skills-block/spec.md for what the pill shows. The band (`src/band.tsx`) asks each block in `src/blocks.ts` for a pill. The subagents block (`src/subagents/`) is the model here: the main conversation's transcript read through Claude Code into a session value, a one-shot timer that reads on, and a hover card of five lines a page with `newer` and `older` buttons. This change adds `src/skills/`, drawn last.

These are the facts this design leans on. They come from the typings of the build this mod runs on (Claude Code 2.1.335), Claude Code's skills documentation, and this project's transcripts on disk. What `$.session.messages()` returns of those transcripts has not been seen yet: the task 1.1 probe settles it.

- `skill.prompt` fires when the engine expands a skill's prompt for the model: typed as `/name`, run by the Skill tool, or preloaded into a subagent. Its input: `skill` (the name), `text`, `frontmatter`, `source` (`userSettings`, `projectSettings`, `policySettings`, `plugin`, `built-in`, `mcp`, `syncedSkills`, open to new words), `pluginName`, `path` (the SKILL.md or command `.md`, absent with no file). It carries no agent id, so it cannot tell the main conversation's load from a subagent's. `next(e)` resolves to `{ text }`. A prompt command's `.md` file raises it too.
- `prompt.submit` fires as a prompt enters. `origin.kind` says who sent it (`composer` for the person's Enter, `bridge` through Remote Control, `sdk` from an SDK host, `task-notification`, `peer`, `scheduled-trigger` and others). `turnId` is absent for a prompt that starts its own turn from an idle session; a prompt typed over a running turn or delivered into it carries that turn's id. `command` (`name`, `args`) is set for a slash command. `next(e)` resolves once the prompt entered and its turn started; a skill typed as `/name` is rendered before then (a `{ drop }` stops it "before it is rendered").
- `tool.call` carries `tool`, the tool's arguments and the loop's `agentId`, absent on the main loop. It resolves to `{ result, text, isError? }` or `{ deny }`.
- The transcripts on disk: a typed skill leaves a user row `<command-message>name</command-message>`, `<command-name>/name</command-name>`, `<command-args>…</command-args>`, then a hidden row (`isMeta`) whose text opens `Base directory for this skill: <folder>` and holds the skill's text. A Skill call leaves the assistant's `Skill` tool use with `input` `{ skill, args }`, a result whose record is `{ success: true, commandName, allowedTools }` and text `Launching skill: <name>`, then the same hidden row. A built-in command leaves a `<command-name>` row too.
- `$.command.list()` gives each command's `source`: `builtin`, `plugin`, `user`, `mcp`. A built-in skill and a built-in command are both `builtin`, so it cannot tell `/simplify` from `/compact`.
- The documentation: in the main conversation a skill's `allowed-tools` and `disallowed-tools` clear "when you send a message after the turn that invokes the skill ends"; `effort` holds for the rest of the turn; `model` for the turn when typed, and not when Claude invokes the skill. A skill's text stays in the conversation. At auto-compaction Claude Code re-attaches the latest load of each skill after the summary, 5,000 tokens each and 25,000 in all, so older skills can drop out.
- `$.session.messages()`, as the subagents block found it: ranged reads give each row a `uuid`; `{ after }` reads on from one, or answers `{ deny }`; a running process still reads rows a compaction left behind, a new one reads from the summary on; rows carry no timestamps; a `queued_command` attachment is not returned.
- `$.state` without `lasts`: the session's value, held by the host. It survives a hot reload of the mod but not a new process. A `get` made while drawing subscribes the drawing, and a later `set` redraws it.

## Goals / Non-Goals

**Goals:**

- The transcript decides which skills loaded, by whom, how often and with what. The running process's hooks decide which are active, since a skill's grants are the running process's and the person's next message ends them.
- The pill's state, texts and card lines are a pure function of the session value, tested without the engine.
- Drawing makes no `$` call beyond the session value, so no band test needs a new stand-in.

**Non-Goals:**

- Nothing kept with the conversation and nothing in the store: no restore hook, no `state.set` hook, no store key.
- No skill's text, frontmatter or load changed: `skill.prompt` resolves to what `next(e)` resolved to.
- No file path kept: the change that opens a skill's file adds what it needs.
- No timer while nothing loads.

## Decisions

### Layout

```
src/skills/block.ts        the skill.prompt, prompt.submit and Skill tool.call hooks; the timer;
                           the transcript reads; the session value and its write helper
src/skills/transcript.ts   pure: rows -> loads (typed commands, Skill calls), merged by load id
src/skills/view.ts         pure: session value + held page -> hidden, or count, active, card lines
src/skills/format.ts       where a skill comes from, its name without a plugin's prefix, the arguments line
src/skills/icon.ts         the skill icon as SVG, the tint
src/skills/pill.tsx        draws the view as a Pill, its page buttons; arms the timer
src/skills/page.ts         the page the card shows, held by the running process
src/card-pages.ts          the page size, the page line and its turns, shared with src/subagents/view.ts
src/blocks.ts              one more line, after subagentsPill
src/index.ts               registerSkillsBlock
src/testkit.ts             skill rows for the transcript stand-in
types/index.d.ts           the session value `skills`
```

### Place in the band

Last, after the subagents pill. Its width changes as skills load, and last it moves nothing else. The subagents pill keeps its place, now one from the end (the `subagents-block` delta). Alternative: before the subagents pill. Rejected: a load would shift the subagents pill, which already moves as agents start and end.

### The transcript is the record; the hooks know what is active

```
loads read  = the main conversation's skill loads in its transcript, from the session value
active      = the names loaded in the main conversation since the person's latest message
              that started a turn, as this process's hooks saw them
counted     = the names of loads read; while the last read failed, with active added
active shown = active names that count
```

A rewind, a branch and a resume each start a new process that reads the conversation it has, so the count comes out right with no restore code, as for the subagents block. Active needs the turn boundaries, which the transcript does not mark: a person's message that started a turn reads the same in a row as one typed over a running turn and delivered into it, and rows carry no time. The hooks see both exactly (`prompt.submit`'s `turnId`), so active is the running process's, and a new process starts with none (spec: "Active in a new process"). A skill's grants are the running process's too, and the person's next message would end them anyway.

Active names show only once a read finds their load, which keeps out a forked skill's prompt and anything else that is no load of the main conversation. A read is armed a second after each load, so a new skill shows within about a second. While the last read failed, active names count on their own (spec: "Transcript read failure").

Alternatives:
- Active read from the transcript: the loads after the latest row that is the person's message. Rejected: that row cannot be told from one delivered into a running turn, or from a notification or a command's output, without guessing at text forms.
- The hooks alone, with no transcript. Rejected: the count would start empty in every new process and miss a rewind's loads.
- A ledger kept with the conversation (`lasts: "transcript"`). Rejected, as for the subagents block: a contract, a restore check and fork handling for what the transcript already holds.

### Reading the transcript

```
no session value          -> read { last: 4096 }
value with a lastRow      -> read { after: lastRow }
  { deny }                -> read { last: 4096 }, merged by load id
rows -> for each assistant row's Skill toolUses answered with success (not isError, a record
          with success true or commandName): a load by Claude; id the tool_use_id; name
          input.skill, else the record's commandName; arguments input.args
        for each user row holding <command-name>/name</command-name> that loads a skill: a
          load by the person; id the row's uuid; name from the tag; arguments <command-args>
lastRow = the last row's uuid
merge   = by load id, in transcript order; a load already held is not added again
```

Which typed commands load a skill is the probe's to settle. The candidates, in order: the hidden expansion row after the command row, if the read returns hidden rows; else the names `skill.prompt` heard in this process for a typed command (`typedSkills` below). A typed command neither tells is not counted. If hidden rows are not returned, a typed skill cannot be told from a built-in command after a restart: the probe stops there for the person to decide (task 1.1).

Loads are merged by their own id, not by name, so a full read after a `{ deny }` does not count a load twice, and a skill loaded twice counts `×2`. Each tag is parsed alone and each value checked; a row that does not parse changes nothing. A read that rejects, or answers `{ deny }` twice, leaves the loads as they were with `isRead` false, and the next load reads again.

### The session value

```
Skills = {
  loads: SkillLoad[],              in transcript order
  lastRow: string | null,          the uuid of the last row read
  isRead: boolean,                 false after a failed read
  active: string[],                names loaded in the main conversation since the person's
                                   latest message that started a turn
  typedSkills: string[],           typed command names skill.prompt expanded in this process
  origins: Record<name, Origin>    what skill.prompt reported of each skill in this process
}
SkillLoad = { id: string, name: string, by: 'person' | 'claude', args: string | null }
Origin    = { source: string, plugin: string | null }
```

A session value, written without `lasts`, through a helper of its own that says why: it is read again from the transcript in each new process, and what is active is the running process's, so nothing must bring an old one back. The engine never restores it, so it needs no restore check; a hot reload keeps it, so the pill does not blink at each save. The drawing reads it, which subscribes the drawing, and each `set` redraws. Names are kept as loaded, a plugin's prefix included, so two plugins' skills of one name stay apart.

### Hooks

- `prompt.submit`, bare (no other block holds it). For the person's message (`origin.kind` `composer`, `bridge`, or what the desktop app gives, which the probe confirms) with no `turnId`, it empties `active` before calling `next(e)`, with a write of its own value, so a skill the message types is added after the clear whatever the order of events. With `command` set it notes the command's name as typed in flight. If `next(e)` resolves with a `drop`, it puts the earlier `active` back. A message with a `turnId` changes nothing.
- `tool.call` on `{ tool: 'Skill' }`. On the main loop (no `agentId`), once `next(e)` resolves without `deny` or `isError`, it adds `input.skill` to `active` and arms a read at 1 second. A subagent's call changes nothing.
- `skill.prompt`, bare. Passes the event on first and resolves to what `next(e)` resolved to. It notes the skill's `source` and `pluginName` in `origins`. When its skill is the command a person's message typed in flight, it adds the name to `active` and to `typedSkills`, and arms a read at 1 second. A preload or a subagent's load matches neither and only notes the origin.

Everything after `next(e)` is caught, and each hook returns what `next(e)` resolved to. The writes before `next(e)` are the mod's own brief writes, as the band's "Waits only for its own writes" allows; one that fails is caught and the event passes on.

### Redraws and the timer

One module-level one-shot `$.clock.after` timer:

```
no session value                     -> at once (the first read)
a main load (Skill call, typed skill) -> 1 s, once its rows are in the transcript
the person's message starts a turn   -> 1 s, so a load row the last read missed lands
otherwise                            -> none
```

When it fires, it reads the transcript `after` the last row (guarded), sets the session value when that changed it, and the `set` redraws. A hook's own write redraws at once, so `· 1 active` shows as the load happens and the line moves to the top when the read lands. The callback calls a top-level function with `$`, as the validator requires.

### The drawing

```
value = $.state.get(skills)
no value                               -> arm the timer at once; hidden
no loads read, none active, isRead     -> hidden, no other $ call
view = skillsView(value, heldPage())   -> hidden, or the pill and card
```

No list, clock or usage read: the view needs the value alone.

### The view

- Each counted name takes from its loads: `by` and `args` of its latest load, how many loads it has, and its place by its latest load.
- Order: active names first, then the rest, each group by latest load, newest first.
- Line: name without a plugin's prefix; where it comes from (from `origins`, else the prefix's plugin, else left out); `by you` or `by Claude`; `×n` from 2 loads; `● active`. Under it, dim, the arguments' first line cut to 80 characters with `…`, when not empty.
- Where it comes from: `projectSettings` `project`, `userSettings` `user`, `policySettings` `managed`, `plugin` the plugin's name, `built-in` `built-in`, `mcp` `MCP`, `syncedSkills` `claude.ai`, any other word as given.
- Heading: `4 skills · 1 active`, `4 skills`, `1 skill`.
- Width: as wide as the widest line among all counted skills, so it holds as pages turn, with room for the page line's two buttons; at most 100 cells.

### The card's pages

Five skills a page, with the subagents card's page line (`6–10 of 12`) and its `newer` and `older` buttons. The page size, the page line and its turns move into `src/card-pages.ts`, which both views use; `src/subagents/view.ts` keeps exporting what its tests import, and its tests stay unchanged. The page is held by the running process (`src/skills/page.ts`), with the number of loads it last drew: when more loads count, a skill loaded, and the card goes back to its first page (spec: "Page shown"). A new process and a reload start on the first page. Alternative: copy the subagents card's page code. Rejected: two copies of the same arithmetic and texts would drift.

### Pill and icon

Parts: a skill icon drawn for this mod (`alt` `Skills`, since the app drops a drawing without one), the count in bold, and `· 1 active` dim while any is active, as the subagents pill. The tint and the icon's color are tuned by eye in light and dark themes.

## Risks / Trade-offs

- [What the transcript holds of a load, and whether hidden rows come back, is not documented] → The task 1.1 probe comes first. Each tag and record is parsed alone and checked; a row that does not parse changes nothing. If typed skills cannot be told from built-in commands after a restart, the person decides before anything is built.
- [`skill.prompt`'s `skill` may differ from the typed command's name, such as a plugin's prefix] → The probe logs both; the match compares names with and without the prefix.
- [The desktop app may give the person's message an origin other than `composer`] → The probe logs it; the hook accepts the kinds it finds the person's messages carry.
- [A prompt a hook drops after the clear] → The hook puts the earlier `active` back.
- [A forked skill may raise `skill.prompt` in the main loop's hooks] → Active names show only once a read finds a main load of them.
- [A load row lands after the read armed a second on] → The person's next message reads again a second on, and a new process reads everything.
- [A resumed process may still hold a skill's grants] → The probe checks. If it does, the spec's "Active in a new process" is revisited with the person.
- [After a compaction a new process may not see the skills Claude Code re-attached] → Accepted, as for the subagents block: it counts the loads after the compaction (spec: "Compaction, then a restart"). If the probe finds the re-attached skills readable, the spec is revisited with the person.
- [The first read in a long session] → One read of up to 4096 rows per process, from the timer, never while drawing; the subagents block's took at most 6 ms.

## Migration Plan

None beyond loading the mod as before. Nothing is kept with the conversation and nothing goes into the store. To roll back, remove the block's line from `src/blocks.ts` and its `register` line from `src/index.ts`; `src/card-pages.ts` stays with the subagents block.

## Open Questions

- The icon, the tint and the card's width, tuned by eye in the app.

## Findings

To be recorded by task 1.1.
