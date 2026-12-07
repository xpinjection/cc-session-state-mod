## MODIFIED Requirements

### Requirement: Band keeps what others draw above the prompt
The band SHALL NOT hide or replace what Claude Code or another mod draws above the prompt box. When something else is drawn there, the band SHALL appear together with it. While Claude Code shows a survey above the prompt box, the band SHALL draw nothing and leave the area to the survey, as Claude Code asks of anything drawn there, and SHALL appear again once the survey closes.

#### Scenario: Claude Code draws its own content above the prompt
- **WHEN** another mod, or Claude Code with anything but a survey, draws content above the prompt box and a block has something to show
- **THEN** both that content and the band are visible

#### Scenario: Survey above the prompt
- **WHEN** Claude Code shows a survey above the prompt box and a block has something to show
- **THEN** only the survey is drawn there, with no pill

#### Scenario: Survey closed
- **WHEN** the survey closes and a block has something to show
- **THEN** the band is drawn again with that block's pill
