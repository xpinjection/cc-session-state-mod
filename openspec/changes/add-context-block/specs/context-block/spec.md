# Spec Delta

## Purpose

The context block is the band's pill for the main conversation's context: how big it is, how much of the model's window it fills, and how much it changed, kept right through compactions, rewinds and other conversation swaps.

## ADDED Requirements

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
The pill SHALL show how much the context size changed since the previous reading, in the same short form with a sign (`+5.3k`, `-412k`). A reading is taken at the end of each main-thread turn, after a compaction and after a rewind. The change SHALL be hidden when it is zero or when there is no previous reading to compare with.

#### Scenario: A turn adds to the context
- **WHEN** a main-thread turn ends with the context at 53,300 tokens and the previous reading was 48,000
- **THEN** the pill shows `+5.3k`

#### Scenario: No change
- **WHEN** a main-thread turn ends with the same size as the previous reading
- **THEN** no change is shown

#### Scenario: First reading
- **WHEN** the first reading of the session arrives
- **THEN** the pill shows the size and no change

### Requirement: Main thread only
The pill SHALL follow the main conversation only. A subagent's turns and compactions SHALL NOT change the size, the weather or the change the pill shows.

#### Scenario: Subagent turn ends
- **WHEN** a subagent's turn ends while the main thread is still working
- **THEN** the pill stays as it was

### Requirement: Hover card
The pill SHALL have a hover card. Its first line SHALL give the weather's name and the share of the window, such as `Cloudy · 37% of 266k`. When a change is shown, a second line SHALL give the change and what it is measured since: the last turn, the compaction or the rewind.

#### Scenario: After a turn
- **WHEN** the pointer is over the pill after a turn added 5,300 tokens to a context filling 37% of a 266,000-token window
- **THEN** the card reads `Cloudy · 37% of 266k` and, below it, that `+5.3k` was added since the last turn

#### Scenario: After a compaction
- **WHEN** the pointer is over the pill right after a compaction removed 412,000 tokens
- **THEN** the card's second line gives `-412k` since the compaction

### Requirement: Hidden until there is a size
The pill SHALL be hidden while Claude Code reports no context size for the conversation, such as in a new session before its first response.

#### Scenario: New session
- **WHEN** a session starts and no response has come back yet
- **THEN** the pill is not shown

#### Scenario: First response
- **WHEN** the first response of the session comes back
- **THEN** the pill appears with the size and no change

### Requirement: Compaction updates at once
After a compaction of the main conversation, the pill SHALL show the new size at once, without waiting for the next response, and the change SHALL show the drop. When the new size is not known, the pill SHALL show the stale state.

#### Scenario: Compaction with a known size
- **WHEN** a compaction brings the context from 512,000 to 100,000 tokens
- **THEN** the pill shows `100k` and `-412k` at once

#### Scenario: Compaction with an unknown size
- **WHEN** a compaction ends and its new size is not known
- **THEN** the pill shows the stale state until the next response

### Requirement: Rewind shows the drop at once
After the main conversation is rewound, the pill SHALL show at once the size read when the turn at the rewind point ended, and the change SHALL show the difference from the size before the rewind. A rewind to before the first prompt SHALL hide the pill, as in a new session.

#### Scenario: Rewind to a turn the mod read
- **WHEN** the context is at 180,000 tokens and the conversation is rewound to a point where the turn's reading was 150,000
- **THEN** the pill shows `150k` and `-30k` at once

#### Scenario: Rewind to before the first prompt
- **WHEN** the conversation is rewound to before its first prompt
- **THEN** the pill is hidden until the next response

### Requirement: Stale state
When the shown size is known to be out of date and the right one is not known, the pill SHALL show the last size dimmed, hide the change, and its hover card SHALL say that the size updates after the next response. The next response SHALL replace the stale state with a fresh size and no change.

#### Scenario: Rewind to a point the mod did not read
- **WHEN** the conversation is rewound to a point whose turn the mod has no reading for, such as one from before the mod was installed
- **THEN** the pill shows the last size dimmed, no change, and a card saying it updates after the next response

#### Scenario: Next response after the stale state
- **WHEN** a response comes back while the pill is in the stale state
- **THEN** the pill shows the fresh size, not dimmed, and no change

### Requirement: No change across other conversation swaps
After a clear, the pill SHALL be hidden until the next response. After a branch or a resume, the pill SHALL show the size last read for the conversation now open, with no change, or be hidden when no size is known for it. A change SHALL never be computed between readings of different conversations.

#### Scenario: Clear
- **WHEN** the conversation is cleared
- **THEN** the pill is hidden until the next response, which shows the size with no change

#### Scenario: Resume
- **WHEN** another conversation is resumed whose last reading was 240,000 tokens
- **THEN** the pill shows `240k` with no change until the next turn ends

#### Scenario: Branch
- **WHEN** the conversation is branched at 120,000 tokens
- **THEN** the new branch's pill shows `120k` with no change

### Requirement: Readings kept with the conversation
The mod SHALL keep its latest reading with the conversation itself, in a form the model never reads, and in no other storage. After the mod reloads or the app restarts, the pill SHALL show the size and the change it showed before.

#### Scenario: Mod reloads
- **WHEN** the mod reloads while the pill shows `80k` and `+2.1k`
- **THEN** the pill still shows `80k` and `+2.1k`

#### Scenario: App restarts
- **WHEN** the app restarts and the session is opened again
- **THEN** the pill shows the size and the change it showed before the restart

#### Scenario: Nothing for the model
- **WHEN** a reading is kept with the conversation
- **THEN** the context the model is sent does not grow by it

### Requirement: Kept readings are checked
A reading that comes back from the conversation SHALL be used only when it is well formed: non-negative whole token counts, a positive window and a known cause for the change. Anything else SHALL be treated as no kept reading.

#### Scenario: Malformed kept reading
- **WHEN** a session is resumed and the reading kept with its conversation has a negative token count
- **THEN** the mod ignores it and the pill shows what it would with no kept reading

### Requirement: Window change follows the model
When the context window changes, for example after switching to a model with a different window, the share and the weather SHALL follow the new window from the next reading.

#### Scenario: Switch to a smaller window
- **WHEN** the context holds 180,000 tokens and the session switches from a 1,000,000-token window to a 200,000-token one
- **THEN** from the next reading the pill shows the Compact soon icon and the card gives 90% of 200k
