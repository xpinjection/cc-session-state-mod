# Proposal

## Why

The repository is about to become public, and README.md is its front page. Today each pill's section runs together what the pill shows, its exact rules, and how it behaves across a restart, a resume, a rewind, a branch and a compaction, in long paragraphs. The same lifecycle caveats are repeated in six sections, there are no quick links, and the install section is written for the mod's developer. A new user cannot tell at a glance what the mod shows or how to read it.

## What Changes

- README.md is rewritten for end users, in this order: a one-line pitch and screenshots, Contents (quick links to every section), What it shows (one table: each pill, an example, what it tells you), Install, The pills, Keep the cache warm, Restarts, rewinds and compaction, Privacy and data, Known limitations, Development, Credits, License.
- Each pill's section follows the same layout: what the pill looks like, one sentence on what it tells you, a small table of its states and colors, and its hover card. Its exact rules (rounding, thresholds, what counts as a miss, the environment variables it reacts to) go in a collapsed "Details" block at the end of the section.
- What each pill does after a mod reload, an app restart, a resume, a rewind or a branch, `/clear` and a compaction moves out of the pill sections into one table under "Restarts, rewinds and compaction", which the sections link to.
- "What the mod keeps" becomes "Privacy and data": what the mod keeps and where, what it reads, and its only network requests, the keep-warm pings.
- Install keeps today's setup, a clone loaded through `CLAUDE_CODE_PLUGIN_DIRS` in `~/.claude/settings.json`, arranged as requirements, steps, how to tell the mod loaded, and how to remove it.
- Development becomes a short section: the three check commands, and pointers to `openspec/` and `CLAUDE.md`.
- Every link to another GitHub project moves out of the pill sections into a new Credits section, which points to NOTICE for the attribution details:
  - [sirmalloc/ccstatusline](https://github.com/sirmalloc/ccstatusline): the idea of session status as a row of configurable pills;
  - [augiefra/claude-mods](https://github.com/augiefra/claude-mods) (Apache-2.0): pill visualization ideas from its token-weather-usage mod: the context pill's weather icons and colors, the 5-hour bar, the subagents robot and the 7-day run-out estimate;
  - [anthropics/claude-code-playground](https://github.com/anthropics/claude-code-playground) (Apache-2.0): Anthropic's Token Weather example mod, where the weather icons come from through claude-mods;
  - [karanb192/cache-tax](https://github.com/karanb192/cache-tax) (MIT): keeping the prompt cache warm with periodic pings.
- Screenshots go under `docs/images/`: the band with every pill showing, and one or two hover cards. Each is cropped to the band and its card alone, with no sidebar, session titles, account name or file paths. They are taken with a PowerShell screen-capture script while the person is guided step by step, hovering a pill when a card is captured.
- The rewrite changes arrangement and wording, not the behaviour described: a fact a user needs moves into a Details block, the lifecycle table or Privacy and data rather than being dropped.

Out of scope, each a later change: installing through a plugin marketplace (which rewrites Install), and the `plugin.json` description, which leaves out the skills pill. Also out of scope: a CONTRIBUTING.md, and any change to NOTICE.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

None. The README describes the behaviour the specs set and changes none of it, so the change opts out of specs with `skip_specs: true` in its `.openspec.yaml`.

## Impact

- `README.md`: rewritten.
- `docs/images/`: new screenshots.
- No code, test, spec, contract, manifest or NOTICE change.
