# Session State

A Claude Code mod for the Claude desktop app. It shows your session's state in a row of pills above the prompt box: how full the context is, how much of your 5-hour and 7-day limits you have used, how long the prompt cache stays warm, and which subagents and skills the conversation has used. Hover a pill for details. From the cache pill's card, the mod can also keep the prompt cache warm while you are away.

![The band above the prompt box: the context pill at 248k +1.1k, the 5-hour pill at 6% with 3h 1m left, the 7-day pill at 35%, the cache pill at 59 min, 3 subagents and 3 skills](docs/images/band.png)

## Contents

- [What it shows](#what-it-shows)
- [Install](#install)
- [The pills](#the-pills)
  - [Context](#context)
  - [5-hour limit](#5-hour-limit)
  - [7-day limit](#7-day-limit)
  - [Prompt cache](#prompt-cache)
  - [Subagents](#subagents)
  - [Skills](#skills)
- [Keep the cache warm](#keep-the-cache-warm)
- [Restarts, rewinds and compaction](#restarts-rewinds-and-compaction)
- [Privacy and data](#privacy-and-data)
- [Known limitations](#known-limitations)
- [Development](#development)
- [Credits](#credits)
- [License](#license)

## What it shows

The pills always keep this order. A pill with nothing to show is left out, and the ones after it move up.

| Pill | Looks like | Tells you |
| --- | --- | --- |
| [Context](#context) | weather icon, `98.3k +5.3k` | How full the context is, and how much the last turn added |
| [5-hour limit](#5-hour-limit) | `5h [bar] 37% · 2h 22m` | How much of your 5-hour limit is used, and when it resets |
| [7-day limit](#7-day-limit) | `7d 12%` | How much of your weekly limit is used |
| [Prompt cache](#prompt-cache) | hourglass, `47 min` | How long the prompt cache stays warm, and what a lapse would cost |
| [Subagents](#subagents) | robot, `7 · 2 active` | How many subagents the conversation started, and how many are still active |
| [Skills](#skills) | open book, `4 · 1 active` | How many skills the conversation loaded, and how many are active |

## Install

Install the released version to use the mod, or run it from a clone to work on it. Use one or the other, not both: see [One or the other](#one-or-the-other).

### Requirements

- The Claude desktop app, with sessions in its Code tab. The mod draws in the desktop app only; in the terminal it draws nothing.
- Claude Code 2.1.335 or later. The mod was checked with that version; older versions may not know every event it hooks.
- A Claude subscription that reports the 5-hour and 7-day limits, for those two pills. On an API key or a cloud provider they stay hidden; every other pill works.

### Install the released version

The mod's releases are published in the [xpinjection/claude-code-plugins](https://github.com/xpinjection/claude-code-plugins) marketplace, which holds released versions only. Install it in one of three ways.

**In the desktop app:** click **+** next to the prompt box, then **Plugins** › **Manage plugins**. Choose **Add marketplace**, then **Add from a repository**, enter `xpinjection/claude-code-plugins` under **URL** and press **Sync**. Then install `session-state` from the marketplace's plugins.

**At the prompt of a Claude Code session in a terminal:**

```
/plugin install session-state --marketplace xpinjection/claude-code-plugins
```

Answer `y` to add the marketplace, then pick the user scope. The desktop app's Code tab does not run `/plugin`, but a mod installed at the user scope loads there too.

**From a shell:**

```
claude plugin install session-state --marketplace xpinjection/claude-code-plugins
```

Then start a new session in the desktop app's Code tab.

#### Get a new release

Claude Code does not update the mod by itself until you turn on auto-update for its marketplace: in a terminal session, run `/plugin`, open **Marketplaces**, pick `xpinjection` and choose **Turn on auto-update**. Otherwise, update it from a shell:

```
claude plugin marketplace update xpinjection
claude plugin update session-state@xpinjection
```

The first line fetches the marketplace's latest releases: without it, the second finds nothing new. A new session then runs the new version.

### Run it from a clone

To work on the mod, run it from a clone of its repository. A saved change then reloads the mod in every desktop session, with no restart.

1. Clone the mod's repository:

   ```
   git clone https://github.com/xpinjection/cc-session-state-mod.git
   ```

2. Add two entries to the `env` block of `~/.claude/settings.json`, your user settings (never a project's). On Windows:

   ```json
   {
     "env": {
       "CLAUDE_CODE_PLUGIN_DIRS": "C:\\path\\to\\cc-session-state-mod",
       "CLAUDE_CODE_PLUGIN_DIR_WATCH": "1"
     }
   }
   ```

   On macOS or Linux:

   ```json
   {
     "env": {
       "CLAUDE_CODE_PLUGIN_DIRS": "~/path/to/cc-session-state-mod",
       "CLAUDE_CODE_PLUGIN_DIR_WATCH": "1"
     }
   }
   ```

   - `CLAUDE_CODE_PLUGIN_DIRS` is the absolute path of your clone (`~` is allowed). Separate several plugin folders with `;` on Windows and `:` elsewhere.
   - `CLAUDE_CODE_PLUGIN_DIR_WATCH=1` makes the desktop app's sessions watch the folder: a changed file reloads the mod, with no restart.

3. Start a new session in the desktop app's Code tab.

### One or the other

Run the released version or a clone, not both. With both, sessions run the clone alone: it takes the installed release's place, though `claude plugin list` still shows the release as enabled. So to switch to the released version, take the two entries out of `~/.claude/settings.json`; to switch to a clone, uninstall the released version first (`claude plugin uninstall session-state@xpinjection`).

### Check that it loaded

By the time Claude has replied in a new session, the band shows above the prompt box. If a hook fails or the mod does not load, the transcript shows one dim line naming the plugin, `session-state`.

From a shell, `claude plugin list` lists the mod: the released version as `session-state@xpinjection` with its version, a clone as `session-state@inline` with your clone's path.

### Remove it

- **The released version:** from a shell, `claude plugin uninstall session-state@xpinjection`. To remove the marketplace too, `claude plugin marketplace remove xpinjection`.
- **A clone:** remove the two entries from `~/.claude/settings.json`.

The values the mod already kept in transcripts stay there and are harmless, as do its store files, which hold the latest 5-hour and 7-day readings, three numbers each: one for the released version (`session-state_xpinjection-….json`) and one for a clone (`session-state_inline-….json`), under `~/.claude/plugins/store/`. [Privacy and data](#privacy-and-data) says what each holds.

## The pills

Hover a pill for a card with more detail. Each section below ends with a collapsed **Details** block for the exact rules. What a pill shows after a reload, a restart, a resume, a rewind, a branch, `/clear` or a compaction is in [one table](#restarts-rewinds-and-compaction).

### Context

`98.3k +5.3k`, beside a weather icon.

How full the main conversation's context is, as Claude Code reports it: a weather icon for the share in use, the size in tokens (`950`, `98.3k`, `107k`, `1.2M`), and what the last turn added (`+5.3k`, left out when nothing changed).

| Weather | Share in use |
| --- | --- |
| Clear | under 25% |
| Cloudy | under 50% |
| Showers | under 75% |
| Storm | under 90% |
| Compact soon | 90% and over: auto-compact is near |
| Nearly full | 90% and over, with compaction off: same icon and color as Compact soon |

While auto-compact is on, the share is measured against the point where auto-compact runs; while it is off, against the model's context window.

**Hover card:**

```
Showers · 61%
Auto-compact is on at 213k
+5.3k since the last turn
```

Measured against the window, the first line names it: `Storm · 82% of 266k`. The second line can also read `Auto-compact is off`, `Compaction is off`, or in the Nearly full band `Compaction is off: /clear or a new session frees the window`. After a compaction, the last line reads `Size updates after the next response`, since Claude Code does not report the new size before then.

<details>
<summary>Details</summary>

- **What the share is measured against.** While auto-compact is on, the share is that of the auto-compact point Claude Code reports, at most 100%, so Compact soon means auto-compact is near. While auto-compact is off, it is the share of the model's context window. When compaction is off altogether (`DISABLE_COMPACT`), so neither auto-compact nor `/compact` can run, the last band is named Nearly full. A session already open when `DISABLE_COMPACT` is set keeps `/compact` in its command list, so its card says auto-compact is off instead.
- **When the point is read.** The auto-compact point, and whether auto-compact and compaction are on, are read with each turn's reading. A model switch or a settings change, such as auto-compact turned on in `/config`, shows once the next turn ends.
- **When nothing is reported.** When Claude Code reports none of this, and for a reading kept before the mod read it, the pill measures against the window and the card has its first line alone (`Cloudy · 37% of 266k`). So does a reading taken as a session starts with nothing kept, until its first turn ends: before a new process's first request, Claude Code can still change the point it reports.
- **During a turn.** The pill follows the size of each response as it arrives, as the app's own context panel does. The size, the weather and the share move with it, measured against what the last turn's reading was measured against, and the change grows from the size the last turn ended at. In a session's first turn, with no reading yet, the share is the window's until the turn ends. The turn ends on the size of its last response.
- **When it appears.** With the first response of a session, while the first turn is still running, with no change until that turn has ended.
- **Main conversation only.** Subagents change nothing.
- Two cases the pill does not follow are under [Known limitations](#known-limitations).

</details>

### 5-hour limit

`5h [bar] 37% · 2h 22m`

A Claude subscription's 5-hour limit is shared by every session of your account; when it runs out, Claude Code waits until the window resets. The pill shows that window as Claude Code reports it: the share used, a bar, and the time until the reset.

The bar is solid up to the share used or the share of the window already passed, whichever is less, and hatched up to the other: grey while you have margin, in the pill's color once usage runs ahead of the clock.

| Color | When |
| --- | --- |
| Green | Usage is not ahead of the clock |
| Amber | Usage is ahead of the clock |
| Red | Usage is more than 15 points ahead of the clock, or 90% is used |
| None | The window's first 15 minutes, unless 90% is used |

"Ahead of the clock" means the share used is more than the share of the window passed.

**Hover card:**

```
Resets at 14:52, in 2h 22m
12 points ahead of the clock
Read at 14:02
```

At 100% the first line reads `Limit reached · resets at ...`; in the window's first 15 minutes the second reads `Pace counts from 09:15`. The last line, dimmed, says when the reading was taken.

<details>
<summary>Details</summary>

- **Rounding.** The share used is in whole percent, rounded down, so `100%` shows only once the limit is reached. The time left is in whole minutes under an hour (`47 min`, then `< 1 min`) and in hours and minutes from an hour (`2h 22m`), rounded down.
- **Pace.** The share used less the share of the window passed, in whole points. The window starts five hours before its reset.
- **When it shows.** The pill is hidden while no reading is known, and once the window has reset, until a reading of the next one arrives. It changes by itself as time passes.
- **Shared among sessions.** The latest reading is shared among the mod's sessions on the computer, so a session left idle shows what the others used within a minute. Within one window the higher share wins, so the order sessions read in cannot lower it; a new window, or another account, takes over at once.
- **Accounts without the window.** A session whose replies report no 5-hour window hides the pill after its first reply, whatever the other sessions stored: on an API key, on a cloud provider (Bedrock, Vertex, Foundry), or on a plan without the 5-hour window. Before that first reply it shows the stored reading, since Claude Code reports no windows until then. Such a session writes nothing to the store for the window, so the other sessions' pills do not change. A later reply that reports the window, such as after signing in to a subscription, shows the pill again.
- Use from elsewhere is not counted: see [Known limitations](#known-limitations).

</details>

### 7-day limit

`7d 12%`

A Claude subscription's weekly limit is shared by every session of your account, like the 5-hour limit, but runs for a week: once it runs out, Claude Code waits until it resets, possibly for days. The pill is compact: `7d` and the share of the week used, with no bar, no time left and no icon. Its tint and the share carry the color.

| Color | When |
| --- | --- |
| Green | Usage is not ahead of the clock |
| Amber | Usage is ahead of the clock |
| Red | Usage is more than 15 points ahead of the clock, or 90% is used |
| None | The week's first 4 hours, unless 90% is used |

**Hover card:**

```
Resets Fri 11 Dec at 10:00, in 2d 16h
8 points ahead of the clock
Runs out Thu 10 Dec around 14:34 at this pace
Read at 17:58
```

At 100% the first line reads `Limit reached · resets ...`; in the week's first 4 hours the second reads `Pace counts from 14:00`. The run-out line shows only while usage is ahead of the clock. The last line, dimmed, says when the reading was taken, with the day when it was not today (`Read Fri 4 Dec at 17:58`).

<details>
<summary>Details</summary>

- **Rounding.** The share used is in whole percent, rounded down, so `100%` shows only once the limit is reached. The time left is in days and hours from a day (`2d 16h`), and as on the 5-hour pill under a day.
- **Pace.** The share used less the share of the week passed, in whole points. The week starts seven days before its reset.
- **Run-out estimate.** The run-out time carries the week's average pace so far, the share used over the time passed since the week started, on to 100%. Idle days pull it later and a busy stretch earlier, and it moves later while nothing is used.
- **When it shows.** The pill is hidden while no reading is known, and once the week has reset, until a reading of the next one arrives. It changes by itself as time passes, and the card follows within a minute.
- **Shared among sessions.** As with the 5-hour pill: a session left idle shows what the others used within a minute, and within one week the higher share wins; a new week, or another account, takes over at once.
- **Accounts without the window.** A session whose replies report no 7-day window, on an API key or a cloud provider (Bedrock, Vertex, Foundry), hides the pill after its first reply and shows the stored reading before it, as the 5-hour pill does. A plan without the 5-hour window shows the 7-day pill alone.
- Use from elsewhere is not counted: see [Known limitations](#known-limitations).

</details>

### Prompt cache

`47 min`, beside an hourglass.

Claude Code keeps the start of the main conversation in the prompt cache for 5 minutes or 1 hour after each request. Once that lapses, or after a model switch, your next message writes the whole context to the cache again. The pill shows how long the cache stays warm and what a lapse would cost.

| The pill shows | Meaning |
| --- | --- |
| `47 min` | The cache stays warm this long, in whole minutes rounded down; under a minute, `< 1 min` |
| `4 min · 741k at stake` (amber) | It lapses soon: shown from 10 minutes before the expiry on a 1-hour cache, from 1 minute before on a 5-minute one |
| `expired · 741k to rewrite` | It lapsed, and your next message writes this much again. Red for a 1-hour cache; dim for a 5-minute one, whose cache lapses between most turns |
| `model changed · 741k to rewrite` (amber) | You switched to another model while the cache was warm, before anything was sent. Switching back before the expiry finds the cache again |
| `compacted` (dim) | After a compaction, or after Claude Code clears old tool results: the next message writes a new, smaller cache. Shown until the next response |
| `cache off` (dim) | Prompt caching is off for this model. Shown ahead of all the others |
| `missed` (amber, beside any of these) | The last turn missed the cache. Shown until the next turn's first response |
| `warming` (dim, beside any of these) | [Keep the cache warm](#keep-the-cache-warm) is on |

A 5-minute cache comes with an API key, a cloud provider, or `FORCE_PROMPT_CACHING_5M`.

**Hover card:** the expiry and the cache's lifetime (`Cache warm until 14:52 · 1-hour lifetime`) and the tokens a lapse would cost. It also shows:

- after a model switch, both models (`Model changed: Opus 5.5 → Sonnet 5.5`) and until when switching back still finds the cache;
- with caching off, that it is off for the model (`Prompt caching is off for Haiku 5.5`) and that each message sends the whole conversation uncached;
- after a miss, Claude Code's causes in plain words (`tools changed`, `expired after 1 hour`, or `unknown cause` when it gives none), `model changed` whenever the model was switched, and the tokens written again;
- the [keep-warm buttons](#keep-the-cache-warm).

<img src="docs/images/cache-card.png" alt="The cache card above the hourglass pill: Cache warm until 14:32 · 1-hour lifetime, the 263k a lapse would write again, and the 2h, 4h and 8h keep-warm buttons" width="540">

The pill counts tokens only. It shows no dollars, since Claude Code gives mods no prices and on a subscription the cache costs limits, not money. It gives no advice either: whether to send now, `/compact` or start a new thread is up to you.

<details>
<summary>Details</summary>

- **What counts as a miss.** A request that read from the cache less than three quarters of what the previous main request had cached. The first request of a conversation, the first after a compaction or cleared tool results, and one that read and wrote nothing (caching off) never count.
- **Caching off.** `cache off` shows once the conversation's last main request read nothing from the cache and wrote nothing to it, as with `DISABLE_PROMPT_CACHING`, or after a switch to a model whose caching is off (`DISABLE_PROMPT_CACHING_HAIKU` and its siblings). The next request that caches something ends it.
- **Model names.** Models read as their family and version, even from a cloud provider's id such as `us.anthropic.claude-sonnet-4-5-20250929-v1:0`. The model warning shows as soon as `/model` runs, which the app's model picker does.
- **When it appears.** With the first response of a session. The pill counts down by itself.
- **Main conversation only.** Subagents change nothing.

</details>

### Subagents

`7 · 2 active`, beside a robot.

The subagents the main conversation started: how many, and how many are still active (`7` once all have ended). An agent is active while it waits to start, runs, or waits on work of its own. An agent's own subagents, teammates and a workflow's agents do not count. The pill is hidden until the conversation's first subagent.

**Hover card:** `7 subagents · 2 active`, then every agent, five at a time: the active ones newest first, then the ended ones, those that started last first. Each line gives the agent's type, model, time and context size:

```
Explore · Haiku 5.5 · ● 2 min · 38k (19%)
web-fetch · Haiku 5.5 · ✓ 1 min · 64.7k
```

<img src="docs/images/subagents-card.png" alt="The subagents card above the robot pill: 3 subagents, each completed, with its type, model, time, context size, task description and an open button" width="552">

| Sign | The agent |
| --- | --- |
| `●` | is running |
| `✓` | completed |
| `✗` | failed |
| `■` | was stopped |

Under each line, dimmed, is the task's short description, and while the agent runs, its progress label when that says something else.

- **`open`**, at the end of the line of each agent the running Claude Code process started, shows that agent's transcript in the app, as a click on its row in Background tasks does, whether the agent still runs or ended long ago. It adds nothing to the conversation.
- **Pages.** With more than five agents, the card ends with a dim page line, such as `6–10 of 12`, with a `newer` button while there is an earlier page and an `older` one while there is a later one. The card cannot scroll, so the buttons are how to reach every agent. It keeps the page you turned to while the pointer leaves and comes back, and goes back to the first page when a new agent starts, so the new agent shows.

<details>
<summary>Details</summary>

- **What counts.** Each Agent call of the main conversation that started an agent, and an agent Claude Code lists as started from the main conversation with no Agent call (a plugin's, say) while it is listed.
- **Model names.** A model reads as its family and version, from a cloud provider's id too (`us.anthropic.claude-haiku-4-5-20251001-v1:0` is `Haiku 4.5`). An id that holds no Claude model, such as a deployment name, shows as given, shortened past 32 characters.
- **Times** are rounded down: `45 s`, `2 min`, `1h 5m`.
- **Fewer agents than the page needs.** When agents another plugin started leave Claude Code's list, so fewer agents count than your page needs, the card shows its last page.
- **Updates.** The pill updates as agents start and end, and every 5 seconds while one is active.
- **How it knows.** The mod reads the main conversation's transcript through Claude Code: the whole of it once in each new Claude Code process, then only the newest rows. It adds what Claude Code lists of the agents while it lists them.
- **An agent that ends during a turn.** Its end reaches the transcript only when the main conversation is idle, so for an agent that ends during a turn the pill keeps the end, time and context size Claude Code last listed for it.

</details>

### Skills

`4 · 1 active`, beside an open book.

The skills the main conversation loaded: how many, and how many are active in the current turn (`4` with none active). The pill is hidden until the conversation's first skill.

- **Counts:** each skill loaded into the main conversation, whether you typed it as `/name` or Claude invoked it through the Skill tool, prompt commands (a command's `.md` file) included. A skill loaded again counts once.
- **Does not count:** built-in commands that load no skill (`/compact`, `/model`), skills preloaded into a subagent, a subagent's own loads, a Skill call that fails, and a skill that runs in a forked subagent (`context: fork`), whose agent the [subagents pill](#subagents) shows.
- **Active:** a skill is active from its load until your next message starts a turn, and loading it again makes it active again.

**Hover card:** `4 skills · 1 active`, then every skill, five at a time: the active ones first, then the others, each group with the latest loaded first. Each line gives the skill's name as it was loaded, where it comes from, and how often it loaded:

```
openspec-explore · project · ● active
commit-commands:commit · ×2
```

With more than five skills, the card has the same page line and `newer` and `older` buttons as the subagents card. It keeps the page you turned to while the pointer leaves and comes back, and goes back to the first page when a skill loads, so that skill shows.

<details>
<summary>Details</summary>

- **Why active ends with your next message.** A loaded skill's text stays in the conversation for later turns. What it sets for its turn does not, by Claude Code's skills documentation: its `allowed-tools` grants clear when you send a message after the turn that loaded it ends, and its `model` and `effort` apply to that turn. A message you type while a turn runs, and a turn a finished background agent wakes, change nothing.
- **Where a skill comes from.** A plugin's skill keeps its plugin's prefix in its name and shows no other word, and a skill that ships with Claude Code shows its name alone. Any other reads `project`, `user`, `managed` (an organization's), `MCP` or `claude.ai`.
- **Who loaded it.** The line does not say. When you name several skills in one message, Claude Code runs the first and hands it the rest, and Claude then loads those itself, so the transcript cannot tell your picks from Claude's.
- **Updates.** The pill updates when a skill loads, within about a second, and when your message starts a turn.
- **How it knows.** The mod reads the main conversation's transcript through Claude Code, as for subagents: the whole of it once in each new Claude Code process, then only the newest rows. It tells a skill you typed by how Claude Code writes the command there (see [Known limitations](#known-limitations)).

</details>

## Keep the cache warm

A 1-hour cache lapses while you are away: between turns, or during a turn that stopped to wait for your answer or a permission. Hover the cache pill and press `2h`, `4h` or `8h` under **Keep it warm while you're away**, and the mod keeps the cache warm for that long from the press. There is no 1-hour length: with no press, the cache already lasts up to an hour.

**What it costs.** Each ping is a model request, billed as a read of the cached conversation plus a few tokens of its own, and it counts toward your plan's limits.

| Window | Pings at most |
| --- | --- |
| `2h` | 3 |
| `4h` | 5 |
| `8h` | 10 |

The last ping of a window keeps the cache warm 10 to 60 minutes past its end. A `Restart from now` press starts a new window, with pings of its own.

**How it works.** Whenever 10 minutes are left on the cache, the moment the pill turns amber, the mod sends one ping: a request through Claude Code's own client that repeats the main conversation's last request with one short question after it, asking for a one-word answer with no tools. It reads the conversation from the cache and so renews it. Nothing reaches the conversation, and the model's next request does not include it. A message you send renews the cache itself, so the next ping follows it; the window's end does not move.

**While it warms**, the pill adds a dim `warming` mark. The card gives the window's end and the next ping, a `stop` button, and how many pings went out and what they read (`3 pings read 2.2M`). Below them, `Restart from now` offers the same three lengths: a press starts a new window of that length from the press, whether it ends later or earlier than the one it replaces, and counts its pings anew.

**When it is offered.** The buttons show while the card shows the time left, or the warning near the expiry, of a 1-hour cache, during a turn as well as between turns, once a turn of the conversation has ended with a reply. They are not offered for a 5-minute cache, after a compaction or a model switch, once the cache expired, or while the pill shows the cache as the last response left it.

<details>
<summary>Details</summary>

- **When warming ends.** At the window's end, as soon as the next ping would fall after it, when you press `stop`, and with the Claude Code process: an app restart, a resume, a rewind, a branch, a `/clear` or a quit. A reload of the mod keeps it.
- **When it stops early.** Warming stops, with the reason in the card until the next press or response, when a ping finds the cache already gone (it read nothing, or wrote a tenth or more of what it read); when a ping refused by a busy API still fails after retries 1, 2 and 4 minutes later; when the cache's lifetime is no longer 1 hour; after a compaction or a model switch; when the cache expired before a ping could go out (a computer asleep); or when Claude Code has nothing to fork.
- **A ping during a turn** renews all but the last tool result, which the next request writes again.
- **A new session's single request.** In a new session whose first turn was a single request, nothing reads what that request cached, so the first ping finds the cache already gone.

</details>

## Restarts, rewinds and compaction

What each pill shows right after these events. A *mod reload* follows a change to the mod's files; *resume* reopens an earlier session; *rewind* and *branch* go back to an earlier point of the conversation.

| Pill | Mod reload | App restart | Resume | Rewind or branch | `/clear` | Compaction |
| --- | --- | --- | --- | --- | --- | --- |
| Context | as before | as before | as before | the size at that point, no change | hidden until the next response | last size dimmed until the next response |
| 5-hour, 7-day | as before | latest stored reading | latest stored reading | latest stored reading | latest stored reading | no effect |
| Prompt cache | as before | as the last response left it | as the last response left it | only a kept `missed` mark | starts afresh | `compacted` |
| Keep it warm | kept | ends | ends | ends | ends | stops |
| Subagents | kept | read again | read again | read again for that point | starts afresh | kept |
| Skills | kept | read again, none active | read again, none active | read again for that point, none active | starts afresh | kept |

- **Context.** After a rewind, a branch or a resume, the auto-compact point and whether compaction is on also show as kept for that point. After a rewind or a branch the change is left out, since the size before the swap is not known to the new conversation. After a compaction, during a turn or between turns, the response that brings the new size shows no change either.
- **5-hour and 7-day.** The readings are stored on the computer, so after a restart the pills show the latest one at once, before any response. Each new process (a restart, a resume, a rewind, a branch) learns again from its own first reply whether the account has each window.
- **Prompt cache.** After a restart, a resume, a rewind or a branch, Claude Code reports the cache only with the next response, so these cells hold until then. After a restart or a resume, the pill shows the time left as the last response left it, or expired once that has passed, and its card says so. After a rewind or a branch, the time kept is only a lower bound, so the pill shows nothing but a kept `missed` mark. A rewind or a branch usually keeps the cache; when its first request writes the conversation again, that shows as a miss with the cause unknown. `cache off` stays after a restart or a resume, and `compacted` until the next response.
- **Keep it warm** ends with the Claude Code process; a compaction stops it, with the reason in the card.
- **Subagents and skills** are read again from the transcript as the conversation then stands. After a compaction, the running process keeps everything it read, but once Claude Code starts again, only those since the compaction count, since the transcript Claude Code reads no longer holds the earlier ones. Agents read again have no `open` button, since Claude Code no longer knows them, and an agent that ended during a turn shows no time. Skills read again after a restart show their name alone, since Claude Code reports where a skill comes from only as it loads, and a resume does not keep a skill's grants either. A reload, a restart, a resume, a rewind and a branch start both cards on their first page.

## Privacy and data

The mod only observes the session: it changes nothing Claude Code does, except what you start by pressing one of its buttons.

**Kept with the conversation.** Two small values, which Claude Code stores in the session's transcript as notices with no text, at most once per turn. The model never reads them, so they add nothing to the context the mod measures, and you do not see them in the conversation. They are how a rewind, a branch, a reload or a restart brings back the right reading and the right `missed` mark.

- The context pill's latest reading: the size, the window, the share, the change, whether it is out of date, what the share was measured against (the auto-compact point, auto-compact off, or compaction off), and the session whose conversation it belongs to.
- The cache pill's: what the last main request read from and wrote to the cache, when that cache expires and its lifetime as Claude Code reported them, the model it was sent with, the current turn's miss (its causes and the tokens written again), whether a compaction came since, whether a turn has ended with a reply (the keep-warm buttons wait for one), and the session it belongs to. The pill draws from Claude Code's own cache figures whenever it reports them; the kept expiry and lifetime only stand in after a restart or a resume, until the next response.

**Kept in its own store.** A JSON file of the plugin's under `~/.claude/plugins/store/` holds the latest 5-hour and 7-day readings: for each, the share used, the reset time and when it was taken. The released version and a clone each keep their own, named after them (`session-state_xpinjection-….json`, `session-state_inline-….json`). Every session running that copy on the computer reads and writes its file, which is how they share the readings. Nothing from the conversation goes there, and the model never reads it.

**Kept only for the running process**, never with the conversation, in the store or anywhere else, so a restart, a resume, a rewind or a branch never brings an old one back:

- a keep-warm window, with its pings' count and what they read;
- the size of the latest response during a turn: once the turn ends, the reading kept with the conversation takes its place, so a rewind, a branch or a resume never shows a size from the middle of a turn;
- which limit windows the latest reply reported, which each new process learns from its own first reply;
- what the subagents and skills pills read from the transcript, with what Claude Code listed of the ended agents, which skills are active, and where each skill came from as Claude Code reported it. The model never reads it.

**Reads and requests.** The subagents and skills pills read the main conversation's transcript through Claude Code. The mod's only requests are the keep-warm pings that a press on one of the keep-warm lengths starts, sent through Claude Code's own client and credentials; it makes no other network request.

**Nothing else.** The mod keeps no other files and has no settings. The transcript and the store's file can be read and edited by anyone with access to them, so the mod checks every value that comes back before using it.

## Known limitations

- **The limit pills can show less than you used, never more.** Use from claude.ai or other computers counts toward your limits but reaches no session here.
- **Auto-compact can run before the context pill reaches its point.** Claude Code compacts when its next request would cross the point, so with large tool results the share can still be one result short of it when auto-compact runs.
- **`CLAUDE_AUTOCOMPACT_PCT_OVERRIDE` is not followed.** It moves where auto-compact runs but not the point Claude Code reports. The pill keeps the reported point, so with that variable set, auto-compact runs before the pill reaches Compact soon.
- **Typed skills rely on an undocumented format.** The skills pill tells a skill you typed by how Claude Code writes the command in the transcript, which Claude Code does not document. If that changes, typed skills stop counting, while the skills Claude invokes still count.

## Development

```
claude plugin validate .
claude plugin test .
npx -p typescript tsc -p .
```

- The mod is developed in [xpinjection/cc-session-state-mod](https://github.com/xpinjection/cc-session-state-mod), whose root is the plugin folder. Run it from a clone as in [Run it from a clone](#run-it-from-a-clone).
- `claude` must be the same version as the desktop app's Claude Code (`claude --version`), since older versions do not know every event the mod hooks.
- `claude plugin validate .` passes with one expected warning: `CLAUDE.md` at the plugin root.
- The API types `tsc` reads are written by the engine into `.claude-plugin/types/` when it loads the mod.
- The mod is built one block at a time, each planned as an OpenSpec change. [`openspec/specs/`](https://github.com/xpinjection/cc-session-state-mod/tree/main/openspec/specs) describes how it behaves today, and [`openspec/changes/`](https://github.com/xpinjection/cc-session-state-mod/tree/main/openspec/changes) holds the planned and archived changes. [`CLAUDE.md`](https://github.com/xpinjection/cc-session-state-mod/blob/main/CLAUDE.md) holds the project's conventions and what was learned about the desktop app.
- A release is a tagged version copied into the marketplace by `scripts/release.sh`. The steps are in [CLAUDE.md, Releasing](https://github.com/xpinjection/cc-session-state-mod/blob/main/CLAUDE.md#releasing).

## Credits

- [sirmalloc/ccstatusline](https://github.com/sirmalloc/ccstatusline): the idea of session status as a row of configurable pills.
- [augiefra/claude-mods](https://github.com/augiefra/claude-mods) (Apache-2.0): pill visualization ideas from its token-weather-usage mod: the context pill's weather icons and colors, adapted from it, and the 5-hour bar, the subagents robot and the 7-day run-out estimate, drawn and written for this mod after it, with no code taken from it.
- [anthropics/claude-code-playground](https://github.com/anthropics/claude-code-playground) (Apache-2.0): Anthropic's Token Weather example mod, where the weather icons come from through claude-mods.
- [karanb192/cache-tax](https://github.com/karanb192/cache-tax) (MIT): keeping the prompt cache warm with periodic pings, which it does from a `/keepwarm` command.

[NOTICE](NOTICE) gives the attribution details.

## License

Apache-2.0. See [LICENSE](LICENSE) and [NOTICE](NOTICE).
