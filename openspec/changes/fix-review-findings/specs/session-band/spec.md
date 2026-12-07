## ADDED Requirements

### Requirement: A block that cannot draw
When a block cannot work out what its pill shows, such as when a read it makes is refused, the band SHALL leave out only that block's pill and show every other block's pill as it would otherwise.

#### Scenario: One block fails
- **WHEN** the context and 5-hour blocks have something to show, and the cache block's read of what it draws from is refused
- **THEN** the band shows the context and 5-hour pills, in the band's order, and no cache pill

#### Scenario: Every block fails
- **WHEN** no block can work out its pill
- **THEN** the band draws nothing, as when no block has content

### Requirement: Waits only for its own writes
A Claude Code event the mod hooks SHALL wait for nothing but the mod's brief writes of its own values, and SHALL then pass on unchanged.

#### Scenario: A hook writes the mod's own value
- **WHEN** a hooked event leads the mod to write one of its own values, such as a reading kept with the conversation or a limit reading in its store
- **THEN** the event waits only for that write, then passes on unchanged

## MODIFIED Requirements

### Requirement: Observe only
The mod SHALL only observe the session: every Claude Code event it hooks SHALL pass on unchanged, and the mod SHALL never change or refuse anything, but for what a press on one of the band's buttons does. It SHALL make no network request but keep-warm pings, and read no file but its own store. The only data it keeps SHALL be what its blocks keep with the conversation and the latest 5-hour and 7-day limit readings in its own store on the computer; the model never reads either.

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
