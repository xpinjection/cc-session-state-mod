# Spec Delta

## MODIFIED Requirements

### Requirement: Hidden until there is a reading
The pill SHALL be hidden while no reading of the 5-hour window is known, such as before any of the mod's sessions on the computer got a response, and once the window's reset time has passed, until a reading of the next window arrives.

#### Scenario: No reading
- **WHEN** none of the mod's sessions on the computer has read a 5-hour window
- **THEN** the 5-hour pill is not shown

#### Scenario: Window reset
- **WHEN** the pill shows `97%` and the window's reset time passes with nothing sent
- **THEN** the pill is hidden

#### Scenario: First reading of the next window
- **WHEN** after that reset a response reports 2% used of a new window
- **THEN** the pill shows `2%`
