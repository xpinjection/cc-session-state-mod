## MODIFIED Requirements

### Requirement: Compacted
After a compaction of the main conversation, until the next response, the pill SHALL show `compacted`, dimmed, since the next message writes a new, smaller cache whatever the old one's state. When the mod holds no reading of the conversation's cache, it SHALL show `compacted` within a minute of Claude Code reporting that the cache must be written again.

#### Scenario: Compaction
- **WHEN** a compaction of the main conversation ends while the pill shows `12 min`
- **THEN** the pill shows `compacted`, dimmed, at once

#### Scenario: Compaction with nothing kept
- **WHEN** the mod holds no reading of the conversation's cache, as when it loaded mid-conversation or a kept reading failed its check, and a compaction of the main conversation ends while the pill shows `60 min`
- **THEN** within a minute of Claude Code reporting that the cache must be written again, the pill shows `compacted`, dimmed

#### Scenario: First response after the compaction
- **WHEN** the first response after that compaction comes back
- **THEN** the pill shows the new cache's time left
