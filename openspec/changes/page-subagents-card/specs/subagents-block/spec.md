# Spec Delta

## MODIFIED Requirements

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

### Requirement: Agent line
Each agent's line in the card SHALL give its type, its model, its time and its context size, in that order, each left out while not known. A dim line under it SHALL give the task's short description, and while the agent is active a further dim line SHALL give its progress label when the label differs from the description.

#### Scenario: Active agent
- **WHEN** an `Explore` agent on `claude-haiku-5-5` has run for 2 minutes 10 seconds, uses 38,000 tokens of a 200,000-token window, was given `Find the agent API` and reports `Reading the types`
- **THEN** its line reads `Explore · Haiku 5.5 · ● 2 min · 38k (19%)`, with `Find the agent API` and `Reading the types` dim under it

#### Scenario: Label repeats the description
- **WHEN** an active agent's progress label is its task's description
- **THEN** the description is shown once

#### Scenario: Ended agent
- **WHEN** a `web-fetch` agent on `claude-haiku-5-5` took 61 seconds and its last request reached 64,655 tokens
- **THEN** its line reads `web-fetch · Haiku 5.5 · ✓ 1 min · 64.7k`, with its task's description dim under it

#### Scenario: Model not readable
- **WHEN** an agent's model id is not of the form `claude-<family>-<version>`
- **THEN** the line shows the id as given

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

## ADDED Requirements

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
