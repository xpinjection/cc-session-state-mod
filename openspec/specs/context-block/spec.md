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

### Requirement: What the share is measured against
The share in use SHALL be the context size over the auto-compact point while auto-compact is on, and the share of the model's context window while it is off, in whole percent rounded to the nearest and at most 100. The point and whether auto-compact is on SHALL be as Claude Code reports them. When Claude Code reports neither, the share SHALL be the window's, as when auto-compact is off.

#### Scenario: Auto-compact on
- **WHEN** the context holds 130,000 tokens and Claude Code reports auto-compact on at 213,000 tokens of a 266,000-token window
- **THEN** the share is 61%

#### Scenario: Auto-compact off
- **WHEN** the context holds 218,000 tokens of a 266,000-token window and Claude Code reports auto-compact off
- **THEN** the share is 82%

#### Scenario: Past the auto-compact point
- **WHEN** the context holds 220,000 tokens and auto-compact is on at 213,000 tokens
- **THEN** the share is 100%

#### Scenario: Nothing reported about compaction
- **WHEN** the context holds 98,300 tokens of a 266,000-token window and Claude Code reports neither an auto-compact point nor whether auto-compact is on
- **THEN** the share is 37%, of the window

### Requirement: Weather from the share in use
The pill SHALL show a weather icon chosen from the share in use: under 25% Clear, under 50% Cloudy, under 75% Showers, under 90% Storm, otherwise Compact soon. Each weather SHALL have its own icon and color.

#### Scenario: Low share
- **WHEN** the share in use is 12%
- **THEN** the pill shows the Clear icon

#### Scenario: Band boundary
- **WHEN** the share in use is exactly 50%
- **THEN** the pill shows the Showers icon

#### Scenario: Near full
- **WHEN** the share in use is 93%
- **THEN** the pill shows the Compact soon icon

#### Scenario: Auto-compact near, window not
- **WHEN** the context holds 195,000 tokens of a 266,000-token window and auto-compact is on at 213,000 tokens
- **THEN** the pill shows the Compact soon icon, for a share of 92%

### Requirement: Nearly full when compaction is off
When compaction is off altogether, so that neither auto-compact nor `/compact` can run, the last weather band SHALL be named Nearly full in place of Compact soon, with the same icon and color.

#### Scenario: Compaction off
- **WHEN** compaction is off altogether and the context holds 248,000 tokens of a 266,000-token window
- **THEN** the pill shows the Compact soon icon and the card names the weather Nearly full

#### Scenario: Only auto-compact off
- **WHEN** auto-compact is off, `/compact` can run, and the context holds 248,000 tokens of a 266,000-token window
- **THEN** the card names the weather Compact soon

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
The pill SHALL have a hover card. Its first line SHALL give the weather's name and the share in use, with the window when the share is measured against it. Below it, a line SHALL say what the share is measured against, unless that is not known. When a change is shown, a last line SHALL give the change and that it is measured since the last turn.

#### Scenario: After a turn
- **WHEN** the pointer is over the pill after a turn added 5,300 tokens to a context of 98,300 tokens, with auto-compact on at 213,000 tokens
- **THEN** the card reads `Cloudy · 46%`, then `Auto-compact is on at 213k`, then that `+5.3k` was added since the last turn

#### Scenario: Auto-compact off
- **WHEN** the pointer is over the pill while auto-compact is off and the context holds 218,000 tokens of a 266,000-token window
- **THEN** the card reads `Storm · 82% of 266k` and, below it, `Auto-compact is off`

#### Scenario: Compaction off
- **WHEN** the pointer is over the pill while compaction is off altogether and the context holds 160,000 tokens of a 266,000-token window
- **THEN** the card reads `Showers · 60% of 266k` and, below it, `Compaction is off`

#### Scenario: Compaction off and nearly full
- **WHEN** the pointer is over the pill while compaction is off altogether and the context holds 248,000 tokens of a 266,000-token window
- **THEN** the card reads `Nearly full · 93% of 266k` and, below it, `Compaction is off: /clear or a new session frees the window`

#### Scenario: Compaction state not known
- **WHEN** the pointer is over the pill while the context holds 98,300 tokens of a 266,000-token window and the compaction state is not known
- **THEN** the card's first line reads `Cloudy · 37% of 266k`, and no line says what the share is measured against

#### Scenario: No change to show
- **WHEN** the pointer is over the pill, auto-compact is on and no change is shown
- **THEN** the card has the first line and the line on auto-compact alone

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
- **THEN** the card gives the weather and share of the last size, the line on what that share was measured against, and, below them, that the size updates after the next response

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

### Requirement: Kept compaction state is checked
A reading that comes back from the conversation SHALL be used only when its compaction state is auto-compact on at a positive whole number of tokens, auto-compact off, compaction off, or none. A reading with none, such as one kept before the compaction state was read, SHALL be used as measured against the window, with the compaction state not known.

#### Scenario: Malformed compaction state
- **WHEN** a session is resumed and the reading kept with its conversation says auto-compact is on at 0 tokens
- **THEN** the mod ignores it and the pill shows what it would with no kept reading

#### Scenario: Reading kept before compaction was read
- **WHEN** a session is resumed whose kept reading has no compaction state, 98,300 tokens of a 266,000-token window
- **THEN** the pill shows that reading and its card reads `Cloudy · 37% of 266k`, with no line on what the share is measured against

### Requirement: Window change follows the model
When the context window changes, for example after switching to a model with a different window, the share, the weather and the auto-compact point SHALL follow the new window from the next reading.

#### Scenario: Switch to a smaller window
- **WHEN** auto-compact is on, the session switches from a 1,000,000-token window with its auto-compact point at 900,000 tokens to a 200,000-token one with its point at 160,000, and the next reading holds 150,000 tokens
- **THEN** from that reading the pill shows the Compact soon icon and the card reads `Compact soon · 94%` and `Auto-compact is on at 160k`

#### Scenario: Switch to a smaller window with auto-compact off
- **WHEN** auto-compact is off, the context holds 180,000 tokens, and the session switches from a 1,000,000-token window to a 200,000-token one
- **THEN** from the next reading the pill shows the Compact soon icon and the card gives 90% of 200k

### Requirement: Compaction state follows the next reading
The auto-compact point and whether auto-compact and compaction are on SHALL be read with each reading at the end of a main-thread turn and kept with it. A change to them, such as turning auto-compact off, SHALL show from the next reading. A reload, a restart, a resume, a rewind or a branch SHALL show them as kept, until the next reading.

#### Scenario: Auto-compact turned off
- **WHEN** the pill shows a share of 70% against an auto-compact point of 213,000 tokens and the person turns auto-compact off
- **THEN** the pill and its card stay as they were until the next reading

#### Scenario: Next reading after auto-compact was turned off
- **WHEN** the next main-thread turn then ends with the context at 152,000 tokens of a 266,000-token window
- **THEN** the card reads `Showers · 57% of 266k` and, below it, `Auto-compact is off`

#### Scenario: Resume
- **WHEN** a conversation is resumed whose last reading was measured against an auto-compact point of 213,000 tokens
- **THEN** the card says `Auto-compact is on at 213k` until the next reading

### Requirement: No compaction state when a session starts
A reading taken when a session starts with nothing kept SHALL carry no compaction state and SHALL be measured against the window until the next turn's reading, since the point Claude Code reports before the process's first request can change with it.

#### Scenario: Reading when a session starts
- **WHEN** a conversation with no kept reading is resumed, the context holds 300,000 tokens of a 1,000,000-token window, and Claude Code reports auto-compact on at 967,000 tokens
- **THEN** the card reads `Cloudy · 30% of 1M`, with no line on what the share is measured against, until the next turn's reading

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

### Requirement: Share during a turn
During a turn, the share of each main-thread response's size SHALL be measured against what the last reading was measured against, and before the conversation's first reading, against the window.

#### Scenario: Response during a turn
- **WHEN** the last reading was measured against auto-compact on at 213,000 tokens, and a response during the turn comes back with the context at 150,000 tokens
- **THEN** the pill shows the Showers icon and the card reads `Showers · 70%`, then `Auto-compact is on at 213k`

#### Scenario: First turn
- **WHEN** the session's first turn gets a response with the context at 61,000 tokens of a 266,000-token window
- **THEN** the card reads `Clear · 23% of 266k`, with no line on what the share is measured against

#### Scenario: First turn ends
- **WHEN** that turn then ends with the context at 61,000 tokens and Claude Code reports auto-compact on at 213,000 tokens
- **THEN** the card reads `Cloudy · 29%`, then `Auto-compact is on at 213k`
