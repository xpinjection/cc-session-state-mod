# Design

## Context

See proposal.md for why, and specs/subagents-block/spec.md for what the pill shows. The band (`src/band.tsx`) asks each block in `src/blocks.ts` for a pill. Its pills hold no button yet, and a hover card is lines of text (`CardLine`). This change adds `src/subagents/`, drawn last, and the band's first buttons, on the hover card's lines.

The reference mod (`augiefra/claude-mods`, token-weather-usage) ends its band with an agents pill: a robot icon and `2 running · 7`, always shown in the app. Every 10 seconds it reads `$.agent.list()` for the running agents. It counts the thread's agents in a ledger it builds from each subagent `turn.step` (model, effort, tokens, cost at its own price table) and keeps in `$.store` per session for 8 days. It times runs and batches from tool calls with idle and stall timeouts (adapted from agentpane, MIT). Its card splits cost by model and effort, lists running agents with their latest tool, the last batch and what delegating saved. Most of that is out of scope here. This build hands each agent's model, tokens and progress label straight to mods, and the transcript replaces the stored ledger.

These are the API facts this design leans on, from the typings of the build this mod runs on (Claude Code 2.1.335), and from this project's transcripts:

- `$.agent.list()`: `AgentInfo[]`, the session's subagents and teammates, "one entry an agent, until the engine drops its task", a subagent's some time after it ends. Each has `id`, `type`, `description` (the Agent call's few words), `status` (`pending`, `running`, `waiting`, `idle`, `completed`, `failed`, `killed`), `kind` (`local_agent` or `in_process_teammate`), `parentId` (absent when the main loop spawned it), `startTime` (ms), `model`, `contextWindowSize`, `tokenCount` (its latest request's input and all its output, 0 before the first reading), `label` (its latest progress summary, else `description`), `hasRow` (whether the tasks list holds a row for it). A workflow's agents are not listed. It starts empty in every new process.
- `$.session.messages()`: the main conversation's rows (`role`, `text`, `toolUses`, `toolResults`), the newest 4096. A ranged read (`last`, `after`) gives each row a `uuid`, and `{ after: uuid }` reads the rows after it, or `{ deny }` once that row was cleared, rewound or left behind a compaction. A read covers the rows since the last compaction, and "a resume reads none that a compaction left behind". Seen in the app (Findings): a new process reads from the compaction's summary on, while the running process still reads the earlier rows and anchors an `after` on them. Rows carry no timestamps.
- An Agent `toolUses` entry has `input` (`description`, `subagent_type`, `model`, `effort`), `agentId` (absent when refused before an agent started), `durationMs` (on a finished foreground run) and `result`, the tool's record. A foreground run's record: `status: 'completed'`, `agentType`, `resolvedModel`, `totalDurationMs`, `totalTokens`, `usage`. In transcript `82ad51ab…`, `totalTokens` (64,655) equals the last request's input, cache reads, cache writes and output added up: the agent's final context size. A background launch's record: `status: 'async_launched'`, `agentId`, `description`, `resolvedModel`, no duration or tokens. A remote launch has a `taskId` and no `agentId`. In the desktop app every agent the main conversation starts runs in the background, so its record is the launch's (Findings).
- A background agent's end reaches the main conversation as a user row whose text holds `<task-notification>` with `<task-id>` (the agent's id), `<status>` (`completed` and, by the engine's statuses, `failed` or `killed`) and `<usage><subagent_tokens>…</subagent_tokens><tool_uses>…</tool_uses><duration_ms>…</duration_ms></usage>` (transcript `a6548be4…`). The same id may notify again after a resume. The text is written for the model; its form is no API. Seen in the app (Findings): only an end that comes while the main conversation is idle becomes such a row; one that comes during a main turn is stored as a `queued_command` attachment, which the read does not return. `<subagent_tokens>` is the agent's last `tokenCount`.
- `agent.spawn` fires as an agent is about to start: `parentAgentId` (absent from main), `isTeammate`, `workflow`, `fork`, `resume`. An agent's `turn.complete` carries `e.agentId`.
- `$.ui.view({ agentId })` puts that agent's transcript in the main view, as the person's switch from the tasks list does. It acts only in answer to the person's own input, and in an app only from a Button's own `onPress`; otherwise it resolves `{ deny }`, as for an agent the tasks list shows no row for. Seen in the app (Findings): pressed in the hover card, it resolved `{}` at once and the app showed the agent in its Background tasks panel, for any agent the running process started, listed or not; for an agent from an earlier process it answered `{ deny: 'no agent under that id' }`.
- `/tasks` is the desktop app's own command: typed in its prompt it opens the Background tasks panel, but Claude Code has no such command, and `$.command.run({ command: 'tasks' })` rejects (Findings).
- `$.state` without `lasts`: the session's value, held by the host. It survives a hot reload of the mod but not a new process. A `get` made while drawing subscribes the drawing, and a later `set` redraws it.

## Goals / Non-Goals

**Goals:**

- The transcript decides which agents ran; the list adds what the active ones are doing now, and what it last showed of an ended one fills in an end the transcript does not hold. No ledger of its own outlives the process.
- The pill's state, texts and card lines are a pure function of the agents read from the transcript, the list and the time, tested without the engine.
- Drawing makes no `$` call beyond the session value until the block has an agent to show, so the other blocks' band tests need no new stand-in.

**Non-Goals:**

- Nothing kept with the conversation and nothing in the store: no restore hook, no `state.set` hook, no store key.
- No cost, effort, tool calls or batches; no terminal drawing; no settings.
- No `session.end` hook: the cache block holds the bare one and the five-hour block one matching every reason, so a third would need yet another matcher for little gain. A pending one-shot timer at most makes one guarded read as the process ends.

## Decisions

### Layout

```
src/subagents/block.ts        the agent.spawn and agent turn.complete hooks; the timer;
                              the transcript reads; the session value and its write helper
src/subagents/transcript.ts   pure: rows -> agents (Agent calls, records, notifications), merge,
                              the list's ended agents folded in
src/subagents/view.ts         pure: agents + list + now -> hidden, or count, active, card lines
src/subagents/format.ts       time, model name
src/subagents/icon.ts         the robot icon as SVG, the tint
src/subagents/pill.tsx        draws the view as a Pill, its card lines' open buttons; arms the timer
src/band.tsx                  a card line button (see "Buttons in the band")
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

Asked for in exploration: when nothing in the running process knows the agents, read them from the transcript. A rewind, a branch and a resume each start a new process that reads the conversation it has, so they come out right with no restore code. Once a compaction has left the Agent calls behind, a new process no longer finds them. The person accepted that. Within the running process the session value keeps what it read, so a compaction alone loses nothing (and the running process still reads the earlier rows anyway, Findings).

The transcript does not always hold an agent's end: a notification that comes during a main turn is not readable (Findings). So while the list shows an agent ended, its figures are folded into the session value, and they stay once the list drops it, about 30 seconds later. Chosen by the person after the prototype. They last for the process only, so after a restart such an agent's line shows no time (spec: "End not known"). Alternative: show what the transcript holds alone. Rejected: an agent that ended mid-turn would lose its time and context size once unlisted.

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
merge    = by agent id: what the rows give wins, but end, took and tokens the rows
           do not give stay as the value held them
fold     = for each record whose agent the list shows as completed, failed or killed:
             end (killed -> stopped), took (endedAt - startTime, else as held),
             tokens (tokenCount above 0, else as held)
```

The fold and a notification give the same figures (Findings: `<subagent_tokens>` is the last `tokenCount`, `<duration_ms>` within 20 ms of the turn's), so whichever came last stands. Notifications are read with a pattern per tag, each value checked (a known status, a non-negative whole number). A notification that does not parse changes nothing, and that agent's line shows what the list gave. An Agent call with no `agentId` (refused) or a `remote_launched` record (no `agentId`) is not counted. A read that rejects or answers `{ deny }` twice is caught: the value stays as it was, or is set empty in a new process, with `isRead` false, and the next agent start or end reads again (spec: "Transcript read failure").

The first read in a process is the one heavy read: up to 4096 rows with every tool's record. Every later read is `after` the last row, a few rows. The probe's longest first read took 6 ms (275 rows).

### The session value

```
Subagents = {
  agents: SubagentRecord[],   in start order
  lastRow: string | null,     the uuid of the last row read
  isRead: boolean,            false after a failed read in a new process
  hasSpawned: boolean,        a main-conversation spawn was seen in this process
  endedAt: Record<id, ms>,    when an agent's turn.complete came, for its time
  startedIds: string[]        the agents this process started or saw listed: the ones
}                             `$.ui.view` can open
SubagentRecord = { id, type, description, model: string | null,
                   end: 'completed' | 'failed' | 'stopped' | null,
                   tookMs: number | null, tokens: number | null }
```

A session value, written without `lasts`, through a helper of its own that says why: it is read again from the transcript in each new process, so nothing must bring an old one back. Since the engine never restores it, it needs no restore check, as the five-hour block's `fiveHour`. CLAUDE.md's layout notes get a line for this third kind: a session value derived from the transcript. It survives a hot reload, so the pill does not blink at each save. The drawing reads it, which subscribes the drawing, and each `set` redraws.

Alternative: a module variable and `$.ui.invalidate`. Rejected: each reload would hide the pill until the read lands, and the five-hour block rejected it for the same reason.

### Hooks

- `agent.spawn`, bare (no other block holds it). Passes the event on first. For a main-conversation spawn (no `parentAgentId`, no `isTeammate`, no `workflow`) it sets `hasSpawned`, and for any spawn it arms the timer at 1 second, so the new agent is drawn once the list holds it.
- `turn.complete` with the matcher `{ agentId: /./ }`: subagent turns only. The context block holds the bare hook. Passes the event on first, notes `endedAt[e.agentId] = now` and arms the timer at once, so the pill drops the agent from the active ones and the timer folds in its listed figures and reads the transcript for its end.

Everything after `next(e)` is caught, and each hook returns what `next(e)` resolved to.

### Redraws and the timer

One module-level one-shot `$.clock.after` timer, armed again by each drawing:

```
no session value                          -> at once (the first read)
an agent active, or ended in the list or
  by turn.complete with no end held yet   -> 5 s
otherwise                                 -> none
```

When it fires, it reads the transcript `after` the last row (guarded), folds in the list's ended agents (the list read guarded too), sets the session value when that changed it, and calls `$.ui.invalidate("ui.render")`, so the time and context size move every 5 seconds while an agent works. An agent's `turn.complete` arms it at once, while the list still shows the agent with its final `tokenCount`, so the fold lands before the list drops it. A foreground agent's record and a background agent's notification land in the transcript after its end, and the reads that follow pick them up. The callback calls a top-level function with `$`, as the validator requires.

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
- Time: active, `now - startTime`; ended, `tookMs` (from the transcript or the fold), else `endedAt - startTime` while listed, else none. Rounded down: `45 s`, `2 min`, `1h 5m`. Prefix by end: `took`, `failed after`, `stopped after`.
- Context: active, `short(tokenCount)` and `round(tokenCount / contextWindowSize * 100)%`, left out while `tokenCount` is 0; ended, `short(tokens)`.
- Model: `claude-<family>-<n>-<m>` -> `Family n.m` (`claude-haiku-5-5` -> `Haiku 5.5`), any bracketed suffix dropped (`[1m]`); anything else as given.
- Label line: active only, when `label` trimmed is not the description; its first line only, cut to 80 characters with `…`, since it is a model's text "line breaks and all".
- An agent the transcript shows starting with no end, not listed, and not folded: ended, no time.

### The button: open an agent from its card line

```
card line   > Explore · Haiku 5.5 · 2 min · 38k   [open]
              onPress -> $.ui.view({ agentId })   only for an agent this process started
```

Kept by the person after the prototype (task 1.1), in which both candidates were built. It goes straight to one agent's details: pressed in the hover card, `$.ui.view` resolved `{}` at once and the app showed the agent in its Background tasks panel, for a running agent and for ended ones, listed or not. It adds nothing to the conversation.

Which lines get it: every agent the running process started. Claude Code still opens such an agent minutes after the list dropped it, and refuses one an earlier process started (Findings, the walk-through). So the session value keeps `startedIds`: each main-conversation spawn's `agentId` as `agent.spawn` resolves, and each main-conversation agent the list shows when the timer runs. It lasts for the process, as the rest of the value, so after a restart, a resume, a rewind or a branch the agents read from the transcript have no button. Chosen by the person after the walk-through. Alternatives: the button only while the list shows the agent with a row, as first planned. Rejected: the button went away about 30 seconds after an agent ended, while Claude Code could still open it. A button on every line. Rejected: on an earlier process's agents it would do nothing.

Alternative: a button on the pill running `$.command.run({ command: 'tasks' })` to open the Background tasks panel. Rejected: `/tasks` is the desktop app's own command, Claude Code has none, and every press rejected with `no command named /tasks in this session` (Findings). Even working, it would have waited for an idle session and left lines in the transcript.

The onPress handler is guarded: a `{ deny }` or a rejection shows nothing new.

### Buttons in the band

`CardLine` gains an optional `button` (`key`, `label`, `onPress`), drawn small and dim at the end of its line. Each Button has its own `key` (`open:<agent id>`), as the plugin-authoring reference asks. The card stays a keyed pill's absolutely placed child shown on hover, so the pointer moving from the pill into the card stays within the pill's hover scope; the prototype showed the pointer reaches the card's buttons. `Pill` gains no button, and no other block's pill changes.

### Pill and icon

Parts: the robot icon (an SVG drawn for this mod, as the reference's agents pill shows a robot, Apache-2.0, credited in the file, NOTICE and the README; `alt` `Subagents`, since the app drops a drawing without one), the count in bold, and `· 2 active` while any is active. The tint and the icon's color are tuned by eye in light and dark themes, as the other pills' were.

## Risks / Trade-offs

- [A background agent's end reaches the readable transcript only when it ends while the main conversation is idle (Findings)] → The fold keeps what the list last showed of it for the process. After a restart such an agent's line shows no time or context size.
- [The list may drop an ended agent before the fold reads it] → An agent's `turn.complete` arms the timer at once, and the list kept ended agents for 30 seconds to minutes (Findings). A nested agent left at once, but it does not count.
- [In the desktop app every agent runs in the background, so no foreground record was seen live] → The foreground record's reading stays, for other surfaces, tested with the shape of transcript `82ad51ab…`.
- [The notification's text may change form] → Each tag is parsed alone, each value checked. A failed parse changes nothing: the fold still gives that agent's figures while the process runs, and the count is unaffected.
- [`$.ui.view` may refuse an agent `startedIds` names, in a build that forgets agents sooner] → The press is guarded and shows nothing new.
- [What `$.session.messages()` returns after a compaction] → Findings: the running process still reads the earlier rows and anchors `after` on them; a new process reads from the summary. The full read and merge by id cover a `{ deny }` all the same.
- [The first read in a long session may be slow] → Findings: at most 6 ms. It runs from the timer, never while drawing, once per process.
- [Agents from before a compaction are lost after a restart] → Accepted in exploration.
- [Agents started from the main conversation with no Agent call (plugin spawns, `/subtask` forks) count only while listed] → Accepted: rare, and the transcript holds nothing of them.
- [`label` may never carry a progress summary in the desktop app] → Findings: it always equalled the description, so no label line showed. The line stays for when it does.

## Migration Plan

None beyond loading the mod as before. Nothing is kept with the conversation and nothing goes into the store. To roll back, remove the block's line from `src/blocks.ts` and its hooks from `src/index.ts`; the card line's button field stays unused.

## Open Questions

- The icon, tint and the label line's length, tuned by eye in the app.

## Findings

From the task 1.1 probe and prototype pill, run in the desktop app on 5 December 2026 from 18:18 to 18:44 UTC (Claude Code 2.1.335, Windows, auto mode). The probe logged, in every session, the agent list every 2 seconds while it was not empty, each `agent.spawn` with the list right after `next`, each agent's `turn.complete` and `agent.report`, a full transcript read and an `after` read on load, after each agent's `turn.complete`, 3 seconds later, and after `/compact`, a `command.run` hook on `tasks`, and every press of the prototype's two buttons. Steps run in a new session in this project: a "foreground" Explore agent, a background one with an `open` press while it ran, two in parallel, a general-purpose agent starting its own Explore agent, the `tasks` button (idle, during a turn) and `/tasks` typed, `open` on ended agents, an app restart with the session reopened, `/compact`, the agent steps again, a rewind and a branch after that compaction, then one more agent, `/compact`, and a rewind and a branch to just after it. The first step also ran once in a session of another project. In all, 9 processes, 12 agents, 16 button presses.

The buttons:

- The `tasks` button never opened anything. All 12 presses rejected within 3 to 52 ms with `$.command.run: no command named /tasks in this session`, idle and mid-turn alike. Typing `/tasks` in the prompt opened the panel but reached no `command.run` hook: the desktop app handles `/tasks` itself, and Claude Code has no such command. Nothing reached the transcript.
- `open` worked from the hover card. The pointer reached the card's buttons without the card closing. All 4 presses (one running agent, three ended but still listed) resolved `{}` within 7 to 10 ms, and the app showed that agent's transcript in its Background tasks panel. Every listed agent had `hasRow` true the whole time it was listed, so in practice an agent's line has the button exactly while Claude Code lists it.

The list:

- `agent.spawn`: the main conversation's spawns had no `parentAgentId`, `isTeammate` or `workflow`. The nested spawn had `parentAgentId` and the list showed it with `parentId`. The list held a new agent as soon as `next` resolved: status `running`, `tokenCount` 0, which reached about 35k at the next 2-second reading.
- Every agent the main conversation started ran with `background: true`, even when the prompt asked for the foreground: the desktop app's Agent tool has no foreground option here. Only the nested agent had `background: false`.
- The general-purpose agent read `status: 'waiting'` (`taskStatus: 'running'`) while its own subagent ran: held on its own work.
- An ended agent stayed listed as `completed` for 30 to 36 seconds in the main test session, 77 seconds once, and 277 seconds in the other project's session (until the app quit). The nested agent left the list as it ended. A restart and each rewind or branch started with an empty list.
- `label` always equalled `description`: no progress label appeared, so no label line would have shown.
- `model` was `claude-haiku-5-5` and `contextWindowSize` 1,000,000 for every agent.
- `agent.report` came for every agent, the nested one included (with `parentAgentId`), all `completed`, 0.3 to 1 second before the agent's `turn.complete`. That `turn.complete`'s `durationMs` was within 20 ms of the notification's `<duration_ms>`.

The transcript:

- Each Agent call carried `agentId` and an `async_launched` record (`agentId`, `description`, `resolvedModel`, `outputFile`, no `agentType`, duration or tokens) from the start. No completed foreground record appeared, since no agent ran in the foreground: the type comes from the call's `subagent_type`.
- A background agent's end reached the main conversation as a user row holding `<task-notification>` (`<task-id>`, `<tool-use-id>`, `<status>completed</status>`, `<usage><subagent_tokens>…</subagent_tokens><tool_uses>…</tool_uses><duration_ms>…</duration_ms></usage>`) about 3 seconds after the agent's `turn.complete`, but only while the main conversation was idle. Two agents that ended while a main turn ran had theirs stored as `attachment` rows of type `queued_command`, which `$.session.messages()` does not return: those agents' ends never became readable. One of them notified again as a user row in the process a rewind started.
- `<subagent_tokens>` equalled the list's last `tokenCount` for each of the five agents compared (41,683 to 58,315): the final context size, not a total.
- The same agent notified twice: once as it ended, and again after the restart, with the same figures.
- `/compact` in a running process left every earlier row readable: the full reads 0 and 5 seconds after it still opened on the conversation's first prompt (35, then 41 rows), and an `after` read from a row before the compaction answered the summary's rows instead of `{ deny }`. Each process a rewind or branch started after a compaction read from the summary on (6 to 19 rows), with only the Agent calls made after it, and in two of them a notification whose Agent call the compaction had left behind.
- The resume after the app restart read the whole conversation: 35 rows, 5 Agent calls, 5 notifications.
- A full read took at most 6 ms (275 rows in the longest session open), and an `after` read at most 10 ms.

The walk-through (task 6.2), on 5 December 2026 from 19:22 to 19:38 UTC, found the `open` button gone from ended agents once the list dropped them, about half a minute after they ended. For a check, every line got the button, and each press and its answer were logged:

- In a new session, the two agents it had started opened 5 minutes after they ended, no longer listed: 3 presses, each `{}` within 9 ms, the app showing the agent.
- In a session a rewind or branch had started, the three agents its earlier process had started were refused: 7 presses, each `{ deny: 'no agent under that id' }` within 2 ms. The agent started after the swap opened while listed.
- After an app restart, an agent that had opened 3 times just before it was refused 9 times with the same deny, the pill showing it from the transcript.
- So `$.ui.view` opens any agent the running process started, listed or not, and none from an earlier process.
- Each agent's end also reached the main conversation as a user row `Another Claude session sent a message: <agent-message from="…">` with its hand-back report, beside the task notification, which was still a user row while the main conversation was idle and a `queued_command` attachment while it was busy. A notification can lack `<tool-use-id>`: one with `<status>failed</status>` had none.
