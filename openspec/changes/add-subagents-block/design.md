# Design

## Context

See proposal.md for why, and specs/subagents-block/spec.md for what the pill shows. The band (`src/band.tsx`) asks each block in `src/blocks.ts` for a pill. Its pills hold no button yet, and a hover card is lines of text (`CardLine`). This change adds `src/subagents/`, drawn last, and the band's first buttons.

The reference mod (`augiefra/claude-mods`, token-weather-usage) ends its band with an agents pill: a robot icon and `2 running · 7`, always shown in the app. Every 10 seconds it reads `$.agent.list()` for the running agents. It counts the thread's agents in a ledger it builds from each subagent `turn.step` (model, effort, tokens, cost at its own price table) and keeps in `$.store` per session for 8 days. It times runs and batches from tool calls with idle and stall timeouts (adapted from agentpane, MIT). Its card splits cost by model and effort, lists running agents with their latest tool, the last batch and what delegating saved. Most of that is out of scope here. This build hands each agent's model, tokens and progress label straight to mods, and the transcript replaces the stored ledger.

These are the API facts this design leans on, from the typings of the build this mod runs on (Claude Code 2.1.335), and from this project's transcripts:

- `$.agent.list()`: `AgentInfo[]`, the session's subagents and teammates, "one entry an agent, until the engine drops its task", a subagent's some time after it ends. Each has `id`, `type`, `description` (the Agent call's few words), `status` (`pending`, `running`, `waiting`, `idle`, `completed`, `failed`, `killed`), `kind` (`local_agent` or `in_process_teammate`), `parentId` (absent when the main loop spawned it), `startTime` (ms), `model`, `contextWindowSize`, `tokenCount` (its latest request's input and all its output, 0 before the first reading), `label` (its latest progress summary, else `description`), `hasRow` (whether the tasks list holds a row for it). A workflow's agents are not listed. It starts empty in every new process.
- `$.session.messages()`: the main conversation's rows (`role`, `text`, `toolUses`, `toolResults`), the newest 4096. A ranged read (`last`, `after`) gives each row a `uuid`, and `{ after: uuid }` reads the rows after it, or `{ deny }` once that row was cleared, rewound or left behind a compaction. A read covers the rows since the last compaction, and "a resume reads none that a compaction left behind". Rows carry no timestamps.
- An Agent `toolUses` entry has `input` (`description`, `subagent_type`, `model`, `effort`), `agentId` (absent when refused before an agent started), `durationMs` (on a finished foreground run) and `result`, the tool's record. A foreground run's record: `status: 'completed'`, `agentType`, `resolvedModel`, `totalDurationMs`, `totalTokens`, `usage`. In transcript `82ad51ab…`, `totalTokens` (64,655) equals the last request's input, cache reads, cache writes and output added up: the agent's final context size. A background launch's record: `status: 'async_launched'`, `agentId`, `description`, `resolvedModel`, no duration or tokens. A remote launch has a `taskId` and no `agentId`.
- A background agent's end reaches the main conversation as a user row whose text holds `<task-notification>` with `<task-id>` (the agent's id), `<status>` (`completed` and, by the engine's statuses, `failed` or `killed`) and `<usage><subagent_tokens>…</subagent_tokens><tool_uses>…</tool_uses><duration_ms>…</duration_ms></usage>` (transcript `a6548be4…`). The same id may notify again after a resume. The text is written for the model; its form is no API.
- `agent.spawn` fires as an agent is about to start: `parentAgentId` (absent from main), `isTeammate`, `workflow`, `fork`, `resume`. An agent's `turn.complete` carries `e.agentId`.
- `$.command.run({ command })` runs a slash command as if the person typed it, "queued and run once the session is idle", with its lines in the transcript. `/tasks` typed in the desktop app's prompt opens its Background tasks panel (seen by the person).
- `$.ui.view({ agentId })` puts that agent's transcript in the main view, as the person's switch from the tasks list does. It acts only in answer to the person's own input, and in an app only from a Button's own `onPress`; otherwise it resolves `{ deny }`, as for an agent the tasks list shows no row for.
- `$.state` without `lasts`: the session's value, held by the host. It survives a hot reload of the mod but not a new process. A `get` made while drawing subscribes the drawing, and a later `set` redraws it.

## Goals / Non-Goals

**Goals:**

- The transcript decides which agents ran; the list adds what the active ones are doing now. No ledger of its own outlives the process.
- The pill's state, texts and card lines are a pure function of the agents read from the transcript, the list and the time, tested without the engine.
- Drawing makes no `$` call beyond the session value until the block has an agent to show, so the other blocks' band tests need no new stand-in.
- Both button candidates built behind one switch in the prototype, so dropping the loser is a deletion.

**Non-Goals:**

- Nothing kept with the conversation and nothing in the store: no restore hook, no `state.set` hook, no store key.
- No cost, effort, tool calls or batches; no terminal drawing; no settings.
- No `session.end` hook: the cache block holds the bare one and the five-hour block one matching every reason, so a third would need yet another matcher for little gain. A pending one-shot timer at most makes one guarded read as the process ends.

## Decisions

### Layout

```
src/subagents/block.ts        the agent.spawn and agent turn.complete hooks; the timer;
                              the transcript reads; the session value and its write helper
src/subagents/transcript.ts   pure: rows -> agents (Agent calls, records, notifications), merge
src/subagents/view.ts         pure: agents + list + now -> hidden, or count, active, card lines
src/subagents/format.ts       time, model name
src/subagents/icon.ts         the robot icon as SVG, the tint
src/subagents/pill.tsx        draws the view as a Pill with its button(s); arms the timer
src/band.tsx                  a pill button and a card line button (see "Buttons in the band")
src/blocks.ts                 one more line, after cachePill
src/testkit.ts                stand-ins for $.agent.list() and $.session.messages()
types/index.d.ts              the session value `subagents`
```

Token counts use the context block's `short` (`src/context/format.ts`), imported as the cache block imports it.

### Place in the band

Last, after the cache pill. Its width changes as agents start and end, and last it moves nothing else. Alternative: first, to be seen earlier. Rejected: every start and end would shift the three pills after it.

### The transcript is the record

```
agents read   = the main conversation's Agent calls, from the session value
listed        = $.agent.list(), kind local_agent, no parentId
counted       = agents read  +  listed entries no Agent call names (a plugin's spawn, a /subtask fork)
active        = counted whose listed status is pending, running or waiting
```

Asked for in exploration: when nothing in the running process knows the agents, read them from the transcript. A rewind, a branch and a resume each start a new process that reads the conversation it has, so they come out right with no restore code. Once a compaction has left the Agent calls behind, a new process no longer finds them. The person accepted that. Within the running process the session value keeps what it read, so a compaction alone loses nothing.

Alternatives:
- A ledger kept with the conversation (`lasts: "transcript"`), seeded from the transcript only when none was restored. Rejected in exploration: it keeps pre-compaction agents through a restart, at the cost of a `$.state` contract, a restore check and the fork handling the other blocks needed.
- The list alone. Rejected: it forgets ended agents and starts empty in each new process.

### Reading the transcript

```
no session value         -> read { last: 4096 }
value with a lastRow     -> read { after: lastRow }
  { deny } (compacted, rewound) -> read { last: 4096 }, merged into the value by agent id
rows -> for each assistant row's Agent toolUses with an agentId:
          id, type (agentType, else subagent_type, else general-purpose), description,
          model (resolvedModel), and from a completed record: end completed,
          took (totalDurationMs), tokens (totalTokens); an error result: end failed
        for each user row whose text holds <task-notification>:
          the agent of its <task-id>: end (completed, failed, killed -> stopped),
          took (<duration_ms>), tokens (<subagent_tokens>), the last notification winning
lastRow = the last row's uuid
```

Notifications are read with a pattern per tag, each value checked (a known status, a non-negative whole number). A notification that does not parse changes nothing, and that agent's line shows what the list or its `turn.complete` gave. An Agent call with no `agentId` (refused) or a `remote_launched` record (no `agentId`) is not counted. A read that rejects or answers `{ deny }` twice is caught: the value stays as it was, or is set empty in a new process, with `isRead` false, and the next agent start or end reads again (spec: "Transcript read failure").

The first read in a process is the one heavy read: up to 4096 rows with every tool's record. Every later read is `after` the last row, a few rows. The probe times the first read in a long session.

### The session value

```
Subagents = {
  agents: SubagentRecord[],   in start order
  lastRow: string | null,     the uuid of the last row read
  isRead: boolean,            false after a failed read in a new process
  hasSpawned: boolean,        a main-conversation spawn was seen in this process
  endedAt: Record<id, ms>     when an agent's turn.complete came, for the time until
}                             the transcript holds the end
SubagentRecord = { id, type, description, model: string | null,
                   end: 'completed' | 'failed' | 'stopped' | null,
                   tookMs: number | null, tokens: number | null }
```

A session value, written without `lasts`, through a helper of its own that says why: it is read again from the transcript in each new process, so nothing must bring an old one back. Since the engine never restores it, it needs no restore check, as the five-hour block's `fiveHour`. CLAUDE.md's layout notes get a line for this third kind: a session value derived from the transcript. It survives a hot reload, so the pill does not blink at each save. The drawing reads it, which subscribes the drawing, and each `set` redraws.

Alternative: a module variable and `$.ui.invalidate`. Rejected: each reload would hide the pill until the read lands, and the five-hour block rejected it for the same reason.

### Hooks

- `agent.spawn`, bare (no other block holds it). Passes the event on first. For a main-conversation spawn (no `parentAgentId`, no `isTeammate`, no `workflow`) it sets `hasSpawned`, and for any spawn it arms the timer at 1 second, so the new agent is drawn once the list holds it.
- `turn.complete` with the matcher `{ agentId: /./ }`: subagent turns only. The context block holds the bare hook. Passes the event on first, notes `endedAt[e.agentId] = now` and arms the timer at once, so the pill drops the agent from the active ones and the next read looks for its record.

Everything after `next(e)` is caught, and each hook returns what `next(e)` resolved to.

### Redraws and the timer

One module-level one-shot `$.clock.after` timer, armed again by each drawing:

```
no session value                          -> at once (the first read)
an agent active, or ended in the list or
  by turn.complete with no end read yet   -> 5 s
otherwise                                 -> none
```

When it fires, it reads the transcript `after` the last row (guarded), sets the session value when that changed it, and calls `$.ui.invalidate("ui.render")`, so the time and context size move every 5 seconds while an agent works. A foreground agent's record and a background agent's notification land in the transcript after its end, so the 5-second reads after an end pick them up. The callback calls a top-level function with `$`, as the validator requires.

5 seconds matches how often the engine samples an agent's `tokenCount`. Alternative: the reference's fixed `$.clock.every(10_000)`. Rejected: it runs while nothing is active, and a one-shot armed by the drawing does not.

### The drawing

```
value = $.state.get(subagents)
no value                                   -> arm the timer at once; hidden
no agents read and not hasSpawned          -> hidden, no other $ call
list = $.agent.list() (rejects -> [])
view = subagentsView(value, list, now)     -> hidden, or the pill and card
arm the timer from the view
```

Reading the value first and returning early keeps every existing band test free of new stand-ins (CLAUDE.md, "Tests").

### The view

- An agent read and listed takes `type`, `startTime`, `model`, `tokenCount`, `contextWindowSize`, `label`, `status` and `hasRow` from the list, and `description` from its Agent call (the list's otherwise).
- Active agents newest first by `startTime`; then ended agents in reverse start order (transcript order, listed-only agents by `startTime`), five of them; then `… N earlier`.
- Time: active, `now - startTime`; ended, `tookMs` from the transcript, else `endedAt - startTime` while listed, else none. Rounded down: `45 s`, `2 min`, `1h 5m`. Prefix by end: `took`, `failed after`, `stopped after`.
- Context: active, `short(tokenCount)` and `round(tokenCount / contextWindowSize * 100)%`, left out while `tokenCount` is 0; ended, `short(tokens)`.
- Model: `claude-<family>-<n>-<m>` -> `Family n.m` (`claude-haiku-5-5` -> `Haiku 5.5`), any bracketed suffix dropped (`[1m]`); anything else as given.
- Label line: active only, when `label` trimmed is not the description; its first line only, cut to 80 characters with `…`, since it is a model's text "line breaks and all".
- An agent the transcript shows starting with no end, not listed: ended, no time.

### The buttons: two candidates, one kept

```
A  pill button   [robot] 7 · 2 active  [tasks]
                 onPress -> $.command.run({ command: 'tasks' })
B  card buttons  > Explore · Haiku 5.5 · 2 min · 38k (19%)   [open]
                 onPress -> $.ui.view({ agentId })   only where hasRow
```

Both are built for the prototype (task 1), behind one constant in `src/subagents/pill.tsx`, and the person picks one in the app. The spec's two requirements, "Background tasks button on the pill" and "Open an agent from the card", stay until then. The one not kept is removed from the spec with `openspec-update-change` and from the code.

What decides it:
- A opens the panel the person already knows, for every agent at once. But `$.command.run` waits until the session is idle, which is when a foreground agent's turn has already ended. The app may also catch `/tasks` before Claude Code sees it, and a mod's run may open nothing. And its lines land in the transcript, which session-band's "Observe only" forbids if the model reads them.
- B goes straight to one agent's details, and adds nothing to the conversation. But its button sits in the hover card, which the pointer must reach without closing it, and only agents the tasks list still shows can be opened.

Both onPress handlers are guarded. A `{ deny }`, a rejection or a refusal shows nothing new, and the prototype logs it.

### Buttons in the band

`Pill` gains an optional `button` (`key`, `label`, `onPress`), drawn after its parts, and `CardLine` an optional `button`, drawn at the end of its line. Each Button has its own `key` (the agent's id for B), as the plugin-authoring reference asks. The card stays a keyed pill's absolutely placed child shown on hover, so the pointer moving from the pill into the card stays within the pill's hover scope. That is the prototype's check 3. No other block's pill changes.

### Pill and icon

Parts: the robot icon (an SVG drawn for this mod after the reference's robot, Apache-2.0, credited in the file and the README; `alt` `Subagents`, since the app drops a drawing without one), the count in bold, and `· 2 active` while any is active. The tint and the icon's color are tuned by eye in light and dark themes, as the other pills' were.

## Risks / Trade-offs

- [`/tasks` run by a mod may wait for an idle session, may not open the panel, and may leave a row the model reads] → Candidate B. The prototype measures each case before the choice.
- [A Button in the hover card may not be pressable: the card may close on the way, or the app may take no press there] → Candidate A, or move B's buttons into the pill. The prototype checks it.
- [`$.ui.view` may not move the desktop app's view] → Candidate A. The prototype checks it.
- [The list may not hold a new agent when `agent.spawn`'s `next` resolves] → The 1-second timer after a spawn, and the 5-second timer once it is drawn. The prototype logs when the list first holds it.
- [How long an ended agent stays listed is not documented] → The transcript holds its end. Until it does, `endedAt` gives the time while listed. The prototype logs when ended agents leave the list.
- [The notification's text may change form] → Each tag is parsed alone, each value checked. A failed parse leaves that agent's line without time or tokens, and the count is unaffected.
- [`<subagent_tokens>` may not be the final context size, as `totalTokens` is] → The prototype compares it with the list's last `tokenCount` for the same agent. If it is a total, background agents' ended lines leave the context size out.
- [What `$.session.messages()` returns right after a compaction, and whether `after` then denies] → The full read and merge by id. The prototype checks both.
- [The first read in a long session may be slow] → It runs from the timer, never while drawing, once per process. The prototype times it.
- [Agents from before a compaction are lost after a restart] → Accepted in exploration.
- [Agents started from the main conversation with no Agent call (plugin spawns, `/subtask` forks) count only while listed] → Accepted: rare, and the transcript holds nothing of them.
- [`label` may never carry a progress summary in the desktop app] → It then equals the description and no label line shows. The prototype logs labels.

## Migration Plan

None beyond loading the mod as before. Nothing is kept with the conversation and nothing goes into the store. To roll back, remove the block's line from `src/blocks.ts` and its hooks from `src/index.ts`; the band's button fields stay unused.

## Open Questions

- The icon, tint and the label line's length, tuned by eye in the app.

## Findings

To be filled from the task 1 prototype.
