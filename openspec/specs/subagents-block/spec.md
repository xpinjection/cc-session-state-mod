# subagents-block Specification

## Purpose

The subagents block is the band's pill for the subagents the main conversation started: how many it ran, which are still active and on what, and a press away from their details.

## Requirements

### Requirement: Place in the band
The subagents pill SHALL show right after the last of the context, 5-hour, 7-day and cache pills that is shown, and before the skills pill.

#### Scenario: Every pill shown
- **WHEN** the context, 5-hour, 7-day, cache, subagents and skills pills all have something to show
- **THEN** the subagents pill is drawn to the right of the cache pill and to the left of the skills pill

#### Scenario: Cache pill hidden
- **WHEN** the context, 5-hour, 7-day and subagents pills have something to show and the cache pill is hidden
- **THEN** the subagents pill is drawn right after the 7-day pill

#### Scenario: Cache and 7-day pills hidden
- **WHEN** the context, 5-hour and subagents pills have something to show and the cache and 7-day pills are hidden
- **THEN** the subagents pill is drawn right after the 5-hour pill

#### Scenario: Skills pill hidden
- **WHEN** the context, 5-hour, 7-day, cache and subagents pills have something to show and the skills pill is hidden
- **THEN** the subagents pill is drawn last, to the right of the cache pill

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

#### Scenario: First agent with no Agent call
- **WHEN** the session's first agent is one a command runs in, forked from the main conversation, with no Agent call
- **THEN** the subagents pill appears once Claude Code lists that agent, and shows `1 · 1 active`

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

#### Scenario: Command's forked agent
- **WHEN** a command runs in an agent forked from the main conversation
- **THEN** that agent counts while Claude Code lists it

#### Scenario: Teammate started by an Agent call
- **WHEN** an Agent call in the main conversation starts a teammate
- **THEN** the teammate does not count, while it runs or between its turns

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
The pill SHALL have a hover card. Its first line SHALL give the count and the active ones, as `7 subagents · 2 active`, or `7 subagents` with none active and `1 subagent` for one. Below it SHALL come every agent that counts, five at a time: the active agents newest first, then the ended agents, those that started last first. The card SHALL be wide enough for an agent's line and its `open` button to share one row.

#### Scenario: Room for every agent
- **WHEN** the pointer is over the pill while five agents count and two are active
- **THEN** the card reads `5 subagents · 2 active`, then the two active agents, then the three ended ones, and no page line

#### Scenario: More ended agents than shown
- **WHEN** the pointer is over the pill while nine agents count and one is active, and the card shows its first page
- **THEN** the card shows the active agent and the four ended agents that started last, then `1–5 of 9`

#### Scenario: Line and button on one row
- **WHEN** an ended agent's line reads `general-purpose · Opus 5.5 · ✓ 13 min · 260k` and holds its `open` button
- **THEN** the line and the button share one row of the card

### Requirement: Card pages
With more than five agents counting, the card SHALL end with a dim page line giving the place of the agents it shows and how many count, as `6–10 of 12`, or `11 of 11` for a page of one. The line SHALL hold a `newer` button while an earlier page exists and an `older` button while a later one does, in that order. A press SHALL show that page at once.

#### Scenario: First page
- **WHEN** twelve agents count and the card shows its first page
- **THEN** it shows the first five agents and ends with `1–5 of 12` and an `older` button

#### Scenario: Older page
- **WHEN** the person presses `older` on the first page of twelve agents
- **THEN** the card shows the sixth to tenth agents and ends with `6–10 of 12`, a `newer` button and an `older` button

#### Scenario: Last page
- **WHEN** the card shows the last page of twelve agents
- **THEN** it shows the eleventh and twelfth agents and ends with `11–12 of 12` and a `newer` button alone

#### Scenario: Page of one
- **WHEN** eleven agents count and the card shows its last page
- **THEN** it shows the eleventh agent and ends with `11 of 11` and a `newer` button alone

#### Scenario: Newer page
- **WHEN** the person presses `newer` on the last page of twelve agents
- **THEN** the card shows `6–10 of 12` with the sixth to tenth agents

#### Scenario: Five agents or fewer
- **WHEN** five agents count
- **THEN** the card shows all five and no page line

### Requirement: Page shown
The card SHALL keep showing the page last turned to while the pointer leaves and comes back, until another press. When a new agent starts, the card SHALL go back to its first page. When fewer agents count than the page needs, the card SHALL show its last page. A new Claude Code process and a reload of the mod SHALL start on the first page.

#### Scenario: Pointer comes back
- **WHEN** the person turns to the second page, moves the pointer off the pill, and moves it back
- **THEN** the card shows the second page

#### Scenario: New agent starts
- **WHEN** the card shows its third page and the main conversation starts another agent
- **THEN** the card shows its first page, where the new agent is the first listed

#### Scenario: Fewer agents than the page needs
- **WHEN** the card shows `11–12 of 12` and two agents another plugin started leave Claude Code's list, leaving ten agents counting
- **THEN** the card shows `6–10 of 10`

#### Scenario: New process
- **WHEN** Claude Code restarts while the card showed its second page
- **THEN** the card shows its first page

### Requirement: Agent line
Each agent's line in the card SHALL give its type, its model by the band's model names, its time and its context size, in that order, each left out while not known. A dim line under it SHALL give the task's short description, and while the agent is active a further dim line SHALL give its progress label when the label differs from the description.

#### Scenario: Active agent
- **WHEN** an `Explore` agent on `claude-haiku-5-5` has run for 2 minutes 10 seconds, uses 38,000 tokens of a 200,000-token window, was given `Find the agent API` and reports `Reading the types`
- **THEN** its line reads `Explore · Haiku 5.5 · ● 2 min · 38k (19%)`, with `Find the agent API` and `Reading the types` dim under it

#### Scenario: Label repeats the description
- **WHEN** an active agent's progress label is its task's description
- **THEN** the description is shown once

#### Scenario: Ended agent
- **WHEN** a `web-fetch` agent on `claude-haiku-5-5` took 61 seconds and its last request reached 64,655 tokens
- **THEN** its line reads `web-fetch · Haiku 5.5 · ✓ 1 min · 64.7k`, with its task's description dim under it

#### Scenario: Model on a cloud provider
- **WHEN** an `Explore` agent runs on `us.anthropic.claude-haiku-4-5-20251001-v1:0`
- **THEN** its line names the model `Haiku 4.5`

#### Scenario: Model not readable
- **WHEN** an agent's model id holds no Claude model, such as the deployment name `my-deployment`
- **THEN** the line shows the id as given, shortened when longer than 32 characters

### Requirement: Time
The time SHALL be how long an active agent has run since it started, and how long an ended agent took, rounded down: under a minute in seconds (`45 s`), under an hour in whole minutes (`2 min`), from an hour in hours and minutes (`1h 5m`). A sign before it SHALL tell how the agent stands: `●` while it is active, `✓` once it completed, `✗` once it failed and `■` once it was stopped, as `● 2 min` or `✗ 45 s`.

#### Scenario: Under a minute
- **WHEN** an active agent started 45 seconds ago
- **THEN** its time reads `● 45 s`

#### Scenario: Completed agent
- **WHEN** an agent completed after 13 minutes 40 seconds
- **THEN** its time reads `✓ 13 min`

#### Scenario: Over an hour
- **WHEN** an ended agent took 1 hour, 5 minutes and 50 seconds
- **THEN** its time reads `✓ 1h 5m`

#### Scenario: Stopped agent
- **WHEN** an agent was stopped after 2 minutes 30 seconds
- **THEN** its time reads `■ 2 min`

#### Scenario: Failed agent
- **WHEN** an agent failed after 45 seconds
- **THEN** its time reads `✗ 45 s`

#### Scenario: End not known
- **WHEN** the transcript shows an agent starting but not ending, Claude Code no longer lists it, and nothing in the running process saw it end, such as after a restart
- **THEN** it counts as ended and its line shows no time and no sign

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
- **WHEN** an agent started in the running process has ended and is no longer listed in Background tasks
- **THEN** its line in the card still holds its button

### Requirement: Updates as agents start and end
The pill SHALL update when an agent that counts starts and when one ends, when Claude Code stops listing an agent that counts only while listed, and every 5 seconds while one is active, so the time and the context size in its card follow.

#### Scenario: Agent starts
- **WHEN** the pill shows `3` and the main conversation starts another subagent
- **THEN** the pill shows `4 · 1 active`

#### Scenario: Agent ends
- **WHEN** the pill shows `4 · 1 active` and that agent ends
- **THEN** the pill shows `4`

#### Scenario: Agent with no Agent call ends
- **WHEN** the pill shows `1 · 1 active` for an agent a plugin started from the main conversation, and that agent ends while the session is idle
- **THEN** the pill shows `1`

#### Scenario: Agent with no Agent call leaves the list
- **WHEN** the pill shows `2`, and Claude Code stops listing one of those agents, an ended one with no Agent call
- **THEN** the pill shows `1`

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
