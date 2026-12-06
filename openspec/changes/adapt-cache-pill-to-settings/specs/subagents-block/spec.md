# Spec Delta

## MODIFIED Requirements

### Requirement: Agent line
Each agent's line in the card SHALL give its type, its model by the band's model names, its time and its context size, in that order, each left out while not known. A dim line under it SHALL give the task's short description, and while the agent is active a further dim line SHALL give its progress label when the label differs from the description.

#### Scenario: Active agent
- **WHEN** an `Explore` agent on `claude-haiku-5-5` has run for 2 minutes 10 seconds, uses 38,000 tokens of a 200,000-token window, was given `Find the agent API` and reports `Reading the types`
- **THEN** its line reads `Explore · Haiku 5.5 · 2 min · 38k (19%)`, with `Find the agent API` and `Reading the types` dim under it

#### Scenario: Label repeats the description
- **WHEN** an active agent's progress label is its task's description
- **THEN** the description is shown once

#### Scenario: Ended agent
- **WHEN** a `web-fetch` agent on `claude-haiku-5-5` took 61 seconds and its last request reached 64,655 tokens
- **THEN** its line reads `web-fetch · Haiku 5.5 · took 1 min · 64.7k`, with its task's description dim under it

#### Scenario: Model on a cloud provider
- **WHEN** an `Explore` agent runs on `us.anthropic.claude-haiku-4-5-20251001-v1:0`
- **THEN** its line names the model `Haiku 4.5`

#### Scenario: Model not readable
- **WHEN** an agent's model id holds no Claude model, such as the deployment name `my-deployment`
- **THEN** the line shows the id as given, shortened when longer than 32 characters
