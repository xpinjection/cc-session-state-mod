## MODIFIED Requirements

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
