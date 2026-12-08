# Spec Delta

## MODIFIED Requirements

### Requirement: Place in the band
The subagents pill SHALL show right after the last of the context, 5-hour, 7-day and cache pills that is shown, and before the skills pill.

#### Scenario: Every pill shown
- **WHEN** the context, 5-hour, 7-day, cache, subagents and skills pills all have something to show
- **THEN** the subagents pill is drawn to the right of the cache pill and to the left of the skills pill

#### Scenario: Cache pill hidden
- **WHEN** the context, 5-hour, 7-day and subagents pills have something to show and the cache pill is hidden
- **THEN** the subagents pill is drawn right after the 7-day pill

#### Scenario: Cache and 7-day pills hidden
- **WHEN** the context, 5-hour and subagents pills have something to show and the cache and 7-day pills are hidden
- **THEN** the subagents pill is drawn right after the 5-hour pill

#### Scenario: Skills pill hidden
- **WHEN** the context, 5-hour, 7-day, cache and subagents pills have something to show and the skills pill is hidden
- **THEN** the subagents pill is drawn last, to the right of the cache pill

#### Scenario: Alone in the band
- **WHEN** the subagents pill is the only pill with something to show
- **THEN** it is drawn first in the band
