# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project

A configurable Claude Code mod for the Claude desktop app. It shows session-state details in a small band above the prompt box and offers actions on the session from there. The mod is built incrementally with spec-driven development using OpenSpec.

The repository root is the plugin `session-state`: `.claude-plugin/plugin.json`, `hooks/hooks.json` (pointing at `src/index.ts`) and the `$.state` contract in `types/index.d.ts`.

- `src/band.tsx` draws the band: one `AbovePrompt` row of pills on the desktop surface only.
- `src/blocks.ts` lists the blocks in the order their pills show. A new block is a folder under `src/` (as `src/context/`), one line in `blocks.ts`, a `register` line in `src/index.ts` and its values in `types/index.d.ts`; its pill function returns a `Pill` description or `null`.
- A block declares its kept values in `types/index.d.ts` and writes them through one helper that always passes `lasts: "transcript"`; it checks every value the engine restores before use.
- A value that belongs to the account, not to the conversation, is a session value written without `lasts`, through a helper of its own that says why, and shared among sessions through `$.store`: the five-hour block's `fiveHour` (add-five-hour-block) and the seven-day block's `sevenDay` (add-seven-day-block).
- A value read again from the main conversation's transcript in each new process is a session value written without `lasts`, through a helper of its own that says why, so a rewind, a branch or a resume never brings an old one back: the subagents block's `subagents` (add-subagents-block), and the skills block's `skills` with the skills active in the running process (add-skills-block).
- A value that is work of the running process is a session value written without `lasts`, through a helper of its own that says why, so a rewind, a branch, a resume or a restart never brings an old one back: the cache block's keep-warm window `warming` (add-cache-keep-warm) and the context block's size during a turn `liveSize` (show-context-during-turn).
- A value that describes the running process's account is a session value written without `lasts`, through a helper of its own that says why, so a new process (a restart, a resume, a rewind, a branch) learns it afresh from its first reply: `windows` in `src/five-hour/windows.ts`, which of the 5-hour and 7-day windows the latest main-thread reply reported, read by both limit pills (adapt-limit-pills-to-account).
- `src/card-pages.ts` holds a hover card's pages (five items a page, the page line and its `newer` and `older` buttons), shared by the subagents and skills cards (add-skills-block).
- `src/testkit.ts` holds the shared test fixtures.
- `scripts/release.sh` copies a tagged release into the marketplace that people install the mod from, as Releasing below says (publish-to-marketplace).

## Git workflow

Single developer. Commit straight to `main` and push to `origin/main`. Do not open pull requests.

Branches are allowed only for work done in a git worktree. Land that work by merging the branch into `main` and pushing `main`.

## Releasing

People install the mod as `session-state@xpinjection` from the marketplace [xpinjection/claude-code-plugins](https://github.com/xpinjection/claude-code-plugins). It holds each release as a plain copy, `plugins/session-state/`, which `scripts/release.sh` makes from the release's tag through an allow-list of the mod's own files: the manifest and icon, `hooks/hooks.json`, `src/` without its tests and `testkit.ts`, `types/index.d.ts`, `LICENSE`, `NOTICE`, `README.md` and `docs/images/`. The script expects the marketplace's checkout beside this repository, at `../claude-code-plugins`, or takes its path as an argument. The version lives only in `.claude-plugin/plugin.json`: the marketplace entry has none.

1. Bump `version` in `.claude-plugin/plugin.json`. An installed copy updates only to a higher version.
2. When the release changes what people see, check it in the app before committing anything. `bash scripts/release.sh --trial` copies the working tree into the checkout and commits nothing. Take the two `env` entries out of `~/.claude/settings.json`, since a clone named there overrides an installed release of the same name, add the checkout as a folder marketplace (`claude plugin marketplace add <checkout path>`), install `session-state@xpinjection` from it and start a new session. Afterwards uninstall it, remove the marketplace (`claude plugin marketplace remove xpinjection`), put the entries back, and throw the trial copy away as the script printed.
3. Commit, push `main`, and run `claude plugin tag --push`, which tags `session-state--v<version>` and pushes the tag.
4. Run `bash scripts/release.sh`. It refuses without the tag, with the checkout off `main`, unclean or not level with `origin/main`, and for a version the marketplace already holds. It validates the marketplace with the copy in it and commits `session-state <version>` there, naming the tag and its commit. It never pushes.
5. Push the marketplace, as the script prints. That publishes the release.

- Never edit `plugins/session-state/` in the marketplace by hand: each release replaces it whole from the tag.
- A release cannot be withdrawn from those who installed it. Fix a bad one with a higher version; reverting the marketplace commit only stops new installs.
- The marketplace entry's `description`, `homepage` and `repository` are copies of `plugin.json`'s: change both together.
- `claude plugin update` reads the marketplace as last fetched and reports the old version as the latest, so a release reaches an install by hand only after `claude plugin marketplace update xpinjection` (publish-to-marketplace).

## OpenSpec workflow

Every increment is one OpenSpec change. Plan it before writing code.

- `openspec/specs/` describes how the mod behaves today and is the source of truth.
- `openspec/changes/<name>/` holds one planned change: proposal, spec deltas, design and tasks.
- A change goes explore (optional) → propose → apply → archive. Archiving merges the spec deltas into `openspec/specs/` and moves the change to `openspec/changes/archive/`.
- Commit a change's planning files before applying it, so later edits to them can be undone with git.
- Installed skills (core profile): `openspec` (start here when unsure which step is next), `openspec-explore`, `openspec-propose`, `openspec-apply-change`, `openspec-update-change`, `openspec-sync-specs`, `openspec-archive-change`. The verify, new, continue, ff, bulk-archive and onboard workflows are not installed: add them with `openspec config profile`, then `openspec update`.
- `openspec/config.yaml` holds project context and per-artifact rules that shape generated artifacts.
- `.claude/skills/` and `.agents/skills/` are generated by OpenSpec and hold the same skills. `.agents/skills/.openspec-target` records the configured tools. Refresh both with `openspec update` instead of editing them by hand.

```
openspec list                      # active changes (--specs for specs)
openspec show <change>
openspec status --change <change>  # artifact completion
openspec validate <change> --strict
```

## Mod development

Load the `plugin-authoring` skill before writing or changing mod code. It holds the mod format, API types, examples and test kit for the installed Claude Code build.

This project differs from the skill's defaults in two ways:

- The mod's source lives in this repository, not under `~/.claude/dev-mods/`.
- To run it in the desktop app, set `CLAUDE_CODE_PLUGIN_DIRS` to this repo's absolute path and `CLAUDE_CODE_PLUGIN_DIR_WATCH=1` in the `env` block of `~/.claude/settings.json`. The skill's `reference.md`, section "Developing one", has the details and alternatives.

```
claude plugin validate .         # manifest, module and state contract
claude plugin test .             # every *.test.ts / *.test.tsx under the folder; no single-file option
npx -p typescript tsc -p .       # type-check; TypeScript is not installed globally
```

`claude plugin validate .` passes with one expected warning: CLAUDE.md at the plugin root. Read the whole output or look for `✘`: an error can sit outside the section you are checking.

### Tests

- The test kit answers nothing beneath the plugin but `$.state`, `ui.render` and `session.append`. Every other `$` call a hook or drawing makes needs a test hook: `session.usage`, `session.id`, `session.model`, `session.measure`, `command.run`, `ui.invalidate` (answer `{ value: undefined }`), and the clock through `mock.clock`, which also holds `$.clock.after` timers until `advance`. `src/testkit.ts` has stand-ins: `quiet`, `engine`, `cacheEngine`, `requests`, `resultOf`, `slash`, and `store`, an in-memory `$.store` with versioned reads, conditional writes, a seed, switches that make reads or writes reject (`mock.store` has no switches), and a record of every write and of every read's key (`reads`, adapt-limit-pills-to-account). `agents` stands for `$.session.messages` (uuids on ranged reads, `after`, a `{ deny }` once a row is gone) and `$.agent.list`, with switches that make either reject; `subagentsSession` adds the clock, the spawns and the view switch around it (add-subagents-block). `forks` stands for `$.model.fork`: an answer queued per call (answered, `api-error` with a status, `empty-reply`, `nothing-to-fork`, or a refusal that makes the call reject), every request recorded, calls held until `release()`; given the world and the clock, a fork that read the cache moves the expiry as Claude Code does (add-cache-keep-warm).
- A test's `$` has no `session.messages` or `agent.list`: drive those stand-ins through the plugin's own reads, as `src/testkit.test.ts` does (add-subagents-block).
- The skill rows of the transcript stand-in, as the Findings record them: `typedSkillRow` (`<command-message>` first), `localCommandRow` and `localOutputRow` (a local built-in), `plainCommandRow` (a typed fork or a refused skill), `skillCallRow` (answered, forked, failed or unanswered) and `skillAnswerRow`. `skillsSession` raises the person's messages (`type`), Skill calls (`callSkill`, with a late answer that `landAnswer` puts in the transcript) and other skill prompts (`expand`) in the order Claude Code does: the stand-in holds at the bottom of `prompt.submit` or `tool.call` while it raises the skill's `skill.prompt`, so no test hook calls `$`. `skills`, `skillLoad` and `skillsShown` build and read the rest (add-skills-block).
- Both the subagents and the skills block read the transcript at their first drawing. `subagentsSession` answers the skills value as a read that found nothing (`readSkillsBlock`), and `skillsSession` the subagents value (`readSubagentsBlock`), so a test's read counts are its own block's (add-skills-block).
- The `engine` stand-in answers `session.usage` with the rate limits its world holds (`rateLimits`, none when not given, as off a subscription), and `limitsOf` builds them. A test that ends a main-thread turn with a reply and expects a limit pill after it makes its stand-in report that window: with none reported the pill hides (adapt-limit-pills-to-account).
- The `engine` stand-in answers a call with `breakdown: 'summary'` with a breakdown when its world gives `compaction` (`autoCompactOn(at)`, `AUTO_COMPACT_OFF`), and as the plain call otherwise; `isSummaryRefused` makes that call reject, and `usageCalls` records every block's calls by their `breakdown`, null for a plain one. `commands` stands for `$.command.list()`: `/compact` listed or not, a switch that makes it reject, and a count of calls. A test may not hook a call a stand-in already hooks with no matcher (`on("session.usage") registered twice` stops the test's module loading), so the stand-in records what the test reads (adapt-context-to-compaction).
- A test's own hooks make no calls on `$`: a test hook's `$.store.get` is refused, since the test file's scan lists no calls. Drive the store through the plugin's own calls, as `src/testkit.test.ts` does (add-five-hour-block).
- A pill that makes a new `$` call while drawing breaks every band test whose stand-in does not answer it: read the cheap values first and return early while hidden.
- Read a `turn.step` stream's result as the generator's return value (`resultOf`); `stream.result` came back undefined. A test's `$.command.run` takes the full input, `origin` and `presentation` included (`slash`).
- Each test loads the plugin anew, its module variables included, and the test file's own imports are a copy of their own: a test cannot reach the plugin's module state or reload it within the test (page-subagents-card).
- A test's `$.ui.invalidate` never throws, even when its hook answers a deny or throws, so a `catch` around it cannot be reached from a test (page-subagents-card).

### Desktop app behaviour

Seen in the app (Claude Code 2.1.335). The change named at the end of each line has the detail in its `design.md`, section "Findings" (under `openspec/changes/`, or `openspec/changes/archive/` once archived).

- Rewind, branch and `/clear` restart Claude Code under a new session id. `session.load` is not raised, and `session.end` comes with reason `other`, never `clear` (add-context-block).
- A value kept with `lasts: "transcript"` comes back as a `state.set` whose `next.origin.plugin` is `engine`, ahead of `session.start`, with no `previous`: nothing in the new process knows what stood before the swap (add-context-block).
- At that restore `$.session.usage().context.tokens` read the restored conversation's size once and was absent another time, so do not rely on it. Right after a compaction it still reads the size from before it, until the next reply (add-context-block, add-cache-block).
- `session.compact`'s `tokensAfter` leaves out the system prompt and tools, so it is not the context size (add-context-block).
- `session.start` reports `surface: null` in a desktop session: decide where to draw from `ui.render`'s `e.surface` alone (add-context-block).
- A `turn.complete` without `usage` is a turn interrupted or failed before any reply (add-context-block).
- Saving a file reloads the mod in every desktop session at once; the session making the edit reloads only when its turn ends (add-cache-block).
- The band draws as soon as the mod loads, after a reload too (add-cache-block).
- `$.session.model()` follows the model picker at once, but a switch does not redraw the band. The picker runs `/model`, so a `command.run` hook on `model` can redraw it (add-cache-block).
- `$.session.usage().promptCache` is absent after a resume, a restart, a rewind or a branch until the next response. A resume, and a rewind or branch to an ordinary point, kept the prompt cache; a rewind or branch to just after a compaction wrote the conversation to it again (add-cache-block).
- About 50k tokens of system prompt and tools stay cached across sessions in the folder, so even a full rewrite in a short conversation reads them (add-cache-block).
- Claude Code keeps `lastMissCauses` through the hits after a miss, and gives none for a new process's first request (add-cache-block).
- A `session.measure` raised while a response arrives carries the `promptCache` from before that request; the figures it left come with the next measurement, at the latest right after `turn.complete`. None is raised when `expiresAt` moves on its own, at expiry, or when `recacheTokens` goes about ten seconds after a compaction (add-cache-block).
- `Intl.DateTimeFormat` works in the mod and formats in the computer's time zone; `$.clock.now()` equals `Date.now()` (add-cache-block).
- `$.session.usage().rateLimits` is empty in every new process (a new session, a restart, a resume, a rewind, a branch) until its first response; a hot reload keeps it. Each process reports its own last response's reading, so open sessions show different shares at once (add-five-hour-block).
- A `session.measure` raised as a response arrives carries that response's `rateLimits`, unlike `promptCache`, and each main-thread turn raises one more at `turn.complete`. A subagent's requests raise none (add-five-hour-block).
- A rate-limit window's `resetsAt` is a whole minute and stays the same through the window (add-five-hour-block).
- `$.store` is one file for every desktop session of the mod (`~/.claude/plugins/store/session-state_inline-<hash>.json`) and keeps its keys through a restart. Nothing tells a session that another wrote; it sees the write at its next read (add-five-hour-block).
- An app quit may end a process with no `session.end` (add-five-hour-block).
- `/tasks` is the desktop app's own command: typed, it opens Background tasks and reaches no `command.run` hook; `$.command.run({ command: 'tasks' })` rejects with `no command named /tasks in this session` (add-subagents-block).
- A Button in a pill's hover card can be pressed: the pointer reaches it without the card closing. `$.ui.view({ agentId })` from its `onPress` resolves `{}` at once and the app shows that agent in its Background tasks panel, for any agent the running process started, listed or not; for an agent an earlier process started (before a restart, resume, rewind or branch) it answers `{ deny: 'no agent under that id' }` (add-subagents-block).
- Every subagent the main conversation starts runs in the background (`agent.spawn`'s `background` is true, whatever the prompt asks). Its end reaches the transcript as a `<task-notification>` user row only while the main conversation is idle; during a main turn it is stored as a `queued_command` attachment, which `$.session.messages()` does not return (add-subagents-block).
- `$.agent.list()` keeps an ended subagent for 30 seconds to minutes; an agent's own subagent leaves as it ends. It is empty in every new process. `<subagent_tokens>` in a notification is the agent's last `tokenCount` (add-subagents-block).
- After `/compact`, `$.session.messages()` in the running process still reads the earlier rows, and an `after` anchored on one of them answers rows, not `{ deny }`. A new process (a resume, a rewind, a branch) reads from the compaction's summary on. A full read of 275 rows took 6 ms (add-subagents-block).
- `$.session.usage().startedAt` is the session's start: a resume and a rewind keep it, a branch gets its own. A probe must not tell processes apart by it (add-subagents-block).
- `$.model.fork` answers `nothing-to-fork` only in a new process before its first response. During a turn, while it waits on the person or while a request is out, it forks the last request that came back. With no `effort` it runs at the session's level (add-cache-keep-warm).
- A fork sends the main thread's last request that came back, that request's reply, then the prompt, with its cache mark on the last assistant message. Between turns it reads all the last request cached and writes the reply; during a turn it reads all but the last tool result. After `/model` it runs on the new model and writes everything; right after `/compact` it forks the compaction's request (add-cache-keep-warm).
- A fork that reads the conversation moves `promptCache.expiresAt` at once, to its send time plus the lifetime, but no `session.measure` carries the moved figure: one raised as the fork's response arrives carries the expiry from before it. A fork raises no `turn.step` or `turn.complete`, and adds nothing to the transcript (add-cache-keep-warm).
- In a new session whose first turn was a single request, neither a fork nor the next turn read what that request cached (add-cache-keep-warm).
- `turn.step`'s `usage` splits a response's cache writes by lifetime (`ephemeral_5m_input_tokens`, `ephemeral_1h_input_tokens`); every main-thread request wrote with the 1-hour lifetime (add-cache-keep-warm).
- A `command.run` hook on `{ command: /./ }` heard `/compact` but not the model picker's `/model` (add-cache-keep-warm).
- The desktop draws a `Button` natively, `plain` or not, taller than a line of text: in a column of `Text` lines with no spacing it overlaps the line above. The hover card gives a line with a button `marginY: 'xs'` (add-cache-keep-warm).
- Two `Button`s in a row Box with no gap drew nearly touching, though the types say a desktop spaces them `xs` apart. The hover card gives a line's buttons a `columnGap` of one cell (page-subagents-card).
- A main-thread `turn.step` response's three input counts sum to `$.session.usage().context.tokens` read right after `next(e)`, and `percent` is that sum's share of `context.window`, rounded. A subagent's responses never move `context` (show-context-during-turn).
- A `session.measure` raised as a response arrives carries that response's `context`, unlike its `promptCache`, but comes for some responses only (show-context-during-turn).
- `turn.complete`'s `usage` sums the turn's requests, or those since an auto-compaction, so it is not the context size. A turn interrupted after a response still carries it, with `isAborted: true`; the step in flight resolves with `stopReason` and `usage` null (show-context-during-turn).
- No compaction raises a `turn.step`, `/compact` or auto. Auto-compaction runs between a turn's steps, and the turn's step indices run on across it; with the point reported at 97,000 it ran twice with the last response's size and its own `tokensBefore` both short of it. After a compaction ends `context.tokens` reads the old size until the next request goes out, then nothing until its response (show-context-during-turn).
- `context.window` and `percent` stay against the model's window when `CLAUDE_CODE_AUTO_COMPACT_WINDOW` sets a smaller compaction window, which a summary breakdown gives as `rawMaxTokens`. With auto-compact on, its `autoCompactThreshold` was that window less 33,000, and `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE=60` did not lower it; with auto-compact off it gives none (show-context-during-turn).
- Haiku, Sonnet and Opus 5.5 all report a `context.window` of 1,000,000; `claude-haiku-4-5` reports 200,000. A summary breakdown took 9 to 131 ms and came at every `session.start`. In a new process it gives the model's default point (967,000) until the first request goes out, then the point that applies. CLI `-p` processes (2.1.337) moved to 367,000 for all three 5.5 models, from an experiment's 400,000-token compaction window; the desktop sessions kept 967,000. A `/model` switch moves it at once (adapt-context-to-compaction).
- Auto-compact runs when the next request would cross `autoCompactThreshold`, so the last response's size can be up to one tool result short of it. `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE` moves where it runs without moving the reported point (adapt-context-to-compaction).
- `DISABLE_COMPACT=1` takes `compact` out of `$.command.list()` and gives `isAutoCompactEnabled: false`; added in `~/.claude/settings.json` while a session runs, it turns auto-compact off there at once but leaves `compact` in that session's list. `DISABLE_AUTO_COMPACT=1` gives `isAutoCompactEnabled: false` and keeps `/compact`. Once the process has ended, a summary call answers with no breakdown and `$.command.list()` rejects (adapt-context-to-compaction).
- With prompt caching off for a model (`DISABLE_PROMPT_CACHING=1`, or `DISABLE_PROMPT_CACHING_HAIKU=1` after a switch to Haiku), a main-thread request reads 0 and writes 0, and its `usage` has no split by lifetime. `$.session.usage().promptCache` then has no `expiresAt` (`isWarm: false`; `ttl` still given; `recacheTokens` the tokens sent), even right after a warm cache on another model. Switching back to that model while its cache lives reads it again (adapt-cache-pill-to-settings).
- `FORCE_PROMPT_CACHING_5M=1` gives `ttl: '5m'` from the first response, with every write 5-minute (`ephemeral_5m_input_tokens`). The request after such a cache expired read nothing, and Claude Code gave no `lastMissCauses` for it (adapt-cache-pill-to-settings).
- `$.session.messages()` does not return hidden (`isMeta`) rows, such as the skill text that follows a typed skill or a Skill call, nor system rows, such as a command's output (add-skills-block).
- A typed skill or prompt command leaves a user row `<command-message>NAME</command-message>\n<command-name>/NAME</command-name>`, then `<command-args>` when given, built-in skills included. A built-in that runs locally (`/compact`, `/model`) writes `<command-name>` first, followed by a `<local-command-stdout>` row. A typed skill that runs as a fork, or refuses to run, leaves a plain `/name` row (add-skills-block).
- In the desktop app the person's message raises `prompt.submit` with `origin.kind` `composer`. It has no `turnId` when typed while idle, and the running turn's when typed over it. A background agent's notice that wakes the idle session is `task-notification` with no `turnId`. After a branch, the first message carries a system-reminder block the app puts before the person's text. `/model` and `/compact` raise no `prompt.submit` and no turn, and a typed `/model` reached no `command.run` hook on `/./` either (add-skills-block).
- A typed skill raises `command.run`, then `prompt.submit`, then `skill.prompt`, then `turn.start`, the last two inside `prompt.submit`'s `next`. A Skill call raises `skill.prompt` inside `tool.call`'s `next`. `skill.prompt` carries no agent id: a subagent's Skill call, a preload and a forked skill raise it in the main loop's hooks too (add-skills-block).
- A tool call's assistant row can be read before the call is answered. Its answer comes as a user row with `toolResults` 0.8 to 1 second after `tool.call` resolved (add-skills-block).
- The first `$.session.messages()` read in a new process took about 100 ms however few its rows; in a running session a full read took 5 to 22 ms, and a read of 50 rows 1 to 28 ms (add-skills-block).
- A resume does not keep a skill's `allowed-tools` grant (add-skills-block).

### Probes and diagnosis

- A live probe logs one JSONL file per process outside the repo (the session's scratchpad) with `$.fs.write`, rewriting the whole file: a write inside the repo reloads the mod. Register it first in `src/index.ts` so its hooks are outermost, give each a matcher of its own, and log the session id. Probe each swap (rewind, branch) from an ordinary point as well as after `/compact`: the two behave differently. The session that removes a probe keeps running it until its turn ends, so clear the probe's store keys after that (add-five-hour-block).
- The person's settings turn auto-compact off (`autoCompactEnabled: false`), and a variable in `~/.claude/settings.json` reaches every open session. To probe auto-compaction, start a CLI session from a shell with `CLAUDE_CODE_AUTO_COMPACT_WINDOW` set and `--settings` naming a file with `{ "autoCompactEnabled": true }`: it loads the mod through `CLAUDE_CODE_PLUGIN_DIRS` but draws no band. `$.clock.now()` returns a promise: await it before logging it (show-context-during-turn).
- The Bash tool can drive such a process with no one at the keyboard: `claude -p --input-format stream-json --output-format stream-json --verbose`, fed one user message per turn and waiting for each `result` line. A `/compact` or `/model <name>` message runs that command, but `/config` cannot be reached, and a `--settings` file rewritten mid-process is not reread. Start it in a folder outside the repo, and drop `CLAUDECODE` from its environment. The probe's files and the driver go in the scratchpad (adapt-context-to-compaction). `CLAUDE_CODE_PLUGIN_DIR_WATCH=1` reaches such a process through the settings, so a source edit while it runs reloads the mod there and the probe starts a new log file (adapt-cache-pill-to-settings).
- To see what the user saw, read the session's transcript, `~/.claude/projects/<project>/<session-id>.jsonl`: kept values are `pluginRow` rows named `state:kept`, each response's cache counts are in its `usage`, a fork begins with a `derived-from` record, and each tool result row carries the call's `permissionDecision` (`source` `config` for a rule or a skill's grant, `user_temporary` when the person was asked) (add-skills-block).

### Validator rules tsc does not catch

- `$` may only be passed to a function declared at the top of a file or imported from one, never to a function held in a variable or a list: that is why `src/blocks.ts` calls each block by name.
- One plugin may not register the same event twice without a matcher, or twice under the same matcher. The validator's `hooks:` line shows what is taken (the context block holds bare `session.start`, `turn.complete` and `session.compact`); a second hook on one of those needs a matcher of its own, as `on('session.compact', { trigger: ['manual', 'auto', 'plugin'] }, ...)`. A matcher on an array field holds when some element matches one of its values, so the seven-day block's `session.measure` hook, beside the five-hour block's bare one, names every usage unit (`{ changed: ['context', 'rateLimits', 'cost', 'promptCache'] }`) and still hears every measurement (add-seven-day-block). The windows hook's `turn.complete`, beside the context block's bare one, names every end reason (`{ reason: ['answer', 'aborted', 'refusal', 'error'] }`) (adapt-limit-pills-to-account).
- A `$.state` reference constant may be used only as the reference of `$.state` calls. A hook's matcher repeats it inline (`on('state.set', { plugin: 'session-state', key: 'reading' }, ...)`); passing the constant there is refused.
- The `$.state` contract `types/index.d.ts` must be self-contained: no `import`, `export … from` or reference. Spell an engine type out there and hold it to the engine's in a source file, as `src/cache/causes.ts` does for the miss causes.
