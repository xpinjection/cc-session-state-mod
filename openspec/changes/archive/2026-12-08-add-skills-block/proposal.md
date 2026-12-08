# Proposal

## Why

Nothing above the prompt box tells which skills the conversation has loaded, or which of them shape the turn now. A loaded skill's text stays in the conversation for later turns. Its `allowed-tools`, `disallowed-tools`, `model` and `effort` apply only to the turn that loaded it: in the main conversation the tool grants clear when the person sends a message after that turn ends (Claude Code's skills documentation, "Pre-approve tools for a skill" and "Frontmatter reference"). Claude Code tells mods each time a skill's prompt is expanded (`skill.prompt`: the skill, its source, its plugin) and when the person sends a message (`prompt.submit`), and the main conversation's transcript holds each load. So a pill can count the loaded skills, mark the ones active in the current turn, and list them in its card, as the subagents pill does for agents.

## What Changes

- Add the skills block, the band's last pill, after the subagents pill: a skill icon, the number of skills loaded into the main conversation, and `· 1 active` while any is active (`4 · 1 active`, `4`).
  - Counted: each distinct skill loaded into the main conversation, typed by the person as `/name` or invoked by Claude through the Skill tool, prompt commands (a `.md` command file) included. A skill loaded again counts once.
  - Not counted: built-in commands that load no skill (`/compact`, `/model`), skills preloaded into a subagent, a subagent's own loads, and a skill that runs in a forked subagent (`context: fork`), which the subagents pill already shows.
  - Active: loaded or loaded again since the person's latest message that started a turn, the window in which its tool grants hold. A message sent while a turn runs, or a turn a finished background agent wakes, changes nothing. A new Claude Code process starts with none active.
  - Hidden until the conversation's first skill.
- A hover card listing the skills, five at a time with the subagents card's page line and `newer` and `older` buttons: the active ones first, then the rest, the latest loaded first. Each skill's line gives its name as loaded, a plugin's prefix included (`commit-commands:commit`), where it comes from (`project`, `user`, none for a plugin's or a built-in skill) and how many times when more than once. After the walk-through the line dropped who loaded the skill and the arguments under it: a skill the person names in a message after the typed one is loaded by Claude, so `by you` and `by Claude` misled, and the arguments repeated the message.
- The pill updates when a skill loads and when the person's message starts a turn.
- The subagents pill is no longer the band's last; it stays right after the cache pill, before the skills pill.

Out of scope:

- Opening a skill's file from the card: a later change, which needs a live probe of what opens a file in the desktop app's files view and what happens to files outside the session's folders.
- What a skill set for its turn (its tools, model, effort) shown in the card.
- The skills Claude Code lists but nobody loaded (the skill listing), and the token budget that drops older skills at compaction.
- Skills loaded by subagents, and a skill's history across conversations.
- Languages, terminal drawing and settings.

## Capabilities

### New Capabilities

- `skills-block`: the skills pill: which skills count, the count and the active ones, the hover card's skill lines and pages, how the pill follows loads and the person's messages, and the transcript as its record.

### Modified Capabilities

- `subagents-block`: "Place in the band" no longer puts the subagents pill last: the skills pill follows it.

## Impact

- New code: `src/skills/` (the block's hooks, the skills read from the transcript, the view, formatting, the icon and the pill) and one line in `src/blocks.ts`, after the subagents pill; a session value in `types/index.d.ts`; a `register` line in `src/index.ts`; test stand-ins for the skill rows of `$.session.messages()` in `src/testkit.ts`; tests beside each file. The card's page arithmetic may move out of `src/subagents/view.ts` into a module both pills share, with the subagents tests unchanged.
- Hooks: `skill.prompt` (a skill's prompt expanded), `prompt.submit` (the person's message), `tool.call` on the Skill tool (a load in the main conversation or an agent's), and nothing else. Every hook passes its event on unchanged; none changes a skill's text.
- Timer: one one-shot timer reads the transcript on a second after a load. No timer runs while nothing loads.
- Data: reads the main conversation's transcript through the engine. Holds a session value of the skills read from it and the active ones, never kept with the conversation, never in the store and never read by the model. No network requests, no file reads.
- Risk: what the transcript shows of a load is not documented. A live probe comes first (design, Findings): which rows a typed `/name` and a Skill call leave and whether `$.session.messages()` returns the skill's hidden expansion row, how a built-in command's row differs, the order of `prompt.submit`, `turn.start`, `tool.call` and `skill.prompt`, which origin the desktop app gives the person's message, whether a resume keeps a skill's grant, and whether a new process after a compaction sees the skills Claude Code re-attached.
