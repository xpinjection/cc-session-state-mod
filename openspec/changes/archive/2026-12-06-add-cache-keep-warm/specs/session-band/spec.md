# Spec Delta

## MODIFIED Requirements

### Requirement: Observe only
The mod SHALL only observe the session: every Claude Code event it hooks SHALL pass on unchanged, and the mod SHALL never change, delay or refuse anything, but for what a press on one of the band's buttons does. It SHALL make no network request but keep-warm pings, and read no file but its own store. The only data it keeps SHALL be what its blocks keep with the conversation and the latest 5-hour and 7-day limit readings in its own store on the computer; the model never reads either.

#### Scenario: A hooked event
- **WHEN** a Claude Code event the mod hooks reaches it
- **THEN** the event passes on unchanged and the session behaves as it would without the mod

#### Scenario: Session ends
- **WHEN** the session ends
- **THEN** the mod has sent nothing over the network but the keep-warm pings a press asked for, kept nothing outside the conversation but the latest 5-hour and 7-day limit readings in its own store, and added nothing the model reads

#### Scenario: What the store holds
- **WHEN** the five-hour block keeps a reading in the mod's store
- **THEN** the store holds the share used, the reset time and when the reading was taken, and nothing from the conversation

#### Scenario: What the store holds of the week
- **WHEN** the seven-day block keeps a reading in the mod's store
- **THEN** the store holds the week's share used, its reset time and when the reading was taken, and nothing from the conversation

#### Scenario: Keep-warm pings
- **WHEN** the cache block sends a keep-warm ping
- **THEN** it goes through Claude Code's own client and credentials, as a request over the conversation Claude Code last sent, and no other request leaves the mod

### Requirement: Band buttons act only when pressed
A button in the band SHALL act only when the person presses it, and SHALL do only what it says. Work a press starts SHALL go on only as the button's label says, until it ends or the person stops it. Neither a press nor the work it starts SHALL add anything the model reads to the conversation.

#### Scenario: A button pressed
- **WHEN** the person presses one of the band's buttons
- **THEN** only what the button says happens, and nothing the model reads is added to the conversation

#### Scenario: Band redrawn
- **WHEN** the band is drawn again with a button in it and nobody presses it
- **THEN** nothing happens beyond the drawing

#### Scenario: Work that goes on after the press
- **WHEN** the person presses `keep warm 8h`
- **THEN** pings go out only within the 8 hours and until the person presses `stop`, and none of them adds anything the model reads to the conversation
