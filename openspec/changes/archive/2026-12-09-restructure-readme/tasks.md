# Tasks

The current README is read from `git show HEAD:README.md` throughout, so every fact can be traced from the old text to the new one.

## 1. The lifecycle table

- [x] 1.1 Write the "Restarts, rewinds and compaction" section: one table with a row for each pill and one for Keep it warm, and a column for each event (mod reload, app restart, resume, rewind or branch, `/clear`, compaction), with short cells such as `kept`, `last reading`, `re-read`, `hidden until the next response`. Put what a cell cannot hold in short notes under the table, such as subagents and skills from before a compaction dropping after a restart. Verify every sentence of the current README about a reload, a restart, a resume, a rewind, a branch, `/clear` or a compaction maps to a cell or a note

## 2. The pills

Each pill's section follows the proposal's layout: what the pill looks like, one sentence on what it tells you, a small table of its states and colors, its hover card, and a collapsed `<details>` block headed "Details" for its exact rules. Lifecycle behaviour links to the table from 1.1 instead of being repeated, and the section has no link to another GitHub project.

- [x] 2.1 Write the context pill's section: the weather table (Clear, Cloudy, Showers, Storm, Compact soon, and Nearly full with compaction off, each with its share), the hover card's lines, and under Details what the share is measured against (the auto-compact point, the window, compaction off and `DISABLE_COMPACT`), when the point is read, and how the pill moves during a turn. Verify the section follows the layout and every fact of the current context section is in it, in the lifecycle table, or in Known limitations (3.2)
- [x] 2.2 Write the 5-hour pill's section: the bar and its solid and hatched parts, the color table by pace (green, amber, red, no color in the first 15 minutes, red from 90%), the hover card, and under Details the rounding, the pace, the sharing among sessions, and an account with no 5-hour window. Verify the section follows the layout and every fact of the current 5-hour section is in it, in the lifecycle table, in Privacy and data (3.1) or in Known limitations (3.2)
- [x] 2.3 Write the 7-day pill's section in the same layout, with the run-out line in the hover card and its estimate under Details. Verify as in 2.2 against the current 7-day section
- [x] 2.4 Write the cache pill's section as in the sample agreed during exploration: the states table (`47 min`, at stake, expired, model changed, compacted, cache off, `missed`, `warming`), the hover card, "tokens only, no dollars, no advice", and under Details what counts as a miss, caching off, model names and subagents. Verify the section follows the layout and every fact of the current cache section, bar Keep it warm, is in it or in the lifecycle table
- [x] 2.5 Write the "Keep the cache warm" section: what a press does, when the buttons are offered, the cost up front (each ping a billed read that counts toward the plan's limits; at most 3, 5 and 10 pings for 2, 4 and 8 hours), the `warming` mark, `stop` and `Restart from now`, and under Details when warming ends or stops and why. Verify every fact of the current "Keep it warm while you're away" section is in it or in the lifecycle table, and the cost comes before the Details block
- [x] 2.6 Write the subagents pill's section: the count and active number, what counts, the card's line and its status signs (`●`, `✓`, `✗`, `■`), the pages and the `open` button, and under Details model names, rounding, updates, and how agents are read from the transcript. Verify the section follows the layout and every fact of the current subagents section is in it, in the lifecycle table or in Privacy and data
- [x] 2.7 Write the skills pill's section: the count and active number, what counts and what does not, what active means, the card's line and its pages, and under Details where a skill comes from, updates, and how skills are read from the transcript. Verify as in 2.6 against the current skills section

## 3. Privacy, limitations, install, development and credits

- [x] 3.1 Write "Privacy and data" from the current "What the mod keeps": what is kept with the conversation and why, what the store file holds and where, what is kept only for the running process, what is read from the transcript, that the keep-warm pings are the mod's only requests, and that every value coming back is checked. Verify every fact of the current section is in it or in the lifecycle table
- [x] 3.2 Write "Known limitations": the caveats a user should know before trusting a figure, gathered from the pill sections, such as the limit pills showing less than the account used when it is used elsewhere, auto-compact running one tool result short of the point, `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE`, and typed skills depending on an undocumented transcript format. Verify each caveat is stated here once, and its pill's section links here rather than repeating it
- [x] 3.3 Write "Install" from the current "Run it in the desktop app": requirements (the Claude desktop app's Code tab, a Claude Code version the mod was checked with, a clone of this repository), the `env` entries with a Windows and a macOS/Linux path, how to tell the mod loaded and what a load failure looks like, and how to remove it. Verify every fact of the current section is in it and the JSON examples parse
- [x] 3.4 Write a short "Development" section: the three check commands, that `claude` must match the desktop app's version, where `tsc` finds the API types, and pointers to `openspec/` and `CLAUDE.md`. Verify the commands match CLAUDE.md's and every linked path exists
- [x] 3.5 Write "Credits" with the four projects as the proposal lists them, each linked, with its license and what it inspired, and a pointer to NOTICE, followed by "License". Verify no link to another GitHub project remains anywhere else in the README

## 4. Top of the README

- [x] 4.1 Write the title, the one-line pitch, an HTML comment where the band screenshot goes, a Contents list linking every `##` section, and "What it shows": one table, a row per pill in band order, with an example as the pill shows it and what it tells you. Verify each Contents entry matches a section and each example appears in its pill's section

## 5. Screenshots

- [x] 5.1 Write a PowerShell capture script in the session's scratchpad: after a countdown it captures the screen to a PNG in the scratchpad, and a second command crops a given rectangle of a capture into `docs/images/`. Verify a trial run writes a PNG that can be viewed
- [x] 5.2 Guide the person step by step through setting up a desktop session that shows all six pills: a subscription account, a warm cache, a subagent given a harmless task, and a skill loaded. Verify the band shows the context, 5-hour, 7-day, cache, subagents and skills pills before any capture
- [x] 5.3 With the person, capture the band, then the cache card and the subagents card, the person hovering the pill during each countdown, and crop each to the band and its card as `docs/images/band.png`, `docs/images/cache-card.png` and `docs/images/subagents-card.png`. Verify, by viewing each image, that it shows no sidebar, session title, account name, file path or private task text, and remove the uncropped captures from the scratchpad
- [x] 5.4 Replace the HTML comment from 4.1 with the band image under the pitch, and put each card's image in its pill's section, each with alt text that says what it shows. Verify every image path exists

## 6. Final check

- [x] 6.1 Compare the current README with the new one section by section, and list for the person any fact that is in neither a pill's section, a Details block, the lifecycle table, Privacy and data nor Known limitations. Verify the person confirmed each dropped fact, or it was put back
- [x] 6.2 Check the links with a script in the scratchpad: every `#anchor` matches a heading's GitHub anchor, every relative link (`NOTICE`, `LICENSE`, `openspec/`, `CLAUDE.md`, `docs/images/`) exists, and `github.com` appears only under Credits. Verify the script reports no broken link
- [x] 6.3 Run `claude plugin validate .` and `openspec validate restructure-readme --strict`. Verify the first passes with only its two expected warnings, `docs/images/` included, and the second passes
- [x] 6.4 Preview the rendered README with the person: the Contents links, the Details blocks folding, the tables and the images. Verify the person approved it, recording anything they asked to change as a fix task before closing this one

## Workflow follow-up

- Commit and push to `main` once the person approved the preview in 6.4.
- After the push, open the README on GitHub and check that the anchors, the Details blocks and the images work there as in the preview.
- Archive the change (`skip_specs` is set, so no flag is needed) and verify `openspec/specs/` is unchanged.
