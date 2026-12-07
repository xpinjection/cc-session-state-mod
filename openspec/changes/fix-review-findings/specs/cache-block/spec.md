## ADDED Requirements

### Requirement: A ping result that cannot be recorded
When a ping finds the API busy or failing, finds the cache already gone, or finds nothing to fork, and the block cannot record that result, no further ping of that window SHALL go out in the running process.

#### Scenario: Busy ping not recorded
- **WHEN** a ping at 15:20 is refused with status 529, the cache expires at 15:30, and the block cannot record the retry
- **THEN** no further ping goes out in the running process, neither at 15:21 nor at any time before 15:30

#### Scenario: Warm ping not recorded
- **WHEN** a ping finds the cache warm and renews it until 16:20, and the block cannot record the ping
- **THEN** the next ping goes out at 16:10, as it would have

## MODIFIED Requirements

### Requirement: The cache before the figures after a restart or a resume
After a restart or a resume, until Claude Code reports the cache with the next response, the pill SHALL show the cache as the conversation's last main-thread response, or the last keep-warm ping that found it warm, left it, in the states above, and its card SHALL add `As the last response left it`. After a rewind or a branch it SHALL NOT, since the expiry kept at that point is only a lower bound.

#### Scenario: Restart while warm
- **WHEN** the app restarts and the conversation's last response left a 1-hour cache warm until 14:52, now 30 minutes away
- **THEN** the pill shows `30 min`, and the card reads `Cache warm until 14:52 · 1-hour lifetime`, `If it lapses, the next message writes 741k again` and `As the last response left it`

#### Scenario: Restart after keep-warm pings
- **WHEN** the last response left a 1-hour cache holding 741,000 tokens warm until 15:30, a ping answered at 15:20 renewed it until 16:20, and the app restarts at 15:50
- **THEN** the pill shows `30 min`, and the card reads `Cache warm until 16:20 · 1-hour lifetime`, `If it lapses, the next message writes 741k again` and `As the last response left it`

#### Scenario: Restart after the expiry
- **WHEN** the app restarts more than an hour after the last response left a 1-hour cache holding 741,000 tokens
- **THEN** the pill shows `expired · 741k to rewrite` in red

#### Scenario: Rewind before the figures
- **WHEN** the conversation is rewound or branched, and Claude Code reports no cache yet
- **THEN** the pill shows no time

### Requirement: Kept with the conversation
What the miss mark and the model warning need, and the cache's expiry and lifetime as the last main-thread response or keep-warm ping left them, SHALL be kept with the conversation itself, in a form the model never reads, and in no other storage. A reload, a restart or a resume SHALL bring back the miss mark the conversation had. A rewind or a branch SHALL bring back what stood at that point, and the next request SHALL be compared with that point. After a clear, nothing is kept.

#### Scenario: Mod reloads
- **WHEN** the mod reloads while the pill shows `missed`
- **THEN** the pill still shows `missed`

#### Scenario: Resume
- **WHEN** a conversation whose last turn missed is resumed
- **THEN** the pill shows `missed` until the next turn's first response

#### Scenario: A ping renews the kept expiry
- **WHEN** the last response left 741,000 tokens cached with a miss mark, and a ping finds the cache warm and renews it until 16:20
- **THEN** the expiry kept with the conversation is 16:20, and the tokens cached, the miss mark and the model kept are unchanged

#### Scenario: Rewind
- **WHEN** the conversation is rewound to a point where 300,000 tokens were cached, and the next request reads 290,000 tokens from the cache
- **THEN** that request is not a miss

#### Scenario: Rewind that rewrites the cache
- **WHEN** the conversation is rewound to a point where 79,000 tokens were cached, and the next request reads nothing from the cache and writes 79,000 tokens
- **THEN** that request is a miss, and the card gives the cause as unknown

#### Scenario: Clear
- **WHEN** the conversation is cleared and its first request reads nothing from the cache
- **THEN** that request is not a miss and the pill shows no `missed` mark

#### Scenario: Nothing for the model
- **WHEN** the block keeps its value with the conversation
- **THEN** the context the model is sent does not grow by it
