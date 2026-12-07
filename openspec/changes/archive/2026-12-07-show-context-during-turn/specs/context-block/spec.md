# context-block (delta)

## ADDED Requirements

### Requirement: Size follows each response during a turn
During a main-thread turn, the pill SHALL show the size of each main-thread response as it arrives, with the weather and the share for it, without waiting for the turn to end. That size SHALL NOT be kept with the conversation: what is kept stays the reading taken when the turn ends.

#### Scenario: Response during a turn
- **WHEN** a main-thread turn is running while the pill shows `48k`, and a response comes back with the context at 53,300 tokens
- **THEN** the pill shows `53.3k` at once

#### Scenario: Weather during a turn
- **WHEN** a response during a turn takes the context from 24% to 26% of the window
- **THEN** the pill shows the Cloudy icon from that response on, and the card gives 26%

#### Scenario: Turn ends after its responses
- **WHEN** a turn whose last response took the pill to `53.3k` ends with a reply, the context at 53,300 tokens, and the reading before the turn was 48,000
- **THEN** the pill shows `53.3k` and `+5.3k`

#### Scenario: Turn interrupted after responses
- **WHEN** a turn is interrupted after its responses took the pill to `60k` and `+6.7k`
- **THEN** the pill keeps `60k` and `+6.7k`

#### Scenario: Nothing more kept
- **WHEN** a main-thread turn with twelve responses ends with a reply
- **THEN** the conversation keeps one reading from that turn, the one taken when it ended

## MODIFIED Requirements

### Requirement: Change since the previous reading
The pill SHALL show how much the context size changed since the previous reading, in the same short form with a sign (`+5.3k`, `-1.2k`). A reading is taken at the end of each main-thread turn that got a reply. During a turn, the change SHALL be measured from that previous reading to the size of the turn's latest main-thread response. The change SHALL be hidden when it is zero, when there is no previous reading to compare with, or when the previous reading was out of date.

#### Scenario: A turn adds to the context
- **WHEN** a main-thread turn ends with the context at 53,300 tokens and the previous reading was 48,000
- **THEN** the pill shows `+5.3k`

#### Scenario: Change during a turn
- **WHEN** the previous reading was 48,000 tokens and a response during the turn comes back with the context at 62,000
- **THEN** the pill shows `62k` and `+14k`, and the card says that `+14k` was added since the last turn

#### Scenario: No change
- **WHEN** a main-thread turn ends with the same size as the previous reading
- **THEN** no change is shown

#### Scenario: First reading
- **WHEN** the first reading of the session arrives
- **THEN** the pill shows the size and no change

#### Scenario: Turn interrupted before any reply
- **WHEN** a main-thread turn is interrupted before any reply while the pill shows `53.3k` and `+5.3k`
- **THEN** the pill stays as it was

### Requirement: Main thread only
The pill SHALL follow the main conversation only. A subagent's turns, responses and compactions SHALL NOT change the size, the weather or the change the pill shows.

#### Scenario: Subagent turn ends
- **WHEN** a subagent's turn ends while the main thread is still working
- **THEN** the pill stays as it was

#### Scenario: Subagent response during a turn
- **WHEN** a subagent's response comes back during a main-thread turn while the pill shows `53.3k` and `+5.3k`
- **THEN** the pill stays as it was

### Requirement: Hidden until there is a size
The pill SHALL be hidden until it has a size to show. It SHALL take the size from each main-thread response, when a main-thread turn that got a reply ends, and when a conversation it holds no reading for starts while Claude Code reports a size.

#### Scenario: New session
- **WHEN** a session starts and no turn has ended yet
- **THEN** the pill is not shown

#### Scenario: First turn before its first response
- **WHEN** the session's first turn is running and no response has come back yet
- **THEN** the pill is not shown

#### Scenario: First response
- **WHEN** the session's first turn gets its first response
- **THEN** the pill appears with that response's size and no change

#### Scenario: First turn still running
- **WHEN** the session's first turn has had more responses and is still running
- **THEN** the pill shows the latest response's size, still with no change

### Requirement: Compaction marks the size out of date
After a compaction of the main conversation, the pill SHALL show the stale state at once with the last size it showed, since Claude Code reports the new size only with the next response, and SHALL keep it until the next main-thread response.

#### Scenario: Compaction
- **WHEN** a compaction of the main conversation ends while the pill shows `512k`
- **THEN** the pill shows `512k` dimmed, no change, and a card saying it updates after the next response

#### Scenario: Compaction during a turn
- **WHEN** Claude Code compacts the conversation on its own during a turn while the pill shows `512k` from the turn's last response, and the reading before the turn was 480,000
- **THEN** the pill shows `512k` dimmed, not `480k`, and no change

#### Scenario: First response after a compaction
- **WHEN** the first main-thread response after that compaction comes back with the context at 100,000 tokens
- **THEN** the pill shows `100k`, not dimmed, and no change

#### Scenario: Turn ends after a compaction
- **WHEN** the turn in which the conversation was compacted ends with a reply, the context at 104,000 tokens
- **THEN** the pill shows `104k` and no change

### Requirement: Stale state
When the shown size is known to be out of date and the right one is not known, the pill SHALL show the last size dimmed, hide the change, and its hover card SHALL say that the size updates after the next response. The next main-thread response SHALL replace the stale state with a fresh size and no change.

#### Scenario: Stale card
- **WHEN** the pointer is over a pill in the stale state
- **THEN** the card gives the weather and share of the last size and, below it, that the size updates after the next response

#### Scenario: Response during the turn
- **WHEN** a main-thread response comes back during a turn while the pill is in the stale state
- **THEN** the pill shows the response's size, not dimmed, and no change

#### Scenario: Next response after the stale state
- **WHEN** a conversation whose kept reading is stale is resumed, and the next turn's first response comes back
- **THEN** the pill shows the response's size, not dimmed, and no change, and the turn ends with no change
