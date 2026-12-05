# Spec Delta

## MODIFIED Requirements

### Requirement: Observe only
The mod SHALL only observe the session: every Claude Code event it hooks SHALL pass on unchanged, and the mod SHALL never change, delay or refuse anything, but for what a press on one of the band's buttons does. It SHALL make no network request and read no file but its own store. The only data it keeps SHALL be what its blocks keep with the conversation and the latest 5-hour limit reading in its own store on the computer; the model never reads either.

#### Scenario: A hooked event
- **WHEN** a Claude Code event the mod hooks reaches it
- **THEN** the event passes on unchanged and the session behaves as it would without the mod

#### Scenario: Session ends
- **WHEN** the session ends
- **THEN** the mod has sent nothing over the network, kept nothing outside the conversation but the latest 5-hour limit reading in its own store, and added nothing the model reads

#### Scenario: What the store holds
- **WHEN** the five-hour block keeps a reading in the mod's store
- **THEN** the store holds the share used, the reset time and when the reading was taken, and nothing from the conversation

## ADDED Requirements

### Requirement: Band buttons act only when pressed
A button in the band SHALL act only when the person presses it, and SHALL do only what it says. A press SHALL add nothing the model reads to the conversation.

#### Scenario: A button pressed
- **WHEN** the person presses one of the band's buttons
- **THEN** only what the button says happens, and nothing the model reads is added to the conversation

#### Scenario: Band redrawn
- **WHEN** the band is drawn again with a button in it and nobody presses it
- **THEN** nothing happens beyond the drawing

### Requirement: Transcript read through Claude Code
A block that reads the main conversation's transcript SHALL read it through Claude Code, keep what it read only for the running Claude Code process, and neither store it nor send it anywhere.

#### Scenario: Transcript read
- **WHEN** a block reads the main conversation's transcript
- **THEN** it reads it through Claude Code, and nothing it read is written to the store, kept with the conversation or sent

#### Scenario: New process
- **WHEN** Claude Code starts a new process for the conversation
- **THEN** nothing the previous process read of the transcript carries over, and the block reads it again
