# session-band Specification

## Purpose

The band is a strip above the prompt box in the Claude desktop app that hosts the mod's blocks as pills, so session state can be read at a glance without opening a panel.

## Requirements

### Requirement: Band in the desktop app only
The band SHALL be drawn above the prompt box in the Claude desktop app only. On any other surface, such as the terminal, the mod SHALL draw nothing and leave the area above the prompt exactly as Claude Code draws it without the mod.

#### Scenario: Desktop app with a block to show
- **WHEN** the session is shown in the desktop app and at least one block has something to show
- **THEN** the band is drawn above the prompt box with that block's pill

#### Scenario: Terminal
- **WHEN** the session is shown in the terminal
- **THEN** the mod draws nothing above the prompt and Claude Code's own drawing is unchanged

### Requirement: Empty band draws nothing
When no block has anything to show, the band SHALL draw nothing: no empty strip and no reserved space above the prompt box.

#### Scenario: No block has content
- **WHEN** the session is shown in the desktop app and every block has nothing to show
- **THEN** nothing is drawn for the band and the prompt box keeps its usual position

### Requirement: A block that cannot draw
When a block cannot work out what its pill shows, such as when a read it makes is refused, the band SHALL leave out only that block's pill and show every other block's pill as it would otherwise.

#### Scenario: One block fails
- **WHEN** the context and 5-hour blocks have something to show, and the cache block's read of what it draws from is refused
- **THEN** the band shows the context and 5-hour pills, in the band's order, and no cache pill

#### Scenario: Every block fails
- **WHEN** no block can work out its pill
- **THEN** the band draws nothing, as when no block has content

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

### Requirement: Blocks as pills in a row
The band SHALL show each block that has something to show as a pill, side by side in a row, in a fixed order. A pill SHALL keep its full width; when the window is too narrow for every pill, the pills SHALL wrap onto another line instead of shrinking or being clipped.

#### Scenario: Window wide enough
- **WHEN** the window is wide enough for every pill
- **THEN** the pills are shown on one line, in the band's fixed order

#### Scenario: Narrow window
- **WHEN** the window is too narrow for every pill on one line
- **THEN** the pills that do not fit move onto another line, and no pill is shrunk, broken over lines or clipped

### Requirement: Hover card on a pill
When a pill has a hover card, the card SHALL be hidden until the pointer is over its pill, and SHALL be shown above the band while the pointer stays there.

#### Scenario: Pointer over a pill
- **WHEN** the pointer moves over a pill that has a hover card
- **THEN** the card is shown above the band

#### Scenario: Pointer leaves the pill
- **WHEN** the pointer leaves the pill
- **THEN** the card is hidden

### Requirement: Observe only
The mod SHALL only observe the session: each event it hooks SHALL pass on unchanged, bar its own values coming back, and the mod SHALL never change or refuse anything, but for what a press on one of the band's buttons does. It SHALL make no network request but keep-warm pings, and read no file but its own store. The only data it keeps SHALL be what its blocks keep with the conversation and the latest 5-hour and 7-day limit readings in its own store on the computer; the model never reads either.

#### Scenario: A hooked event
- **WHEN** a Claude Code event the mod hooks reaches it
- **THEN** the event passes on unchanged and the session behaves as it would without the mod

#### Scenario: Session ends
- **WHEN** the session ends
- **THEN** the mod has sent nothing over the network but the keep-warm pings a press asked for, kept nothing outside the conversation but the latest 5-hour and 7-day limit readings in its own store, and added nothing the model reads

#### Scenario: What the store holds
- **WHEN** the five-hour block keeps a reading in the mod's store
- **THEN** the store holds the share used, the reset time and when the reading was taken, and nothing from the conversation

#### Scenario: What the store holds of the week
- **WHEN** the seven-day block keeps a reading in the mod's store
- **THEN** the store holds the week's share used, its reset time and when the reading was taken, and nothing from the conversation

#### Scenario: Keep-warm pings
- **WHEN** the cache block sends a keep-warm ping
- **THEN** it goes through Claude Code's own client and credentials, as a request over the conversation Claude Code last sent, and no other request leaves the mod

### Requirement: Waits only for its own writes
A Claude Code event the mod hooks SHALL wait for nothing but the mod's brief writes of its own values, and SHALL then pass on unchanged, bar its own values coming back.

#### Scenario: A hook writes the mod's own value
- **WHEN** a hooked event leads the mod to write one of its own values, such as a reading kept with the conversation or a limit reading in its store
- **THEN** the event waits only for that write, then passes on unchanged

### Requirement: Its own values coming back
When Claude Code brings back a value the mod kept with the conversation, the mod SHALL check it before it passes on: a malformed value SHALL pass on as nothing kept, and a value kept in another session SHALL pass on adapted to the one it comes back in, as each block's spec says. A value of anyone else SHALL pass on unchanged.

#### Scenario: Malformed value comes back
- **WHEN** a resume brings back a value the mod kept, and it fails its block's check
- **THEN** it passes on as nothing kept, and the block behaves as with nothing kept

#### Scenario: Value from another session comes back
- **WHEN** a branch brings back the cache block's value kept in the session it branched from
- **THEN** it passes on as the new session's value, without the cache's expiry

#### Scenario: Someone else's value
- **WHEN** Claude Code brings back a value another plugin kept
- **THEN** it passes on unchanged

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

### Requirement: Transcript read through Claude Code
A block that reads the main conversation's transcript SHALL read it through Claude Code, keep what it read only for the running Claude Code process, and neither store it nor send it anywhere.

#### Scenario: Transcript read
- **WHEN** a block reads the main conversation's transcript
- **THEN** it reads it through Claude Code, and nothing it read is written to the store, kept with the conversation or sent

#### Scenario: New process
- **WHEN** Claude Code starts a new process for the conversation
- **THEN** nothing the previous process read of the transcript carries over, and the block reads it again

### Requirement: Model names
Wherever the band names a model, it SHALL give the family and version, as `Opus 5.5`, when the model's id holds a Claude model, `claude-<family>-<major>[-<minor>]`, a gateway's `claude-<family>-<major>.<minor>` or the older `claude-<major>[-<minor>]-<family>`, whatever prefix, date or suffix surrounds it. Any other id SHALL be shown as given, and one longer than 32 characters as its first 15 and last 16 characters with an ellipsis between.

#### Scenario: Anthropic id
- **WHEN** the band names the model `claude-haiku-5-5`
- **THEN** it reads `Haiku 5.5`

#### Scenario: Window suffix
- **WHEN** the band names the model `claude-opus-5-5[1m]`
- **THEN** it reads `Opus 5.5`

#### Scenario: Bedrock inference profile
- **WHEN** the band names the model `us.anthropic.claude-sonnet-4-5-20250929-v1:0`
- **THEN** it reads `Sonnet 4.5`

#### Scenario: Bedrock model ARN
- **WHEN** the band names the model `arn:aws:bedrock:us-east-1::foundation-model/anthropic.claude-opus-4-1-20250805-v1:0`
- **THEN** it reads `Opus 4.1`

#### Scenario: Vertex id
- **WHEN** the band names the model `claude-sonnet-4-5@20250929`
- **THEN** it reads `Sonnet 4.5`

#### Scenario: Gateway id with a dotted version
- **WHEN** the band names the model `anthropic/claude-sonnet-4.5`
- **THEN** it reads `Sonnet 4.5`

#### Scenario: Date with no minor version
- **WHEN** the band names the model `claude-opus-4-20250514`
- **THEN** it reads `Opus 4`

#### Scenario: Older id
- **WHEN** the band names the model `claude-3-5-haiku-20241022`
- **THEN** it reads `Haiku 3.5`

#### Scenario: Other id
- **WHEN** the band names the model `my-deployment`
- **THEN** it reads `my-deployment`

#### Scenario: Long other id
- **WHEN** the band names the model `arn:aws:bedrock:us-east-1:123456789012:application-inference-profile/a1b2c3d4e5f6`
- **THEN** it reads `arn:aws:bedrock…ile/a1b2c3d4e5f6`
