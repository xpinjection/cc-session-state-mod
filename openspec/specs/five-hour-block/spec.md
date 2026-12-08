# five-hour-block Specification

## Purpose

The five-hour block is the band's pill for the account's 5-hour usage limit: how much of the current window is used, how that compares with the time passed, and when it resets, from the latest reading any of the mod's sessions on the computer has taken.

## Requirements

### Requirement: Place in the band
The 5-hour pill SHALL show right after the context pill in the band's order, ahead of the cache pill, and first in the band while the context pill is hidden.

#### Scenario: All three pills shown
- **WHEN** the context pill, the 5-hour pill and the cache pill all have something to show
- **THEN** the 5-hour pill is drawn to the right of the context pill and to the left of the cache pill

#### Scenario: Context pill hidden
- **WHEN** a new session has had no response yet, so the context pill is hidden, and a stored reading gives the 5-hour pill something to show
- **THEN** the 5-hour pill is drawn first in the band

### Requirement: Hidden until there is a reading
The pill SHALL be hidden while no reading of the 5-hour window is known, such as on an API key or before any of the mod's sessions on the computer got a response, and once the window's reset time has passed, until a reading of the next window arrives.

#### Scenario: No reading
- **WHEN** none of the mod's sessions on the computer has read a 5-hour window
- **THEN** the 5-hour pill is not shown

#### Scenario: Window reset
- **WHEN** the pill shows `97%` and the window's reset time passes with nothing sent
- **THEN** the pill is hidden

#### Scenario: First reading of the next window
- **WHEN** after that reset a response reports 2% used of a new window
- **THEN** the pill shows `2%`

### Requirement: Hidden when the account has no 5-hour window
The pill SHALL be hidden, whatever reading the store holds, once the latest main-thread response in the running Claude Code process reported no 5-hour window, as on an API key, a cloud provider or a plan without the window. It SHALL show again once a later response in that process reports one. Before the process's first response, it SHALL show as when the window is reported.

#### Scenario: Session on an API key
- **WHEN** another session stored a reading of 40% of a 5-hour window, and this session's first response reports no 5-hour window
- **THEN** this session's 5-hour pill is hidden, it writes nothing to the store for the 5-hour window, and the other session's pill still shows `40%`

#### Scenario: Before the first response
- **WHEN** a new Claude Code process starts while the store holds 40% of a 5-hour window that has not reset
- **THEN** the pill shows `40%` at once, before any response

#### Scenario: Weekly limit alone
- **WHEN** a main-thread response reports a 7-day window and no 5-hour window
- **THEN** the 5-hour pill is hidden

#### Scenario: Window reported again
- **WHEN** the pill is hidden because a response reported no 5-hour window, and a later response in the same process reports 12% of a 5-hour window
- **THEN** the pill shows `12%`

#### Scenario: New process
- **WHEN** the pill is hidden because a response reported no 5-hour window, and the conversation is resumed in a new Claude Code process
- **THEN** the pill shows the store's latest reading until that process's first response

#### Scenario: Turn with no reply
- **WHEN** a main-thread turn is interrupted before any reply
- **THEN** whether the pill is hidden for lack of a 5-hour window does not change

### Requirement: Share used
The pill SHALL show the share of the 5-hour window used, as Claude Code reports it, in whole percent rounded down.

#### Scenario: A fraction
- **WHEN** 37.8% of the window is used
- **THEN** the pill shows `37%`

#### Scenario: Just under the limit
- **WHEN** 99.9% of the window is used
- **THEN** the pill shows `99%`

#### Scenario: Limit reached
- **WHEN** 100% of the window is used
- **THEN** the pill shows `100%`

### Requirement: Time left
The pill SHALL show the time until the window resets, rounded down: under a minute `< 1 min`, under an hour in whole minutes (`47 min`), from an hour in hours and minutes (`2h 22m`).

#### Scenario: Hours and minutes
- **WHEN** the window resets in 2 hours, 22 minutes and 40 seconds
- **THEN** the pill shows `2h 22m`

#### Scenario: Whole hours
- **WHEN** the window resets in exactly 4 hours
- **THEN** the pill shows `4h 0m`

#### Scenario: Minutes
- **WHEN** the window resets in 47 minutes and 40 seconds
- **THEN** the pill shows `47 min`

#### Scenario: Under a minute
- **WHEN** the window resets in 40 seconds
- **THEN** the pill shows `< 1 min`

### Requirement: Colors from the pace
The pace SHALL be the share used less the share of the window passed, in whole points rounded to the nearest; the window starts five hours before its reset. The pill SHALL be green while the pace is 0 or less, with the share in the theme's text color; amber when the pace is above 0; red when it is above 15 or 90% or more is used. Amber and red color the bar and the share.

#### Scenario: Behind the clock
- **WHEN** 37% is used and 3 of the window's 5 hours have passed
- **THEN** the pill is green

#### Scenario: Ahead of the clock
- **WHEN** 68% is used and 3 of the window's 5 hours have passed
- **THEN** the bar and the share are amber

#### Scenario: At the red boundary
- **WHEN** 75% is used and 3 of the window's 5 hours have passed
- **THEN** the bar and the share are amber

#### Scenario: Far ahead of the clock
- **WHEN** 80% is used and 3 of the window's 5 hours have passed
- **THEN** the bar and the share are red

#### Scenario: Nearly used up behind the clock
- **WHEN** 91% is used and 4 hours and 45 minutes of the window have passed
- **THEN** the bar and the share are red

#### Scenario: Limit reached
- **WHEN** 100% of the window is used
- **THEN** the pill shows `100%` in red

### Requirement: No pace color in the window's first 15 minutes
In the first 15 minutes of the window, the pill SHALL be green whatever the pace, unless 90% or more is used, which SHALL be red.

#### Scenario: Early in the window
- **WHEN** the window runs from 09:00 to 14:00, and at 09:10 12% is used
- **THEN** the pill is green

#### Scenario: After the first 15 minutes
- **WHEN** at 09:16 in that window 12% is used
- **THEN** the bar and the share are amber

#### Scenario: Nearly used up early
- **WHEN** at 09:05 in that window 92% is used
- **THEN** the bar and the share are red

### Requirement: Bar
The pill SHALL draw a bar of fixed width, solid in the pill's color up to the lesser of the share used and the share of the window passed. From there to the greater one it SHALL be hatched: grey when the time passed is ahead, in the pill's color when the share used is ahead.

#### Scenario: Margin left
- **WHEN** 37% is used and 60% of the window has passed
- **THEN** the bar is solid green up to 37%, hatched grey from 37% to 60%, and empty after

#### Scenario: Ahead of the clock
- **WHEN** 68% is used and 60% of the window has passed
- **THEN** the bar is solid amber up to 60%, hatched amber from 60% to 68%, and empty after

### Requirement: Hover card
The pill SHALL have a hover card: the reset time and the time left; then the pace in points, ahead of or behind the clock; then, dimmed, when the reading was taken. In the window's first 15 minutes the pace line SHALL say when the pace starts to count. At 100% the first line SHALL say the limit is reached.

#### Scenario: Ahead of the clock
- **WHEN** the pointer is over the pill of a window that resets at 14:52, in 2 hours and 22 minutes, with the pace 12 points ahead, from a reading taken at 14:02
- **THEN** the card reads `Resets at 14:52, in 2h 22m`, then `12 points ahead of the clock`, then `Read at 14:02` dimmed

#### Scenario: Behind the clock
- **WHEN** the pointer is over the pill with the pace 8 points behind the clock
- **THEN** the card's pace line reads `8 points behind the clock`

#### Scenario: One point
- **WHEN** the pointer is over the pill with the pace 1 point ahead of the clock
- **THEN** the card's pace line reads `1 point ahead of the clock`

#### Scenario: On pace
- **WHEN** the pointer is over the pill with the pace at 0 points
- **THEN** the card's pace line reads `On pace with the clock`

#### Scenario: First 15 minutes
- **WHEN** the pointer is over the pill at 09:10 in a window that started at 09:00
- **THEN** the card's pace line reads `Pace counts from 09:15`

#### Scenario: Limit reached
- **WHEN** the pointer is over the pill with 100% used of a window that resets at 14:52, in 2 hours and 22 minutes
- **THEN** the card's first line reads `Limit reached · resets at 14:52, in 2h 22m`

### Requirement: Reading shared among the mod's sessions
The pill SHALL show the latest reading of the 5-hour window that any of the mod's sessions on the computer has taken, not only its own session's, within a minute of it being taken, unless it is hidden because its session's account has no 5-hour window. After a restart it SHALL show the latest reading at once, before any response.

#### Scenario: Session left idle
- **WHEN** session A last read 20% and sits idle while session B reads 65% of the same window
- **THEN** within a minute session A's pill shows `65%`

#### Scenario: Restart
- **WHEN** the app restarts while the latest reading's window has not reset
- **THEN** the pill shows that reading at once, before any response

#### Scenario: Session without the window
- **WHEN** session A's latest response reported no 5-hour window, and session B reads 65% of a 5-hour window
- **THEN** session A's pill stays hidden

### Requirement: Which reading wins
Of two readings, one whose window has reset SHALL lose to one whose window has not. Within the same window (the same reset time), the higher share SHALL win, and the newer reading when the shares are equal. Otherwise the newer reading SHALL win.

#### Scenario: Lower share of the same window
- **WHEN** session B read 45%, and then session A reads 40% of the same window
- **THEN** both pills show `45%`

#### Scenario: Same share read again
- **WHEN** session B read 45% at 14:02, and session A reads 45% of the same window at 14:30
- **THEN** the card reads `Read at 14:30`

#### Scenario: Next window
- **WHEN** the latest reading is 95% of a window that has reset, and a session reads 3% of the next window
- **THEN** the pill shows `3%`

#### Scenario: Another window still running
- **WHEN** the latest reading is 60% of a window that resets at 16:00, and a newer reading is 10% of a window that resets at 15:00
- **THEN** the pill shows `10%`

### Requirement: Updates as time passes
The pill SHALL change on its own as time passes, without waiting for another event: the time left when its minute changes, the bar and the pace as the window's time passes, the color when the first 15 minutes end, and hiding at the reset.

#### Scenario: A minute passes
- **WHEN** the pill shows `2h 22m` and a minute passes with nothing sent
- **THEN** the pill shows `2h 21m`

#### Scenario: The clock catches up
- **WHEN** the pill is amber at 65% used with 60% of the window passed, and 15 minutes pass with nothing used
- **THEN** the pill is green

#### Scenario: The first 15 minutes end
- **WHEN** 12% is used and the window's first 15 minutes end with nothing sent
- **THEN** the bar and the share turn amber

### Requirement: Stored reading is checked
A reading from the store SHALL be used only when it is well formed: a share from 0 to 100, and a reset time and a reading time each a whole, non-negative time. Anything else SHALL count as no stored reading, and the next reading SHALL replace it.

#### Scenario: Malformed stored reading
- **WHEN** a session starts and the stored reading has a share of -5
- **THEN** the pill shows what it would with no stored reading, and the session's next reading replaces the stored one

### Requirement: Store failure changes nothing else
When the store cannot be read or written, the pill SHALL show the latest reading its own session has, and the event that tried SHALL pass on unchanged.

#### Scenario: Write refused
- **WHEN** a session reads 40% and the store refuses the write
- **THEN** that session's pill shows `40%`, and the event passes on unchanged
