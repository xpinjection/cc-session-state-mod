# Proposal

## Why

Nothing above the prompt box tells whether the session uses subagents: how many it started, which are still at work and on what. The desktop app lists them only in the session rail's Background tasks. Claude Code reports the session's agents to mods (`$.agent.list()`: type, status, model, start time, context size, a progress label), and the main conversation's transcript holds each Agent call with its task's short description, so a pill can count them, sum them up in its card, and take the person to their details in one press.

## What Changes

- Add the subagents block, the band's last pill, after the cache pill: a robot icon, the number of subagents the main conversation started, and `· 2 active` while any is active (`7 · 2 active`, `7`).
  - Counted from the main conversation's transcript: each Agent call that started an agent. An agent Claude Code lists as started by the main conversation with no Agent call (a plugin's spawn, a `/subtask` fork) counts while it is listed.
  - Active: waiting to start, running, or held (Claude Code's `pending`, `running` and `waiting`).
  - Hidden until the conversation's first subagent.
- A hover card listing the agents, active ones first, then the latest five that ended, then how many earlier ones are left out. Each agent's line gives its type, model, time (how long it has run, or how long it took) and context size; under it, the task's short description, and while it is active, its progress label when that says something else.
- A way from the band to the agents' details in one press. Two candidates are built in a prototype first, and one is kept:
  - a button on the pill that runs `/tasks`, which opens the desktop app's Background tasks panel;
  - a button on each agent's line in the card that puts that agent's transcript in the main view, as a click on its row in Background tasks does.
- The pill updates as agents start and end, and every few seconds while one is active.
- Widen the band's "Observe only" requirement so a press on one of the band's buttons may act, and add two band requirements: a button acts only when pressed, does only what it says and adds nothing the model reads; a block reads the main conversation's transcript only through Claude Code and keeps what it read only for the running process.

Out of scope:

- Teammates, an agent's own subagents, and a workflow's agents (Claude Code does not list those).
- Costs, tokens by model or effort, batches of agents and what delegating saved (the reference mod's agents card).
- Agents from before the last compaction once Claude Code restarts: the transcript no longer holds them, and nothing is kept with the conversation to replace it.
- Stopping an agent, or any action beyond opening the details.
- Languages, terminal drawing and settings.

## Capabilities

### New Capabilities

- `subagents-block`: the subagents pill: which agents count, the count and the active ones, the hover card's agent lines, the button that opens the details, how the pill follows agents starting and ending, and the transcript as its record.

### Modified Capabilities

- `session-band`: "Observe only" allows what a press on one of the band's buttons does; new requirements say how the band's buttons act and how a block reads the main conversation's transcript.

## Impact

- New code: `src/subagents/` (the block's hooks, the agents read from the transcript, the view, formatting, the pill and its button) and one line in `src/blocks.ts`, after the cache pill; a session value in `types/index.d.ts`; test stand-ins for `$.agent.list()` and `$.session.messages()` in `src/testkit.ts`; tests beside each file.
- Hooks: `agent.spawn` (an agent starts), `turn.complete` under a matcher on `agentId` (an agent's turn ends; the context block holds the bare hook), and nothing else. Every hook passes its event on unchanged.
- Timer: one one-shot timer, armed by each drawing while an agent is active, redraws the pill every few seconds.
- Data: reads the session's agents from Claude Code and the main conversation's transcript, both through the engine. Holds a session value of the agents read from the transcript (type, description, model, how long each took, its final context size), never kept with the conversation and never read by the model. Nothing in the store, no network requests.
- Actions: the band's first button. The kept candidate runs `/tasks` or switches the main view; neither adds anything the model reads, and the prototype checks that.
- Risk: whether `/tasks` run by a mod opens the panel and when it runs while a turn is going on, whether a button inside the hover card can be pressed, whether `$.ui.view` moves the desktop app's view, how long an ended agent stays listed, what the transcript read returns after a compaction, and how a background agent's end shows in it are not documented or not seen yet. The design lists them as the prototype's checks, run first.
