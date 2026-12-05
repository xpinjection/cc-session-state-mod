# cache-block Specification

## Purpose

The cache block is the band's pill for the main conversation's prompt cache: how long it stays warm, how many tokens lapsing would write again, and what threw it away, a model switch before it happens or a miss after.

## Requirements

### Requirement: Place in the band
The cache pill SHALL show right after the 7-day pill in the band's order, right after the 5-hour pill while the 7-day pill is hidden, and right after the context pill while both are hidden.

#### Scenario: Both pills shown
- **WHEN** the context pill and the cache pill both have something to show
- **THEN** the cache pill is drawn to the right of the context pill

#### Scenario: All three pills shown
- **WHEN** the context, 5-hour and cache pills have something to show and the 7-day pill is hidden
- **THEN** the cache pill is drawn right after the 5-hour pill

#### Scenario: 5-hour pill hidden
- **WHEN** the context, 7-day and cache pills have something to show and the 5-hour pill is hidden
- **THEN** the cache pill is drawn right after the 7-day pill

#### Scenario: Every limit pill shown
- **WHEN** the context, 5-hour, 7-day and cache pills all have something to show
- **THEN** the cache pill is drawn right after the 7-day pill

#### Scenario: Both limit pills hidden
- **WHEN** the context pill and the cache pill have something to show and the 5-hour and 7-day pills are hidden
- **THEN** the cache pill is drawn right after the context pill

### Requirement: Hidden until there is a cache
The pill SHALL be hidden while Claude Code reports nothing cached for the main conversation, such as in a new session before its first response, or with prompt caching turned off, unless the conversation's last response left a cache to show after a restart or a resume, or a miss is kept for its last turn. Otherwise it SHALL always show.

#### Scenario: New session
- **WHEN** a session starts and no response has come back yet
- **THEN** the cache pill is not shown

#### Scenario: First response
- **WHEN** the first response of the session comes back and Claude Code reports the cache it wrote
- **THEN** the cache pill appears with the time left

#### Scenario: Caching turned off
- **WHEN** prompt caching is turned off for the session
- **THEN** the cache pill is not shown

### Requirement: Time left
While the cache is warm, the pill SHALL show the time until it expires, as Claude Code reports it, in whole minutes rounded down (`47 min`), and `< 1 min` under a minute.

#### Scenario: Minutes left
- **WHEN** the cache expires in 47 minutes and 40 seconds
- **THEN** the pill shows `47 min`

#### Scenario: Minutes left on a 5-minute cache
- **WHEN** a 5-minute cache expires in 3 minutes and 20 seconds
- **THEN** the pill shows `3 min`

### Requirement: Warning near expiry
Under 10 minutes left on a 1-hour cache, or under 1 minute on a 5-minute one, the pill SHALL turn amber and add the tokens the next message would write again if the cache lapsed, in the context pill's short form (`4 min · 741k at stake`).

#### Scenario: Just under the threshold
- **WHEN** a 1-hour cache expires in 9 minutes and 59 seconds and the next message would write 741,000 tokens again
- **THEN** the pill shows `9 min · 741k at stake` in amber

#### Scenario: At the threshold
- **WHEN** a 1-hour cache expires in exactly 10 minutes
- **THEN** the pill shows `10 min`, not in amber

#### Scenario: End of a 5-minute cache
- **WHEN** a 5-minute cache expires in 40 seconds and the next message would write 52,000 tokens again
- **THEN** the pill shows `< 1 min · 52k at stake` in amber

### Requirement: Expired
Once the cache has expired, the pill SHALL show in red that it expired and the tokens the next message writes again (`expired · 741k to rewrite`).

#### Scenario: Cache lapsed
- **WHEN** the cache expired and the next message would write 741,000 tokens again
- **THEN** the pill shows `expired · 741k to rewrite` in red

### Requirement: Compacted
After a compaction of the main conversation, until the next response, the pill SHALL show `compacted`, dimmed, since the next message writes a new, smaller cache whatever the old one's state.

#### Scenario: Compaction
- **WHEN** a compaction of the main conversation ends while the pill shows `12 min`
- **THEN** the pill shows `compacted`, dimmed, at once

#### Scenario: First response after the compaction
- **WHEN** the first response after that compaction comes back
- **THEN** the pill shows the new cache's time left

### Requirement: Model switch warning
While the cache is warm, when the session's model is no longer the one the last main-thread request was sent with, the pill SHALL show in amber that the model changed and the tokens the next message writes again (`model changed · 741k to rewrite`), before anything is sent: as soon as the switch is made, and within a minute at the latest.

#### Scenario: Switch while warm
- **WHEN** the cache is warm, the last request was sent with one model, and the session is switched to another while the next message would write 741,000 tokens again
- **THEN** as soon as the switch is made, before anything is sent, the pill shows `model changed · 741k to rewrite` in amber

#### Scenario: Switch back
- **WHEN** the session is switched back to the model of the last request while the cache is still warm
- **THEN** the pill shows the time left again

#### Scenario: Next message on the new model
- **WHEN** a message is sent on the new model
- **THEN** the warning goes, and the pill shows the time left of the cache that message wrote

### Requirement: One state at a time
When several states apply, the pill SHALL show the first of: compacted, expired, model changed, warning near expiry, time left.

#### Scenario: Switch after expiry
- **WHEN** the cache has expired and the model is switched
- **THEN** the pill shows `expired · 741k to rewrite`

#### Scenario: Switch near expiry
- **WHEN** the cache expires in 4 minutes and the model is switched
- **THEN** the pill shows `model changed · 741k to rewrite`

### Requirement: Miss detection
A main-thread request SHALL count as a miss when it read from the cache less than three quarters of what the conversation had cached after the previous main-thread request (what that one read and wrote). The first request of a conversation, and the first after a compaction, SHALL NOT count as misses.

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

### Requirement: Miss mark
When a main-thread turn has a request that missed, the pill SHALL add an amber `missed` beside whatever it shows, until the first response of the next main-thread turn.

#### Scenario: Turn misses on its first request
- **WHEN** a turn's first request misses and its later requests read from the cache again
- **THEN** the pill shows the time left and `missed` until the next turn's first response

#### Scenario: Next turn reads the cache
- **WHEN** the next turn's first request is not a miss
- **THEN** the `missed` mark goes

#### Scenario: Mark next to another state
- **WHEN** a turn missed and the cache then expires before the next turn
- **THEN** the pill shows `expired · 741k to rewrite` and `missed`

### Requirement: The cache before the figures after a restart or a resume
After a restart or a resume, until Claude Code reports the cache with the next response, the pill SHALL show the cache as the conversation's last main-thread response left it, in the states above, and its card SHALL add `As the last response left it`. After a rewind or a branch it SHALL NOT, since the expiry kept at that point is only a lower bound.

#### Scenario: Restart while warm
- **WHEN** the app restarts and the conversation's last response left a 1-hour cache warm until 14:52, now 30 minutes away
- **THEN** the pill shows `30 min`, and the card reads `Cache warm until 14:52 · 1-hour lifetime`, `If it lapses, the next message writes 741k again` and `As the last response left it`

#### Scenario: Restart after the expiry
- **WHEN** the app restarts more than an hour after the last response left a 1-hour cache holding 741,000 tokens
- **THEN** the pill shows `expired · 741k to rewrite` in red

#### Scenario: Rewind before the figures
- **WHEN** the conversation is rewound or branched, and Claude Code reports no cache yet
- **THEN** the pill shows no time

### Requirement: Miss mark before the figures
After a rewind or a branch, or a restart or a resume with no cache kept from the last response, Claude Code reports the cache only with the next response. Until then, when the conversation's last main-thread turn missed, the pill SHALL show the amber `missed` mark alone, with no time and no tokens, and its card SHALL say that the figures come with the next response, followed by the miss lines.

#### Scenario: Branch after a miss
- **WHEN** a conversation is branched from a point whose turn missed because the tools changed, writing 741,000 tokens again, and Claude Code reports no cache yet
- **THEN** the pill shows `missed` alone, and the card reads `Cache figures come with the next response`, then `This turn missed the cache: tools changed` and `It wrote 741k again`

#### Scenario: The next response
- **WHEN** the next turn's first response comes back and its request did not miss
- **THEN** the `missed` mark goes and the pill shows the time left

### Requirement: Main thread only
The pill SHALL follow the main conversation only. A subagent's requests SHALL NOT count as misses and SHALL NOT change what the next main-thread request is compared with.

#### Scenario: Subagent request reads nothing
- **WHEN** a subagent's request reads nothing from the cache
- **THEN** the pill shows no `missed` mark for it

### Requirement: Updates as time passes
The pill SHALL change on its own as time passes, without waiting for another event: when the minute shown changes, when the warning threshold is crossed, and when the cache expires. When a response moves the expiry, it SHALL show the new time at once.

#### Scenario: A minute passes
- **WHEN** the pill shows `47 min` and a minute passes with nothing sent
- **THEN** the pill shows `46 min`

#### Scenario: Expiry passes
- **WHEN** the pill shows `< 1 min · 741k at stake` and the cache expires with nothing sent
- **THEN** the pill shows `expired · 741k to rewrite`

#### Scenario: A response renews the cache
- **WHEN** a response comes back while the pill shows `12 min`
- **THEN** the pill shows the renewed time left at once

### Requirement: Hover card for each state
The pill SHALL have a hover card. Its first line SHALL say the state with the expiry time as a clock time, and a detail line SHALL give the tokens the next message would write again: warm until a time with the cache's lifetime, expires at a time, expired at a time, or compacted.

#### Scenario: Warm
- **WHEN** the pointer is over the pill of a 1-hour cache warm until 14:52, and the next message would write 741,000 tokens again if it lapsed
- **THEN** the card reads `Cache warm until 14:52 · 1-hour lifetime` and, below it, `If it lapses, the next message writes 741k again`

#### Scenario: Near expiry
- **WHEN** the pointer is over the pill of a cache that expires at 14:52 within the warning threshold
- **THEN** the card reads `Cache expires at 14:52` and, below it, `Send before then, or the next message writes 741k again`

#### Scenario: Expired
- **WHEN** the pointer is over the pill of a cache that expired at 14:52
- **THEN** the card reads `Cache expired at 14:52` and, below it, `The next message writes 741k again`

#### Scenario: Compacted
- **WHEN** the pointer is over the pill after a compaction
- **THEN** the card reads `Compacted` and, below it, `The next message writes a new, smaller cache`

### Requirement: Hover card after a model switch
After a model switch while warm, the card SHALL name both models as Claude Code names them, say that the cache stays with the earlier one, and say until when switching back finds it.

#### Scenario: Switched from one model to another
- **WHEN** the pointer is over the pill after a switch from `claude-opus-5-5` to `claude-sonnet-5-5` while the cache is warm until 14:52
- **THEN** the card reads `Model changed: claude-opus-5-5 → claude-sonnet-5-5`, then `The cache stays with claude-opus-5-5: the next message writes 741k again`, then `Switch back before 14:52 and the cache still serves`

### Requirement: Miss in the hover card
While the miss mark shows, the card SHALL end with the causes Claude Code gives for the turn's misses, in plain words, and the tokens they wrote again. With several misses in the turn, it SHALL give every cause once and the tokens summed. When a request that missed was sent on another model than the main-thread request before it, the causes SHALL include `model changed`, whether Claude Code gives it or not. With no cause given or known, it SHALL say the cause is unknown.

#### Scenario: One miss with a cause
- **WHEN** the pointer is over the pill after a turn whose one miss wrote 741,000 tokens again because the tools changed
- **THEN** the card ends with `This turn missed the cache: tools changed` and, below it, `It wrote 741k again`

#### Scenario: Expired cause
- **WHEN** the turn missed because a 1-hour cache had expired
- **THEN** the card names the cause `expired after 1 hour`

#### Scenario: No cause given
- **WHEN** the turn missed on the same model as the request before it and Claude Code gave no cause
- **THEN** the card ends with `This turn missed the cache: unknown cause`

#### Scenario: Causes of an earlier miss
- **WHEN** the turn missed on the same model as the request before it, and Claude Code still reports the causes of an earlier miss but none new
- **THEN** the card ends with `This turn missed the cache: unknown cause`

#### Scenario: Miss after a model switch
- **WHEN** the turn missed on another model than the request before it and Claude Code gave no cause
- **THEN** the card ends with `This turn missed the cache: model changed`

### Requirement: Kept with the conversation
What the miss mark and the model warning need, and the cache's expiry and lifetime as the last main-thread response left them, SHALL be kept with the conversation itself, in a form the model never reads, and in no other storage. A reload, a restart or a resume SHALL bring back the miss mark the conversation had. A rewind or a branch SHALL bring back what stood at that point, and the next request SHALL be compared with that point. After a clear, nothing is kept.

#### Scenario: Mod reloads
- **WHEN** the mod reloads while the pill shows `missed`
- **THEN** the pill still shows `missed`

#### Scenario: Resume
- **WHEN** a conversation whose last turn missed is resumed
- **THEN** the pill shows `missed` until the next turn's first response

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

### Requirement: Kept values are checked
A kept value that comes back from the conversation SHALL be used only when it is well formed: a non-negative whole number of cached tokens, a model name, a miss that is none or known causes with a non-negative whole number of tokens written, whether a compaction came since the last request, the cache's expiry and lifetime or none, and the session it was kept in. Anything else SHALL be treated as nothing kept.

#### Scenario: Malformed kept value
- **WHEN** a session is resumed and the value kept with its conversation has a negative token count
- **THEN** the block ignores it: no `missed` mark, no model warning, and the next request is not counted as a miss
