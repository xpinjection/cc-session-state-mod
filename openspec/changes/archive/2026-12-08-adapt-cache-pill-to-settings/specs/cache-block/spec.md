# Spec Delta

## ADDED Requirements

### Requirement: Caching off
When the conversation's last main-thread request read nothing from the cache and wrote nothing to it, as when prompt caching is off for its model, the pill SHALL show `cache off`, dimmed. Its card SHALL say that prompt caching is off for the model that answered that request, a fallback's when one answered, and that each message sends the whole conversation uncached. The state SHALL end with the first main-thread request that caches something.

#### Scenario: Caching off for the session
- **WHEN** prompt caching is off for the session, and the first response comes back on `claude-opus-5-5` having read and written nothing from the cache
- **THEN** the pill shows `cache off` dimmed, and its card reads `Prompt caching is off for Opus 5.5` and, below it, dimmed, `Each message sends the whole conversation uncached`

#### Scenario: Switch to a model with caching off
- **WHEN** the cache is warm on `claude-opus-5-5`, the session is switched to `claude-haiku-5-5`, whose caching is off, and a message is sent that reads and writes nothing from the cache
- **THEN** the pill shows `cache off` dimmed with no `missed` mark, and its card reads `Prompt caching is off for Haiku 5.5`

#### Scenario: Fallback model with caching off
- **WHEN** the session is on `claude-opus-5-5`, and a request is answered by `claude-sonnet-5-5`, whose caching is off, having read and written nothing from the cache
- **THEN** the pill shows `cache off` dimmed, and its card reads `Prompt caching is off for Sonnet 5.5`

#### Scenario: Back to a model that caches
- **WHEN** the pill shows `cache off` and the next main-thread request writes 77,000 tokens to the cache
- **THEN** the pill shows the time left of the cache it wrote

#### Scenario: Restart while caching is off
- **WHEN** the app restarts and the conversation's last main-thread request read and wrote nothing from the cache
- **THEN** the pill shows `cache off` at once, before any response

## MODIFIED Requirements

### Requirement: Hidden until there is a cache
The pill SHALL be hidden while Claude Code reports nothing cached for the main conversation, such as in a new session before its first response, unless the conversation's last response left a cache to show after a restart or a resume, a miss is kept for its last turn, or its last main-thread request cached nothing (Caching off). Otherwise it SHALL always show.

#### Scenario: New session
- **WHEN** a session starts and no response has come back yet
- **THEN** the cache pill is not shown

#### Scenario: First response
- **WHEN** the first response of the session comes back and Claude Code reports the cache it wrote
- **THEN** the cache pill appears with the time left

#### Scenario: Caching turned off
- **WHEN** prompt caching is turned off for the session and its first response comes back
- **THEN** the cache pill shows `cache off`

### Requirement: Expired
Once the cache has expired, the pill SHALL show that it expired and the tokens the next message writes again (`expired · 741k to rewrite`): in red for a 1-hour cache, and dimmed for a 5-minute one, whose expiry between turns is the usual state.

#### Scenario: Cache lapsed
- **WHEN** a 1-hour cache expired and the next message would write 741,000 tokens again
- **THEN** the pill shows `expired · 741k to rewrite` in red

#### Scenario: 5-minute cache lapsed
- **WHEN** a 5-minute cache expired and the next message would write 52,000 tokens again
- **THEN** the pill shows `expired · 52k to rewrite` dimmed, not in red

### Requirement: One state at a time
When several states apply, the pill SHALL show the first of: caching off, compacted, expired, model changed, warning near expiry, time left.

#### Scenario: Switch after expiry
- **WHEN** the cache has expired and the model is switched
- **THEN** the pill shows `expired · 741k to rewrite`

#### Scenario: Switch near expiry
- **WHEN** the cache expires in 4 minutes and the model is switched
- **THEN** the pill shows `model changed · 741k to rewrite`

#### Scenario: Compaction while caching is off
- **WHEN** the last main-thread request cached nothing and the conversation is compacted
- **THEN** the pill shows `cache off`

### Requirement: Miss detection
A main-thread request SHALL count as a miss when it read from the cache less than three quarters of what the conversation had cached after the previous main-thread request (what that one read and wrote). The first request of a conversation, the first after Claude Code rewrites the conversation (a compaction, or cleared old tool results), and a request that read nothing from the cache and wrote nothing to it SHALL NOT count as misses.

#### Scenario: Whole context written again
- **WHEN** the previous request read 700,000 tokens and wrote 40,000, and this request reads 20,000 and writes 725,000
- **THEN** this request is a miss

#### Scenario: Large tool result in a small conversation
- **WHEN** the previous request read 30,000 tokens and wrote 10,000, and this request reads 40,000 and writes 60,000
- **THEN** this request is not a miss

#### Scenario: Model switch in a short conversation
- **WHEN** the previous request read 49,638 tokens and wrote 26,469, and this request, sent on another model, reads 49,638 and writes 27,803
- **THEN** this request is a miss

#### Scenario: Switch back to a model's earlier cache
- **WHEN** the previous request read 0 tokens and wrote 76,842, and this request, sent on the model before it, reads 75,292
- **THEN** this request is not a miss

#### Scenario: First request after a compaction
- **WHEN** the first request after a compaction reads almost nothing from the cache
- **THEN** it is not a miss

#### Scenario: Rewind to just after a compaction
- **WHEN** the conversation is rewound to just after a compaction, and the next request reads nothing from the cache
- **THEN** that request is not a miss

#### Scenario: Request with caching off
- **WHEN** the previous request read 76,338 tokens and wrote 210, and this request, sent on a model whose caching is off, reads nothing and writes nothing
- **THEN** this request is not a miss

#### Scenario: First request after cleared tool results
- **WHEN** Claude Code clears old tool results from the conversation, with no compaction, and the next request reads nothing from the cache
- **THEN** it is not a miss

### Requirement: Compacted
After a compaction of the main conversation, or after Claude Code clears old tool results from it, until the next response, the pill SHALL show `compacted`, dimmed, since the next message writes a new, smaller cache whatever the old one's state. When the mod holds no reading of the conversation's cache, it SHALL show `compacted` within a minute of Claude Code reporting that the cache must be written again.

#### Scenario: Compaction
- **WHEN** a compaction of the main conversation ends while the pill shows `12 min`
- **THEN** the pill shows `compacted`, dimmed, at once

#### Scenario: Compaction with nothing kept
- **WHEN** the mod holds no reading of the conversation's cache, as when it loaded mid-conversation or a kept reading failed its check, and a compaction of the main conversation ends while the pill shows `60 min`
- **THEN** within a minute of Claude Code reporting that the cache must be written again, the pill shows `compacted`, dimmed

#### Scenario: Cleared tool results
- **WHEN** Claude Code reports that it cleared old tool results from the main conversation, with no compaction
- **THEN** the pill shows `compacted`, dimmed, until the next response

#### Scenario: First response after the compaction
- **WHEN** the first response after that compaction comes back
- **THEN** the pill shows the new cache's time left

### Requirement: Hover card after a model switch
After a model switch while warm, the card SHALL name both models by the band's model names, say that the cache stays with the earlier one, and say until when switching back finds it. When both ids read as the same name, as two ids of one model do, it SHALL give the ids instead, each longer than 32 characters shortened as the band's model names shorten other ids.

#### Scenario: Switched from one model to another
- **WHEN** the pointer is over the pill after a switch from `claude-opus-5-5` to `claude-sonnet-5-5` while the cache is warm until 14:52
- **THEN** the card reads `Model changed: Opus 5.5 → Sonnet 5.5`, then `The cache stays with Opus 5.5: the next message writes 741k again`, then `Switch back before 14:52 and the cache still serves`

#### Scenario: Provider model ids
- **WHEN** the pointer is over the pill after a switch from `us.anthropic.claude-sonnet-4-5-20250929-v1:0` to `us.anthropic.claude-haiku-4-5-20251001-v1:0` while the cache is warm
- **THEN** the card's first line reads `Model changed: Sonnet 4.5 → Haiku 4.5`

#### Scenario: Two ids of one model
- **WHEN** the pointer is over the pill after a switch from `claude-opus-5-5` to `claude-opus-5-5[1m]` while the cache is warm
- **THEN** the card reads `Model changed: claude-opus-5-5 → claude-opus-5-5[1m]`, then `The cache stays with claude-opus-5-5: the next message writes 741k again`
