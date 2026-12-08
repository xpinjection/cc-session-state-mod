# skills-block Specification

## Purpose

The skills block is the band's pill for the skills the main conversation loaded: how many it loaded, which of them are active in the current turn, and where each came from.

## Requirements

### Requirement: Place in the band
The skills pill SHALL show last in the band's order: right after the last of the other pills that is shown.

#### Scenario: Every pill shown
- **WHEN** the context, 5-hour, 7-day, cache, subagents and skills pills all have something to show
- **THEN** the skills pill is drawn to the right of the subagents pill

#### Scenario: Subagents pill hidden
- **WHEN** the context, 5-hour, 7-day, cache and skills pills have something to show and the subagents pill is hidden
- **THEN** the skills pill is drawn right after the cache pill

#### Scenario: Alone in the band
- **WHEN** the skills pill is the only pill with something to show
- **THEN** it is drawn first in the band

### Requirement: Hidden until the first skill
The pill SHALL be hidden while no skill counts for the main conversation.

#### Scenario: New session
- **WHEN** a session starts and no skill has been loaded
- **THEN** the skills pill is not shown

#### Scenario: First skill
- **WHEN** the person's message `/openspec-explore` loads the conversation's first skill
- **THEN** the skills pill appears and shows `1 · 1 active`

#### Scenario: Built-in command first
- **WHEN** the person runs `/compact` before any skill is loaded
- **THEN** the skills pill is not shown

### Requirement: Skills that count
The pill SHALL count each distinct skill loaded into the main conversation, typed by the person as `/name` or invoked by Claude through the Skill tool, prompt commands included. A built-in command that loads no skill, a skill preloaded into a subagent, a subagent's own loads, a skill that runs in a forked subagent and a Skill call that fails SHALL NOT count.

#### Scenario: Typed skill
- **WHEN** the person sends `/openspec-explore add a skills pill`
- **THEN** `openspec-explore` counts

#### Scenario: Skill invoked by Claude
- **WHEN** Claude invokes the `plugin-authoring` skill through the Skill tool in the main conversation
- **THEN** `plugin-authoring` counts

#### Scenario: Prompt command
- **WHEN** the person runs a command defined by a `.md` file in the project's commands folder
- **THEN** that command counts as a skill

#### Scenario: Loaded twice
- **WHEN** Claude invokes `openspec-apply-change` in one turn and the person types `/openspec-apply-change` in a later one
- **THEN** it counts once

#### Scenario: Subagent's load
- **WHEN** a subagent invokes a skill through the Skill tool
- **THEN** the count does not change

#### Scenario: Preloaded into a subagent
- **WHEN** a subagent starts with skills its definition preloads
- **THEN** the count does not change

#### Scenario: Forked skill
- **WHEN** the person runs a skill whose frontmatter sets `context: fork`
- **THEN** the count does not change, and the subagents pill shows the agent it runs in

#### Scenario: Failed Skill call
- **WHEN** a Skill call in the main conversation fails before the skill loads
- **THEN** the count does not change

### Requirement: Count and active skills
The pill SHALL show a skill icon and the number of skills that count. While one or more of them are active, it SHALL add the number active, as `4 · 1 active`.

#### Scenario: Some active
- **WHEN** four skills count and one of them is active
- **THEN** the pill shows `4 · 1 active`

#### Scenario: None active
- **WHEN** four skills count and none is active
- **THEN** the pill shows `4`

### Requirement: Active skills
A skill SHALL be active from its load until the person sends a message that starts a new turn, as its tool grants last. A load in that new turn SHALL make it active again. A message the person sends while a turn runs, and a turn the person's message did not start, such as one a finished background agent wakes, SHALL NOT change which skills are active.

#### Scenario: Loaded in the running turn
- **WHEN** Claude invokes `plugin-authoring` during the running turn
- **THEN** `plugin-authoring` is active

#### Scenario: Turn ends
- **WHEN** the turn that loaded `plugin-authoring` ends and the person has not sent another message
- **THEN** `plugin-authoring` is still active

#### Scenario: Next message
- **WHEN** the person sends a message after that turn ended, and the turn it starts loads no skill
- **THEN** no skill is active

#### Scenario: Typed with the message
- **WHEN** the person's message `/openspec-explore` starts a turn
- **THEN** `openspec-explore` is active and every skill an earlier turn loaded is not

#### Scenario: Loaded again
- **WHEN** a skill an earlier turn loaded is loaded again in the running turn
- **THEN** it is active

#### Scenario: Message during a turn
- **WHEN** the person sends a message while the turn that loaded `plugin-authoring` runs
- **THEN** `plugin-authoring` stays active

#### Scenario: Turn woken by a background agent
- **WHEN** a background agent finishes while the session is idle and its notice starts a turn
- **THEN** the skills active before it stay active

### Requirement: Active in a new process
A new Claude Code process, after a restart, a resume, a rewind or a branch, SHALL start with no skill active until one loads.

#### Scenario: Restart after a load
- **WHEN** Claude Code restarts after a turn that loaded one of four skills
- **THEN** the pill shows `4`

#### Scenario: Load after a restart
- **WHEN** a skill loads in the restarted process
- **THEN** it is active

### Requirement: Hover card
The pill SHALL have a hover card. Its first line SHALL give the count and the active ones, as `4 skills · 1 active`, or `4 skills` with none active and `1 skill` for one. Below it SHALL come every skill that counts, five at a time: the active skills first, then the others, each group with the latest loaded first.

#### Scenario: Room for every skill
- **WHEN** the pointer is over the pill while four skills count and one is active
- **THEN** the card reads `4 skills · 1 active`, then the active skill, then the three others, the latest loaded first, and no page line

#### Scenario: One skill
- **WHEN** the pointer is over the pill while one skill counts and none is active
- **THEN** the card's first line reads `1 skill`

### Requirement: Card pages
With more than five skills counting, the card SHALL end with a dim page line giving the place of the skills it shows and how many count, as `6–10 of 12`, or `11 of 11` for a page of one. The line SHALL hold a `newer` button while an earlier page exists and an `older` button while a later one does, in that order. A press SHALL show that page at once.

#### Scenario: First page
- **WHEN** twelve skills count and the card shows its first page
- **THEN** it shows the first five skills and ends with `1–5 of 12` and an `older` button

#### Scenario: Older page
- **WHEN** the person presses `older` on the first page of twelve skills
- **THEN** the card shows the sixth to tenth skills and ends with `6–10 of 12`, a `newer` button and an `older` button

#### Scenario: Last page
- **WHEN** the card shows the last page of twelve skills
- **THEN** it shows the eleventh and twelfth skills and ends with `11–12 of 12` and a `newer` button alone

#### Scenario: Page of one
- **WHEN** eleven skills count and the card shows its last page
- **THEN** it shows the eleventh skill and ends with `11 of 11` and a `newer` button alone

#### Scenario: Five skills or fewer
- **WHEN** five skills count
- **THEN** the card shows all five and no page line

### Requirement: Page shown
The card SHALL keep showing the page last turned to while the pointer leaves and comes back, until another press. When a skill loads, the card SHALL go back to its first page. A new Claude Code process and a reload of the mod SHALL start on the first page.

#### Scenario: Pointer comes back
- **WHEN** the person turns to the second page, moves the pointer off the pill, and moves it back
- **THEN** the card shows the second page

#### Scenario: Skill loads
- **WHEN** the card shows its second page and Claude invokes a skill
- **THEN** the card shows its first page, where that skill is the first listed

#### Scenario: New process
- **WHEN** Claude Code restarts while the card showed its second page
- **THEN** the card shows its first page

### Requirement: Skill line
Each skill's line in the card SHALL give its name as it was loaded, a plugin's prefix included, where it comes from, how many times it loaded when more than once (`×2`), and `● active` while it is active, in that order, each left out while not known. The line SHALL NOT tell who loaded the skill, and nothing SHALL show under it.

#### Scenario: Typed project skill
- **WHEN** the person typed `/openspec-explore I want to add a pill` in the running turn, and the skill is in the project's skills folder
- **THEN** its line reads `openspec-explore · project · ● active`, with nothing under it

#### Scenario: Plugin skill loaded twice
- **WHEN** Claude invoked the `commit-commands` plugin's `commit` skill twice in earlier turns
- **THEN** its line reads `commit-commands:commit · ×2`

#### Scenario: Skills named in one message
- **WHEN** the person sends `/plugin-dev:hook-development /claude-api`, and Claude invokes `claude-api` after the first skill loads
- **THEN** the lines read `plugin-dev:hook-development · ● active` and `claude-api · ● active`, neither telling who loaded it

#### Scenario: Origin not known
- **WHEN** Claude Code restarted after the person typed `/review`, a skill from their own skills folder
- **THEN** its line reads `review`

### Requirement: Where a skill comes from
Where a skill comes from SHALL read `project` for a skill in the project's skills or commands folder, `user` for one in the person's own, `managed` for one an organization's settings provide, `MCP` for an MCP server's and `claude.ai` for one synced from the account; any other source as Claude Code names it. A plugin's skill and a skill that ships with Claude Code SHALL show no word for where they come from: a plugin's name carries its plugin's prefix.

#### Scenario: Plugin skill named with its prefix
- **WHEN** Claude invokes `commit-commands:commit`
- **THEN** its line names it `commit-commands:commit`, with no word for where it comes from

#### Scenario: Built-in skill
- **WHEN** Claude invokes `claude-api`, a skill that ships with Claude Code
- **THEN** its line reads `claude-api`

#### Scenario: User skill
- **WHEN** Claude invokes `review`, a skill from the person's own skills folder, in the running process
- **THEN** its line reads `review · user`

### Requirement: Updates as skills load
The pill SHALL update when a skill loads into the main conversation and when the person's message starts a turn.

#### Scenario: New skill loads
- **WHEN** the pill shows `3` and Claude invokes a skill not loaded before
- **THEN** the pill shows `4 · 1 active`

#### Scenario: Next message
- **WHEN** the pill shows `4 · 1 active` and the person's next message starts a turn that loads no skill
- **THEN** the pill shows `4`

#### Scenario: Counted skill loads again
- **WHEN** the pill shows `4` and a counted skill loads again
- **THEN** the pill shows `4 · 1 active`

### Requirement: Transcript is the record
Which skills count and how many times each loaded SHALL come from the main conversation's transcript as Claude Code holds it, read again in each new Claude Code process. Where a skill comes from SHALL come from what Claude Code reported as it loaded in the running process. Nothing SHALL be kept with the conversation for the block.

#### Scenario: Rewind
- **WHEN** the conversation is rewound to a point before its third skill loaded
- **THEN** the pill counts the two skills loaded before that point

#### Scenario: Branch
- **WHEN** a branch is made from a point after two skills loaded
- **THEN** the branch's pill counts those two

#### Scenario: Resume
- **WHEN** a conversation that loaded five skills is resumed
- **THEN** the pill shows `5`, and the card shows each skill with what the transcript holds of it

#### Scenario: Compaction in a running process
- **WHEN** the main conversation is compacted after five skills loaded
- **THEN** the pill still counts five

#### Scenario: Compaction, then a restart
- **WHEN** Claude Code restarts after a compaction that followed five skills, and two more loaded after it
- **THEN** the pill counts the two loaded after the compaction

### Requirement: Transcript read failure
When the transcript cannot be read, the pill SHALL count what it counted before the failed read, together with the skills the running process saw load into the main conversation, and SHALL read the transcript again when the next skill loads.

#### Scenario: Read fails in a new process
- **WHEN** a new process cannot read the transcript and the person's message `/openspec-explore` loads a skill
- **THEN** the pill shows `1 · 1 active`

#### Scenario: Next read succeeds
- **WHEN** Claude then invokes a skill and the transcript can be read again, holding five skills
- **THEN** the pill shows `5 · 2 active`
