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
Once the cache has expired, the pill SHALL show that it expired and the tokens the next message writes again (`expired · 741k to rewrite`): in red for a 1-hour cache, and dimmed for a 5-minute one, whose expiry between turns is the usual state.

#### Scenario: Cache lapsed
- **WHEN** a 1-hour cache expired and the next message would write 741,000 tokens again
- **THEN** the pill shows `expired · 741k to rewrite` in red

#### Scenario: 5-minute cache lapsed
- **WHEN** a 5-minute cache expired and the next message would write 52,000 tokens again
- **THEN** the pill shows `expired · 52k to rewrite` dimmed, not in red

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

### Requirement: Kept values are checked
A kept value that comes back from the conversation SHALL be used only when it is well formed: a non-negative whole number of cached tokens, a model name, a miss that is none or known causes with a non-negative whole number of tokens written, whether a compaction came since the last request, the cache's expiry and lifetime or none, whether a turn has ended with a reply (yes for a value kept before that was kept), and the session it was kept in. Anything else SHALL be treated as nothing kept.

#### Scenario: Malformed kept value
- **WHEN** a session is resumed and the value kept with its conversation has a negative token count
- **THEN** the block ignores it: no `missed` mark, no model warning, and the next request is not counted as a miss

### Requirement: Keep-warm button
While the pill shows the time left or the warning near expiry of a 1-hour cache, as Claude Code reports it in the running process, and the cache is not being kept warm, the hover card SHALL add after its state lines the line `Keep it warm while you're away` with `2h`, `4h` and `8h` buttons, during a turn as well as between turns. In every other state, for a 5-minute cache, and while the pill draws the cache as the last response left it, the card SHALL offer no such buttons.

#### Scenario: Warm 1-hour cache
- **WHEN** the pointer is over the pill of a 1-hour cache warm until 14:52, and nothing is being kept warm
- **THEN** the card reads `Cache warm until 14:52 · 1-hour lifetime`, `If it lapses, the next message writes 741k again`, then `Keep it warm while you're away` with `2h`, `4h` and `8h` buttons

#### Scenario: Near expiry
- **WHEN** the pointer is over the pill of a 1-hour cache that expires within the warning threshold
- **THEN** the card ends its state lines with `Keep it warm while you're away` and the `2h`, `4h` and `8h` buttons

#### Scenario: During a turn
- **WHEN** a main-thread turn is running, an earlier turn of the conversation ended with a reply, and Claude Code has reported the 1-hour cache this turn's requests wrote
- **THEN** the card offers the `2h`, `4h` and `8h` buttons

#### Scenario: 5-minute cache
- **WHEN** the pointer is over the pill of a warm 5-minute cache
- **THEN** the card offers no keep-warm buttons

#### Scenario: States that cannot be kept warm
- **WHEN** the pill shows `compacted`, `expired · 741k to rewrite` or `model changed · 741k to rewrite`, or the `missed` mark alone
- **THEN** the card offers no keep-warm buttons

#### Scenario: Before the figures after a restart
- **WHEN** the app restarted and the pill shows the cache as the last response left it
- **THEN** the card offers no keep-warm buttons until Claude Code reports the cache with the next response

### Requirement: Keep-warm button after the first reply
The card SHALL offer no keep-warm buttons until a turn of the conversation has ended with a reply, a response that called no tool.

#### Scenario: First turn still running
- **WHEN** a new session's first turn waits on a permission prompt after its first response
- **THEN** the card offers no keep-warm buttons

#### Scenario: First turn ended
- **WHEN** a new session's first turn has ended with a reply, and the pill shows a warm 1-hour cache
- **THEN** the card offers the `2h`, `4h` and `8h` buttons

#### Scenario: Resumed conversation
- **WHEN** a conversation whose earlier turns ended with replies is resumed, and Claude Code reports its 1-hour cache with the first response
- **THEN** the card offers the `2h`, `4h` and `8h` buttons, during that turn as well

### Requirement: Keep-warm window
A press on `2h`, `4h` or `8h` SHALL keep the cache warm until that long after the press. A message the person sends meanwhile SHALL NOT move that end.

#### Scenario: Press
- **WHEN** the person presses `8h` at 14:40
- **THEN** the cache is kept warm until 22:40

#### Scenario: Press on 4h
- **WHEN** the person presses `4h` at 14:40
- **THEN** the cache is kept warm until 18:40

#### Scenario: Press on 2h
- **WHEN** the person presses `2h` at 14:40
- **THEN** the cache is kept warm until 16:40

#### Scenario: The cache outlasts the window
- **WHEN** the person presses `2h` at 14:40, the 1-hour cache expires at 15:40, and nothing is sent
- **THEN** pings go out at 15:30 and 16:20 and none after, and the cache stays warm until 17:20

#### Scenario: Message during the window
- **WHEN** the cache is kept warm until 22:40 and the person sends a message at 16:00
- **THEN** the cache is still kept warm until 22:40

### Requirement: Pings near expiry
While the cache is kept warm, once 10 minutes or less are left on it, the block SHALL send one ping that reads the conversation from the cache and so renews it, and the pill SHALL show the renewed time left as soon as the ping is answered. No ping SHALL go out while more than 10 minutes are left. When a ping falls due, the block SHALL read the cache's expiry again, and SHALL send nothing if a request renewed the cache meanwhile. A ping SHALL add nothing to the conversation and use no tools.

#### Scenario: Ping at the threshold
- **WHEN** the cache is kept warm until 22:40, nothing is sent, and the 1-hour cache expires at 15:30
- **THEN** at 15:20 one ping goes out, and once it is answered at 15:20 the card reads `Cache warm until 16:20 · 1-hour lifetime`

#### Scenario: Pressed near expiry
- **WHEN** the person presses `8h` while the cache expires in 4 minutes
- **THEN** one ping goes out at once

#### Scenario: A message renews the cache
- **WHEN** the cache is kept warm, a ping was due at 15:20, and a response at 15:05 renews the cache until 16:05
- **THEN** no ping goes out at 15:20, and the next one is due at 15:55

#### Scenario: Renewed just before the ping
- **WHEN** a ping is due at 15:20, and a main-thread request at 15:19 renews the cache until 16:19
- **THEN** no ping goes out at 15:20, and the next one is due at 16:09

#### Scenario: A long turn
- **WHEN** the cache is kept warm and a main-thread turn keeps sending requests for an hour
- **THEN** no ping goes out during that hour, since each request renews the cache

#### Scenario: Nothing for the model
- **WHEN** a ping has been answered
- **THEN** the conversation has no new message, and the model's next request does not include the ping or its answer

### Requirement: Busy API retried
A ping that the API refuses as busy or failing SHALL be sent again after 1 minute, then 2, then 4, each only while it would go out at least a minute before the cache expires. A ping that still fails SHALL stop the warming.

#### Scenario: One retry
- **WHEN** a ping at 15:20 is refused with status 529 and the cache expires at 15:30
- **THEN** the ping is sent again at 15:21

#### Scenario: Retries used up
- **WHEN** a ping at 15:20 and its retries at 15:21, 15:23 and 15:27 are all refused with status 529
- **THEN** the warming stops and the card says `Warming stopped: the ping failed (529) after 3 retries`

#### Scenario: No time left for a retry
- **WHEN** a retry would go out less than a minute before the cache expires
- **THEN** it is not sent and the warming stops with the failure as its reason

### Requirement: A ping result that cannot be recorded
When a ping finds the API busy or failing, finds the cache already gone, or finds nothing to fork, and the block cannot record that result, no further ping of that window SHALL go out in the running process.

#### Scenario: Busy ping not recorded
- **WHEN** a ping at 15:20 is refused with status 529, the cache expires at 15:30, and the block cannot record the retry
- **THEN** no further ping goes out in the running process, neither at 15:21 nor at any time before 15:30

#### Scenario: Warm ping not recorded
- **WHEN** a ping finds the cache warm and renews it until 16:20, and the block cannot record the ping
- **THEN** the next ping goes out at 16:10, as it would have

### Requirement: Warming ends
Warming SHALL end, with no further ping, at the window's end, as soon as the next ping would fall after that end, when the person presses `stop`, and with the Claude Code process: a restart, a resume, a rewind, a branch, a clear or an app quit. A reload of the mod SHALL NOT end it.

#### Scenario: Last ping
- **WHEN** the cache is kept warm until 22:40, and a ping answered at 22:30 renews it until 23:30
- **THEN** warming ends: the `warming` mark goes, and the card offers the `2h`, `4h` and `8h` buttons again

#### Scenario: Stop
- **WHEN** the person presses `stop` while the cache is kept warm
- **THEN** no further ping goes out, the `warming` mark goes, and the card offers the `2h`, `4h` and `8h` buttons again

#### Scenario: Restart while warming
- **WHEN** the app restarts while the cache is kept warm
- **THEN** no ping goes out in the new process and the pill shows no `warming` mark

#### Scenario: Mod reloads
- **WHEN** the mod reloads while the cache is kept warm until 22:40
- **THEN** the cache is still kept warm until 22:40 and the next ping goes out as it would have

### Requirement: Warming stops with a reason
Warming SHALL stop when a ping finds the cache already gone (it read nothing, or wrote a tenth or more of what it read), when the cache's lifetime is no longer 1 hour, after a compaction or a model switch, when the cache expired before a ping went out, or when Claude Code has nothing to fork. The card SHALL then say `Warming stopped:` and why, dimmed, until the next press or the next main-thread response.

#### Scenario: Cache already gone
- **WHEN** a ping reads nothing from the cache and writes 741,000 tokens
- **THEN** no further ping goes out, and the card says `Warming stopped: the cache was already gone`

#### Scenario: Lifetime changed
- **WHEN** a response leaves a 5-minute cache while the cache is kept warm
- **THEN** no ping goes out, and the card says `Warming stopped: the cache lasts 5 minutes now`

#### Scenario: Compaction
- **WHEN** the main conversation is compacted while the cache is kept warm
- **THEN** no further ping goes out, and the card reads `Compacted`, `The next message writes a new, smaller cache`, then `Warming stopped: compacted`

#### Scenario: Model switch
- **WHEN** the session's model is switched while the cache is kept warm
- **THEN** no further ping goes out, and the card says `Warming stopped: model changed`

#### Scenario: Computer asleep
- **WHEN** a ping was due at 15:20, and the computer slept until after the cache expired at 15:30
- **THEN** no ping goes out, and the card says `Warming stopped: the cache expired before the next ping`

#### Scenario: Nothing to fork
- **WHEN** a ping is due and Claude Code answers that it has nothing to fork
- **THEN** no further ping goes out, and the card says `Warming stopped: nothing to fork until the turn ends`

#### Scenario: Next response
- **WHEN** the card says why warming stopped and a main-thread response comes back
- **THEN** that line goes

### Requirement: Warming in the pill and card
While the cache is kept warm, the pill SHALL add a `warming` mark beside its text, and the card SHALL show, in place of the button line, `Warming until 22:40 · next ping at 15:20` with a `stop` button, then dimmed `No ping yet` or how many pings were answered and what they read in all, in the context pill's short form (`3 pings read 2.2M`).

#### Scenario: Before the first ping
- **WHEN** the person pressed `8h` at 14:40 and the 1-hour cache expires at 15:30
- **THEN** the pill adds `warming`, and the card reads `Cache warm until 15:30 · 1-hour lifetime`, `If it lapses, the next message writes 741k again`, `Warming until 22:40 · next ping at 15:20` with a `stop` button, `No ping yet`, then `Restart from now` with `2h`, `4h` and `8h` buttons

#### Scenario: After three pings
- **WHEN** three pings were answered, reading 741,000 tokens each
- **THEN** the card's ping line reads `3 pings read 2.2M`

#### Scenario: One ping
- **WHEN** one ping was answered, reading 741,000 tokens
- **THEN** the card's ping line reads `1 ping read 741k`

#### Scenario: Retry pending
- **WHEN** a ping at 15:20 was refused as busy and is to be sent again at 15:21
- **THEN** the card reads `Warming until 22:40 · next ping at 15:21`

#### Scenario: Mark beside the miss mark
- **WHEN** the cache is kept warm and the last turn missed
- **THEN** the pill shows the time left, `warming` and `missed`

### Requirement: Restart from now
While the cache is kept warm and the pill shows the time left or the warning near expiry of a 1-hour cache as Claude Code reports it, the card SHALL add after the warming lines `Restart from now` with `2h`, `4h` and `8h` buttons. A press SHALL keep the cache warm until that long after the press, whether that is later or earlier than the end it replaces, and SHALL count the pings anew.

#### Scenario: Longer break
- **WHEN** the cache is kept warm until 16:40 and the person presses `8h` beside `Restart from now` at 15:30
- **THEN** the cache is kept warm until 23:30

#### Scenario: Shorter break
- **WHEN** the cache is kept warm until 22:40 and the person presses `2h` beside `Restart from now` at 16:00
- **THEN** the cache is kept warm until 18:00

#### Scenario: Pings counted anew
- **WHEN** the card reads `3 pings read 2.2M` and the person presses `4h` beside `Restart from now`
- **THEN** the card's ping line reads `No ping yet`

#### Scenario: Restart near expiry
- **WHEN** the cache is kept warm, it expires in 4 minutes, no ping is out, and the person presses `2h` beside `Restart from now`
- **THEN** one ping goes out at once

#### Scenario: Not once warming ended
- **WHEN** warming ended or stopped
- **THEN** the card shows no `Restart from now` line

### Requirement: Pings are not the conversation's requests
A ping SHALL NOT count as a miss, SHALL NOT change what the next main-thread request is compared with, and SHALL NOT change the miss mark or the model warning.

#### Scenario: Request after a ping
- **WHEN** the last main-thread request left 741,000 tokens cached, a ping read 741,000 and wrote 300, and the next main-thread request reads 741,000
- **THEN** that request is not a miss

#### Scenario: Miss mark through a ping
- **WHEN** the pill shows `missed` and a ping is answered
- **THEN** the pill still shows `missed` until the next turn's first response
