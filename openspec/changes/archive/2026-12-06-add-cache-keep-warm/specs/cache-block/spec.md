# Spec Delta

## ADDED Requirements

### Requirement: Keep-warm button
While the pill shows the time left or the warning near expiry of a 1-hour cache, as Claude Code reports it in the running process, and the cache is not being kept warm, the hover card SHALL add after its state lines the line `Keep it warm while you're away` with a `keep warm 8h` button, during a turn as well as between turns. In every other state, for a 5-minute cache, and while the pill draws the cache as the last response left it, the card SHALL offer no such button.

#### Scenario: Warm 1-hour cache
- **WHEN** the pointer is over the pill of a 1-hour cache warm until 14:52, and nothing is being kept warm
- **THEN** the card reads `Cache warm until 14:52 · 1-hour lifetime`, `If it lapses, the next message writes 741k again`, then `Keep it warm while you're away` with a `keep warm 8h` button

#### Scenario: Near expiry
- **WHEN** the pointer is over the pill of a 1-hour cache that expires within the warning threshold
- **THEN** the card ends its state lines with `Keep it warm while you're away` and a `keep warm 8h` button

#### Scenario: During a turn
- **WHEN** a main-thread turn is running, an earlier turn of the conversation ended with a reply, and Claude Code has reported the 1-hour cache this turn's requests wrote
- **THEN** the card offers the `keep warm 8h` button

#### Scenario: 5-minute cache
- **WHEN** the pointer is over the pill of a warm 5-minute cache
- **THEN** the card offers no `keep warm 8h` button

#### Scenario: States that cannot be kept warm
- **WHEN** the pill shows `compacted`, `expired · 741k to rewrite` or `model changed · 741k to rewrite`, or the `missed` mark alone
- **THEN** the card offers no `keep warm 8h` button

#### Scenario: Before the figures after a restart
- **WHEN** the app restarted and the pill shows the cache as the last response left it
- **THEN** the card offers no `keep warm 8h` button until Claude Code reports the cache with the next response

### Requirement: Keep-warm button after the first reply
The card SHALL offer no `keep warm 8h` button until a turn of the conversation has ended with a reply, a response that called no tool.

#### Scenario: First turn still running
- **WHEN** a new session's first turn waits on a permission prompt after its first response
- **THEN** the card offers no `keep warm 8h` button

#### Scenario: First turn ended
- **WHEN** a new session's first turn has ended with a reply, and the pill shows a warm 1-hour cache
- **THEN** the card offers the `keep warm 8h` button

#### Scenario: Resumed conversation
- **WHEN** a conversation whose earlier turns ended with replies is resumed, and Claude Code reports its 1-hour cache with the first response
- **THEN** the card offers the `keep warm 8h` button, during that turn as well

### Requirement: Eight-hour window
A press on `keep warm 8h` SHALL keep the cache warm until 8 hours after the press. A message the person sends meanwhile SHALL NOT move that end.

#### Scenario: Press
- **WHEN** the person presses `keep warm 8h` at 14:40
- **THEN** the cache is kept warm until 22:40

#### Scenario: Message during the window
- **WHEN** the cache is kept warm until 22:40 and the person sends a message at 16:00
- **THEN** the cache is still kept warm until 22:40

### Requirement: Pings near expiry
While the cache is kept warm, once 10 minutes or less are left on it, the block SHALL send one ping that reads the conversation from the cache and so renews it, and the pill SHALL show the renewed time left as soon as the ping is answered. No ping SHALL go out while more than 10 minutes are left. When a ping falls due, the block SHALL read the cache's expiry again, and SHALL send nothing if a request renewed the cache meanwhile. A ping SHALL add nothing to the conversation and use no tools.

#### Scenario: Ping at the threshold
- **WHEN** the cache is kept warm until 22:40, nothing is sent, and the 1-hour cache expires at 15:30
- **THEN** at 15:20 one ping goes out, and once it is answered at 15:20 the card reads `Cache warm until 16:20 · 1-hour lifetime`

#### Scenario: Pressed near expiry
- **WHEN** the person presses `keep warm 8h` while the cache expires in 4 minutes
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

### Requirement: Warming ends
Warming SHALL end, with no further ping, at the window's end, as soon as the next ping would fall after that end, when the person presses `stop`, and with the Claude Code process: a restart, a resume, a rewind, a branch, a clear or an app quit. A reload of the mod SHALL NOT end it.

#### Scenario: Last ping
- **WHEN** the cache is kept warm until 22:40, and a ping answered at 22:30 renews it until 23:30
- **THEN** warming ends: the `warming` mark goes, and the card offers `keep warm 8h` again

#### Scenario: Stop
- **WHEN** the person presses `stop` while the cache is kept warm
- **THEN** no further ping goes out, the `warming` mark goes, and the card offers `keep warm 8h` again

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
- **WHEN** the person pressed `keep warm 8h` at 14:40 and the 1-hour cache expires at 15:30
- **THEN** the pill adds `warming`, and the card reads `Cache warm until 15:30 · 1-hour lifetime`, `If it lapses, the next message writes 741k again`, `Warming until 22:40 · next ping at 15:20` with a `stop` button, then `No ping yet`

#### Scenario: After three pings
- **WHEN** three pings were answered, reading 741,000 tokens each
- **THEN** the card's last warming line reads `3 pings read 2.2M`

#### Scenario: One ping
- **WHEN** one ping was answered, reading 741,000 tokens
- **THEN** the card's last warming line reads `1 ping read 741k`

#### Scenario: Retry pending
- **WHEN** a ping at 15:20 was refused as busy and is to be sent again at 15:21
- **THEN** the card reads `Warming until 22:40 · next ping at 15:21`

#### Scenario: Mark beside the miss mark
- **WHEN** the cache is kept warm and the last turn missed
- **THEN** the pill shows the time left, `warming` and `missed`

### Requirement: Pings are not the conversation's requests
A ping SHALL NOT count as a miss, SHALL NOT change what the next main-thread request is compared with, and SHALL NOT change the miss mark or the model warning.

#### Scenario: Request after a ping
- **WHEN** the last main-thread request left 741,000 tokens cached, a ping read 741,000 and wrote 300, and the next main-thread request reads 741,000
- **THEN** that request is not a miss

#### Scenario: Miss mark through a ping
- **WHEN** the pill shows `missed` and a ping is answered
- **THEN** the pill still shows `missed` until the next turn's first response

## MODIFIED Requirements

### Requirement: Kept values are checked
A kept value that comes back from the conversation SHALL be used only when it is well formed: a non-negative whole number of cached tokens, a model name, a miss that is none or known causes with a non-negative whole number of tokens written, whether a compaction came since the last request, the cache's expiry and lifetime or none, whether a turn has ended with a reply (yes for a value kept before that was kept), and the session it was kept in. Anything else SHALL be treated as nothing kept.

#### Scenario: Malformed kept value
- **WHEN** a session is resumed and the value kept with its conversation has a negative token count
- **THEN** the block ignores it: no `missed` mark, no model warning, and the next request is not counted as a miss
