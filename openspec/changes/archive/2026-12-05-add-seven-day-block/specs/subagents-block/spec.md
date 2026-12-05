# Spec Delta

## MODIFIED Requirements

### Requirement: Place in the band
The subagents pill SHALL show last in the band's order: right after the last of the other pills that is shown.

#### Scenario: Every pill shown
- **WHEN** the context, 5-hour, 7-day, cache and subagents pills all have something to show
- **THEN** the subagents pill is drawn to the right of the cache pill

#### Scenario: Cache pill hidden
- **WHEN** the context, 5-hour, 7-day and subagents pills have something to show and the cache pill is hidden
- **THEN** the subagents pill is drawn right after the 7-day pill

#### Scenario: Cache and 7-day pills hidden
- **WHEN** the context, 5-hour and subagents pills have something to show and the cache and 7-day pills are hidden
- **THEN** the subagents pill is drawn right after the 5-hour pill

#### Scenario: Alone in the band
- **WHEN** the subagents pill is the only pill with something to show
- **THEN** it is drawn first in the band
