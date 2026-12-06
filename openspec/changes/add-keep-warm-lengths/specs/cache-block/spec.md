# Spec Delta

## RENAMED Requirements

- FROM: `### Requirement: Eight-hour window`
- TO: `### Requirement: Keep-warm window`

## MODIFIED Requirements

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

#### Scenario: Press on 8h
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

## ADDED Requirements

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
