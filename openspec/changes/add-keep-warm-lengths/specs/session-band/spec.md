# Spec Delta

## MODIFIED Requirements

### Requirement: Band buttons act only when pressed
A button in the band SHALL act only when the person presses it, and SHALL do only what it says. Work a press starts SHALL go on only as the button's label says, until it ends or the person stops it. Neither a press nor the work it starts SHALL add anything the model reads to the conversation.

#### Scenario: A button pressed
- **WHEN** the person presses one of the band's buttons
- **THEN** only what the button says happens, and nothing the model reads is added to the conversation

#### Scenario: Band redrawn
- **WHEN** the band is drawn again with a button in it and nobody presses it
- **THEN** nothing happens beyond the drawing

#### Scenario: Work that goes on after the press
- **WHEN** the person presses `2h`, `4h` or `8h` on the cache card
- **THEN** pings go out only within that many hours of the press and until the person presses `stop`, and none of them adds anything the model reads to the conversation
