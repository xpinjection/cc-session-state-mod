# cc-session-state-mod

A Claude Code mod for the Claude desktop app. It draws a small band above the prompt box that shows the session's state at a glance, one pill per block, and will offer actions on the session from there. It draws nothing in the terminal.

The mod is built one block at a time, each planned as an OpenSpec change under `openspec/changes/`; `openspec/specs/` describes how it behaves today.

## The context pill

The band's first block. It shows the main conversation's context as Claude Code reports it:

- a weather icon for the share of the model's context window in use: Clear under 25%, Cloudy under 50%, Showers under 75%, Storm under 90%, and Compact soon from there;
- the context size in tokens, in short form: `950`, `98.3k`, `107k`, `1.2M`;
- the change since the last main-thread turn, such as `+5.3k`, hidden when there is none.

Hover the pill for a card with the weather and the share of the window (`Cloudy · 37% of 266k`) and the change since the last turn.

The pill follows the main conversation only: subagents change nothing. It appears with the first response of a session. After a compaction the size dims until the next response brings the new one, since Claude Code does not report it before. After a rewind or a branch it shows the size at that point at once, with no change, since the size before the swap is not known to the new conversation. After `/clear` it hides until the next response. A reload, an app restart or a resume shows what it showed before.

## The cache pill

The band's second block, right after the context pill. Claude Code keeps the start of the main conversation in the prompt cache for 5 minutes or 1 hour after each request; once that lapses, or after a model switch, the next message writes the whole context to the cache again. The pill shows that cache as Claude Code reports it, beside an hourglass:

- the time the cache stays warm, in whole minutes rounded down: `47 min`, then `< 1 min`;
- near the end, in amber, the tokens at stake: `4 min · 741k at stake`, from 10 minutes before the expiry on a 1-hour cache and from 1 minute before on a 5-minute one;
- once expired, in red, the tokens the next message writes again: `expired · 741k to rewrite`;
- after a compaction, dimmed `compacted` until the next response, since the next message writes a new, smaller cache;
- after a switch to another model while the cache is warm, in amber and before anything is sent: `model changed · 741k to rewrite`. Switching back before the expiry finds the cache again;
- after a turn that missed the cache, an amber `missed` beside any of these, until the next turn's first response.

Hover the pill for a card with the expiry time, the cache's lifetime and the tokens a lapse would cost (`Cache warm until 14:52 · 1-hour lifetime`). After a model switch it names both models and says until when switching back still finds the cache. After a miss it gives Claude Code's causes in plain words (`tools changed`, `expired after 1 hour`, or `unknown cause` when it gives none), with `model changed` whenever the model was switched, and the tokens written again.

The pill counts tokens only. It shows no dollars: Claude Code gives mods no prices, and on a subscription the cache costs limits, not money. It gives no advice either: whether to send now, `/compact` or start a new thread is left to you.

It follows the main conversation only: subagents change nothing. It appears with the first response of a session and stays hidden with prompt caching off. A request counts as a miss when it read from the cache less than three quarters of what the previous main request had cached; the first request of a conversation, and the first after a compaction, never do. The pill counts down by itself, and the model warning shows as soon as `/model` runs, which the app's model picker does. After an app restart, a resume, a rewind or a branch, Claude Code reports the cache only with the next response. Until then, after a restart or a resume, the pill shows the cache as the last response left it (its card says so): the time left, or expired once that has passed. After a rewind or a branch it shows only a kept `missed` mark, or nothing, since the time kept at that point is only a lower bound. A rewind or a branch usually keeps the cache; when its first request writes the conversation again, that shows as a miss with the cause unknown.

## What the mod keeps

The mod keeps two small values with the conversation itself:

- the context block's latest reading: the size, the window, the share, the change, whether it is out of date, and the session whose conversation it belongs to;
- the cache block's: what the last main request read from and wrote to the cache, when that cache expires and its lifetime as Claude Code reported them, the model it was sent with, the current turn's miss (its causes and the tokens written again), whether a compaction came since, and the session it belongs to. The pill draws from Claude Code's own cache figures whenever it reports them; the kept expiry and lifetime only stand in after a restart or a resume, until the next response.

Claude Code stores each value in the session's transcript as a notice with no text, at most once per turn. The model never reads them, so they add nothing to the context the mod measures, and you do not see them in the conversation. That is how a rewind, a branch, a reload or a restart brings back the right reading and the right `missed` mark.

The mod keeps nothing else: no files, no store of its own, no settings, and it makes no network requests. The transcript can be read and edited by anyone with the file, so the mod checks every value that comes back before using it.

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

To stop loading the mod, remove those entries. Values the mod has already kept in transcripts stay there and are harmless.

## Check it

```
claude plugin validate .
claude plugin test .
npx -p typescript tsc -p .
```

`claude` must be the same version as the desktop app's Claude Code (`claude --version`), since older versions do not know every event the mod hooks. The API types `tsc` reads are written by the engine into `.claude-plugin/types/` when it loads the mod.

## License

Apache-2.0. See `LICENSE` and `NOTICE`.
