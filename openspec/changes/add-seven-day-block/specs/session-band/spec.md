# Spec Delta

## MODIFIED Requirements

### Requirement: Observe only
The mod SHALL only observe the session: every Claude Code event it hooks SHALL pass on unchanged, and the mod SHALL never change, delay or refuse anything, but for what a press on one of the band's buttons does. It SHALL make no network request and read no file but its own store. The only data it keeps SHALL be what its blocks keep with the conversation and the latest 5-hour and 7-day limit readings in its own store on the computer; the model never reads either.

#### Scenario: A hooked event
- **WHEN** a Claude Code event the mod hooks reaches it
- **THEN** the event passes on unchanged and the session behaves as it would without the mod

#### Scenario: Session ends
- **WHEN** the session ends
- **THEN** the mod has sent nothing over the network, kept nothing outside the conversation but the latest 5-hour and 7-day limit readings in its own store, and added nothing the model reads

#### Scenario: What the store holds
- **WHEN** the five-hour block keeps a reading in the mod's store
- **THEN** the store holds the share used, the reset time and when the reading was taken, and nothing from the conversation

#### Scenario: What the store holds of the week
- **WHEN** the seven-day block keeps a reading in the mod's store
- **THEN** the store holds the week's share used, its reset time and when the reading was taken, and nothing from the conversation
