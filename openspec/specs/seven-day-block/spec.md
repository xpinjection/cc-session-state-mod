# seven-day-block Specification

## Purpose

The seven-day block is the band's compact pill for the account's weekly usage limit: the share of the current week used, colored by how it compares with the time passed, with the reset, the pace and the run-out time in its hover card, from the latest reading any of the mod's sessions on the computer has taken.

## Requirements

### Requirement: Place in the band
The 7-day pill SHALL show right after the 5-hour pill in the band's order, ahead of the cache pill; right after the context pill while the 5-hour pill is hidden; and first in the band while both are hidden.

#### Scenario: Every limit pill shown
- **WHEN** the context, 5-hour, 7-day and cache pills all have something to show
- **THEN** the 7-day pill is drawn to the right of the 5-hour pill and to the left of the cache pill

#### Scenario: 5-hour pill hidden
- **WHEN** the context pill and the 7-day pill have something to show and the 5-hour pill is hidden
- **THEN** the 7-day pill is drawn right after the context pill

#### Scenario: First in the band
- **WHEN** a new session has had no response yet, so the context pill is hidden, the 5-hour window has reset, and a stored reading gives the 7-day pill something to show
- **THEN** the 7-day pill is drawn first in the band

### Requirement: Hidden until there is a reading
The pill SHALL be hidden while no reading of the 7-day window is known, such as on an API key or before any of the mod's sessions on the computer got a response, and once the week's reset time has passed, until a reading of the next week arrives.

#### Scenario: No reading
- **WHEN** none of the mod's sessions on the computer has read a 7-day window
- **THEN** the 7-day pill is not shown

#### Scenario: Week reset
- **WHEN** the pill shows `7d 97%` and the week's reset time passes with nothing sent
- **THEN** the pill is hidden

#### Scenario: First reading of the next week
- **WHEN** after that reset a response reports 2% used of a new week
- **THEN** the pill shows `7d 2%`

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

### Requirement: Share used
The pill SHALL show `7d` and the share of the 7-day window used, as Claude Code reports it, in whole percent rounded down, and nothing else: no bar and no time left.

#### Scenario: A fraction
- **WHEN** 37.8% of the week is used
- **THEN** the pill shows `7d 37%`

#### Scenario: Just under the limit
- **WHEN** 99.9% of the week is used
- **THEN** the pill shows `7d 99%`

#### Scenario: Limit reached
- **WHEN** 100% of the week is used
- **THEN** the pill shows `7d 100%`

### Requirement: Colors from the pace
The pace SHALL be the share used less the share of the week passed, in whole points rounded to the nearest; the week starts seven days before its reset. The pill SHALL be green while the pace is 0 or less, with the share in the theme's text color; amber when the pace is above 0; red when it is above 15 or 90% or more is used. Amber and red color the share.

#### Scenario: Behind the clock
- **WHEN** 40% is used and 3 days and 12 hours of the week have passed
- **THEN** the pill is green

#### Scenario: Ahead of the clock
- **WHEN** 58% is used and 3 days and 12 hours of the week have passed
- **THEN** the pill and its share are amber

#### Scenario: At the red boundary
- **WHEN** 65% is used and 3 days and 12 hours of the week have passed
- **THEN** the pill and its share are amber

#### Scenario: Far ahead of the clock
- **WHEN** 66% is used and 3 days and 12 hours of the week have passed
- **THEN** the pill and its share are red

#### Scenario: Nearly used up behind the clock
- **WHEN** 91% is used and 6 days and 12 hours of the week have passed
- **THEN** the pill and its share are red

#### Scenario: Limit reached
- **WHEN** 100% of the week is used
- **THEN** the pill shows `7d 100%` in red

### Requirement: No pace color in the week's first 4 hours
In the first 4 hours of the week, the pill SHALL be green whatever the pace, unless 90% or more is used, which SHALL be red.

#### Scenario: Early in the week
- **WHEN** the week runs from Friday 10:00 to the next Friday 10:00, and at 13:00 on the first Friday 6% is used
- **THEN** the pill is green

#### Scenario: After the first 4 hours
- **WHEN** at 14:01 on that first Friday 6% is used
- **THEN** the pill and its share are amber

#### Scenario: Nearly used up early
- **WHEN** at 12:00 on that first Friday 92% is used
- **THEN** the pill and its share are red

### Requirement: Hover card
The pill SHALL have a hover card: the reset day and time and the time left; then the pace in points, ahead of or behind the clock; then, while the pace counts, is above 0 and less than 100% is used, when the limit runs out; then, dimmed, when the reading was taken, with its day when not today. In the week's first 4 hours the pace line SHALL say when the pace starts to count. At 100% the first line SHALL say the limit is reached.

#### Scenario: Ahead of the clock
- **WHEN** the pointer is over the pill at 18:00 on Tuesday 8 December, in a week that resets at 10:00 on Friday 11 December, with 70% used and the reading taken at 17:58
- **THEN** the card reads `Resets Fri 11 Dec at 10:00, in 2d 16h`, then `8 points ahead of the clock`, then `Runs out Thu 10 Dec around 14:34 at this pace`, then `Read at 17:58` dimmed

#### Scenario: Behind the clock
- **WHEN** the pointer is over the pill with the pace 10 points behind the clock
- **THEN** the card's pace line reads `10 points behind the clock`, and the card has no run-out line

#### Scenario: One point
- **WHEN** the pointer is over the pill with the pace 1 point ahead of the clock
- **THEN** the card's pace line reads `1 point ahead of the clock`

#### Scenario: On pace
- **WHEN** the pointer is over the pill with the pace at 0 points
- **THEN** the card's pace line reads `On pace with the clock`, and the card has no run-out line

#### Scenario: First 4 hours
- **WHEN** the pointer is over the pill at 12:10 in a week that started at 10:00 that day
- **THEN** the card's pace line reads `Pace counts from 14:00`, and the card has no run-out line

#### Scenario: Limit reached
- **WHEN** the pointer is over the pill with 100% used of a week that resets at 10:00 on Friday 11 December, in 2 days and 16 hours
- **THEN** the card's first line reads `Limit reached · resets Fri 11 Dec at 10:00, in 2d 16h`, and the card has no run-out line

#### Scenario: Read on an earlier day
- **WHEN** the pointer is over the pill on Monday 7 December and the reading was taken at 17:58 on Friday 4 December
- **THEN** the card's last line reads `Read Fri 4 Dec at 17:58` dimmed

### Requirement: Run-out time
The run-out time SHALL be when the share used would reach 100% if the week went on at its average pace so far: the share used over the time passed since the week started.

#### Scenario: Ahead of the clock
- **WHEN** 70% is used 4 days and 8 hours into a week that started at 10:00 on Friday 4 December
- **THEN** the run-out line reads `Runs out Thu 10 Dec around 14:34 at this pace`, 6 days, 4 hours and 34 minutes into the week

#### Scenario: Time passes with nothing used
- **WHEN** an hour later the share is still 70%
- **THEN** the run-out line reads `Runs out Thu 10 Dec around 16:00 at this pace`

### Requirement: Time left in the card
The card SHALL give the time until the week resets, rounded down: under a minute `< 1 min`, under an hour in whole minutes (`47 min`), under a day in hours and minutes (`14h 5m`), from a day in days and hours (`2d 16h`).

#### Scenario: Days and hours
- **WHEN** the week resets in 2 days, 16 hours and 40 minutes
- **THEN** the card gives `2d 16h`

#### Scenario: Whole days
- **WHEN** the week resets in exactly 3 days
- **THEN** the card gives `3d 0h`

#### Scenario: Hours and minutes
- **WHEN** the week resets in 14 hours, 5 minutes and 40 seconds
- **THEN** the card gives `14h 5m`

#### Scenario: Minutes
- **WHEN** the week resets in 47 minutes and 40 seconds
- **THEN** the card gives `47 min`

#### Scenario: Under a minute
- **WHEN** the week resets in 40 seconds
- **THEN** the card gives `< 1 min`

### Requirement: Day and time in the card
The card SHALL give the reset, the run-out and a reading taken on an earlier day as the weekday, the day of the month and the month, the names short and in English, and a 24-hour time, in the computer's time zone. A run-out time SHALL be given as the minute it falls in.

#### Scenario: Reset in the computer's time zone
- **WHEN** the week resets at 09:00 UTC on Friday 11 December and the computer's time zone is Europe/Warsaw
- **THEN** the card's first line begins `Resets Fri 11 Dec at 10:00`

#### Scenario: Run-out within a minute
- **WHEN** at the week's pace the limit would run out at 14:34:50 on Thursday 10 December
- **THEN** the run-out line reads `Runs out Thu 10 Dec around 14:34 at this pace`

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

### Requirement: Which reading wins
Of two readings, one whose week has reset SHALL lose to one whose week has not. Within the same week (the same reset time), the higher share SHALL win, and the newer reading when the shares are equal. Otherwise the newer reading SHALL win.

#### Scenario: Lower share of the same week
- **WHEN** session B read 45%, and then session A reads 40% of the same week
- **THEN** both pills show `7d 45%`

#### Scenario: Same share read again
- **WHEN** session B read 45% at 14:02, and session A reads 45% of the same week at 14:30
- **THEN** the card reads `Read at 14:30`

#### Scenario: Next week
- **WHEN** the latest reading is 95% of a week that has reset, and a session reads 3% of the next week
- **THEN** the pill shows `7d 3%`

#### Scenario: Another week still running
- **WHEN** the latest reading is 60% of a week that resets on Friday at 10:00, and a newer reading is 10% of a week that resets on Thursday at 09:00
- **THEN** the pill shows `7d 10%`

### Requirement: Updates as time passes
The pill SHALL change on its own as time passes, without waiting for another event: its color as the week's time passes and when the first 4 hours end, and hiding at the reset. The card's time left, pace and run-out time SHALL follow within a minute.

#### Scenario: The clock catches up
- **WHEN** the pill is amber at 51% used with 3 days and 12 hours of the week passed, and 3 hours pass with nothing used
- **THEN** the pill is green

#### Scenario: The first 4 hours end
- **WHEN** 6% is used and the week's first 4 hours end with nothing sent
- **THEN** the pill and its share turn amber

#### Scenario: A minute passes
- **WHEN** the card gives `14h 5m` and a minute passes with nothing sent
- **THEN** the card gives `14h 4m`

### Requirement: Stored reading is checked
A reading from the store SHALL be used only when it is well formed: a share from 0 to 100, and a reset time and a reading time each a whole, non-negative time. Anything else SHALL count as no stored reading, and the next reading SHALL replace it.

#### Scenario: Malformed stored reading
- **WHEN** a session starts and the stored 7-day reading has a share of 101
- **THEN** the pill shows what it would with no stored reading, and the session's next reading replaces the stored one

### Requirement: Store failure changes nothing else
When the store cannot be read or written, the pill SHALL show the latest reading its own session has, and the event that tried SHALL pass on unchanged.

#### Scenario: Write refused
- **WHEN** a session reads 40% of the week and the store refuses the write
- **THEN** that session's pill shows `7d 40%`, and the event passes on unchanged
