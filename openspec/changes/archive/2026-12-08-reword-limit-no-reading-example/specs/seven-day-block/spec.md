# Spec Delta

## MODIFIED Requirements

### Requirement: Hidden until there is a reading
The pill SHALL be hidden while no reading of the 7-day window is known, such as before any of the mod's sessions on the computer got a response, and once the week's reset time has passed, until a reading of the next week arrives.

#### Scenario: No reading
- **WHEN** none of the mod's sessions on the computer has read a 7-day window
- **THEN** the 7-day pill is not shown

#### Scenario: Week reset
- **WHEN** the pill shows `7d 97%` and the week's reset time passes with nothing sent
- **THEN** the pill is hidden

#### Scenario: First reading of the next week
- **WHEN** after that reset a response reports 2% used of a new week
- **THEN** the pill shows `7d 2%`
