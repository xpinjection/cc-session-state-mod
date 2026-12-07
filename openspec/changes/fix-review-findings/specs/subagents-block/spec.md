## MODIFIED Requirements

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
