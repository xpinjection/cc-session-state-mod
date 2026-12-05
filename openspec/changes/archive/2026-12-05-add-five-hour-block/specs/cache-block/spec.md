# Spec Delta

## MODIFIED Requirements

### Requirement: Place in the band
The cache pill SHALL show right after the 5-hour pill in the band's order, and right after the context pill while the 5-hour pill is hidden.

#### Scenario: Both pills shown
- **WHEN** the context pill and the cache pill both have something to show
- **THEN** the cache pill is drawn to the right of the context pill

#### Scenario: All three pills shown
- **WHEN** the context pill, the 5-hour pill and the cache pill all have something to show
- **THEN** the cache pill is drawn to the right of the 5-hour pill

#### Scenario: 5-hour pill hidden
- **WHEN** the context pill and the cache pill have something to show and the 5-hour pill is hidden
- **THEN** the cache pill is drawn right after the context pill
