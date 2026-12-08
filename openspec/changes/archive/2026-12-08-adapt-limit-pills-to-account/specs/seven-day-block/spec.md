# Spec Delta

## ADDED Requirements

### Requirement: Hidden when the account has no 7-day window
The pill SHALL be hidden, whatever reading the store holds, once the latest main-thread response in the running Claude Code process reported no 7-day window, as on an API key or a cloud provider. It SHALL show again once a later response in that process reports one. Before the process's first response, it SHALL show as when the window is reported.

#### Scenario: Session on an API key
- **WHEN** another session stored a reading of 40% of a 7-day window, and this session's first response reports no 7-day window
- **THEN** this session's 7-day pill is hidden, it writes nothing to the store for the 7-day window, and the other session's pill still shows `7d 40%`

#### Scenario: Before the first response
- **WHEN** a new Claude Code process starts while the store holds 40% of a 7-day window that has not reset
- **THEN** the pill shows `7d 40%` at once, before any response

#### Scenario: Weekly limit alone
- **WHEN** a main-thread response reports 12% of a 7-day window and no 5-hour window
- **THEN** the 7-day pill shows `7d 12%`

#### Scenario: Window reported again
- **WHEN** the pill is hidden because a response reported no 7-day window, and a later response in the same process reports 12% of a 7-day window
- **THEN** the pill shows `7d 12%`

#### Scenario: New process
- **WHEN** the pill is hidden because a response reported no 7-day window, and the conversation is resumed in a new Claude Code process
- **THEN** the pill shows the store's latest reading until that process's first response

#### Scenario: Turn with no reply
- **WHEN** a main-thread turn is interrupted before any reply
- **THEN** whether the pill is hidden for lack of a 7-day window does not change

## MODIFIED Requirements

### Requirement: Reading shared among the mod's sessions
The pill SHALL show the latest reading of the 7-day window that any of the mod's sessions on the computer has taken, not only its own session's, within a minute of it being taken, unless it is hidden because its session's account has no 7-day window. After a restart it SHALL show the latest reading at once, before any response.

#### Scenario: Session left idle
- **WHEN** session A last read 20% and sits idle while session B reads 65% of the same week
- **THEN** within a minute session A's pill shows `7d 65%`

#### Scenario: Restart
- **WHEN** the app restarts while the latest reading's week has not reset
- **THEN** the pill shows that reading at once, before any response

#### Scenario: Session without the window
- **WHEN** session A's latest response reported no 7-day window, and session B reads 65% of a 7-day window
- **THEN** session A's pill stays hidden
