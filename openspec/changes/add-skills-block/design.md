# Design

## Context

See proposal.md for why, and specs/skills-block/spec.md for what the pill shows. The band (`src/band.tsx`) asks each block in `src/blocks.ts` for a pill. The subagents block (`src/subagents/`) is the model here: the main conversation's transcript read through Claude Code into a session value, a one-shot timer that reads on, and a hover card of five lines a page with `newer` and `older` buttons. This change adds `src/skills/`, drawn last.

These are the facts this design leans on. They come from the typings of the build this mod runs on (Claude Code 2.1.335), Claude Code's skills documentation, and this project's transcripts on disk. The task 1.1 probe settled what `$.session.messages()` returns of those transcripts (Findings).

- `skill.prompt` fires when the engine expands a skill's prompt for the model: typed as `/name`, run by the Skill tool, or preloaded into a subagent. Its input: `skill` (the name), `text`, `frontmatter`, `source` (`userSettings`, `projectSettings`, `policySettings`, `plugin`, `built-in`, `mcp`, `syncedSkills`, open to new words), `pluginName`, `path` (the SKILL.md or command `.md`, absent with no file). It carries no agent id, so it cannot tell the main conversation's load from a subagent's. `next(e)` resolves to `{ text }`. A prompt command's `.md` file raises it too.
- `prompt.submit` fires as a prompt enters. `origin.kind` says who sent it (`composer` for the person's Enter, `bridge` through Remote Control, `sdk` from an SDK host, `task-notification`, `peer`, `scheduled-trigger` and others). `turnId` is absent for a prompt that starts its own turn from an idle session; a prompt typed over a running turn or delivered into it carries that turn's id. `command` (`name`, `args`) is set for a slash command. `next(e)` resolves once the prompt entered and its turn started; a skill typed as `/name` is rendered before then (a `{ drop }` stops it "before it is rendered").
- `tool.call` carries `tool`, the tool's arguments and the loop's `agentId`, absent on the main loop. It resolves to `{ result, text, isError? }` or `{ deny }`.
- The transcripts on disk: a typed skill leaves a user row `<command-message>name</command-message>`, `<command-name>/name</command-name>`, `<command-args>…</command-args>`, then a hidden row (`isMeta`) whose text opens `Base directory for this skill: <folder>` and holds the skill's text. A Skill call leaves the assistant's `Skill` tool use with `input` `{ skill, args }`, a result whose record is `{ success: true, commandName, allowedTools }` and text `Launching skill: <name>`, then the same hidden row. A built-in command that runs locally leaves its tags the other way round, `<command-name>` first. The read returns neither hidden row (Findings).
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
src/skills/format.ts       where a skill comes from, in the card's words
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
counted     = the names of loads read; while the last read failed, with the names this
              process saw load added
active shown = active names that count
```

A rewind, a branch and a resume each start a new process that reads the conversation it has, so the count comes out right with no restore code, as for the subagents block. Active needs the turn boundaries, which the transcript does not mark: a person's message that started a turn reads the same in a row as one typed over a running turn and delivered into it, and rows carry no time. The hooks see both exactly (`prompt.submit`'s `turnId`), so active is the running process's, and a new process starts with none (spec: "Active in a new process"). A skill's grants are the running process's too, and the person's next message would end them anyway.

Active names show only once a read finds their load, which keeps out a forked skill's prompt and anything else that is no load of the main conversation. A read is armed a second after each load, so a new skill shows within about a second. While the last read failed, the names this process saw load count on their own (`seen`, spec: "Transcript read failure"), active or not; a read that works forgets those it found.

Alternatives:
- Active read from the transcript: the loads after the latest row that is the person's message. Rejected: that row cannot be told from one delivered into a running turn, or from a notification or a command's output, without guessing at text forms.
- The hooks alone, with no transcript. Rejected: the count would start empty in every new process and miss a rewind's loads.
- A ledger kept with the conversation (`lasts: "transcript"`). Rejected, as for the subagents block: a contract, a restore check and fork handling for what the transcript already holds.

### Reading the transcript

```
no session value          -> read { last: 4096 }
value with a lastRow      -> read { after: lastRow }
  { deny }                -> read { last: 4096 }, merged by load id
rows -> for each assistant row's Skill toolUses:
          answered with success (not isError; a record with success true and a commandName,
            and no status 'forked'): a load; id the tool_use_id; name input.skill, else the
            record's commandName
          not answered yet: held as pending (id, name)
          answered otherwise (an error, a refusal, forked): nothing
        for each user row's toolResults answering a pending call: by the same test, a load
          from the pending call, or nothing; either way the call is no longer pending
        for each user row whose text opens <command-message>NAME</command-message>, then
          <command-name>/NAME</command-name>: a load; id the row's uuid; name NAME
lastRow = the last row's uuid
merge   = by load id, in transcript order; a load already held is not added again
```

A typed skill is told by its command row's form (Findings): a skill or prompt command writes `<command-message>` first, a built-in that runs locally (`/compact`, `/model`) writes `<command-name>` first, and a typed skill that runs as a fork or refuses to run leaves a plain `/name` row. So neither of those last two counts. The hidden expansion row would have been a firmer sign, but the read does not return it. The person chose the row's form over counting only what this process's `skill.prompt` reported, which would lose every typed skill at a restart, a resume, a rewind or a branch. It rests on a text form Claude Code does not document: both tags must name the same skill, and a row of any other form counts nothing. Should the form change, typed skills stop counting while Claude's Skill calls still count.

A Skill call's row can be read before the call is answered (Findings). The call is held as pending, and the user row carrying its answer completes it, so a read that falls between the two still counts the load, once. A full read finds both the answered call and its answer row, and only the first counts. A pending call that never gets an answer row stays pending and counts nothing.

Loads are merged by their own id, not by name, so a full read after a `{ deny }` does not count a load twice, and a skill loaded twice counts `×2`. Each tag is parsed alone and each value checked; a row that does not parse changes nothing. A read that rejects, or answers `{ deny }` twice, leaves the loads as they were with `isRead` false, and the next load reads again.

### The session value

```
Skills = {
  loads: SkillLoad[],              in transcript order
  pending: PendingCall[],          Skill calls read before their answer
  lastRow: string | null,          the uuid of the last row read
  isRead: boolean,                 false after a failed read
  active: string[],                names loaded in the main conversation since the person's
                                   latest message that started a turn
  seen: string[],                  names this process saw load since a read found them
  origins: Record<name, Origin>    what skill.prompt reported of each skill in this process
}
SkillLoad   = { id: string, name: string }
PendingCall = { id: string, name: string }
Origin      = { source: string, plugin: string | null }
```

A session value, written without `lasts`, through a helper of its own that says why: it is read again from the transcript in each new process, and what is active is the running process's, so nothing must bring an old one back. The engine never restores it, so it needs no restore check; a hot reload keeps it, so the pill does not blink at each save. The drawing reads it, which subscribes the drawing, and each `set` redraws. Names are kept as loaded, a plugin's prefix included, so two plugins' skills of one name stay apart.

The command a person's message types is held only by the running process, in a module variable, from `prompt.submit` until its `next` resolves. A typed skill's `skill.prompt` comes within that window (Findings).

### Hooks

- `prompt.submit`, bare (no other block holds it). The person's message is `origin.kind` `composer` (the desktop app's and the terminal's Enter) or `bridge` (Remote Control), with no `turnId`. For one of those, the hook empties `active` before calling `next(e)`, with a write of its own value, so a skill the message types is added after the clear. With `command` set, it holds the command's name as typed in flight until `next(e)` resolves. If `next(e)` resolves with a `drop`, or rejects, it puts the earlier `active` back; a rejection passes on. Nothing else changes `active`: a message with a `turnId` (typed over a running turn), a background agent's notice (`task-notification`), or any other origin. `/model` and `/compact` raise no `prompt.submit` (Findings).
- `tool.call` on `{ tool: 'Skill' }`. On the main loop (no `agentId`), once `next(e)` resolves without `deny` or `isError`, and with a record that does not say `status: 'forked'`, it adds `input.skill` to `active` and arms a read at 1 second. A subagent's call and a forked call change nothing.
- `skill.prompt`, bare. Passes the event on first and resolves to what `next(e)` resolved to. It notes the skill's `source` and `pluginName` in `origins`. When its skill is the command typed in flight, it adds the name to `active` and arms a read at 1 second. Names are compared as they are: the typed command, `skill.prompt`'s `skill`, the Skill call's `input.skill` and its record's `commandName` were the same string, a plugin's prefix included (Findings). Some loads raise `skill.prompt` with no command typed in flight: a typed skill that runs as a fork (it raises no `prompt.submit`), a subagent's Skill call, and a preload. Each of those only notes the origin.

Everything after `next(e)` is caught, and each hook returns what `next(e)` resolved to. The writes before `next(e)` are the mod's own brief writes, as the band's "Waits only for its own writes" allows; one that fails is caught and the event passes on.

### Redraws and the timer

One module-level one-shot `$.clock.after` timer:

```
no session value                     -> at once (the first read)
a main load (Skill call, typed skill) -> 1 s, once its rows are in the transcript
the person's message starts a turn   -> 1 s, so a load row the last read missed lands
a read that leaves a call pending    -> 1 s more, at most five reads in a row
otherwise                            -> none
```

A Skill call's answer row came 0.8 to 1 second after `tool.call` resolved (Findings), so the read a second on usually finds it. When it does not, the read leaves the call pending and arms the next. The count of reads in a row is the running process's and starts again at each hook's read.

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

- Each counted name takes from its loads how many it has, and its place by its latest load.
- Order: active names first, then the rest, each group by latest load, newest first.
- Line: the name as loaded, a plugin's prefix included; where it comes from (from `origins`, else left out); `×n` from 2 loads; `● active`. Nothing under it.
- Where it comes from: `projectSettings` `project`, `userSettings` `user`, `policySettings` `managed`, `mcp` `MCP`, `syncedSkills` `claude.ai`, any other word as given; nothing for `plugin`, whose name carries its prefix, or for `built-in`.
- The walk-through (task 7.2) took out two parts of the first line. Who loaded a skill (`by you`, `by Claude`) misled: when the person names several skills in one message, Claude Code types the first and hands the rest to it as arguments, and Claude then invokes those, so the transcript says Claude loaded skills the person named. Nothing in the rows tells the two apart without reading the message's text. The arguments under the line repeated the message, with nothing to act on. A plugin's skill now keeps its prefix in its name instead of a word for its plugin, and a built-in skill shows no word.
- Heading: `4 skills · 1 active`, `4 skills`, `1 skill`.
- Width: as wide as the widest line among all counted skills, so it holds as pages turn, with room for the page line's two buttons; at most 100 cells.

### The card's pages

Five skills a page, with the subagents card's page line (`6–10 of 12`) and its `newer` and `older` buttons. The page size, the page line and its turns move into `src/card-pages.ts`, which both views use; `src/subagents/view.ts` keeps exporting what its tests import, and its tests stay unchanged. The page is held by the running process (`src/skills/page.ts`), with the number of loads it last drew: when more loads count, a skill loaded, and the card goes back to its first page (spec: "Page shown"). A new process and a reload start on the first page. Alternative: copy the subagents card's page code. Rejected: two copies of the same arithmetic and texts would drift.

### Pill and icon

Parts: a skill icon drawn for this mod (`alt` `Skills`, since the app drops a drawing without one), the count in bold, and `· 1 active` dim while any is active, as the subagents pill. The tint and the icon's color are tuned by eye in light and dark themes.

## Risks / Trade-offs

- [The read does not return the hidden expansion row, so a typed skill is told by its command row's text form, which Claude Code does not document] → The person chose this (task 1.1). Each tag is parsed alone and checked, both must name the same skill, and a row of any other form counts nothing. If the form changes, typed skills stop counting until the mod follows it, while Claude's Skill calls still count.
- [`skill.prompt`'s `skill` might differ from the typed command's name] → The probe found the same string everywhere, a plugin's prefix included, so names are compared as they are.
- [The desktop app might give the person's message an origin other than `composer`] → It gives `composer`; the hook takes `composer` and `bridge`.
- [A prompt a hook drops after the clear] → The hook puts the earlier `active` back.
- [A forked skill raises `skill.prompt` in the main loop's hooks, typed or called (confirmed)] → A typed fork raises no `prompt.submit`, so no command is typed in flight. The `tool.call` hook skips a record that says `status: 'forked'`. And active names show only once a read finds a main load of them.
- [A Skill call's row is read before its answer (confirmed)] → The call is held as pending until its answer row is read, with up to five reads a second apart. A typed skill's row is in by the time its turn starts. The person's next message and a new process read again anyway.
- [A resumed process might still hold a skill's grants] → It does not: the first message after a resume asked for the command the grant had covered.
- [After a compaction a new process does not see the skills loaded before it (confirmed)] → Accepted, as for the subagents block: it counts the loads after the compaction (spec: "Compaction, then a restart"). The summary names them in prose only, and nothing re-attached is returned.
- [The first read in a new process] → It took about 100 ms even for a few rows. It is one read of up to 4096 rows per process, made from the timer, never while drawing.

## Migration Plan

None beyond loading the mod as before. Nothing is kept with the conversation and nothing goes into the store. To roll back, remove the block's line from `src/blocks.ts` and its `register` line from `src/index.ts`; `src/card-pages.ts` stays with the subagents block.

## Open Questions

- The icon, the tint and the card's width, tuned by eye in the app.

## Findings

From the task 1.1 probe, run in the desktop app on 8 December 2026 from 15:13 to 15:29 UTC (Claude Code 2.1.335, Windows, permission mode `default`). In every session, the probe logged each `prompt.submit`, `command.run`, `turn.start`, Skill `tool.call`, `skill.prompt`, `agent.spawn`, main `turn.complete` and `session.compact`. After each one it read the newest 50 rows, and again a second after each prompt, Skill call and `skill.prompt`. At each load it made a full read and timed it. The steps ran in a new session in this project:
- a project skill typed with arguments, a user skill typed, and a plugin skill typed (`/hookify:help`);
- a plugin skill Claude invoked (`plugin-dev:plugin-structure`), a built-in skill typed (`/keybindings-help`) and one Claude invoked (`claude-api`);
- the user skill invoked again by Claude with arguments, a prompt command from `~/.claude/commands`, and `/model` typed twice;
- a `context: fork` skill typed and invoked by Claude, a subagent that invoked a skill, and an agent whose definition preloads one;
- a skill granting `Bash(node -e:*)` with a message typed while its command ran, then the same command asked for in the next turn;
- a background agent that woke the idle session, and the grant skill again followed by an app quit and a resume;
- a rewind, a branch, `/compact` in the branch, and a branch from just after that compaction.

The reads of four sessions that were open when the probe loaded, and a scan of 257 transcripts on disk across this computer's projects, add to it. In all, 9 processes.

The rows:

- `$.session.messages()` never returned the hidden row that follows a typed skill or a Skill call, the one whose text opens `Base directory for this skill:`. It is on disk (`isMeta`, its parent the command row or the call), in the probe session and in the four open sessions alike.
- A typed skill or prompt command leaves one user row: `<command-message>NAME</command-message>\n<command-name>/NAME</command-name>`, then `\n<command-args>ARGS</command-args>` when arguments were given (`/probe-project hello there`, `/probe-command abc`). A plugin's skill has its prefix in both tags (`hookify:help`).
- A built-in command that runs locally leaves the tags the other way round, indented: `<command-name>/model</command-name>\n            <command-message>model</command-message>\n            <command-args>…</command-args>`. A user row `<local-command-stdout>…</local-command-stdout>` follows it (`/model`, `/compact`).
- The 257-transcript scan held without exception. Every skill and prompt command typed opened `<command-message>` and had a hidden expansion row after it. That includes the built-in ones (`/code-review`, `/init`, `/review`, `/doctor`, `/deep-research`), plugin ones (`/codex:review`, `/skill-creator:skill-creator`), project ones and user ones. A built-in skill's expansion has no `Base directory` line. Every local command opened `<command-name>`, followed by a `<local-command-stdout>` row or a system row: `agents`, `compact`, `config`, `context`, `effort`, `exit`, `instructions`, `login`, `model`, `plugin`, `recap`, `reload-skills`, `remote-env`, `session-details`, `skill-doctor`.
- A typed skill that runs as a fork left a plain user row, `/probe-fork`. So did a typed skill that refused to run (`/keybindings-help`: "This skill can only be invoked by Claude"). Each one's output went to a system row, which the read does not return.
- A Skill call leaves an assistant row with a `Skill` tool use and `input` `{ skill, args? }`. It can be read before the call is answered, with no `result`. Once answered, the use carries `result` `{ success: true, commandName, allowedTools? }` and `text` `Launching skill: NAME`, and a user row follows whose `toolResults` carry the same record. In the read made as `tool.call`'s `next` resolved, the answer was not in yet; reads 0.8 to 1 second later had it.
- A forked Skill call's record is `{ success: true, commandName, status: 'forked', agentId, result }`, with text `Skill "probe-fork" completed (forked execution).…`.
- A subagent's Skill call and a preload leave no row in the main conversation. A message typed during a turn was not returned, as the subagents block found for queued commands. A background agent's notice came back as a `<task-notification>` user row.

The events:

- A typed skill raises, in order: `command.run`, then `prompt.submit` with `origin.kind` `composer`, no `turnId`, `command` `{ name, args }` and `wait` false. Then comes `skill.prompt`, whose `skill` is the typed name, then `command.run`'s `next` resolves, then `turn.start`, then `prompt.submit`'s `next` resolves. Its command row can be read from that point.
- A Skill call on the main loop raises `tool.call` with no `agentId`, then `skill.prompt` whose `skill` is `input.skill`, prefix included (`plugin-dev:plugin-structure`). Then `tool.call` resolves `{ result, text }` with the record above. The typed name, `command.run`'s `command`, `skill.prompt`'s `skill`, `input.skill` and `commandName` were the same string in every case.
- A typed forked skill raises `command.run`, then `skill.prompt` in the main loop's hooks with no agent id, then the fork's `turn.start` and `turn.complete` with its `agentId`. `command.run` then resolves `{ text }` with the fork's answer. There is no `prompt.submit` and no main turn.
- A forked Skill call raises `tool.call`, then `skill.prompt`, then the fork's turn, then `tool.call` resolves with `status: 'forked'`.
- A subagent's Skill call raises `tool.call` with its `agentId`, then `skill.prompt` with nothing to tell it from a main load. A preload raises `skill.prompt` right after the subagent's `turn.start`, with no `tool.call`.
- `skill.prompt`'s `source` was `projectSettings` for the project skill and `userSettings` for the user skill and for the `~/.claude/commands` command. It was `plugin` with `pluginName` for the plugin's command and skill, and `built-in` for `claude-api`, with no `path` and frontmatter `{}`. `path` named the SKILL.md or the command's `.md`; plugins' files sit under the app's own folder (`AppData\Roaming\Claude\rpm\…`).
- The desktop app gives the person's message `origin.kind` `composer`. A message typed while idle has no `turnId`; one typed over a running turn carries that turn's `turnId`. A background agent's notice that woke the idle session came as `task-notification` with no `turnId`. After a branch, the person's first message came as `composer` with no `turnId`, with a system-reminder block the app put before their text ("The user forked this session from another session").
- `/model` typed raised no `prompt.submit` and no turn, and the probe's `command.run` hook on `/./` did not hear it. `/compact` raised `command.run` and `session.compact` (`manual`), but no `prompt.submit` and no turn.

Grants:

- `/probe-grant`'s node command ran without asking: the transcript records it as `permissionDecision` `{ decision: 'accept', source: 'config' }`. The person's next message, after that turn ended, asked for the same command, and it asked (`source: 'user_temporary'`, `reasonCode: 'bashMiss:no-rule-match'`).
- After `/probe-grant` again, an app quit and a resume, the first message's same command asked too. A resume does not keep a skill's grant.

New processes:

- The resume read the whole conversation, 63 rows, with every command row and Skill call. The rewind to the prompt command's message read the 20 rows before it, and the branch from `/keybindings-help` read the 11 before it.
- After `/compact`, the running process still read the earlier rows: the summary, the `/compact` row and its output were added to them. The branch from just after the compaction read 4 rows: the summary, one assistant row, the `/compact` row and its output. None of them was a load from before the compaction. The summary names those skills in prose only, and no row after this manual compaction re-attached a skill's text. Its attachments (the skill listing, the environment, the model) are not returned.
- The first read in a new process took 99 to 114 ms (4 to 63 rows). In the four sessions open when the probe loaded it took 5 to 22 ms (219 to 565 rows). Every later read of 50 rows took 1 to 28 ms.
