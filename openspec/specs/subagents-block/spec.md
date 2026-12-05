# subagents-block Specification

## Purpose

The subagents block is the band's pill for the subagents the main conversation started: how many it ran, which are still active and on what, and a press away from their details.

## Requirements

### Requirement: Place in the band
The subagents pill SHALL show last in the band's order: right after the last of the other pills that is shown.

#### Scenario: Every pill shown
- **WHEN** the context, 5-hour, 7-day, cache and subagents pills all have something to show
- **THEN** the subagents pill is drawn to the right of the cache pill

#### Scenario: Cache pill hidden
- **WHEN** the context, 5-hour, 7-day and subagents pills have something to show and the cache pill is hidden
- **THEN** the subagents pill is drawn right after the 7-day pill

#### Scenario: Cache and 7-day pills hidden
- **WHEN** the context, 5-hour and subagents pills have something to show and the cache and 7-day pills are hidden
- **THEN** the subagents pill is drawn right after the 5-hour pill

#### Scenario: Alone in the band
- **WHEN** the subagents pill is the only pill with something to show
- **THEN** it is drawn first in the band

### Requirement: Hidden until the first subagent
The pill SHALL be hidden while no agent counts for the main conversation.

#### Scenario: New session
- **WHEN** a session starts and no agent has been started
- **THEN** the subagents pill is not shown

#### Scenario: First subagent
- **WHEN** the main conversation starts its first subagent
- **THEN** the subagents pill appears and shows `1 · 1 active`

### Requirement: Agents that count
The pill SHALL count each agent the main conversation started: each Agent call in the main conversation's transcript that started an agent, and, while Claude Code lists it, an agent started from the main conversation with no Agent call, such as a plugin's or a command's. Teammates, agents started by another agent and a workflow's agents SHALL NOT count.

#### Scenario: Two agents from one response
- **WHEN** one response of the main conversation starts two subagents
- **THEN** both count

#### Scenario: An agent's own subagent
- **WHEN** a subagent starts a subagent of its own
- **THEN** the count does not change

#### Scenario: Agent call refused
- **WHEN** an Agent call is refused before any agent starts
- **THEN** it does not count

#### Scenario: Agent with no Agent call
- **WHEN** a plugin starts a subagent from the main conversation
- **THEN** it counts while Claude Code lists it

### Requirement: Count and active agents
The pill SHALL show a robot icon and the number of agents that count. While one or more of them are active, it SHALL add the number active, as `7 · 2 active`. An agent SHALL be active while it waits to start, runs a turn, or is held waiting on work of its own.

#### Scenario: Some active
- **WHEN** seven agents count and two of them are running
- **THEN** the pill shows `7 · 2 active`

#### Scenario: None active
- **WHEN** seven agents count and all of them have ended
- **THEN** the pill shows `7`

#### Scenario: Held on its own work
- **WHEN** an agent waits on background work it started
- **THEN** it counts as active

### Requirement: Hover card
The pill SHALL have a hover card. Its first line SHALL give the count and the active ones, as `7 subagents · 2 active`, or `7 subagents` with none active and `1 subagent` for one. Below it SHALL come a line for each active agent, newest first, then the five ended agents that started last, newest first, and a last line with how many earlier ones are left out, as `… 3 earlier`.

#### Scenario: Room for every agent
- **WHEN** the pointer is over the pill while seven agents count and two are active
- **THEN** the card reads `7 subagents · 2 active`, then the two active agents, then the five ended ones, and no `earlier` line

#### Scenario: More ended agents than shown
- **WHEN** the pointer is over the pill while nine agents count and one is active
- **THEN** the card shows the active agent, the five ended agents that started last, and `… 3 earlier`

### Requirement: Agent line
Each agent's line in the card SHALL give its type, its model, its time and its context size, in that order, each left out while not known. A dim line under it SHALL give the task's short description, and while the agent is active a further dim line SHALL give its progress label when the label differs from the description.

#### Scenario: Active agent
- **WHEN** an `Explore` agent on `claude-haiku-5-5` has run for 2 minutes 10 seconds, uses 38,000 tokens of a 200,000-token window, was given `Find the agent API` and reports `Reading the types`
- **THEN** its line reads `Explore · Haiku 5.5 · 2 min · 38k (19%)`, with `Find the agent API` and `Reading the types` dim under it

#### Scenario: Label repeats the description
- **WHEN** an active agent's progress label is its task's description
- **THEN** the description is shown once

#### Scenario: Ended agent
- **WHEN** a `web-fetch` agent on `claude-haiku-5-5` took 61 seconds and its last request reached 64,655 tokens
- **THEN** its line reads `web-fetch · Haiku 5.5 · took 1 min · 64.7k`, with its task's description dim under it

#### Scenario: Model not readable
- **WHEN** an agent's model id is not of the form `claude-<family>-<version>`
- **THEN** the line shows the id as given

### Requirement: Time
The time SHALL be how long an active agent has run since it started, and how long an ended agent took, rounded down: under a minute in seconds (`45 s`), under an hour in whole minutes (`2 min`), from an hour in hours and minutes (`1h 5m`). An ended agent's time SHALL read `took 2 min`, or `failed after 2 min` or `stopped after 2 min` when it failed or was stopped.

#### Scenario: Under a minute
- **WHEN** an active agent started 45 seconds ago
- **THEN** its time reads `45 s`

#### Scenario: Over an hour
- **WHEN** an ended agent took 1 hour, 5 minutes and 50 seconds
- **THEN** its time reads `took 1h 5m`

#### Scenario: Stopped agent
- **WHEN** an agent was stopped after 2 minutes 30 seconds
- **THEN** its time reads `stopped after 2 min`

#### Scenario: End not known
- **WHEN** the transcript shows an agent starting but not ending, Claude Code no longer lists it, and nothing in the running process saw it end, such as after a restart
- **THEN** it counts as ended and its line shows no time

### Requirement: Context size
An active agent's context size SHALL be the tokens Claude Code reports for it, in the context pill's short form, with its share of the model's window in whole percent, as `38k (19%)`. An ended agent's SHALL be the size its last request reached, in short form, as `64.7k`. It SHALL be left out while Claude Code reports none.

#### Scenario: Before the first reading
- **WHEN** an agent has just started and Claude Code reports no tokens for it yet
- **THEN** its line shows no context size

#### Scenario: Window not known
- **WHEN** an active agent's tokens are known and its model's window is not
- **THEN** its context size shows the tokens alone

### Requirement: Open an agent from the card
The line of each agent started in the running Claude Code process SHALL hold a small `open` button that shows that agent's transcript, as a click on its row in Background tasks does, whether the agent is active or ended and whether Background tasks still lists it. The line of an agent read from the transcript of an earlier process, after a restart, a resume, a rewind or a branch, SHALL have no button, since Claude Code no longer knows that agent.

#### Scenario: Open an active agent
- **WHEN** the person presses the button on an active agent's line
- **THEN** the desktop app shows that agent's transcript

#### Scenario: Open an ended agent no longer listed
- **WHEN** an agent started in the running process ended minutes ago and Background tasks no longer lists it, and the person presses the button on its line
- **THEN** the desktop app shows that agent's transcript

#### Scenario: Agent from before a restart
- **WHEN** Claude Code restarts and the pill shows an agent read from the transcript that the earlier process started
- **THEN** its line has no button

#### Scenario: Agent no longer listed
- **WHEN** an ended agent is no longer listed in Background tasks
- **THEN** its line in the card has no button

### Requirement: Updates as agents start and end
The pill SHALL update when an agent that counts starts and when one ends, and every 5 seconds while one is active, so the time and the context size in its card follow.

#### Scenario: Agent starts
- **WHEN** the pill shows `3` and the main conversation starts another subagent
- **THEN** the pill shows `4 · 1 active`

#### Scenario: Agent ends
- **WHEN** the pill shows `4 · 1 active` and that agent ends
- **THEN** the pill shows `4`

#### Scenario: Time passes
- **WHEN** an active agent's line reads `55 s` and 5 seconds pass
- **THEN** its line reads `1 min`

### Requirement: Transcript is the record
Which agents count, and what is shown of the ended ones, SHALL come from the main conversation's transcript as Claude Code holds it, read again in each new Claude Code process, with what Claude Code lists of the agents added while they are listed. An ended agent's end, time and context size that the transcript does not hold SHALL come from what Claude Code last listed of it, kept for the running process only. Nothing SHALL be kept with the conversation for the block.

#### Scenario: Agent ended during a main turn
- **WHEN** an agent ends while a main turn runs, so the transcript as read holds no end for it, and Claude Code then stops listing it
- **THEN** its line still shows its time and context size as Claude Code last listed them

#### Scenario: Rewind
- **WHEN** the conversation is rewound to a point before its third subagent started
- **THEN** the pill counts the two agents started before that point

#### Scenario: Branch
- **WHEN** a branch is made from a point after two subagents started
- **THEN** the branch's pill counts those two

#### Scenario: Resume
- **WHEN** a conversation that ran five subagents is resumed
- **THEN** the pill shows `5`, and the card shows each agent with what the transcript holds of it

#### Scenario: Compaction in a running process
- **WHEN** the main conversation is compacted after five subagents ran
- **THEN** the pill still counts five

#### Scenario: Compaction, then a restart
- **WHEN** Claude Code restarts after a compaction that followed five subagents, and two more started after it
- **THEN** the pill counts the two started after the compaction

### Requirement: Transcript read failure
When the transcript cannot be read, the pill SHALL count what it counted before the failed read, together with the agents Claude Code lists as started from the main conversation, and SHALL read the transcript again when the next agent starts or ends.

#### Scenario: Read fails in a new process
- **WHEN** a new process cannot read the transcript and Claude Code lists one running agent the main conversation started
- **THEN** the pill shows `1 · 1 active`

#### Scenario: Next read succeeds
- **WHEN** that agent ends and the transcript can be read again, holding five agents
- **THEN** the pill shows `5`
