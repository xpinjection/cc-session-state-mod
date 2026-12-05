# Spec Delta

## MODIFIED Requirements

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
