## MODIFIED Requirements

### Requirement: Hidden until there is a size
The pill SHALL be hidden until it has a size to show. It SHALL take the size when a main-thread turn that got a reply ends, and when a conversation it holds no reading for starts while Claude Code reports a size; not from a response while the turn goes on.

#### Scenario: New session
- **WHEN** a session starts and no turn has ended yet
- **THEN** the pill is not shown

#### Scenario: First turn still running
- **WHEN** the session's first turn has had a response and is still running
- **THEN** the pill is not shown yet

#### Scenario: First response
- **WHEN** the session's first turn ends with a reply
- **THEN** the pill appears with the size and no change

### Requirement: Compaction marks the size out of date
After a compaction of the main conversation, the pill SHALL show the stale state at once, since Claude Code reports the new size only with the next response, and SHALL keep it until a main-thread turn that got a reply ends.

#### Scenario: Compaction
- **WHEN** a compaction of the main conversation ends while the pill shows `512k`
- **THEN** the pill shows `512k` dimmed, no change, and a card saying it updates after the next response

#### Scenario: Compaction during a turn
- **WHEN** Claude Code compacts the conversation on its own during a turn, and the turn's next response comes back
- **THEN** the pill stays dimmed until the turn ends

#### Scenario: First response after a compaction
- **WHEN** the first turn with a reply to end after that compaction ends with the context at 100,000 tokens
- **THEN** the pill shows `100k`, not dimmed, and no change

### Requirement: Rewind shows the size at once
After the main conversation is rewound, the pill SHALL show at once the size read when the turn at the rewind point ended, with no change, since the size before the rewind is not known to the rewound conversation. When the mod has no reading for that point, the pill SHALL show the size Claude Code reports for it, with no change. A rewind to before the first prompt SHALL hide the pill, as in a new session. The next turn's change SHALL be measured from the size at the rewind point.

#### Scenario: Rewind to a turn the mod read
- **WHEN** the context is at 180,000 tokens and the conversation is rewound to a point where the turn's reading was 150,000
- **THEN** the pill shows `150k` with no change at once

#### Scenario: Next turn after a rewind
- **WHEN** the first turn after that rewind ends with the context at 152,000 tokens
- **THEN** the pill shows `152k` and `+2k`

#### Scenario: Rewind to a point the mod did not read
- **WHEN** the conversation is rewound to a point whose turn the mod has no reading for, such as one from before the mod was installed, and Claude Code reports 95,000 tokens there
- **THEN** the pill shows `95k` with no change

#### Scenario: Rewind to before the first prompt
- **WHEN** the conversation is rewound to before its first prompt
- **THEN** the pill is hidden until the next turn with a reply ends

### Requirement: Stale state
When the shown size is known to be out of date and the right one is not known, the pill SHALL show the last size dimmed, hide the change, and its hover card SHALL say that the size updates after the next response. The end of the next main-thread turn that got a reply SHALL replace the stale state with a fresh size and no change.

#### Scenario: Stale card
- **WHEN** the pointer is over a pill in the stale state
- **THEN** the card gives the weather and share of the last size and, below it, that the size updates after the next response

#### Scenario: Response during the turn
- **WHEN** a response comes back during a turn while the pill is in the stale state
- **THEN** the pill stays in the stale state until the turn ends

#### Scenario: Next response after the stale state
- **WHEN** a main-thread turn that got a reply ends while the pill is in the stale state
- **THEN** the pill shows the fresh size, not dimmed, and no change
