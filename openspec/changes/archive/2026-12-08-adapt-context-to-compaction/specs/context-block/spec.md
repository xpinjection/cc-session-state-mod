# Spec Delta

## ADDED Requirements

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

### Requirement: Kept compaction state is checked
A reading that comes back from the conversation SHALL be used only when its compaction state is auto-compact on at a positive whole number of tokens, auto-compact off, compaction off, or none. A reading with none, such as one kept before the compaction state was read, SHALL be used as measured against the window, with the compaction state not known.

#### Scenario: Malformed compaction state
- **WHEN** a session is resumed and the reading kept with its conversation says auto-compact is on at 0 tokens
- **THEN** the mod ignores it and the pill shows what it would with no kept reading

#### Scenario: Reading kept before compaction was read
- **WHEN** a session is resumed whose kept reading has no compaction state, 98,300 tokens of a 266,000-token window
- **THEN** the pill shows that reading and its card reads `Cloudy · 37% of 266k`, with no line on what the share is measured against

## MODIFIED Requirements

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

### Requirement: Window change follows the model
When the context window changes, for example after switching to a model with a different window, the share, the weather and the auto-compact point SHALL follow the new window from the next reading.

#### Scenario: Switch to a smaller window
- **WHEN** auto-compact is on, the session switches from a 1,000,000-token window with its auto-compact point at 900,000 tokens to a 200,000-token one with its point at 160,000, and the next reading holds 150,000 tokens
- **THEN** from that reading the pill shows the Compact soon icon and the card reads `Compact soon · 94%` and `Auto-compact is on at 160k`

#### Scenario: Switch to a smaller window with auto-compact off
- **WHEN** auto-compact is off, the context holds 180,000 tokens, and the session switches from a 1,000,000-token window to a 200,000-token one
- **THEN** from the next reading the pill shows the Compact soon icon and the card gives 90% of 200k

## REMOVED Requirements

### Requirement: Weather from the share of the window
**Reason**: While auto-compact is on, the weather now measures the context against the auto-compact point instead of the window, so that Compact soon means auto-compact is near.
**Migration**: See "What the share is measured against" and "Weather from the share in use", which keep the same bands, icons and colors; "Nearly full when compaction is off" names the last band when compaction cannot run.
