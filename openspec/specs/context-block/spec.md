# context-block Specification

## Purpose

The context block is the band's pill for the main conversation's context: how big it is, how much of the model's window it fills, and how much it changed, kept right through compactions, rewinds and other conversation swaps.

## Requirements

### Requirement: Context size in short form
The pill SHALL show the main conversation's context size as Claude Code reports it, in tokens, in short form: under 1,000 as is; under 100,000 in thousands with one decimal, dropping a trailing `.0`; under 1,000,000 in whole thousands; from 1,000,000 in millions with one decimal, dropping a trailing `.0`.

#### Scenario: Under a thousand
- **WHEN** the context holds 950 tokens
- **THEN** the pill shows `950`

#### Scenario: Thousands with a decimal
- **WHEN** the context holds 98,312 tokens
- **THEN** the pill shows `98.3k`

#### Scenario: Whole thousands
- **WHEN** the context holds 5,000 tokens
- **THEN** the pill shows `5k`

#### Scenario: Hundreds of thousands
- **WHEN** the context holds 107,400 tokens
- **THEN** the pill shows `107k`

#### Scenario: Millions
- **WHEN** the context holds 1,234,000 tokens
- **THEN** the pill shows `1.2M`

### Requirement: Weather from the share of the window
The pill SHALL show a weather icon chosen from the share of the model's context window in use, as Claude Code reports it: under 25% Clear, under 50% Cloudy, under 75% Showers, under 90% Storm, otherwise Compact soon. Each weather SHALL have its own icon and color.

#### Scenario: Low share
- **WHEN** the context fills 12% of the window
- **THEN** the pill shows the Clear icon

#### Scenario: Band boundary
- **WHEN** the context fills exactly 50% of the window
- **THEN** the pill shows the Showers icon

#### Scenario: Near full
- **WHEN** the context fills 93% of the window
- **THEN** the pill shows the Compact soon icon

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

### Requirement: Hover card
The pill SHALL have a hover card. Its first line SHALL give the weather's name and the share of the window, such as `Cloudy · 37% of 266k`. When a change is shown, a second line SHALL give the change and that it is measured since the last turn.

#### Scenario: After a turn
- **WHEN** the pointer is over the pill after a turn added 5,300 tokens to a context filling 37% of a 266,000-token window
- **THEN** the card reads `Cloudy · 37% of 266k` and, below it, that `+5.3k` was added since the last turn

#### Scenario: No change to show
- **WHEN** the pointer is over the pill and no change is shown
- **THEN** the card has the first line alone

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

### Requirement: No change across other conversation swaps
After a clear, the pill SHALL be hidden until the next response. After a branch, the pill SHALL show at once the size read for the point the branch starts from, with no change, or the size Claude Code reports there when the mod has none, or be hidden when no size is known. A change SHALL never be computed between readings of different conversations.

#### Scenario: Clear
- **WHEN** the conversation is cleared
- **THEN** the pill is hidden until the next response, which shows the size with no change

#### Scenario: Branch
- **WHEN** the conversation is branched at a point whose reading was 120,000 tokens
- **THEN** the new branch's pill shows `120k` with no change

### Requirement: Readings kept with the conversation
The mod SHALL keep its latest reading with the conversation itself, in a form the model never reads, and in no other storage. After the mod reloads, the app restarts or the conversation is resumed, the pill SHALL show the size and the change it showed before.

#### Scenario: Mod reloads
- **WHEN** the mod reloads while the pill shows `80k` and `+2.1k`
- **THEN** the pill still shows `80k` and `+2.1k`

#### Scenario: App restarts
- **WHEN** the app restarts and the session is opened again
- **THEN** the pill shows the size and the change it showed before the restart

#### Scenario: Resume
- **WHEN** a conversation is resumed whose last reading was 240,000 tokens with `+2.1k`
- **THEN** the pill shows `240k` and `+2.1k` until the next turn ends

#### Scenario: Nothing for the model
- **WHEN** a reading is kept with the conversation
- **THEN** the context the model is sent does not grow by it

### Requirement: Kept readings are checked
A reading that comes back from the conversation SHALL be used only when it is well formed: non-negative whole token counts, a positive window, a whole share of it, a change that is a whole number or none, a stale flag and the session it was read in. Anything else SHALL be treated as no kept reading.

#### Scenario: Malformed kept reading
- **WHEN** a session is resumed and the reading kept with its conversation has a negative token count
- **THEN** the mod ignores it and the pill shows what it would with no kept reading

### Requirement: Window change follows the model
When the context window changes, for example after switching to a model with a different window, the share and the weather SHALL follow the new window from the next reading.

#### Scenario: Switch to a smaller window
- **WHEN** the context holds 180,000 tokens and the session switches from a 1,000,000-token window to a 200,000-token one
- **THEN** from the next reading the pill shows the Compact soon icon and the card gives 90% of 200k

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
