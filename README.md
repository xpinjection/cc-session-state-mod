# cc-session-state-mod

A Claude Code mod for the Claude desktop app. It draws a small band above the prompt box that shows the session's state at a glance, one pill per block, and offers actions on the session from there: for now, opening a subagent's transcript. It draws nothing in the terminal.

The mod is built one block at a time, each planned as an OpenSpec change under `openspec/changes/`; `openspec/specs/` describes how it behaves today.

## The context pill

The band's first block. It shows the main conversation's context as Claude Code reports it:

- a weather icon for the share in use: Clear under 25%, Cloudy under 50%, Showers under 75%, Storm under 90%, and Compact soon from there;
- the context size in tokens, in short form: `950`, `98.3k`, `107k`, `1.2M`;
- the change since the last main-thread turn, such as `+5.3k`, hidden when there is none.

The share is measured against what will actually happen. While auto-compact is on, it is the share of the auto-compact point Claude Code reports, so Compact soon means auto-compact is near; it is at most 100%. While auto-compact is off, it is the share of the model's context window. When compaction is off altogether (`DISABLE_COMPACT`), so neither auto-compact nor `/compact` can run, the last band is named Nearly full, with the same icon and color. A session already open when `DISABLE_COMPACT` is set keeps `/compact` in its command list, so its card says auto-compact is off instead.

Hover the pill for a card. Its first line gives the weather and the share: `Showers · 61%` against the auto-compact point, `Storm · 82% of 266k` against the window. A dim line below says what the share is measured against: `Auto-compact is on at 213k`, `Auto-compact is off`, `Compaction is off`, or in the Nearly full band `Compaction is off: /clear or a new session frees the window`. Then comes the change since the last turn.

The auto-compact point and whether auto-compact and compaction are on are read with each turn's reading, so a model switch or a settings change, such as auto-compact turned on in `/config`, shows once the next turn ends. A rewind, a branch or a resume shows them as kept for that point. When Claude Code reports none of this, and for a reading kept before the mod read it, the pill measures against the window and the card has its first line alone (`Cloudy · 37% of 266k`). So does a reading taken as a session starts with nothing kept, until its first turn ends: before a new process's first request Claude Code can still change the point it reports.

Two things the pill does not follow:

- Claude Code compacts when its next request would cross the point, so with large tool results the share can still be one result short of it when auto-compact runs.
- `CLAUDE_AUTOCOMPACT_PCT_OVERRIDE` moves where auto-compact runs but not the point Claude Code reports. The pill keeps the reported point, so with that variable set, auto-compact runs before the pill reaches Compact soon.

During a turn the pill follows the size of each response as it arrives, as the app's own context panel does: the size, the weather and the share move with it, measured against what the last turn's reading was measured against, and the change grows from the size the last turn ended at. In a session's first turn, with no reading yet, the share is the window's until the turn ends. The turn ends on the size of its last response.

The pill follows the main conversation only: subagents change nothing. It appears with the first response of a session, while the first turn is still running, with no change until that turn has ended. After a compaction, during a turn or between turns, the last size shown dims until the next response brings the new one, since Claude Code does not report it before; that response shows with no change. After a rewind or a branch it shows the size at that point at once, with no change, since the size before the swap is not known to the new conversation. After `/clear` it hides until the next response. A reload, an app restart or a resume shows what it showed before.

## The 5-hour pill

Second in the band: right after the context pill and ahead of the cache pill, since its width changes less, and first while the context pill is hidden. A Claude subscription's 5-hour limit is shared by every session of the account; when it runs out, Claude Code waits until the window resets. The pill shows that window as Claude Code reports it: `5h`, a bar, the share used and the time until the reset, such as `5h [bar] 37% · 2h 22m`.

- The share used is in whole percent, rounded down, so `100%` shows only once the limit is reached.
- The time left is in whole minutes under an hour (`47 min`, then `< 1 min`) and in hours and minutes from an hour (`2h 22m`), rounded down.
- The bar is solid up to the share used or the share of the window already passed, whichever is less, and hatched up to the other: grey while there is margin, in the pill's color when the share used runs ahead of the clock.
- Its color comes from the pace, the share used less the share of the window passed, in whole points (the window starts five hours before its reset): green while not ahead of the clock, amber ahead of it, red more than 15 points ahead or from 90% used. In the window's first 15 minutes the pace gives no color; 90% used is red at any time.

Hover the pill for a card with the reset time and the time left (`Resets at 14:52, in 2h 22m`, or `Limit reached · resets at ...` at 100%), the pace in points (`12 points ahead of the clock`, or `Pace counts from 09:15` in the first 15 minutes), and, dimmed, when the reading was taken (`Read at 14:02`).

The pill is hidden while no reading is known, and once the window has reset, until a reading of the next one arrives. It changes by itself as time passes. The latest reading is shared among the mod's sessions on the computer, so a session left idle shows what the others used within a minute, and after an app restart the pill shows the latest reading at once, before any response. Within one window the higher share wins, so the order sessions read in cannot lower it; a new window, or another account, takes over at once. Use from claude.ai or other computers counts toward the limit but reaches no session here: the pill can show less than the account has used, never more.

A session whose replies report no 5-hour window hides the pill after its first reply, whatever the other sessions stored: on an API key, on a cloud provider (Bedrock, Vertex, Foundry), or on a plan without the 5-hour window. Before that first reply it shows the stored reading, since Claude Code reports no windows until then. Such a session writes nothing to the store for the window, so the other sessions' pills do not change, and a later reply that reports the window, such as after signing in to a subscription, shows the pill again. Each new process (a restart, a resume, a rewind, a branch) starts over from its own first reply.

The bar is drawn for this mod after the limit gauge of the token-weather-usage mod in [augiefra/claude-mods](https://github.com/augiefra/claude-mods) (Apache-2.0); see `NOTICE`.

## The 7-day pill

Right after the 5-hour pill and ahead of the cache pill; right after the context pill while the 5-hour pill is hidden, and first while both are hidden. A Claude subscription's weekly limit is shared by every session of the account, like its 5-hour limit, but it runs for a week: once it runs out, Claude Code waits until it resets, possibly for days. The pill is compact: `7d` and the share of the week used, such as `7d 12%`, with no bar, no time left and no icon.

- The share used is in whole percent, rounded down, so `100%` shows only once the limit is reached.
- Its color comes from the pace, the share used less the share of the week passed, in whole points (the week starts seven days before its reset), with the 5-hour pill's thresholds: green while not ahead of the clock, amber ahead of it, red more than 15 points ahead or from 90% used. In the week's first 4 hours the pace gives no color; 90% used is red at any time. The pill's tint and the share carry the color.

Hover the pill for a card with the reset day and time and the time left (`Resets Fri 11 Dec at 10:00, in 2d 16h`, or `Limit reached · resets ...` at 100%), the pace in points (`8 points ahead of the clock`, or `Pace counts from 14:00` in the first 4 hours), while ahead of the clock when the limit runs out at this pace (`Runs out Thu 10 Dec around 14:34 at this pace`), and, dimmed, when the reading was taken (`Read at 17:58`, or `Read Fri 4 Dec at 17:58` when not today). The time left is in days and hours from a day (`2d 16h`), and as on the 5-hour pill under a day. The run-out time carries the week's average pace so far, the share used over the time passed since the week started, on to 100%: idle days pull it later and a busy stretch earlier, and it moves later while nothing is used.

The pill is hidden while no reading is known, and once the week has reset, until a reading of the next one arrives. A session whose replies report no 7-day window, on an API key or a cloud provider (Bedrock, Vertex, Foundry), hides it after its first reply and shows the stored reading before it, as the 5-hour pill does for its window; a plan without the 5-hour window shows the 7-day pill alone. It changes by itself as time passes, and the card follows within a minute. The latest reading is shared among the mod's sessions on the computer as the 5-hour one is, under the same rule: within one week the higher share wins; a new week, or another account, takes over at once. A session left idle shows what the others used within a minute, and after an app restart the pill shows the latest reading at once, before any response. Use from claude.ai or other computers counts toward the limit but reaches no session here: the pill can show less than the account has used, never more.

The run-out line follows the 7-day run-out estimate of the token-weather-usage mod in [augiefra/claude-mods](https://github.com/augiefra/claude-mods) (Apache-2.0): the week's average pace so far, carried on to 100%. No code or drawing is taken from it.

## The cache pill

Right after the 7-day pill; right after the 5-hour pill while the 7-day pill is hidden, and right after the context pill while both are hidden. Claude Code keeps the start of the main conversation in the prompt cache for 5 minutes or 1 hour after each request; once that lapses, or after a model switch, the next message writes the whole context to the cache again. The pill shows that cache as Claude Code reports it, beside an hourglass:

- the time the cache stays warm, in whole minutes rounded down: `47 min`, then `< 1 min`;
- near the end, in amber, the tokens at stake: `4 min · 741k at stake`, from 10 minutes before the expiry on a 1-hour cache and from 1 minute before on a 5-minute one;
- once expired, the tokens the next message writes again: `expired · 741k to rewrite`, in red for a 1-hour cache and dimmed for a 5-minute one, whose cache lapses between most turns (an API key, a cloud provider, `FORCE_PROMPT_CACHING_5M`);
- after a compaction, or after Claude Code clears old tool results, dimmed `compacted` until the next response, since the next message writes a new, smaller cache;
- after a switch to another model while the cache is warm, in amber and before anything is sent: `model changed · 741k to rewrite`. Switching back before the expiry finds the cache again;
- with prompt caching off, dimmed `cache off`, ahead of all the others: shown once the conversation's last main request read nothing from the cache and wrote nothing to it, as with `DISABLE_PROMPT_CACHING`, or after a switch to a model whose caching is off (`DISABLE_PROMPT_CACHING_HAIKU` and its siblings). It stays after a restart or a resume, and the next request that caches something ends it;
- after a turn that missed the cache, an amber `missed` beside any of these, until the next turn's first response.

Hover the pill for a card with the expiry time, the cache's lifetime and the tokens a lapse would cost (`Cache warm until 14:52 · 1-hour lifetime`). After a model switch it names both models (`Model changed: Opus 5.5 → Sonnet 5.5`), by family and version even from a cloud provider's id such as `us.anthropic.claude-sonnet-4-5-20250929-v1:0`, and says until when switching back still finds the cache. With caching off it says so for the model (`Prompt caching is off for Haiku 5.5`) and that each message sends the whole conversation uncached. After a miss it gives Claude Code's causes in plain words (`tools changed`, `expired after 1 hour`, or `unknown cause` when it gives none), with `model changed` whenever the model was switched, and the tokens written again.

The pill counts tokens only. It shows no dollars: Claude Code gives mods no prices, and on a subscription the cache costs limits, not money. It gives no advice either: whether to send now, `/compact` or start a new thread is left to you.

It follows the main conversation only: subagents change nothing. It appears with the first response of a session. A request counts as a miss when it read from the cache less than three quarters of what the previous main request had cached; the first request of a conversation, the first after a compaction or cleared tool results, and one that read and wrote nothing (caching off) never do. The pill counts down by itself, and the model warning shows as soon as `/model` runs, which the app's model picker does. After an app restart, a resume, a rewind or a branch, Claude Code reports the cache only with the next response. Until then, after a restart or a resume, the pill shows the cache as the last response left it (its card says so): the time left, or expired once that has passed. After a rewind or a branch it shows only a kept `missed` mark, or nothing, since the time kept at that point is only a lower bound. A rewind or a branch usually keeps the cache; when its first request writes the conversation again, that shows as a miss with the cause unknown.

### Keep it warm while you're away

A 1-hour cache lapses while you are away: between turns, or during a turn that stopped to wait for your answer or a permission. The cache card offers `Keep it warm while you're away` with `2h`, `4h` and `8h` buttons while it shows the time left or the warning near expiry of a 1-hour cache, during a turn as well as between turns, once a turn of the conversation has ended with a reply. It is not offered for a 5-minute cache, after a compaction or a model switch, once the cache expired, or while the pill shows the cache as the last response left it.

A press keeps the cache warm for that long from the press. There is no 1-hour length: with no press the cache already lasts up to an hour. Whenever 10 minutes are left on the cache, the moment the pill turns amber, the mod sends one ping: a request through Claude Code's own client that repeats the main conversation's last request with one short question after it, asking for a one-word answer with no tools. It reads the conversation from the cache and so renews it; nothing reaches the conversation, and the model's next request does not include it. A message you send renews the cache itself, so the next ping follows it; the window's end does not move. While warming, the pill adds a dim `warming` mark, and the card gives the window's end and the next ping, with a `stop` button, and how many pings went out and what they read (`3 pings read 2.2M`). Below them, `Restart from now` offers the same three lengths: a press starts a new window of that length from the press, whether it ends later or earlier than the one it replaces, and counts its pings anew.

Each ping is a model request, billed as a read of the cached conversation plus a few tokens of its own, and it counts toward your plan's limits: a 2-hour window sends at most 3, a 4-hour one 5 and an 8-hour one 10. The last ping of a window keeps the cache warm 10 to 60 minutes past its end. Each restart starts a new window, with pings of its own. A ping during a turn renews all but the last tool result, which the next request writes again.

Warming ends at the window's end, when the next ping would fall after it, when you press `stop`, and with the Claude Code process: an app restart, a resume, a rewind, a branch, a `/clear` or a quit; a reload of the mod keeps it. It stops, with the reason in the card until the next press or response, when a ping finds the cache already gone (it read nothing, or wrote a tenth or more of what it read), when a ping refused by a busy API still fails after retries 1, 2 and 4 minutes later, when the cache's lifetime is no longer 1 hour, after a compaction or a model switch, when the cache expired before a ping could go out (a computer asleep), or when Claude Code has nothing to fork. In a new session whose first turn was a single request, nothing reads what that request cached, so the first ping finds the cache already gone.

The idea comes from the [cache-tax](https://github.com/karanb192/cache-tax) mod (MIT), which warms the cache the same way from a `/keepwarm` command.

## The subagents pill

Right after the last of the context, 5-hour, 7-day and cache pills shown, and before the skills pill. It shows the subagents the main conversation started: a robot, how many, and how many are still active, such as `7 · 2 active`, or `7` once all have ended. It is hidden until the conversation's first subagent.

- It counts each Agent call of the main conversation that started an agent, and an agent Claude Code lists as started from the main conversation with no Agent call (a plugin's, say) while it is listed. An agent's own subagents, teammates and a workflow's agents do not count.
- An agent is active while it waits to start, runs, or waits on work of its own.

Hover the pill for a card: `7 subagents · 2 active`, then every agent, five at a time: the active ones newest first, then the ended ones, those that started last first. Each agent's line gives its type, model, time and context size: `Explore · Haiku 5.5 · ● 2 min · 38k (19%)` while it runs, `web-fetch · Haiku 5.5 · ✓ 1 min · 64.7k` once it has ended. The model reads as its family and version from a cloud provider's id too (`us.anthropic.claude-haiku-4-5-20251001-v1:0` is `Haiku 4.5`); an id that holds no Claude model, such as a deployment name, shows as given, shortened past 32 characters. The sign before the time tells how the agent stands: `●` running, `✓` completed, `✗` failed, `■` stopped. Times are rounded down: `45 s`, `2 min`, `1h 5m`. Under the line, dimmed, the task's short description, and while it runs, its progress label when that says something else. The card is wide enough for an agent's line and its `open` button to share one row.

With more than five agents, the card ends with a dim page line, such as `6–10 of 12`, with a `newer` button while there is an earlier page and an `older` button while there is a later one. The card cannot scroll, so the buttons are how to reach every agent. It keeps the page you turned to while the pointer leaves and comes back, and goes back to the first page when a new agent starts, so the new agent shows. When fewer agents count than your page needs, such as when agents another plugin started leave Claude Code's list, it shows the last page. An app restart, a resume, a rewind, a branch and a reload of the mod start on the first page.

The line of each agent started in the running Claude Code session ends with an `open` button that shows that agent's transcript in the app, as a click on its row in Background tasks does, whether the agent still runs or ended long ago. Agents read from the transcript after an app restart, a resume, a rewind or a branch have no button, since Claude Code no longer knows them. The button adds nothing to the conversation.

The pill updates as agents start and end, and every 5 seconds while one is active.

To know which agents ran, the mod reads the main conversation's transcript through Claude Code: the whole of it once in each new Claude Code process, then only the newest rows. It adds what Claude Code lists of the agents while it lists them. What it read is kept only for the running session. So:

- After a rewind, a branch or a resume, the pill counts the agents of the conversation as it then stands.
- After a compaction the running session keeps every agent it read. Once Claude Code starts again (an app restart, a resume, a rewind or a branch), the pill counts only the agents started since the compaction, since the transcript Claude Code reads no longer holds the earlier ones.
- An agent's end reaches the transcript only when the main conversation is idle. For an agent that ends during a turn, the pill keeps the end, time and context size Claude Code last listed for it; after Claude Code starts again, that agent's line shows no time.

The robot follows the agents pill of the token-weather-usage mod in [augiefra/claude-mods](https://github.com/augiefra/claude-mods) (Apache-2.0), which shows one; it is drawn for this mod. See `NOTICE`.

## The skills pill

Last in the band, right after the last other pill shown. It shows the skills the main conversation loaded: an open book, how many, and how many are active in the current turn, such as `4 · 1 active`, or `4` with none active. It is hidden until the conversation's first skill.

- It counts each skill loaded into the main conversation, whether you typed it as `/name` or Claude invoked it through the Skill tool, prompt commands (a command's `.md` file) included. A skill loaded again counts once.
- Built-in commands that load no skill (`/compact`, `/model`), skills preloaded into a subagent, a subagent's own loads, a Skill call that fails, and a skill that runs in a forked subagent (`context: fork`, whose agent the subagents pill shows) do not count.
- A loaded skill's text stays in the conversation for later turns. What it sets for its turn does not, by Claude Code's skills documentation: its `allowed-tools` grants clear when you send a message after the turn that loaded it ends, and its `model` and `effort` apply to that turn. So a skill is active from its load until your next message starts a turn, and loading it again makes it active again. A message you type while a turn runs, and a turn a finished background agent wakes, change nothing. A new Claude Code process (an app restart, a resume, a rewind or a branch) starts with no skill active; a resume does not keep a skill's grants either.

Hover the pill for a card: `4 skills · 1 active`, then every skill, five at a time: the active ones first, then the others, each group with the latest loaded first. Each skill's line gives its name as it was loaded, where it comes from, and how often it loaded, such as `openspec-explore · project · ● active` or `commit-commands:commit · ×2`. A plugin's skill keeps its plugin's prefix in its name and shows no other word for where it comes from, and a skill that ships with Claude Code shows its name alone. Any other reads `project`, `user`, `managed` (an organization's), `MCP` or `claude.ai`; Claude Code reports that only as a skill loads, so after an app restart those skills show their name alone. The line does not say who loaded a skill: when you name several skills in one message, Claude Code runs the first and hands it the rest, and Claude then loads those itself, so the transcript cannot tell your picks from Claude's.

With more than five skills, the card ends with the same page line and `newer` and `older` buttons as the subagents card. It keeps the page you turned to while the pointer leaves and comes back, and goes back to the first page when a skill loads, so that skill shows. An app restart, a resume, a rewind, a branch and a reload of the mod start on the first page.

The pill updates when a skill loads, within about a second, and when your message starts a turn.

To know which skills loaded, the mod reads the main conversation's transcript through Claude Code: the whole of it once in each new Claude Code process, then only the newest rows. It tells a skill you typed by how Claude Code writes the command in the transcript, which Claude Code does not document: if that changes, typed skills stop counting while the skills Claude invokes still count. What it read is kept only for the running session. So:

- After a rewind, a branch or a resume, the pill counts the skills of the conversation as it then stands.
- After a compaction the running session keeps every skill it read. Once Claude Code starts again (an app restart, a resume, a rewind or a branch), skills loaded before the compaction drop out and only those loaded since count, since the transcript Claude Code reads no longer holds the earlier ones.

## What the mod keeps

The mod keeps two small values with the conversation itself:

- the context block's latest reading: the size, the window, the share, the change, whether it is out of date, what the share was measured against (the auto-compact point, auto-compact off, or compaction off), and the session whose conversation it belongs to;
- the cache block's: what the last main request read from and wrote to the cache, when that cache expires and its lifetime as Claude Code reported them, the model it was sent with, the current turn's miss (its causes and the tokens written again), whether a compaction came since, whether a turn has ended with a reply (the keep-warm button waits for one), and the session it belongs to. The pill draws from Claude Code's own cache figures whenever it reports them; the kept expiry and lifetime only stand in after a restart or a resume, until the next response.

Claude Code stores each value in the session's transcript as a notice with no text, at most once per turn. The model never reads them, so they add nothing to the context the mod measures, and you do not see them in the conversation. That is how a rewind, a branch, a reload or a restart brings back the right reading and the right `missed` mark.

Besides those, the mod keeps two small values in its own store, a JSON file of the plugin's under Claude Code's configuration folder (`~/.claude/plugins/store/`): the latest 5-hour and 7-day limit readings, each its share used, its reset time and when it was taken. Every session of the mod on the computer reads and writes them, which is how they share the readings; nothing from the conversation goes there, and the model never reads it.

A keep-warm window, with its pings' count and what they read, is kept only for the running session, so a restart, a resume, a rewind or a branch never brings an old one back. So is the size of the latest response during a turn: once the turn ends, the reading kept with the conversation takes its place, and a rewind, a branch or a resume shows the reading kept for that point, never a size from the middle of a turn. So is which limit windows the latest reply reported: each new process learns its account's windows from its own first reply.

For the subagents and skills pills the mod reads the main conversation's transcript through Claude Code. What it read, with what Claude Code listed of the ended agents, and which skills are active and where each skill came from as Claude Code reported it, is kept only for the running session: never with the conversation, in the store or anywhere else, and the model never reads it.

The mod keeps nothing else: no other files, no settings. Its only requests are the keep-warm pings a press on one of the keep-warm lengths starts, sent through Claude Code's own client and credentials; it makes no other network request. The transcript and the store's file can be read and edited by anyone with access to them, so the mod checks every value that comes back before using it.

## Run it in the desktop app

The repository root is the plugin folder. To load the mod from your working copy in every desktop session, add two entries to the `env` block of `~/.claude/settings.json` (your user settings, never a project's):

```json
{
  "env": {
    "CLAUDE_CODE_PLUGIN_DIRS": "C:\\path\\to\\cc-session-state-mod",
    "CLAUDE_CODE_PLUGIN_DIR_WATCH": "1"
  }
}
```

- `CLAUDE_CODE_PLUGIN_DIRS` is the absolute path of this repository (`~` is allowed). Several plugin folders are separated by the platform's path-list separator: `;` on Windows, `:` elsewhere.
- `CLAUDE_CODE_PLUGIN_DIR_WATCH=1` makes the desktop app's sessions watch the folder: saving a file reloads the mod, with no restart.

Then start a new session in the desktop app's Code tab. A hook that fails, or a module that does not load, shows as one dim line in the transcript naming the plugin (`session-state`).

To stop loading the mod, remove those entries. Values the mod has already kept in transcripts stay there and are harmless, as does its store's file, which holds the latest 5-hour and 7-day readings, three numbers each.

## Check it

```
claude plugin validate .
claude plugin test .
npx -p typescript tsc -p .
```

`claude` must be the same version as the desktop app's Claude Code (`claude --version`), since older versions do not know every event the mod hooks. The API types `tsc` reads are written by the engine into `.claude-plugin/types/` when it loads the mod.

## License

Apache-2.0. See `LICENSE` and `NOTICE`.
